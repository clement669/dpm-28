/**
 * Banc d'essai : simule un document Grist dans le navigateur pour tester le widget sans Grist.
 * Uniquement en développement : npm run dev, puis /banc-essai/?etat=vide|lot0|lot1|installe|complet
 * (paramètres facultatifs : email=…, nom=…, role=…, bureau=1D,2D, rattache=non). Seules les actions utilisées par le widget sont simulées.
 */
import { Rpc } from "grain-rpc";

type Valeur = unknown;
interface Colonne { id: string; ref: number; type: string; formule?: string; estFormule: boolean; visibleCol: number }
interface Table { ref: number; colonnes: Colonne[]; lignes: Map<number, Record<string, Valeur>>; prochainId: number }

const params = new URLSearchParams(location.search);
const utilisateur = {
  Email: params.get("email") ?? "clement.gagnot@ac-orleans-tours.fr",
  Name: params.get("nom") ?? "Clement.Gagnot",
};
const tables = new Map<string, Table>();
let prochaineRefTable = 1;
let prochaineRefColonne = 1;
const journal: Valeur[][] = [];
(window as unknown as { banc: unknown }).banc = { tables, utilisateur, journal };

function creerTable(id: string): Table {
  const t: Table = { ref: prochaineRefTable++, colonnes: [], lignes: new Map(), prochainId: 1 };
  tables.set(id, t);
  return t;
}
function ajouterColonne(t: Table, id: string, info: { type?: string; isFormula?: boolean; formula?: string }) {
  t.colonnes.push({
    id, ref: prochaineRefColonne++, type: info.type ?? "Text", formule: info.formula,
    estFormule: info.isFormula ?? true, visibleCol: 0,
  });
}
function table(id: string): Table {
  const t = tables.get(id);
  if (!t) throw new Error(`Table not found "${id}"`);
  return t;
}
function evaluer(formule: string, ligne: Record<string, Valeur>): Valeur {
  const m = /^user\.(\w+)$/.exec(formule.trim());
  if (m) return (utilisateur as Record<string, Valeur>)[m[1]] ?? null;
  if (formule.includes("$Prenom")) return [ligne.Prenom, ligne.Nom].filter(Boolean).join(" ");
  return null;
}
function ajouterLigne(t: Table, valeurs: Record<string, Valeur>): number {
  const id = t.prochainId++;
  const ligne: Record<string, Valeur> = {};
  for (const c of t.colonnes) {
    if (c.id in valeurs) ligne[c.id] = valeurs[c.id];
    else if (!c.estFormule && c.formule) ligne[c.id] = evaluer(c.formule, ligne); // déclenchement
    else ligne[c.id] = c.type.startsWith("Ref:") ? 0 : null;
  }
  t.lignes.set(id, ligne);
  return id;
}

function appliquer(actions: Valeur[][]): { retValues: Valeur[] } {
  // Simule l'atomicité de Grist : on travaille sur l'état réel mais on annule tout en cas d'erreur.
  const sauvegarde = JSON.stringify([...tables].map(([k, t]) => [k, { ...t, lignes: [...t.lignes] }]));
  try {
    const retValues = actions.map(appliquerUne);
    journal.push(...actions);
    if (actions.some((a) => a[1] === "Signal")) {
      setTimeout(() => rpc.postMessage({ tableId: "Signal", rowId: 1, dataChange: true }), 50);
    }
    return { retValues };
  } catch (e) {
    tables.clear();
    for (const [k, t] of JSON.parse(sauvegarde) as [string, Table & { lignes: [number, Record<string, Valeur>][] }][]) {
      tables.set(k, { ...t, lignes: new Map(t.lignes) });
    }
    throw e;
  }
}

