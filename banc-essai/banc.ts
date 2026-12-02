/**
 * Banc d'essai : simule un document Grist dans le navigateur pour tester le widget sans Grist.
 * Uniquement en développement (npm run dev, puis /banc-essai/?etat=vide|installe|complet).
 * Seules les actions utilisées par le widget sont simulées.
 */
import { Rpc } from "grain-rpc";

type Valeur = unknown;
interface Colonne { id: string; formule?: string; estFormule: boolean }
interface Table { colonnes: Colonne[]; lignes: Map<number, Record<string, Valeur>>; prochainId: number }

const params = new URLSearchParams(location.search);
const utilisateur = {
  Email: params.get("email") ?? "clement.gagnot@ac-orleans-tours.fr",
  Name: params.get("nom") ?? "Clément Gagnot",
};
const tables = new Map<string, Table>();
(window as unknown as { banc: unknown }).banc = { tables, utilisateur };

function creerTable(id: string, colonnes: Colonne[]) {
  tables.set(id, { colonnes, lignes: new Map(), prochainId: 1 });
}
function table(id: string): Table {
  const t = tables.get(id);
  if (!t) throw new Error(`Table not found "${id}"`);
  return t;
}
function evaluer(formule: string): Valeur {
  const m = /^user\.(\w+)$/.exec(formule.trim());
  return m ? (utilisateur as Record<string, Valeur>)[m[1]] ?? null : null;
}
function ajouterLigne(t: Table, valeurs: Record<string, Valeur>): number {
  const id = t.prochainId++;
  const ligne: Record<string, Valeur> = {};
  for (const c of t.colonnes) {
    if (c.id in valeurs) ligne[c.id] = valeurs[c.id];
    else if (!c.estFormule && c.formule) ligne[c.id] = evaluer(c.formule); // formule de déclenchement
    else ligne[c.id] = null;
  }
  t.lignes.set(id, ligne);
  return id;
}

function appliquer(actions: Valeur[][]): { retValues: Valeur[] } {
  const retValues = actions.map((a) => {
    const [type, tableId] = a as [string, string];
    switch (type) {
      case "AddTable":
        if (tables.has(tableId)) throw new Error(`Table ${tableId} existe déjà`);
        creerTable(tableId, []);
        return { table_id: tableId };
      case "AddColumn": {
        const [, , colId, info] = a as [string, string, string, { isFormula?: boolean; formula?: string }];
        table(tableId).colonnes.push({ id: colId, formule: info.formula, estFormule: info.isFormula ?? true });
        return { colId };
      }
      case "AddRecord":
        return ajouterLigne(table(tableId), a[3] as Record<string, Valeur>);
      case "UpdateRecord": {
        const l = table(tableId).lignes.get(a[2] as number);
        if (!l) throw new Error(`Ligne ${a[2]} introuvable`);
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
  });
  return { retValues };
}

function enColonnes(id: string) {
  const t = table(id);
  const res: Record<string, Valeur[]> = { id: [], manualSort: [] };
  for (const c of t.colonnes) res[c.id] = [];
  for (const [rowId, l] of t.lignes) {
    res.id.push(rowId);
    res.manualSort.push(rowId);
    for (const c of t.colonnes) res[c.id].push(l[c.id]);
  }
  return res;
}

const docApi: Record<string, (...args: Valeur[]) => Valeur> = {
  listTables: () => [...tables.keys()],
  fetchTable: (id) => enColonnes(id as string),
  applyUserActions: (actions) => appliquer(actions as Valeur[][]),
  getDocName: () => "Banc d'essai",
};

// État de départ choisi par l'adresse (?etat=vide|installe|complet).
const etat = params.get("etat") ?? "vide";
if (etat !== "vide") {
  creerTable("Connexions", [
    { id: "Cle", estFormule: false },
    { id: "Email", estFormule: false, formule: "user.Email" },
    { id: "Nom", estFormule: false, formule: "user.Name" },
    { id: "Debut", estFormule: false },
    { id: "DernierSignal", estFormule: false },
    { id: "Version", estFormule: false },
  ]);
  creerTable("Agents", ["Email", "Prenom", "Nom", "Role", "Bureau", "Actif"].map((id) => ({ id, estFormule: false })));
  // Une vieille connexion abandonnée, pour vérifier la purge.
  ajouterLigne(table("Connexions"), { Cle: "ancienne", Email: "x@y.fr", Debut: 0, DernierSignal: 0 });
  if (etat === "complet") {
    ajouterLigne(table("Agents"), {
      Email: utilisateur.Email, Prenom: "Clément", Nom: "Gagnot", Role: "Agent", Bureau: "2D", Actif: true,
    });
  }
}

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