function appliquerUne(a: Valeur[]): Valeur {
  const [type, tableId] = a as [string, string];
  switch (type) {
    case "AddTable":
      if (tables.has(tableId)) throw new Error(`Table ${tableId} existe déjà`);
      creerTable(tableId);
      return { table_id: tableId };
    case "AddColumn": {
      const t = table(tableId);
      ajouterColonne(t, a[2] as string, a[3] as { type?: string });
      return { colRef: t.colonnes[t.colonnes.length - 1].ref, colId: a[2] };
    }
    case "ModifyColumn": {
      const c = table(tableId).colonnes.find((x) => x.id === a[2]);
      if (!c) throw new Error(`Colonne ${a[2]} introuvable`);
      Object.assign(c, a[3]);
      return null;
    }
    case "SetDisplayFormula":
      return null;
    case "AddRecord":
      return ajouterLigne(table(tableId), (a[3] ?? {}) as Record<string, Valeur>);
    case "UpdateRecord": {
      const l = table(tableId).lignes.get(a[2] as number);
      if (!l) throw new Error(`Ligne ${a[2]} introuvable dans ${tableId}`);
      Object.assign(l, a[3]);
      return null;
    }
    case "RemoveRecord":
      table(tableId).lignes.delete(a[2] as number);
      return null;
    case "BulkRemoveRecord":
      for (const id of a[2] as number[]) table(tableId).lignes.delete(id);
      return null;
    default:
      throw new Error(`Action non simulée : ${type}`);
  }
}

function enColonnes(id: string) {
  if (id === "_grist_Tables") {
    const lignes = [...tables].map(([tableId, t]) => ({ id: t.ref, tableId }));
    return { id: lignes.map((l) => l.id), tableId: lignes.map((l) => l.tableId) };
  }
  if (id === "_grist_Tables_column") {
    const lignes = [...tables.values()].flatMap((t) => t.colonnes.map((c) => ({ ...c, parentId: t.ref })));
    return {
      id: lignes.map((c) => c.ref), parentId: lignes.map((c) => c.parentId), colId: lignes.map((c) => c.id),
      type: lignes.map((c) => c.type), visibleCol: lignes.map((c) => c.visibleCol),
    };
  }
  const t = table(id);
  const res: Record<string, Valeur[]> = { id: [], manualSort: [] };
  for (const c of t.colonnes) res[c.id] = [];
  for (const [rowId, l] of t.lignes) {
    res.id.push(rowId);
    res.manualSort.push(rowId);
    for (const c of t.colonnes) res[c.id].push(c.estFormule && c.formule ? evaluer(c.formule, l) : l[c.id]);
  }
  return res;
}

const docApi: Record<string, (...args: Valeur[]) => Valeur> = {
  listTables: () => [...tables.keys()],
  fetchTable: (id) => enColonnes(id as string),
  applyUserActions: (actions) => appliquer(actions as Valeur[][]),
  getDocName: () => "Banc d'essai",
};

// ---------- États de départ ----------
const etat = params.get("etat") ?? "vide";
const maintenant = Math.floor(Date.now() / 1000);
const jour = (decalage: number) => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + decalage) / 1000;
};

function creerTableSimple(id: string, colonnes: [string, string, string?][]) {
  const t = creerTable(id);
  for (const [c, type, formule] of colonnes) {
    ajouterColonne(t, c, { type, isFormula: false, formula: formule });
  }
  return t;
}

if (etat !== "vide") {
  creerTableSimple("Connexions", [
    ["Cle", "Text"], ["Email", "Text", "user.Email"], ["Nom", "Text", "user.Name"],
    ["Debut", "DateTime:Europe/Paris"], ["DernierSignal", "DateTime:Europe/Paris"], ["Version", "Text"],
  ]);
  creerTableSimple("Agents", [["Email", "Text"], ["Prenom", "Text"], ["Nom", "Text"], ["Role", "Choice"], ["Bureau", "ChoiceList"], ["Actif", "Bool"]]);
  ajouterLigne(table("Connexions"), { Cle: "ancienne", Email: "x@y.fr", Debut: 0, DernierSignal: 0 });
  ajouterLigne(table("Agents"), { Email: "sophie.martin@ac-orleans-tours.fr", Prenom: "Sophie", Nom: "Martin", Role: "Cheffe de bureau", Bureau: ["L", "1D"], Actif: true });
  ajouterLigne(table("Agents"), { Email: "florence.avignon@ac-orleans-tours.fr", Prenom: "Florence", Nom: "Avignon", Role: "Agent", Bureau: ["L", "1D", "2D"], Actif: true });
}
if (etat === "lot1" || etat === "installe" || etat === "complet") {
  const ag = table("Agents");
  ajouterColonne(ag, "NomComplet", { type: "Text", isFormula: true, formula: '" ".join(...)  $Prenom $Nom' });
  if (etat !== "lot1") {
    ajouterColonne(ag, "Administrateur", { type: "Bool", isFormula: false });
    ajouterColonne(ag, "Genre", { type: "Choice", isFormula: false });
    ajouterColonne(ag, "Anniversaire", { type: "Text", isFormula: false });
  }
  creerTableSimple("Dossiers", [
    ["Titre", "Text"], ["Description", "Text"], ["Type", "Choice"], ["BureauPilote", "Choice"],
    ["Responsable", "Ref:Agents"], ["Contributeurs", "RefList:Agents"], ["Echeance", "Date"], ["Avancement", "Choice"],
    ["Archive", "Bool"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"],
  ]);
  creerTableSimple("Taches", [
    ["Dossier", "Ref:Dossiers"], ["Titre", "Text"], ["Responsable", "Ref:Agents"], ["Contributeurs", "RefList:Agents"],
    ["Echeance", "Date"], ["Avancement", "Choice"], ["Ordre", "Numeric"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"],
  ]);
  creerTableSimple("Historique", [
    ["TableCible", "Text"], ["Ligne", "Int"], ["Champ", "Text"], ["Avant", "Text"], ["Apres", "Text"],
    ["Quand", "DateTime:Europe/Paris"], ["Par", "Text", "user.Email"],
  ]);
  creerTableSimple("Signal", [["Quand", "DateTime:Europe/Paris"]]);
  ajouterLigne(table("Signal"), { Quand: maintenant });
}
if (etat === "complet" || etat === "lot1") {
  const ag = table("Agents");
  ag.lignes.get(1)!.Genre = "Féminin";
  ajouterLigne(ag, { Email: "marc.durand@ac-orleans-tours.fr", Prenom: "Marc", Nom: "Durand", Role: "Chef de division", Bureau: ["L", "Division"], Actif: true, Genre: "Masculin" });
  ajouterLigne(ag, { Email: "julie.bernard@ac-orleans-tours.fr", Prenom: "Julie", Nom: "Bernard", Role: "Cheffe de bureau", Bureau: ["L", "2D"], Actif: true, Genre: "Féminin" });
  const paul = ajouterLigne(ag, { Email: "paul.petit@ac-orleans-tours.fr", Prenom: "Paul", Nom: "Petit", Role: "Agent", Bureau: ["L", "2D"], Actif: true });
  const moi = ajouterLigne(ag, {
    Email: utilisateur.Email, Prenom: "Clément", Nom: "Gagnot", Role: params.get("role") ?? "Agent",
    Bureau: ["L", ...(params.get("bureau") ?? "2D").split(",")], Actif: true, Administrateur: params.get("admin") === "oui",
  });
  const d = table("Dossiers");
  const t = table("Taches");
  const d1 = ajouterLigne(d, { Titre: "Carte scolaire 2027", Description: "Préparation des mesures de carte scolaire du second degré.", Type: "Annuel", BureauPilote: "2D", Responsable: moi, Echeance: jour(45), Avancement: "En cours", CreeLe: maintenant - 86400 * 20 });
  const d2 = ajouterLigne(d, { Titre: "Sectorisation Châteaudun", Description: "Scénarios de sectorisation demandés par le chef de division.", Type: "Ponctuel", BureauPilote: "Division", Responsable: moi, Contributeurs: ["L", 2], Echeance: jour(-2), Avancement: "En cours", CreeLe: maintenant - 86400 * 40 });
  const d3 = ajouterLigne(d, { Titre: "Enquête effectifs 1D", Type: "Ponctuel", BureauPilote: "1D", Responsable: 2, Contributeurs: ["L", moi], Echeance: jour(5), Avancement: "À faire", CreeLe: maintenant - 86400 * 3 });
  ajouterLigne(d, { Titre: "Suivi des DHG", Type: "Permanent", BureauPilote: "2D", Responsable: moi, Avancement: "Terminé", CreeLe: maintenant - 86400 * 90 });
  ajouterLigne(t, { Dossier: d1, Titre: "Collecter les prévisions des collèges", Responsable: moi, Echeance: jour(3), Avancement: "Terminé", Ordre: 1 });
  ajouterLigne(t, { Dossier: d1, Titre: "Préparer la note au DASEN", Responsable: moi, Echeance: jour(6), Avancement: "En cours", Ordre: 2 });
  ajouterLigne(t, { Dossier: d1, Titre: "Présenter en CTSD", Responsable: moi, Echeance: jour(40), Avancement: "À faire", Ordre: 3 });
  ajouterLigne(t, { Dossier: d2, Titre: "Scénario fermeture Tomas Divi", Responsable: moi, Echeance: jour(-2), Avancement: "En cours", Ordre: 1 });
  ajouterLigne(t, { Dossier: d3, Titre: "Relancer les écoles", Responsable: moi, Echeance: jour(1), Avancement: "À faire", Ordre: 1 });
  const d5 = ajouterLigne(d, { Titre: "Effectifs maternelle", Type: "Ponctuel", BureauPilote: "1D", Responsable: 2, Echeance: jour(-5), Avancement: "En cours", CreeLe: maintenant - 86400 * 30 });
  ajouterLigne(t, { Dossier: d5, Titre: "Consolider les remontées", Responsable: 2, Echeance: jour(-5), Avancement: "En cours", Ordre: 1 });
  ajouterLigne(d, { Titre: "Ouvertures de classes 2D", Type: "Annuel", BureauPilote: "2D", Responsable: 2, Echeance: jour(20), Avancement: "En cours", CreeLe: maintenant - 86400 * 10 });
  const d7 = ajouterLigne(d, { Titre: "Dotations horaires", Type: "Annuel", BureauPilote: "2D", Responsable: paul, Echeance: jour(4), Avancement: "En cours", CreeLe: maintenant - 86400 * 15 });
  ajouterLigne(t, { Dossier: d7, Titre: "Tableau de répartition", Responsable: paul, Echeance: jour(4), Avancement: "À faire", Ordre: 1 });
}

// ---------- Liaison avec le widget ----------
const iframe = document.getElementById("widget") as HTMLIFrameElement;
const rpc = new Rpc({ logger: {} });
rpc.setSendMessage((m) => iframe.contentWindow?.postMessage(m, "*"));
window.addEventListener("message", (e) => {
  if (e.source === iframe.contentWindow) rpc.receiveMessage(e.data);
});
rpc.registerForwarder("grist", {
  forwardCall: async (c) => {
    if (c.iface !== "GristDocAPI") throw new Error(`Interface non simulée : ${c.iface}.${c.meth}`);
    const f = docApi[c.meth];
    if (!f) throw new Error(`Méthode non simulée : ${c.meth}`);
    return f(...c.args);
  },
  forwardMessage: async () => undefined,
});
rpc.registerImpl("CustomSectionAPI", { configure: async () => undefined, mappings: async () => null });
// Comme Grist : annonce la table rattachée au widget (ici « Signal » si elle existe).
iframe.addEventListener("load", () => {
  setTimeout(() => {
    if (params.get("rattache") !== "non" && tables.has("Signal")) rpc.postMessage({ tableId: "Signal", rowId: 1 });
  }, 300);
});
