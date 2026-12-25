/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BANC-ESSAI — Le banc d'essai : un faux document Grist, dans le navigateur, pour essayer le
 * widget sans Grist et sans données réelles.
 *
 * Il ne sert qu'en développement : npm run dev, puis /banc-essai/?etat=… où l'état de départ vaut
 * vide, lot0 à lot15, installe ou complet (un document de démonstration bien garni). Paramètres
 * facultatifs, à combiner librement :
 *   email=…, nom=…, role=…, bureau=1D,2D, admin=oui, rattache=non, absence=oui, ton=0..3,
 *   vous=oui, theme=…, visite=oui, fermeture=oui, secteurs=oui (secteurs fictifs déjà importés), xp=…,
 *   lot7=oui, et deux=oui pour afficher côte à côte un second widget, connecté au nom d'une
 *   collègue fictive (Hélène Morin) : c'est ainsi qu'on éprouve les notifications et le tchat.
 *
 * Seules les actions dont le widget se sert sont simulées (§BANC-ACTIONS). Si vous en utilisez une
 * nouvelle dans le code, ajoutez-la ici, faute de quoi le banc vous le dira par une erreur franche.
 * Toutes les personnes et tous les dossiers de ce fichier sont inventés ; gardez-les tels.
 */
import { classeurVide, nouvelleFeuille, Style, style } from "../src/lib/classeur/modele";
import { depuisFrancais } from "../src/lib/classeur/jetons";
import { cle } from "../src/lib/classeur/refs";
import { serialiser } from "../src/lib/classeur/serie";
import { emballer } from "../src/lib/classeurs";
import { Rpc } from "grain-rpc";
import { commandeMail, envois, nouveauCourriel } from "./mail";
import { BLAGUES_INITIALES, LOT_BLAGUES } from "../src/lib/blagues";
import { EditorState, Transaction } from "@tiptap/pm/state";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { schemaProcedure } from "../src/lib/editeurProcedure";
import { PLAN_PROCEDURE, texteDuDocument } from "../src/lib/procedures";
import { TABLE_CAMPAGNES, TABLE_REPONSES_CAMPAGNES } from "../src/grist/schema";

type Valeur = unknown;
interface Colonne { id: string; ref: number; type: string; formule?: string; estFormule: boolean; visibleCol: number }
interface Table { ref: number; colonnes: Colonne[]; lignes: Map<number, Record<string, Valeur>>; prochainId: number }

const params = new URLSearchParams(location.search);
type Utilisateur = { Email: string; Name: string };
const utilisateur: Utilisateur = {
  Email: params.get("email") ?? "clement.gagnot@ac-orleans-tours.fr",
  Name: params.get("nom") ?? "Clement.Gagnot",
};
const helene: Utilisateur = { Email: "helene.morin@ac-orleans-tours.fr", Name: "Hélène.Morin" };
/** Personne qui agit pendant l'action en cours (formules de déclenchement user.Email…). */
let courant: Utilisateur = utilisateur;
const tables = new Map<string, Table>();
let prochaineRefTable = 1;
let prochaineRefColonne = 1;
const journal: Valeur[][] = [];
(window as unknown as { banc: unknown }).banc = { tables, utilisateur, journal, appliquer };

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
  if (m) return (courant as Record<string, Valeur>)[m[1]] ?? null;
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
      setTimeout(() => {
        for (const r of liaisons) r.postMessage({ tableId: "Signal", rowId: 1, dataChange: true });
      }, 50);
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

/** §BANC-ACTIONS — Les actions Grist simulées : AddRecord, BulkAddRecord, UpdateRecord, RemoveRecord, AddTable… */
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
    case "BulkAddRecord": {
      const colonnes = (a[3] ?? {}) as Record<string, Valeur[]>;
      return (a[2] as unknown[]).map((_, i) => ajouterLigne(table(tableId), Object.fromEntries(Object.entries(colonnes).map(([k, v]) => [k, v[i]]))));
    }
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
  // « ?lent=oui » : chaque lecture de table prend une seconde et demie, comme un vrai Grist chargé (0.29.12).
  fetchTable: (id) => (params.get("lent") === "oui" ? (new Promise((ok) => setTimeout(() => ok(enColonnes(id as string)), 1500)) as unknown as Valeur) : enColonnes(id as string)),
  applyUserActions: (actions) => appliquer(actions as Valeur[][]),
  getDocName: () => "Banc d'essai",
  // Lot 12 : pièces jointes, servies par le serveur de développement (voir vite.config.ts).
  getAccessToken: () => ({ token: "jeton-banc", baseUrl: `${location.origin}/banc-api/docs/banc`, ttlMsecs: 900000 }),
};

// ---------- États de départ ----------
/** §BANC-ETATS — Les états de départ, du document vide au document « complet » de démonstration. */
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
  ajouterLigne(table("Agents"), { Email: "helene.morin@ac-orleans-tours.fr", Prenom: "Hélène", Nom: "Morin", Role: "Agent", Bureau: ["L", "1D", "2D"], Actif: true });
}
const avant = (lot: number) => ["lot1", "lot2", "lot3", "lot4", "lot5", "lot8", "lot9", "lot10", "lot11", "lot12", "lot13", "lot14", "lot15", "lot16"].slice(0, lot).includes(etat);
if (["lot1", "lot2", "lot3", "lot4", "lot5", "lot8", "lot9", "lot10", "lot11", "lot12", "lot13", "lot14", "lot15", "lot16", "installe", "complet"].includes(etat)) {
  const ag = table("Agents");
  ajouterColonne(ag, "NomComplet", { type: "Text", isFormula: true, formula: '" ".join(...)  $Prenom $Nom' });
  if (etat !== "lot1") {
    // lot 2 et suivants
    ajouterColonne(ag, "Administrateur", { type: "Bool", isFormula: false });
    ajouterColonne(ag, "Genre", { type: "Choice", isFormula: false });
    ajouterColonne(ag, "Anniversaire", { type: "Text", isFormula: false });
  }
  if (!avant(3)) {
    // lot 4 et suivants
    ajouterColonne(ag, "Parametres", { type: "Text", isFormula: false });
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
  if (!avant(3) || etat === "lot3") {
    // lot 3 et suivants
    ajouterColonne(table("Dossiers"), "Etiquettes", { type: "RefList:Etiquettes", isFormula: false });
    ajouterColonne(table("Historique"), "Dossier", { type: "Int", isFormula: false });
    creerTableSimple("Etiquettes", [["Nom", "Text"], ["NomNormalise", "Text"], ["Type", "Choice"], ["Portee", "Choice"], ["Couleur", "Choice"], ["Auteur", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Jalons", [["Dossier", "Ref:Dossiers"], ["Titre", "Text"], ["Date", "Date"], ["Note", "Text"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Messages", [["Fil", "Text"], ["Dossier", "Ref:Dossiers"], ["Auteur", "Text", "user.Email"], ["Texte", "Text"], ["Quand", "DateTime:Europe/Paris"]]);
    creerTableSimple("Lectures", [["Lecteur", "Text", "user.Email"], ["Fil", "Text"], ["DernierLu", "DateTime:Europe/Paris"]]);
  }
  if (!avant(3)) creerTableSimple("Configuration", [["Cle", "Text"], ["Valeur", "Text"]]);
  if (!avant(4)) {
    // lot 5 et suivants
    creerTableSimple("Situations", [
      ["Dossier", "Ref:Dossiers"], ["Tache", "Ref:Taches"], ["Type", "Choice"], ["Debut", "DateTime:Europe/Paris"], ["Fin", "DateTime:Europe/Paris"],
      ["AupresAgent", "Ref:Agents"], ["AupresExterne", "Text"], ["Demande", "Text"], ["CreePar", "Text", "user.Email"], ["CloturePar", "Text"],
    ]);
    creerTableSimple("Notifications", [
      ["Destinataire", "Ref:Agents"], ["Type", "Choice"], ["Titre", "Text"], ["Texte", "Text"], ["Lien", "Text"], ["Dossier", "Int"],
      ["Cle", "Text"], ["Nombre", "Int"], ["Lue", "Bool"], ["Auteur", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"],
    ]);
  }
  if (!avant(5)) {
    // lot 7 et suivants
    ajouterColonne(table("Notifications"), "Remercie", { type: "Bool", isFormula: false });
    creerTableSimple("Blagues", [["Debut", "Text"], ["Milieu", "Text"], ["Chute", "Text"], ["Theme", "Choice"], ["Masquee", "Bool"], ["PlusSouventPour", "ChoiceList"], ["Auteur", "Text", "user.Email"]]);
    // Simule un document du lot 7 (lot de blagues n° 1) si « lot7=oui » : le lot 2 doit alors être ajouté.
    if (params.get("lot7") !== "oui") ajouterLigne(table("Configuration"), { Cle: "LotBlagues", Valeur: String(LOT_BLAGUES) });
    for (const b of BLAGUES_INITIALES.filter((x) => params.get("lot7") !== "oui" || (x.lot ?? 1) === 1)) {
      ajouterLigne(table("Blagues"), { Debut: b.debut, Milieu: b.milieu ?? "", Chute: b.chute, Theme: b.theme, Masquee: Boolean(b.masquee), PlusSouventPour: b.plusSouventPour ? ["L", ...b.plusSouventPour] : null });
    }
  }
  if (!avant(6)) {
    // lot 9 et suivants
    creerTableSimple("Retours", [["Type", "Choice"], ["Texte", "Text"], ["Page", "Text"], ["Contexte", "Text"], ["Auteur", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"], ["Statut", "Choice"], ["Reponse", "Text"]]);
    creerTableSimple("Erreurs", [["Cle", "Text"], ["Message", "Text"], ["Pile", "Text"], ["Page", "Text"], ["Version", "Text"], ["Navigateur", "Text"], ["Premiere", "DateTime:Europe/Paris"], ["Derniere", "DateTime:Europe/Paris"], ["Nombre", "Int"]]);
    creerTableSimple("Usage", [["Jour", "Text"], ["Session", "Text"], ["Operation", "Text"], ["Nombre", "Int"], ["DureeTotale", "Numeric"], ["DureeMax", "Numeric"], ["Heures", "Text"]]);
    creerTableSimple("Archives", [["DossierOrigine", "Int"], ["Titre", "Text"], ["AnneeScolaire", "Text"], ["BureauPilote", "Text"], ["Responsable", "Text"], ["Avancement", "Text"], ["Donnees", "Text"], ["ArchiveLe", "DateTime:Europe/Paris"], ["ArchivePar", "Text", "user.Email"]]);
  }
  if (!avant(7)) {
    // lot 10 et suivants
    ajouterColonne(table("Dossiers"), "Meteo", { type: "Choice", isFormula: false });
  }
  if (!avant(8)) {
    // lot 11 et suivants
    creerTableSimple("Periodes", [["Titre", "Text"], ["Debut", "Date"], ["Fin", "Date"], ["Seuil", "Int"], ["Statut", "Choice"], ["ValideePar", "Text"], ["ValideeLe", "DateTime:Europe/Paris"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Conges", [["Agent", "Ref:Agents"], ["Jour", "Date"], ["Moment", "Choice"], ["PosePar", "Text", "user.Email"], ["PoseLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Indisponibilites", [["Agent", "Ref:Agents"], ["Debut", "Date"], ["Fin", "Date"], ["CreePar", "Text", "user.Email"]]);
    creerTableSimple("Fermetures", [["Jour", "Date"], ["Libelle", "Text"], ["CreePar", "Text", "user.Email"]]);
    creerTableSimple("Evenements", [["Titre", "Text"], ["Jour", "Date"], ["JourFin", "Date"], ["HeureDebut", "Text"], ["HeureFin", "Text"], ["Lieu", "Text"], ["Description", "Text"], ["Bureau", "Choice"], ["Participants", "RefList:Agents"], ["Dossier", "Ref:Dossiers"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
  }
  if (!avant(9)) {
    // lot 12 et suivants
    creerTableSimple("Modeles", [["Titre", "Text"], ["Description", "Text"], ["Type", "Choice"], ["BureauPilote", "Choice"], ["Etiquettes", "RefList:Etiquettes"], ["Echeance", "Date"], ["DossierSource", "Int"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("ModelesTaches", [["Modele", "Ref:Modeles"], ["Titre", "Text"], ["Ordre", "Numeric"], ["Echeance", "Date"]]);
    creerTableSimple("ModelesJalons", [["Modele", "Ref:Modeles"], ["Titre", "Text"], ["Date", "Date"], ["Note", "Text"]]);
    ajouterColonne(table("Dossiers"), "Modele", { type: "Ref:Modeles", isFormula: false });
    ajouterColonne(table("Dossiers"), "Precedent", { type: "Ref:Dossiers", isFormula: false });
    creerTableSimple("Liens", [["Dossier", "Ref:Dossiers"], ["Tache", "Ref:Taches"], ["Titre", "Text"], ["Adresse", "Text"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("PiecesJointes", [["Dossier", "Ref:Dossiers"], ["Tache", "Ref:Taches"], ["Fichier", "Attachments"], ["Nom", "Text"], ["Taille", "Int"], ["TypeMime", "Text"], ["AjoutePar", "Text", "user.Email"], ["AjouteLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Envois", [["Cle", "Text"], ["Quand", "DateTime:Europe/Paris"]]);
  }
  if (!avant(10)) {
    // lot 13 et suivants
    ajouterColonne(table("Evenements"), "LienVisio", { type: "Text", isFormula: false });
    ajouterColonne(table("Fermetures"), "JourFin", { type: "Date", isFormula: false });
  }
  if (!avant(11)) {
    // lot 14 et suivants
    creerTableSimple("Annuaire", [["Cle", "Text"], ["Champ", "Text"], ["Valeur", "Text"], ["MajLe", "DateTime:Europe/Paris"], ["MajPar", "Text"]]);
  }
  if (!avant(12)) {
    // lot 15 et suivants
    creerTableSimple("Secteurs", [["Annee", "Text"], ["CodeCommune", "Text"], ["Commune", "Text"], ["College", "Text"], ["UAI", "Text"], ["Effectif", "Numeric"], ["Origine", "Text"]]);
    // ?secteurs=oui : secteurs fictifs déjà importés (captures).
    if (params.get("secteurs") === "oui") {
      for (const [CodeCommune, Commune, College, UAI, Effectif] of [
        ["28085", "CHARTRES (écoles de secteur)", "CHARTRES LES TROIS PONTS", "0289904D", 40], ["28218", "LUCE", "CHARTRES LES TROIS PONTS", "0289904D", 30],
        ["28085", "CHARTRES (écoles de secteur)", "CHARTRES V. HUGO", "", 20], ["28229", "MAINVILLIERS", "CHARTRES V. HUGO", "", 12],
        ["28098", "COURVILLE-SUR-EURE", "COURVILLE-SUR-EURE", "", 25],
      ] as const) ajouterLigne(table("Secteurs"), { Annee: "2026", CodeCommune, Commune, College, UAI, Effectif, Origine: "secteur" });
    }
  }
  if (!avant(13)) {
    // 0.18.1 : numéros de poste (fictifs) et retrait de l'organigramme.
    ajouterColonne(table("Agents"), "Poste", { type: "Text", isFormula: false });
    ajouterColonne(table("Agents"), "HorsOrganigramme", { type: "Bool", isFormula: false });
    // 0.29.1 : le statut choisi par chacun.
    ajouterColonne(table("Agents"), "Statut", { type: "Text", isFormula: false });
    // lot 16 et suivants : modèles de courrier (publipostage), deux exemples fictifs.
    creerTableSimple("Courriers", [
      ["Titre", "Text"], ["Source", "Choice"], ["Destinataires", "Text"], ["ParCommune", "Bool"], ["Objet", "Text"], ["Texte", "Text"], ["Signature", "Text"], ["Fichier", "Attachments"],
      ["NomFichier", "Text"], ["Correspondances", "Text"], ["CreePar", "Text", "user.Email"], ["MajLe", "DateTime:Europe/Paris"], ["MajPar", "Text"],
    ]);
    if (etat === "complet") {
      ajouterLigne(table("Courriers"), {
        Titre: "EILE : information des maires", Source: "Texte", Destinataires: "ecole", ParCommune: true, Objet: "Enseignements internationaux de langues étrangères",
        Texte: "«Formule d'appel»,\nJ'ai l'honneur de vous informer que des enseignements internationaux de langues étrangères (EILE) seront proposés à la rentrée prochaine dans les établissements suivants de votre commune : «Liste des établissements».\nJe vous serais reconnaissant de bien vouloir leur réserver le meilleur accueil.\nJe vous prie d'agréer, «Formule d'appel», l'expression de ma considération distinguée.",
        Signature: "Pour le directeur académique,\nLe chef de division", Correspondances: "{}", MajLe: maintenant, MajPar: "helene.morin@ac-orleans-tours.fr",
      });
      ajouterLigne(table("Courriers"), {
        Titre: "Enquête de rentrée : relance des directions", Source: "Texte", Destinataires: "ecole", ParCommune: false, Objet: "Enquête de rentrée",
        Texte: "«Formule d'appel»,\nSauf erreur de ma part, l'enquête de rentrée de l'établissement « «Établissement» » ne nous est pas encore parvenue. Je vous serais **très reconnaissant** de bien vouloir la retourner avant la fin de la semaine.\nJe reste à votre disposition et vous prie d'agréer, «Formule d'appel», mes salutations les meilleures.",
        Signature: "Hélène Morin\nDivision de la prospective et des moyens", Correspondances: "{}", MajLe: maintenant, MajPar: "helene.morin@ac-orleans-tours.fr",
      });
      ajouterLigne(table("Configuration"), { Cle: "CourrierExpediteur", Valeur: "Direction des services départementaux de l'éducation nationale d'Eure-et-Loir\nDivision de la prospective et des moyens" });
      ajouterLigne(table("Configuration"), { Cle: "CourrierLieu", Valeur: "Chartres" });
    }
  }
  if (!avant(14)) {
    // lot 18 et suivants : le dictionnaire de la division et les contestations du correcteur.
    creerTableSimple("Dictionnaire", [["Mot", "Text"], ["AjoutePar", "Text", "user.Email"], ["AjouteLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Contestations", [
      ["Regle", "Text"], ["Titre", "Text"], ["Extrait", "Text"], ["Passage", "Text"], ["Motif", "Choice"], ["Commentaire", "Text"], ["Par", "Text", "user.Email"], ["Le", "DateTime:Europe/Paris"],
      ["Decision", "Choice"], ["Reponse", "Text"], ["DecidePar", "Text"], ["DecideLe", "DateTime:Europe/Paris"],
    ]);
    if (etat === "complet") {
      ajouterLigne(table("Dictionnaire"), { Mot: "Gaïa", AjoutePar: "julie.bernard@ac-orleans-tours.fr", AjouteLe: maintenant });
      ajouterLigne(table("Contestations"), {
        Regle: "charte.ponctuation", Titre: "Ponctuation", Extrait: " ;", Passage: "Les effectifs sont stables ; les ouvertures restent à l'étude.", Motif: "Règle inadaptée à la division",
        Commentaire: "Le point-virgule est d'usage dans nos notes au comité.", Par: "julie.bernard@ac-orleans-tours.fr", Le: maintenant - 3600,
      });
    }
    // 0.20.2 : la bibliothèque de procédures (textes fictifs), avec leur journal.
    ajouterColonne(table("Signal"), "Direct", { type: "Text", isFormula: false });
    creerTableSimple("Procedures", [
      ["Titre", "Text"], ["Resume", "Text"], ["Bureau", "Choice"], ["Contenu", "Text"], ["Texte", "Text"], ["Version", "Int"], ["Marque", "Int"], ["Initial", "Text"],
      ["Validations", "Text"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"], ["ModifieePar", "Text"], ["ModifieeLe", "DateTime:Europe/Paris"], ["Archivee", "Bool"], ["Nature", "Choice"],
    ]);
    creerTableSimple("EtapesProcedures", [["Procedure", "Ref:Procedures"], ["Base", "Int"], ["Etapes", "Text"], ["Client", "Text"], ["Auteur", "Text", "user.Email"], ["Moment", "DateTime:Europe/Paris"]]);
    creerTableSimple("ImagesEcrits", [["Procedure", "Ref:Procedures"], ["Fichier", "Attachments"], ["Nom", "Text"], ["LargeurPx", "Int"], ["HauteurPx", "Int"], ["AjoutePar", "Text", "user.Email"], ["AjouteLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("PresencesProcedures", [["Procedure", "Ref:Procedures"], ["Email", "Text", "user.Email"], ["Client", "Text"], ["Selection", "Text"], ["Moment", "DateTime:Europe/Paris"]]);
    if (etat === "complet") procedures();
    // 0.111.0 : les classeurs de « Calculer ».
    creerTableSimple("Classeurs", [
      ["Titre", "Text"], ["Nature", "Choice"], ["Feuilles", "Text"], ["Cases", "Int"], ["Marque", "Int"], ["Photo", "Int"], ["Origine", "Attachments"], ["OrigineNom", "Text"], ["Reserves", "Text"],
      ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"], ["ModifieePar", "Text"], ["ModifieeLe", "DateTime:Europe/Paris"], ["Archivee", "Bool"],
    ]);
    creerTableSimple("PhotosClasseurs", [["Classeur", "Ref:Classeurs"], ["Marque", "Int"], ["Morceau", "Int"], ["Total", "Int"], ["Contenu", "Text"], ["Auteur", "Text", "user.Email"], ["Moment", "DateTime:Europe/Paris"]]);
    creerTableSimple("EtapesClasseurs", [["Classeur", "Ref:Classeurs"], ["Base", "Int"], ["Gestes", "Text"], ["Quoi", "Text"], ["Client", "Text"], ["Envoi", "Int"], ["Auteur", "Text", "user.Email"], ["Moment", "DateTime:Europe/Paris"]]);
    creerTableSimple("PresencesClasseurs", [["Classeur", "Ref:Classeurs"], ["Email", "Text", "user.Email"], ["Client", "Text"], ["Selection", "Text"], ["Moment", "DateTime:Europe/Paris"]]);
    if (etat === "complet") classeurs();
    // 0.26.0 (lot 17a) : listes, repères et placements.
    creerTableSimple("Listes", [["Nom", "Text"], ["Proprietaire", "Text", "user.Email"], ["Partagee", "Bool"], ["Favoris", "Bool"], ["Ordre", "Numeric"], ["Description", "Text"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Reperes", [["Cle", "Text"], ["Type", "Text"], ["Cible", "Text"], ["Titre", "Text"], ["Detail", "Text"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    creerTableSimple("Placements", [
      ["Repere", "Ref:Reperes"], ["Liste", "Ref:Listes"], ["Dossier", "Ref:Dossiers"], ["Tache", "Ref:Taches"], ["Jalon", "Ref:Jalons"], ["Modele", "Ref:Modeles"],
      ["Note", "Text"], ["Ordre", "Numeric"], ["AjoutePar", "Text", "user.Email"], ["AjouteLe", "DateTime:Europe/Paris"],
    ]);
    if (etat === "complet") reperesFictifs();
    // 0.27.0 (lot 17b) : la messagerie chiffrée (vide : les clés naissent dans chaque navigateur).
    creerTableSimple("ClesPostes", [
      ["Agent", "Ref:Agents"], ["Email", "Text", "user.Email"], ["Nature", "Text"], ["Nom", "Text"], ["Publique", "Text"], ["PriveeChiffree", "Text"], ["Etat", "Text"],
      ["CreeLe", "DateTime:Europe/Paris"], ["ConfirmePar", "Text"], ["ConfirmeLe", "DateTime:Europe/Paris"],
    ]);
    creerTableSimple("Conversations", [["Nature", "Text"], ["NomChiffre", "Text"], ["Membres", "RefList:Agents"], ["Version", "Int"], ["CreePar", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"], ["DernierMessage", "DateTime:Europe/Paris"]]);
    creerTableSimple("Enveloppes", [["Conversation", "Ref:Conversations"], ["Version", "Int"], ["Poste", "Ref:ClesPostes"], ["Contenu", "Text"]]);
    creerTableSimple("MessagesTchat", [["Conversation", "Ref:Conversations"], ["Version", "Int"], ["Auteur", "Text", "user.Email"], ["Quand", "DateTime:Europe/Paris"], ["VisibleLe", "DateTime:Europe/Paris"], ["Contenu", "Text"], ["Supprime", "Bool"]]);
    creerTableSimple("LecturesTchat", [["Conversation", "Ref:Conversations"], ["Agent", "Ref:Agents"], ["DernierLu", "Int"], ["Quand", "DateTime:Europe/Paris"]]);
    // 0.20.1 : le texte des pièces jointes.
    ajouterColonne(table("PiecesJointes"), "Texte", { type: "Text", isFormula: false });
    ajouterColonne(table("PiecesJointes"), "Traitement", { type: "Text", isFormula: false });
    // 0.20.0 : le registre du courrier départ, avec des signataires fictifs.
    creerTableSimple("Registre", [
      ["Numero", "Text"], ["Annee", "Int"], ["Objet", "Text"], ["Nature", "Choice"], ["Destinataires", "Text"], ["NbDestinataires", "Int"], ["Dossier", "Ref:Dossiers"],
      ["Redacteur", "Text", "user.Email"], ["Le", "DateTime:Europe/Paris"], ["Signataire", "Text"], ["Etat", "Choice"], ["Circuit", "Text"], ["Fichier", "Attachments"],
      ["Courrier", "Ref:Courriers"], ["Note", "Text"],
    ]);
    if (etat === "complet") {
      ajouterLigne(table("Configuration"), {
        Cle: "Signataires",
        Valeur: JSON.stringify([
          { id: "dasen", libelle: "L'IA-DASEN", bloc: "L'Inspecteur d'académie,\nDirecteur académique des services\nde l'Éducation nationale d'Eure-et-Loir\n\nPierre Lambert" },
          { id: "sg", libelle: "La secrétaire générale", bloc: "Pour l'Inspecteur d'académie et par délégation,\nLa Secrétaire générale\n\nAnne Fontaine" },
        ]),
      });
      const an = new Date().getFullYear();
      const pas = (etats: string[], par: string) => JSON.stringify(etats.map((e, i) => ({ etat: e, le: maintenant - (etats.length - i) * 86400, par })));
      ajouterLigne(table("Registre"), { Annee: an, Objet: "Mesures de carte scolaire : information des maires", Nature: "Courrier", Destinataires: "Mairie de Chartres, Mairie de Lucé et 3 autres", NbDestinataires: 5, Dossier: 1, Redacteur: "helene.morin@ac-orleans-tours.fr", Le: maintenant - 5 * 86400, Signataire: "dasen", Etat: "Envoyé", Circuit: pas(["En préparation", "Au visa", "Au cabinet", "Signé", "Envoyé"], "helene.morin@ac-orleans-tours.fr") });
      ajouterLigne(table("Registre"), { Annee: an, Objet: "Enquête de rentrée : relance", Nature: "Courriel", Destinataires: "École élémentaire des Tilleuls", NbDestinataires: 1, Redacteur: utilisateur.Email, Le: maintenant - 3 * 86400, Signataire: "redacteur", Etat: "Envoyé", Circuit: pas(["En préparation", "Envoyé"], utilisateur.Email) });
      ajouterLigne(table("Registre"), { Annee: an, Objet: "Demande de dérogation : réponse", Nature: "Courrier", Destinataires: "Madame Durand", NbDestinataires: 1, Dossier: 1, Redacteur: utilisateur.Email, Le: maintenant - 86400, Signataire: "dasen", Etat: "Au cabinet", Circuit: pas(["En préparation", "Au visa", "Au cabinet"], utilisateur.Email) });
    }
  }
}
if (["complet", "lot1", "lot2", "lot3", "lot4", "lot5", "lot8", "lot9", "lot10", "lot11", "lot12", "lot13", "lot14", "lot15", "lot16"].includes(etat)) {
  const ag = table("Agents");
  ag.lignes.get(1)!.Genre = "Féminin";
  ajouterLigne(ag, { Email: "marc.durand@ac-orleans-tours.fr", Prenom: "Marc", Nom: "Durand", Role: "Chef de division", Bureau: ["L", "Division"], Actif: true, Genre: "Masculin" });
  ajouterLigne(ag, { Email: "julie.bernard@ac-orleans-tours.fr", Prenom: "Julie", Nom: "Bernard", Role: "Cheffe de bureau", Bureau: ["L", "2D"], Actif: true, Genre: "Féminin" });
  const paul = ajouterLigne(ag, { Email: "paul.petit@ac-orleans-tours.fr", Prenom: "Paul", Nom: "Petit", Role: "Agent", Bureau: ["L", "2D"], Actif: true });
  const moi = ajouterLigne(ag, {
    Email: utilisateur.Email, Prenom: "Clément", Nom: "Gagnot", Role: params.get("role") ?? "Agent",
    Bureau: ["L", ...(params.get("bureau") ?? "2D").split(",")], Actif: true, Administrateur: params.get("admin") === "oui",
  });
  // 0.18.1 : numéros de poste fictifs (organigramme, appels MiCollab).
  if (etat === "complet") {
    const postes: Record<string, string> = { "marc.durand": "4501", "julie.bernard": "4520", "helene.morin": "4518", "sophie.martin": "4530", "clement.gagnot": "4512" };
    for (const l of ag.lignes.values()) {
      const cle = String(l.Email ?? "").split("@")[0];
      if (postes[cle]) l.Poste = postes[cle];
    }
  }
  if (!avant(14)) {
    // 0.30.0 : le constat des effectifs (fictif), deux rentrées pour l'élémentaire des Tilleuls.
    creerTableSimple("Constats", [
      ["Rentree", "Text"], ["UAI", "Text"], ["Type", "Text"], ["Nom", "Text"], ["Commune", "Text"], ["Circonscription", "Text"], ["RPI", "Text"], ["RPIDetail", "Text"],
      ["Milieu", "Text"], ["RuralEloigne", "Text"], ["TER", "Text"], ["IPS", "Numeric"], ["EducationPrioritaire", "Text"], ["DispoTPS", "Numeric"], ["TPS", "Numeric"], ["PS", "Numeric"],
      ["MS", "Numeric"], ["GS", "Numeric"], ["UEMA", "Numeric"], ["EffMat", "Numeric"], ["ClMat", "Numeric"], ["MoyMat", "Numeric"], ["MoyMatHorsDispo", "Numeric"], ["MoyMatHorsTPS", "Numeric"],
      ["DispoUEMA", "Numeric"], ["CP", "Numeric"], ["CE1", "Numeric"], ["CE2", "Numeric"], ["CM1", "Numeric"], ["CM2", "Numeric"], ["EffElem", "Numeric"], ["ClElem", "Numeric"], ["MoyElem", "Numeric"],
      ["EffULIS", "Numeric"], ["RgtULIS", "Numeric"], ["EffTotal", "Numeric"], ["ClTotal", "Numeric"], ["MoyEcole", "Numeric"], ["Alimente", "Text"], ["Source", "Text"], ["ImporteLe", "DateTime:Europe/Paris"], ["ImportePar", "Text"],
    ]);
    if (etat === "complet") {
      const base = { Source: "Constat fictif (banc d'essai)", ImporteLe: maintenant - 86400 * 2, ImportePar: utilisateur.Email };
      const ecole = (Rentree: string, UAI: string, Type: string, Nom: string, Commune: string, autres: Record<string, unknown>) => ajouterLigne(table("Constats"), { ...base, Rentree, UAI, Type, Nom, Commune, Circonscription: "CH 1", ...autres });
      ecole("2026-2027", "0289902B", "E.M.PU", "LES COQUELICOTS", "CHARTRES", { Milieu: "U", IPS: 92.4, EducationPrioritaire: "REP", DispoTPS: 1, TPS: 12, PS: 24, MS: 26, GS: 25, UEMA: 0, EffMat: 87, ClMat: 4, MoyMat: 21.75, MoyMatHorsTPS: 18.75, EffTotal: 87, ClTotal: 4, MoyEcole: 21.75, Alimente: "0289901A" });
      ecole("2026-2027", "0289901A", "E.E.PU", "DES TILLEULS", "CHARTRES", { Milieu: "U", IPS: 92.4, EducationPrioritaire: "REP", CP: 24, CE1: 22, CE2: 27, CM1: 25, CM2: 23, EffElem: 121, ClElem: 9, MoyElem: 13.44, EffULIS: 11, RgtULIS: 1, EffTotal: 132, ClTotal: 10, MoyEcole: 13.2 });
      ecole("2025-2026", "0289901A", "E.E.PU", "DES TILLEULS", "CHARTRES", { Milieu: "U", IPS: 91.8, EducationPrioritaire: "REP", CP: 22, CE1: 26, CE2: 25, CM1: 24, CM2: 27, EffElem: 124, ClElem: 9, MoyElem: 13.78, EffULIS: 10, RgtULIS: 1, EffTotal: 134, ClTotal: 10, MoyEcole: 13.4 });
      ecole("2026-2027", "0289906F", "E.E.PU", "JEAN DE LA FONTAINE", "LUCE", { Milieu: "U", IPS: 101.2, CP: 18, CE1: 21, CE2: 19, CM1: 23, CM2: 20, EffElem: 101, ClElem: 4, MoyElem: 25.25, EffTotal: 101, ClTotal: 4, MoyEcole: 25.25 });
      ecole("2026-2027", "0289907G", "E.P.PU", "DU BOURG", "COURVILLE-SUR-EURE", { Milieu: "R", RuralEloigne: "RE", TER: "A", IPS: 104.6, RPI: "RPD101", RPIDetail: "COURVILLE (P 907G) - VILLEBON (M 0XXX)", PS: 8, MS: 9, GS: 7, EffMat: 24, ClMat: 1, MoyMat: 24, MoyMatHorsTPS: 24, CP: 6, CE1: 8, CE2: 7, CM1: 9, CM2: 6, EffElem: 36, ClElem: 2, MoyElem: 18, EffTotal: 60, ClTotal: 3, MoyEcole: 20 });
    }
  }
  if (!avant(14)) {
    // 0.31.0 : la feuille de route (étapes à venir et soutiens), la page et le thème d'une idée.
    for (const c of ["PageConcernee", "Theme"]) ajouterColonne(table("Retours"), c, { type: "Text", isFormula: false });
    ajouterColonne(table("Retours"), "Etape", { type: "Int", isFormula: false });
    creerTableSimple("FeuilleDeRoute", [
      ["Titre", "Text"], ["Resume", "Text"], ["Periode", "Text"], ["Statut", "Choice"], ["Theme", "Text"], ["Icone", "Text"], ["Ordre", "Numeric"], ["Retour", "Int"], ["SuggereePar", "Text"], ["CreeLe", "DateTime:Europe/Paris"],
    ]);
    creerTableSimple("Soutiens", [["Etape", "Int"], ["Auteur", "Text", "user.Email"], ["CreeLe", "DateTime:Europe/Paris"]]);
    // 0.35.2 : les prévisions des directeurs et les photos de la carte scolaire.
    creerTableSimple("Previsions", [
      ["Rentree", "Text"], ["UAI", "Text"], ...["TPS", "PS", "MS", "GS", "CP", "CE1", "CE2", "CM1", "CM2", "ULIS", "UEMA", "Total", "Classes"].map((c) => [c, "Numeric"] as [string, string]),
      ["Source", "Text"], ["ImporteLe", "DateTime:Europe/Paris"], ["ImportePar", "Text"],
    ]);
    creerTableSimple("PhotosCarteScolaire", [["Nom", "Text"], ["Rentree", "Text"], ["Contenu", "Text"], ["CreeLe", "DateTime:Europe/Paris"], ["CreePar", "Text"]]);
    // 0.40.0 : les scénarios de mesures, partagés (un scénario fictif d'une collègue inventée).
    // 0.41.0 : les naissances importées à la main (vide : le banc lit l'Insee, simulé).
    // 0.41.1 : les affectations des fichiers Secto (vide au départ).
    creerTableSimple("AffectationsSecto", [["Rentree", "Text"], ["College", "Text"], ["UAICollege", "Text"], ["Eleves", "Numeric"], ["Fichier", "Text"], ["ImporteLe", "DateTime:Europe/Paris"], ["ImportePar", "Text"]]);
    // 0.80.0 : la sectorisation des rues du Département (vide au départ ; fichier fictif dans secto/).
    creerTableSimple("SectoRues", [["Rentree", "Text"], ["CodeCommune", "Text"], ["Commune", "Text"], ["CodePostal", "Text"], ["Voie", "Text"], ["NumDebut", "Text"], ["NumFin", "Text"], ["Parite", "Text"], ["Ecole", "Text"], ["College", "Text"], ["UAICollege", "Text"], ["Fichier", "Text"], ["ImporteLe", "DateTime:Europe/Paris"], ["ImportePar", "Text"]]);
    // 0.108.0 : les corrections d'écriture des voies (§SECTO-ELEVES).
    creerTableSimple("SectoCorrections", [["Commune", "Text"], ["Saisie", "Text"], ["Voie", "Text"], ["CreeLe", "DateTime:Europe/Paris"], ["CreePar", "Text"]]);
    // 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES) ; une campagne fictive sur « Enquête effectifs 1D ».
    // Elles se créent d'après le cadastre (schema.ts).
    for (const def of [TABLE_CAMPAGNES, TABLE_REPONSES_CAMPAGNES]) creerTableSimple(def.id, def.colonnes.map((c) => [c.id, c.type] as [string, string]));
    creerTableSimple("Naissances", [["Commune", "Text"], ["Annee", "Int"], ["Naissances", "Numeric"], ["ImporteLe", "DateTime:Europe/Paris"], ["ImportePar", "Text"]]);
    creerTableSimple("ScenariosCarteScolaire", [["Nom", "Text"], ["Rentree", "Text"], ["Mesures", "Text"], ["Reserve", "Numeric"], ["Commentaire", "Text"], ["ModifieLe", "DateTime:Europe/Paris"], ["ModifiePar", "Text"], ["CreePar", "Text"]]);
    // 0.89.0 : les mesures décidées (§MESURES-DECIDEES) ; au complet, des mesures fictives de la rentrée 2026
    // dont deux conditionnelles qui attendent le constat (déjà importé) : l'une se lève, l'autre s'annule.
    creerTableSimple("MesuresCarteScolaire", [
      ["Rentree", "Text"], ["UAI", "Text"], ["Libelle", "Text"], ["Nature", "Text"], ["Quantite", "Numeric"], ["Rang", "Int"], ["ClassesApres", "Int"], ["DechargeApres", "Numeric"],
      ["Observation", "Text"], ["Phase", "Text"], ["Conditionnelle", "Bool"], ["Condition", "Text"], ["Seuil", "Numeric"], ["DejaArretee", "Bool"], ["Statut", "Text"], ["StatutLe", "Date"],
      ["MesureLiee", "Int"], ["Commentaire", "Text"], ["ModifieLe", "DateTime:Europe/Paris"], ["ModifiePar", "Text"], ["CreePar", "Text"],
    ]);
    if (etat === "complet") {
      const mesure = (l: Record<string, unknown>) => ajouterLigne(table("MesuresCarteScolaire"), { Rentree: "2026-2027", Rang: 0, ClassesApres: 0, DechargeApres: 0, Observation: "", Conditionnelle: false, Condition: "", Seuil: 0, StatutLe: null, MesureLiee: 0, Commentaire: "", ModifieLe: maintenant - 86400 * 20, ModifiePar: utilisateur.Email, CreePar: utilisateur.Email, ...l });
      mesure({ UAI: "0289902B", Libelle: "CHARTRES - École maternelle Les Coquelicots", Nature: "poste-pre", Quantite: 1, Rang: 5, ClassesApres: 5, Phase: "ph2", Conditionnelle: true, Seuil: 85, Condition: "Si 85 élèves au constat", DejaArretee: false, Statut: "votee" });
      mesure({ UAI: "0289906F", Libelle: "LUCÉ - École élémentaire Jean de La Fontaine", Nature: "poste-ele", Quantite: 1, Rang: 5, ClassesApres: 5, Phase: "ph1", Conditionnelle: true, Seuil: 105, DejaArretee: true, Statut: "votee" });
      mesure({ UAI: "0289901A", Libelle: "CHARTRES - École élémentaire Des Tilleuls", Nature: "poste-ele", Quantite: -1, Rang: 10, ClassesApres: 9, Phase: "ph1", DejaArretee: false, Statut: "votee" });
      mesure({ UAI: "0289902B", Libelle: "CHARTRES - École maternelle Les Coquelicots", Nature: "decharge-direction", Quantite: 0.08, DechargeApres: 1 / 3, Phase: "ph2", DejaArretee: false, Statut: "votee", MesureLiee: 1, Observation: "suite ouverture 5e poste - décharge à 0,33" });
      mesure({ UAI: "0289907G", Libelle: "COURVILLE-SUR-EURE - École primaire Du Bourg", Nature: "decharge-ter", Quantite: 0.25, DechargeApres: 0.5, Phase: "rentree", DejaArretee: false, Statut: "proposee" });
    }
    if (etat === "complet") {
      // Les prévisions (fictives) de la rentrée 2026, déjà connue par le constat : de quoi comparer.
      const p = (UAI: string, Total: number, autres: Record<string, unknown> = {}) => ajouterLigne(table("Previsions"), { Rentree: "2026-2027", UAI, Total, Source: "Prévisions fictives (banc d'essai)", ImporteLe: maintenant - 86400 * 300, ...autres });
      p("0289901A", 126, { CP: 22, CE1: 22, CE2: 25, CM1: 24, CM2: 23, ULIS: 10, Classes: 10 });
      p("0289902B", 95, { TPS: 12, PS: 28, MS: 28, GS: 27, Classes: 4 });
      p("0289906F", 100);
      p("0289907G", 61);
      // Et celles de 2027, pour deux écoles (l'une s'écarte notablement de la projection).
      const q = (UAI: string, Total: number, autres: Record<string, unknown> = {}) => ajouterLigne(table("Previsions"), { Rentree: "2027-2028", UAI, Total, Source: "Prévisions fictives (banc d'essai)", ImporteLe: maintenant - 86400 * 5, ...autres });
      q("0289901A", 141, { CP: 27, CE1: 25, CE2: 24, CM1: 28, CM2: 26, ULIS: 11, Classes: 10 });
      q("0289902B", 79, { TPS: 8, PS: 22, MS: 24, GS: 25, Classes: 4 });
      ajouterLigne(table("ScenariosCarteScolaire"), { Nom: "Hypothèse de Sophie", Rentree: "2027-2028", Mesures: JSON.stringify({ "0289902B": 1, "0289906F": 1 }), Reserve: -1, Commentaire: "Fictif : deux ouvertures, une classe gardée en réserve.", ModifieLe: maintenant - 86400 * 2, ModifiePar: "sophie.martin@ac-orleans-tours.fr", CreePar: "sophie.martin@ac-orleans-tours.fr" });
    }
  }
  const d = table("Dossiers");
  const t = table("Taches");
  const d1 = ajouterLigne(d, { Titre: "Carte scolaire 2027", Description: "Préparation des mesures de carte scolaire du second degré.", Type: "Annuel", BureauPilote: "2D", Responsable: moi, Echeance: jour(45), Avancement: "En cours", CreeLe: maintenant - 86400 * 20 });
  const d2 = ajouterLigne(d, { Titre: "Sectorisation Châteaudun", Description: "Scénarios de sectorisation demandés par le chef de division.", Type: "Ponctuel", BureauPilote: "Division", Responsable: moi, Contributeurs: ["L", 2], Echeance: jour(-2), Avancement: "En cours", CreeLe: maintenant - 86400 * 40 });
  const d3 = ajouterLigne(d, { Titre: "Enquête effectifs 1D", Type: "Ponctuel", BureauPilote: "1D", Responsable: 2, Contributeurs: ["L", moi], Echeance: jour(5), Avancement: "À faire", CreeLe: maintenant - 86400 * 3 });
  if (etat === "complet") {
    d.lignes.get(d1)!.Meteo = "Ensoleillé";
    d.lignes.get(d2)!.Meteo = "Orageux";
  }
  ajouterLigne(d, { Titre: "Suivi des DHG", Type: "Permanent", BureauPilote: "2D", Responsable: moi, Avancement: "Terminé", CreeLe: maintenant - 86400 * 90 });
  ajouterLigne(t, { Dossier: d1, Titre: "Collecter les prévisions des collèges", Responsable: moi, Echeance: jour(3), Avancement: "Terminé", Ordre: 1 });
  ajouterLigne(t, { Dossier: d1, Titre: "Préparer la note au DASEN", Responsable: moi, Echeance: jour(6), Avancement: "En cours", Ordre: 2 });
  ajouterLigne(t, { Dossier: d1, Titre: "Présenter en CTSD", Responsable: moi, Echeance: jour(40), Avancement: "À faire", Ordre: 3 });
  ajouterLigne(t, { Dossier: d2, Titre: "Scénario fermeture Tomas Divi", Responsable: moi, Echeance: jour(-2), Avancement: "En cours", Ordre: 1 });
  ajouterLigne(t, { Dossier: d3, Titre: "Relancer les écoles", Responsable: moi, Echeance: jour(1), Avancement: "À faire", Ordre: 1 });
  if (etat === "complet" && tables.has("Campagnes")) {
    // 0.91.0 (§CAMPAGNES) : 5 écoles fictives, 2 réponses, 1 relance, 2 en attente.
    const c = ajouterLigne(table("Campagnes"), { Dossier: d3, Titre: "Prévisions d'effectifs 2027", Demande: "le tableau des effectifs prévus par niveau", Echeance: jour(3), Close: false, CreePar: utilisateur.Email, CreeLe: maintenant - 86400 * 8 });
    const r = (Cle: string, Nom: string, x: Record<string, unknown> = {}) => ajouterLigne(table("ReponsesCampagnes"), { Campagne: c, Cle, Nom, Relances: 0, ...x });
    r("uai:0289901A", "École élémentaire des Tilleuls", { RecueLe: maintenant - 86400 * 3, Source: "à la main" });
    r("uai:0289902B", "École maternelle Les Coquelicots", { RecueLe: maintenant - 86400, Source: "courriel" });
    r("uai:0289903C", "École primaire privée Sainte-Agathe", { Relances: 1, RelanceeLe: maintenant - 86400 * 2 });
    r("uai:0289906F", "École élémentaire Jean de La Fontaine");
    r("uai:0289907G", "École primaire du Bourg");
  }
  // §BANC-MAIL : un dossier que la balise [EILE] d'un courriel désigne.
  if (params.has("mail")) ajouterLigne(t, { Dossier: ajouterLigne(d, { Titre: "EILE : organisation 2027", Type: "Annuel", BureauPilote: "1D", Responsable: moi, Echeance: jour(12), Avancement: "En cours", CreeLe: maintenant - 86400 * 12 }), Titre: "Relire la liste des écoles", Responsable: moi, Echeance: jour(2), Avancement: "À faire", Ordre: 1 });
  const d5 = ajouterLigne(d, { Titre: "Effectifs maternelle", Type: "Ponctuel", BureauPilote: "1D", Responsable: 2, Echeance: jour(-5), Avancement: "En cours", CreeLe: maintenant - 86400 * 30 });
  ajouterLigne(t, { Dossier: d5, Titre: "Consolider les remontées", Responsable: 2, Echeance: jour(-5), Avancement: "En cours", Ordre: 1 });
  ajouterLigne(d, { Titre: "Ouvertures de classes 2D", Type: "Annuel", BureauPilote: "2D", Responsable: 2, Echeance: jour(20), Avancement: "En cours", CreeLe: maintenant - 86400 * 10 });
  const d7 = ajouterLigne(d, { Titre: "Dotations horaires", Type: "Annuel", BureauPilote: "2D", Responsable: paul, Echeance: jour(4), Avancement: "En cours", CreeLe: maintenant - 86400 * 15 });
  ajouterLigne(t, { Dossier: d7, Titre: "Tableau de répartition", Responsable: paul, Echeance: jour(4), Avancement: "À faire", Ordre: 1 });
  if (["complet", "lot3", "lot4", "lot5", "lot8", "lot9", "lot10", "lot11", "lot12", "lot13", "lot14", "lot15", "lot16"].includes(etat)) {
    const e = table("Etiquettes");
    const off = ajouterLigne(e, { Nom: "Carte scolaire", NomNormalise: "carte scolaire", Type: "Officielle", Portee: "2D", Couleur: "purple-glycine", Auteur: "julie.bernard@ac-orleans-tours.fr" });
    const eq = ajouterLigne(e, { Nom: "Relance mairie", NomNormalise: "relance mairie", Type: "Équipe", Couleur: "orange-terre-battue", Auteur: "helene.morin@ac-orleans-tours.fr" });
    const persoF = ajouterLigne(e, { Nom: "Secret de Hélène", NomNormalise: "secret de helene", Type: "Personnelle", Couleur: "pink-macaron", Auteur: "helene.morin@ac-orleans-tours.fr" });
    ajouterLigne(e, { Nom: "À relire", NomNormalise: "a relire", Type: "Personnelle", Couleur: "green-bourgeon", Auteur: utilisateur.Email });
    table("Dossiers").lignes.get(d1)!.Etiquettes = ["L", off, eq, persoF];
    ajouterLigne(table("Jalons"), { Dossier: d1, Titre: "CTSD", Date: jour(3), Note: "Salle du conseil, 14 h" });
    ajouterLigne(table("Jalons"), { Dossier: d1, Titre: "Remontée des prévisions", Date: jour(-10), Note: "" });
    ajouterLigne(table("Messages"), { Fil: `Dossiers:${d1}`, Dossier: d1, Auteur: "julie.bernard@ac-orleans-tours.fr", Texte: "Bonjour Clément, peux-tu intégrer les chiffres du collège Anatole France ? Le fichier est ici : https://docs.numerique.gouv.fr/docs/exemple/", Quand: maintenant - 3600 });
    // Hélène peut voir et répondre : on l'ajoute en appui du dossier.
    table("Dossiers").lignes.get(d1)!.Contributeurs = ["L", 2];
    ajouterLigne(t, { Dossier: d1, Titre: "Relecture par la cheffe", Responsable: moi, Echeance: jour(9), Avancement: "À faire", Ordre: 4 });
    ajouterLigne(table("Jalons"), { Dossier: d2, Titre: "Réunion avec la mairie", Date: jour(12), Note: "" });
  }
  if (etat === "complet") {
    const s = table("Situations");
    const f = "helene.morin@ac-orleans-tours.fr";
    // Hélène demande à Clément de relire (il la verra dans « À faire pour moi »).
    ajouterLigne(s, { Dossier: d3, Type: "Demande à un collègue", Debut: maintenant - 86400 * 2, AupresAgent: moi, Demande: "Relire le tableau des effectifs avant l'envoi", CreePar: f });
    // Tâche de Clément en attente de la mairie.
    ajouterLigne(s, { Dossier: d2, Tache: 4, Type: "En attente de réponse", Debut: maintenant - 86400 * 6, AupresExterne: "Mairie de Châteaudun", CreePar: utilisateur.Email });
    // Historique et situations passées, pour les indicateurs (lot 6).
    ajouterLigne(s, { Dossier: d1, Tache: 1, Type: "En attente de réponse", Debut: maintenant - 86400 * 30, Fin: maintenant - 86400 * 18, AupresExterne: "Rectorat", CreePar: utilisateur.Email });
    ajouterLigne(s, { Dossier: d2, Type: "En attente de signature", Debut: maintenant - 86400 * 12, Fin: maintenant - 86400 * 9, AupresAgent: 3, CreePar: utilisateur.Email });
    ajouterLigne(s, { Dossier: d1, Tache: 2, Type: "À envoyer", Debut: maintenant - 86400 * 5, Fin: maintenant - 86400 * 4, CreePar: utilisateur.Email });
    const h = table("Historique");
    ajouterLigne(h, { TableCible: "Taches", Ligne: 1, Champ: "Avancement", Avant: "En cours", Apres: "Terminé", Quand: maintenant - 86400 * 2, Dossier: d1, Par: utilisateur.Email });
    ajouterLigne(h, { TableCible: "Dossiers", Ligne: 4, Champ: "Avancement", Avant: "En cours", Apres: "Terminé", Quand: maintenant - 86400 * 20, Dossier: 4, Par: utilisateur.Email });
    table("Dossiers").lignes.get(4)!.Etiquettes = ["L", 1];
    table("Dossiers").lignes.get(4)!.Echeance = jour(-18);
    // Lot 7 : un dossier bouclé hier avec de l'avance, une tâche terminée aujourd'hui, un merci possible.
    const d8 = ajouterLigne(d, { Titre: "Enquête de rentrée", Type: "Ponctuel", BureauPilote: "2D", Responsable: moi, Echeance: jour(4), Avancement: "Terminé", CreeLe: maintenant - 86400 * 25 });
    ajouterLigne(h, { TableCible: "Dossiers", Ligne: d8, Champ: "Avancement", Avant: "En cours", Apres: "Terminé", Quand: maintenant - 86400, Dossier: d8, Par: utilisateur.Email });
    ajouterLigne(h, { TableCible: "Taches", Ligne: 2, Champ: "Avancement", Avant: "À faire", Apres: "Terminé", Quand: maintenant - 60, Dossier: d1, Par: utilisateur.Email });
    ajouterLigne(h, { TableCible: "Dossiers", Ligne: d3, Champ: "Titre", Avant: "Enquête", Apres: "Enquête effectifs 1D", Quand: maintenant - 3600 * 5, Dossier: d3, Par: "helene.morin@ac-orleans-tours.fr" });
    ajouterLigne(table("Notifications"), { Destinataire: moi, Type: "demandeTraitee", Titre: "Demande traitée", Texte: "Hélène Morin a traité votre demande sur « Préparer la note au DASEN ».", Lien: `#/dossiers/${d1}`, Dossier: d1, Nombre: 1, Lue: false, CreeLe: maintenant - 1800, Auteur: "helene.morin@ac-orleans-tours.fr" });
    const reglages: Record<string, unknown> = {};
    if (params.get("absence") === "oui") reglages.derniereVisite = "2026-11-20";
    if (params.get("ton")) reglages.ton = Number(params.get("ton"));
    if (params.get("vous") === "oui") reglages.tutoiement = false;
    if (params.get("theme")) reglages.theme = params.get("theme");
    // 0.25.0 : ?xp=59 pour partir d'une expérience donnée (un clic de plus passe au niveau 2).
    if (params.get("xp")) reglages.experience = { xp: Number(params.get("xp")), jour: "", compteurs: {} };
    // 0.31.0 : ?vue=0.30.1 pour la dernière version vue dans la feuille de route (les suivantes sont « nouvelles »).
    if (params.get("vue")) reglages.versionVue = params.get("vue");
    table("Agents").lignes.get(moi)!.Parametres = JSON.stringify(reglages);
    // Lot 11 : tableaux de congés, une indisponibilité, une fermeture, des événements (fictifs).
    const date = (a: number, mo: number, j: number) => Date.UTC(a, mo - 1, j) / 1000;
    const per = table("Periodes");
    ajouterLigne(per, { Titre: "Congés de la Toussaint 2026", Debut: date(2026, 10, 19), Fin: date(2026, 10, 30), Seuil: 0, Statut: "Validée", ValideePar: "Marc Durand", ValideeLe: date(2026, 10, 9) + 36000, CreePar: "marc.durand@ac-orleans-tours.fr" });
    ajouterLigne(per, { Titre: "Congés de Noël 2026", Debut: date(2026, 12, 21), Fin: date(2027, 1, 1), Seuil: 0, Statut: "Ouverte", CreePar: "marc.durand@ac-orleans-tours.fr", CreeLe: maintenant - 86400 * 10 });
    const cg = table("Conges");
    const poser = (agent: number, jours: number[], moments = ["Matin", "Après-midi"]) => jours.forEach((j) => moments.forEach((mo) => ajouterLigne(cg, { Agent: agent, Jour: j, Moment: mo })));
    poser(moi, [date(2026, 12, 21), date(2026, 12, 22), date(2026, 12, 23)]);
    poser(moi, [date(2026, 12, 24)], ["Matin"]);
    poser(2, [date(2026, 12, 24), date(2026, 12, 28), date(2026, 12, 29), date(2026, 12, 30), date(2026, 12, 31)]);
    poser(3, [date(2026, 12, 28), date(2026, 12, 29), date(2026, 12, 30), date(2026, 12, 31)]);
    poser(4, [date(2026, 12, 29), date(2026, 12, 30), date(2026, 12, 31)]);
    poser(1, [date(2026, 12, 31)]);
    poser(2, [date(2026, 10, 26), date(2026, 10, 27), date(2026, 10, 28)]);
    poser(moi, [date(2026, 10, 29), date(2026, 10, 30)]);
    ajouterLigne(table("Indisponibilites"), { Agent: paul, Debut: jour(-20), Fin: null });
    ajouterLigne(table("Fermetures"), { Jour: date(2027, 5, 7), Libelle: "Pont de l'Ascension" });
    // Lot 13 : fermeture du service sur plusieurs jours (« fermeture=oui »).
    if (params.get("fermeture") === "oui") ajouterLigne(table("Fermetures"), { Jour: date(2026, 12, 28), JourFin: date(2026, 12, 31), Libelle: "Fermeture de fin d'année" });
    const ev = table("Evenements");
    ajouterLigne(ev, { Titre: "Réunion de division", Jour: jour(1), HeureDebut: "09:30", HeureFin: "11:00", Lieu: "Salle 204", Bureau: "Division", Description: "Ordre du jour : carte scolaire, congés de Noël, questions diverses.", CreePar: "marc.durand@ac-orleans-tours.fr" });
    ajouterLigne(ev, { Titre: "Point carte scolaire", Jour: jour(0), HeureDebut: "14:00", HeureFin: "15:00", Lieu: "", Bureau: "2D", Participants: ["L", moi, 4], Dossier: d1, CreePar: utilisateur.Email, ...(etat === "complet" ? { LienVisio: "https://visio.numerique.gouv.fr/abc-defg-hij" } : {}) });
    ajouterLigne(ev, { Titre: "CTSD", Jour: jour(6), HeureDebut: "14:00", HeureFin: "17:00", Lieu: "Salle du conseil", Bureau: "Division", Participants: ["L", moi, 3], CreePar: "marc.durand@ac-orleans-tours.fr" });
    ajouterLigne(ev, { Titre: "Formation Grist", Jour: jour(8), JourFin: jour(9), Lieu: "Visio", Bureau: "Division", CreePar: utilisateur.Email });
    // Lot 9 : retours, erreurs, statistiques d'usage, un dossier d'une année passée à archiver.
    const r = table("Retours");
    ajouterLigne(r, { Type: "Souci", Texte: "La frise ne défile pas sur ma tablette.", Page: "#/mes-dossiers", Contexte: "Page : #/mes-dossiers\nVersion : 0.9.0\nÉcran : 1024 × 768", Auteur: "helene.morin@ac-orleans-tours.fr", CreeLe: maintenant - 7200, Statut: "Nouveau" });
    const idee = ajouterLigne(r, { Type: "Idée", Texte: "Pourrait-on avoir un modèle pour la carte scolaire ?", Page: "#/", Contexte: "", Auteur: "julie.bernard@ac-orleans-tours.fr", CreeLe: maintenant - 86400 * 3, Statut: "En cours", Reponse: "Oui, c'est prévu avec les modèles annuels." });
    if (etat === "complet") {
      // 0.31.0 : des étapes à venir (fictives), dont une née d'une idée, et leurs soutiens.
      ajouterLigne(r, { Type: "Idée", Texte: "Pouvoir imprimer le calendrier de la division pour l'afficher dans le bureau.", Page: "#/calendrier", Contexte: "", Auteur: "sophie.martin@ac-orleans-tours.fr", CreeLe: maintenant - 5400, Statut: "Nouveau", PageConcernee: "Calendrier", Theme: "Calendrier et congés" });
      const fr = table("FeuilleDeRoute");
      const eile = ajouterLigne(fr, { Titre: "Section EILE", Resume: "Reprendre dans l'outil le suivi EILE : affectations et effectifs, créneaux, pièces et relances, emplois du temps, arrêtés et courriers.", Periode: "Début 2027", Statut: "En cours", Theme: "Écrits et courriers", Icone: "fr-icon-global-line", Ordre: 1, CreeLe: maintenant - 86400 });
      const modele = ajouterLigne(fr, { Titre: "Un modèle pour la carte scolaire", Resume: "Un modèle de dossier annuel tout prêt pour la carte scolaire, avec ses tâches et ses jalons habituels.", Periode: "Printemps 2027", Statut: "À venir", Theme: "Dossiers et tâches", Ordre: 2, Retour: idee, SuggereePar: "julie.bernard@ac-orleans-tours.fr", CreeLe: maintenant - 86400 });
      ajouterLigne(fr, { Titre: "Secteurs rue par rue sur la carte", Resume: "Les secteurs de collège des villes partagées, rue par rue, d'après les bases de sectorisation et la Base Adresse Nationale.", Periode: "Courant 2027", Statut: "Plus tard", Theme: "Annuaire et carte", Icone: "fr-icon-map-pin-2-line", Ordre: 3, CreeLe: maintenant - 86400 });
      r.lignes.get(idee)!.Etape = modele;
      const so = table("Soutiens");
      for (const a of ["helene.morin", "sophie.martin", "marc.durand"]) ajouterLigne(so, { Etape: eile, Auteur: `${a}@ac-orleans-tours.fr`, CreeLe: maintenant - 3600 });
      ajouterLigne(so, { Etape: modele, Auteur: "helene.morin@ac-orleans-tours.fr", CreeLe: maintenant - 3600 });
    }
    const e = table("Erreurs");
    ajouterLigne(e, { Cle: "e1", Message: "NetworkError when attempting to fetch resource.", Pile: "", Page: "#/dossiers/…", Version: "0.9.0 (abc1234)", Navigateur: "Mozilla/5.0 (iPhone)", Premiere: maintenant - 86400 * 2, Derniere: maintenant - 3600, Nombre: 3 });
    const u = table("Usage");
    const operations = ["Page accueil", "Page dossier", "Modifier Dossiers.Avancement", "Créer Taches", "Lecture des données", "Temps dossier"];
    for (let j = 1; j <= 20; j++) {
      const date = new Date(Date.now() - j * 86400000);
      if (date.getDay() === 0 || date.getDay() === 6) continue;
      const jourT = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      operations.forEach((op, k) => {
        const heures = new Array(24).fill(0);
        [9, 10, 11, 14, 15, 16].forEach((h, i) => (heures[h] = ((j + k + i) % 5) + (h === 10 || h === 14 ? 4 : 1)));
        const n = heures.reduce((a: number, b: number) => a + b, 0);
        ajouterLigne(u, { Jour: jourT, Session: j === 1 ? "abc123" : "", Operation: op, Nombre: n, DureeTotale: n * (op.startsWith("Temps") ? 90000 : op.startsWith("Lecture") ? 420 : 180), DureeMax: 900, Heures: JSON.stringify(heures) });
      });
    }
    const dAncien = ajouterLigne(d, { Titre: "Carte scolaire 2026", Description: "Mesures de carte scolaire de la rentrée 2026.", Type: "Annuel", BureauPilote: "2D", Responsable: moi, Echeance: Date.UTC(2026, 2, 15) / 1000, Avancement: "Terminé", CreeLe: Date.UTC(2025, 9, 6) / 1000 });
    const tAncienne = ajouterLigne(t, { Dossier: dAncien, Titre: "Note de synthèse", Responsable: moi, Avancement: "Terminé", Ordre: 1 });
    ajouterLigne(h, { TableCible: "Dossiers", Ligne: dAncien, Champ: "Avancement", Avant: "En cours", Apres: "Terminé", Quand: Date.UTC(2026, 2, 10) / 1000, Dossier: dAncien, Par: utilisateur.Email });
    ajouterLigne(table("Messages"), { Fil: `Taches:${tAncienne}`, Dossier: dAncien, Auteur: "julie.bernard@ac-orleans-tours.fr", Texte: "Note validée, merci !", Quand: Date.UTC(2026, 2, 9) / 1000 });
    // Lot 12 : la carte scolaire 2027 succède à celle de 2026 ; un modèle ; des documents (fictifs).
    table("Dossiers").lignes.get(d1)!.Precedent = dAncien;
    const mod = ajouterLigne(table("Modeles"), { Titre: "Carte scolaire", Description: "Préparation des mesures de carte scolaire du second degré.", Type: "Annuel", BureauPilote: "2D", Echeance: Date.UTC(2026, 2, 15) / 1000, DossierSource: dAncien, CreePar: "julie.bernard@ac-orleans-tours.fr", CreeLe: Date.UTC(2026, 2, 20) / 1000 });
    [["Collecter les prévisions des collèges", Date.UTC(2025, 11, 5)], ["Préparer la note au DASEN", Date.UTC(2026, 0, 9)], ["Présenter en CTSD", Date.UTC(2026, 1, 3)]].forEach(([titre, date], i) =>
      ajouterLigne(table("ModelesTaches"), { Modele: mod, Titre: titre, Ordre: i + 1, Echeance: Number(date) / 1000 }),
    );
    ajouterLigne(table("ModelesJalons"), { Modele: mod, Titre: "CTSD", Date: Date.UTC(2026, 1, 3) / 1000, Note: "" });
    table("Dossiers").lignes.get(dAncien)!.Modele = mod;
    table("Dossiers").lignes.get(d1)!.Modele = mod;
    const li = table("Liens");
    ajouterLigne(li, { Dossier: d1, Titre: "Note au DASEN (brouillon partagé)", Adresse: "https://docs.numerique.gouv.fr/docs/exemple-note-dasen/", CreePar: "julie.bernard@ac-orleans-tours.fr", CreeLe: maintenant - 86400 * 4 });
    ajouterLigne(li, { Dossier: d1, Titre: "Salon Tchap carte scolaire", Adresse: "https://tchap.gouv.fr/#/room/!exemple:agent.education.tchap.gouv.fr", CreePar: utilisateur.Email, CreeLe: maintenant - 86400 * 2 });
    ajouterLigne(table("PiecesJointes"), { Dossier: d1, Fichier: ["L", 1], Nom: "Note au DASEN 2026.pdf", Taille: 48213, TypeMime: "application/pdf", AjoutePar: "julie.bernard@ac-orleans-tours.fr", AjouteLe: maintenant - 86400 * 3 });
    ajouterLigne(table("Notifications"), { Destinataire: moi, Type: "affectation", Titre: "Nouveau dossier pour vous", Texte: "Julie Bernard vous a confié le dossier « Carte scolaire 2027 ».", Lien: `#/dossiers/${d1}`, Dossier: d1, Nombre: 1, Lue: false, CreeLe: maintenant - 7200, Auteur: "julie.bernard@ac-orleans-tours.fr" });
  }
}

// ---------- Liaison avec le ou les widgets ----------
const liaisons: Rpc[] = [];

/** §BANC-BRANCHER — Relie un widget (une iframe) au faux document, au nom d'une personne. */
function brancher(iframe: HTMLIFrameElement, personne: Utilisateur) {
  // Visite guidée automatique : seulement si on la demande (« visite=oui »), pour ne pas gêner les essais.
  const sansVisite = () => {
    if (params.get("visite") === "oui") return;
    try {
      iframe.contentWindow!.name = "banc-sans-visite";
    } catch {
      /* cadre d'une autre origine */
    }
  };
  sansVisite();
  iframe.addEventListener("load", sansVisite);
  const rpc = new Rpc({ logger: {} });
  liaisons.push(rpc);
  rpc.setSendMessage((m) => iframe.contentWindow?.postMessage(m, "*"));
  window.addEventListener("message", (e) => {
    if (e.source === iframe.contentWindow) rpc.receiveMessage(e.data);
  });
  rpc.registerForwarder("grist", {
    forwardCall: async (c) => {
      if (c.iface !== "GristDocAPI") throw new Error(`Interface non simulée : ${c.iface}.${c.meth}`);
      const f = docApi[c.meth];
      if (!f) throw new Error(`Méthode non simulée : ${c.meth}`);
      courant = personne;
      try {
        return f(...c.args);
      } finally {
        courant = utilisateur;
      }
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
}

brancher(document.getElementById("widget") as HTMLIFrameElement, utilisateur);
if (params.get("deux") === "oui") {
  const second = document.createElement("iframe");
  second.id = "widget2";
  second.src = "../";
  document.getElementById("cadres")!.appendChild(second);
  brancher(second, helene);
}

/**
 * §BANC-CLASSEURS — Un classeur fictif, tel que l'outil les range : des effectifs par école, avec formules,
 * formats, liste déroulante, mise en forme conditionnelle et une deuxième feuille de seuils.
 */
function classeurs() {
  const cl = classeurVide();
  const f = cl.feuilles[0];
  f.nom = "Effectifs";
  const seuils = nouvelleFeuille("Seuils", "f2");
  cl.feuilles.push(seuils);
  const titre = style({ gras: true, fond: "000091", coul: "FFFFFF", h: "center", v: "center", renvoi: true });
  const poser = (g: typeof f, l: number, c: number, v: unknown, s?: Style) => {
    const x = typeof v === "string" && v.startsWith("=") ? { f: depuisFrancais(v.slice(1)), v: null } : { v: v as string | number };
    g.cel.set(cle(l, c), s ? { ...x, s: style(s) } : x);
  };
  ["N° UAI", "Commune", "École", "Genre", "Élèves", "Classes", "Élèves par classe", "Avis", "Constat du"].forEach((x, c) => poser(f, 0, c, x, titre));
  const ecoles: [string, string, string, string, number, number][] = [
    ["0280101A", "Beauval-sur-Eure", "École Jean-Zay", "Primaire", 142, 6], ["0280102B", "Beauval-sur-Eure", "École des Tilleuls", "Maternelle", 87, 3],
    ["0280103C", "Champrond", "École du Bourg", "Primaire", 61, 3], ["0280104D", "La Ferté-aux-Bois", "École Olympe-de-Gouges", "Élémentaire", 203, 8],
    ["0280105E", "La Ferté-aux-Bois", "École Pauline-Kergomard", "Maternelle", 118, 5], ["0280106F", "Mézières-le-Vieux", "École Jules-Ferry", "Primaire", 48, 2],
    ["0280107G", "Nogent-la-Plaine", "École Simone-Veil", "Élémentaire", 176, 7], ["0280108H", "Nogent-la-Plaine", "École du Moulin", "Maternelle", 94, 4],
    ["0280109J", "Saint-Aubin", "École Louis-Pergaud", "Primaire", 77, 4], ["0280110K", "Villebon-le-Petit", "École des Marronniers", "Primaire", 25, 1],
  ];
  ecoles.forEach((e, i) => {
    const l = i + 1;
    e.forEach((x, c) => poser(f, l, c, x));
    poser(f, l, 6, `=E${l + 1}/F${l + 1}`, { fmt: "0.0" });
    poser(f, l, 7, `=SI(G${l + 1}>RECHERCHEX(D${l + 1};Seuils!A$2:A$4;Seuils!B$2:B$4);"À ouvrir";"Stable")`);
    poser(f, l, 8, 46278 + (i % 3), { fmt: "dd/mm/yyyy" });
  });
  poser(f, 11, 3, "Total", { gras: true });
  poser(f, 11, 4, "=SOMME(E2:E11)", { gras: true, bh: { g: "thin" } });
  poser(f, 11, 5, "=SOMME(F2:F11)", { gras: true, bh: { g: "thin" } });
  poser(f, 11, 6, "=E12/F12", { gras: true, fmt: "0.0", bh: { g: "thin" } });
  [11, 20, 26, 13, 9, 9, 11, 11, 13].forEach((t, c) => f.cols.set(c, { t }));
  f.ligs.set(0, { t: 30 });
  f.figer = { l: 1, c: 0 };
  f.valid = [{ plages: [{ l1: 1, c1: 3, l2: 10, c2: 3 }], type: "list", f1: "Seuils!$A$2:$A$4", videPermis: true, erreur: { genre: "stop" } }];
  f.mfc = [{ plages: [{ l1: 1, c1: 7, l2: 10, c2: 7 }], regles: [{ type: "containsText", op: "containsText", formules: [], autres: { text: "ouvrir" }, priorite: 1, s: { fond: "FEE7FC", coul: "6E445A", gras: true } }] }];
  ["Genre d'école", "Seuil d'ouverture"].forEach((x, c) => poser(seuils, 0, c, x, titre));
  ([["Maternelle", 28], ["Élémentaire", 25], ["Primaire", 24]] as const).forEach(([g, n], i) => { poser(seuils, i + 1, 0, g); poser(seuils, i + 1, 1, n); });
  [18, 18].forEach((t, c) => seuils.cols.set(c, { t }));
  const julie = "julie.bernard@ac-orleans-tours.fr";
  const quand = maintenant - 86400;
  const id = ajouterLigne(table("Classeurs"), { Titre: "Effectifs de rentrée (exemple)", Nature: "Classeur", Feuilles: "Effectifs\nSeuils", Cases: 100, Marque: 0, Photo: 1, CreePar: julie, CreeLe: quand, ModifieePar: julie, ModifieeLe: quand, Archivee: false });
  ajouterLigne(table("PhotosClasseurs"), { Classeur: id, Marque: 0, Morceau: 1, Total: 1, Contenu: emballer({ cl: serialiser(cl), marque: 0, faites: [] }), Auteur: julie, Moment: quand });
}

/**
 * §BANC-PROCEDURES — Trois procédures fictives. La première a un vrai journal (trois personnes, trois
 * séances), une validation, puis une modification : de quoi éprouver l'historique, la version
 * validée et la mention « modifiée depuis sa validation ».
 */
function procedures() {
  const schema = schemaProcedure();
  const ep = table("EtapesProcedures");
  const pr = table("Procedures");
  const jourS = (j: number, h = 10, mn = 0) => Math.floor(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + j, h, mn).getTime() / 1000);
  const depart = JSON.stringify(PLAN_PROCEDURE);

  /** Le bloc qui suit un titre donné (position de début). */
  const apresTitre = (doc: NoeudPM, titre: string) => {
    let pos = 0;
    for (let i = 0; i < doc.childCount; i++) {
      const n = doc.child(i);
      if (n.type.name === "heading" && n.textContent === titre) return { pos: pos + n.nodeSize, bloc: doc.child(i + 1) };
      pos += n.nodeSize;
    }
    throw new Error(`Titre introuvable : ${titre}`);
  };
  const para = (t: string) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
  const liste = (type: "bulletList" | "orderedList", items: string[]) => NoeudPM.fromJSON(schema, { type, content: items.map((t) => ({ type: "listItem", content: [para(t)] })) });

  let etat = EditorState.create({ doc: NoeudPM.fromJSON(schema, PLAN_PROCEDURE) });
  let version = 0;
  const procId = ajouterLigne(pr, { Titre: "Instruire une demande de dérogation", Resume: "De la demande de la famille à la notification de la décision.", Bureau: "2D", Contenu: depart, Initial: depart, Version: 0, Marque: 0, Validations: "[]", CreePar: "julie.bernard@ac-orleans-tours.fr", CreeLe: jourS(-12, 9, 30), Archivee: false });
  const ecrire = (auteur: string, moment: number, f: (s: EditorState) => Transaction) => {
    const tr = f(etat);
    ajouterLigne(ep, { Procedure: procId, Base: version, Etapes: JSON.stringify(tr.steps.map((x) => x.toJSON())), Client: `banc-${auteur}`, Auteur: auteur, Moment: moment });
    version += tr.steps.length;
    etat = etat.apply(tr);
  };
  const remplir = (titre: string, texte: string) => (s: EditorState) => {
    const { pos } = apresTitre(s.doc, titre);
    return s.tr.insertText(texte, pos + 1);
  };
  const remplacerListe = (titre: string, type: "bulletList" | "orderedList", items: string[]) => (s: EditorState) => {
    const { pos, bloc } = apresTitre(s.doc, titre);
    return s.tr.replaceWith(pos, pos + bloc.nodeSize, liste(type, items));
  };
  const julie = "julie.bernard@ac-orleans-tours.fr", helene = "helene.morin@ac-orleans-tours.fr", paul = "paul.petit@ac-orleans-tours.fr";
  ecrire(julie, jourS(-12, 9, 41), remplir("À quoi sert cette procédure", "Répondre aux familles qui demandent un collège hors de leur secteur, selon les critères nationaux et dans la limite des places."));
  ecrire(julie, jourS(-12, 9, 48), remplir("Quand", "De mars à juin, après la saisie des vœux de 6e ; les demandes tardives sont étudiées en septembre."));
  ecrire(helene, jourS(-10, 14, 5), remplacerListe("Qui fait quoi", "bulletList", [
    "Le bureau 2D vérifie les dossiers et prépare les tableaux.",
    "La commission départementale examine les demandes et propose.",
    "L'IA-DASEN décide ; le bureau notifie la décision aux familles.",
  ]));
  ecrire(helene, jourS(-10, 14, 22), remplacerListe("Étapes", "orderedList", [
    "Vérifier que le dossier est complet (formulaire signé, justificatifs).",
    "Classer les demandes par critère, dans l'ordre national des priorités.",
    "Préparer la commission : tableau par collège, places disponibles.",
    "Après la commission, préparer les notifications pour la signature.",
  ]));
  const validee = version;
  ecrire(paul, jourS(-2, 11, 15), remplir("Textes de référence et documents utiles", "Code de l'éducation, article D. 211-11 ; note de service annuelle sur l'affectation en 6e ; modèle de notification dans les courriers."));
  ecrire(paul, jourS(-2, 11, 18), remplir("Contacts", "Julie Bernard, cheffe du bureau 2D (poste 4520)."));
  const derniere = ep.prochainId - 1;
  const contenu = etat.doc.toJSON();
  const l = pr.lignes.get(procId)!;
  Object.assign(l, {
    Contenu: JSON.stringify(contenu), Texte: texteDuDocument(contenu), Version: version, Marque: derniere,
    Validations: JSON.stringify([{ le: jourS(-9, 16, 40), par: "marc.durand@ac-orleans-tours.fr", version: validee }]),
    ModifieeLe: jourS(-2, 11, 18), ModifieePar: paul,
  });

  const simple = (titre: string, resume: string, bureau: string, par: string, jour: number, textes: Record<string, string>, validee: boolean) => {
    const d = { ...PLAN_PROCEDURE, content: PLAN_PROCEDURE.content!.map((n, i, tout) => {
      const precedent = tout[i - 1];
      const t = precedent?.type === "heading" ? textes[precedent.content?.[0]?.text ?? ""] : undefined;
      return t && n.type === "paragraph" ? para(t) : n;
    }) };
    const json = JSON.stringify(d);
    ajouterLigne(pr, {
      Titre: titre, Resume: resume, Bureau: bureau, Contenu: json, Initial: json, Texte: texteDuDocument(d), Version: 0, Marque: 0,
      Validations: JSON.stringify(validee ? [{ le: jourS(jour + 1, 15), par: "sophie.martin@ac-orleans-tours.fr", version: 0 }] : []),
      CreePar: par, CreeLe: jourS(jour, 10), ModifieePar: par, ModifieeLe: jourS(jour, 10), Archivee: false,
    });
  };
  simple("Préparer le CDEN", "Ordre du jour, documents, convocations : le calendrier à rebours.", "Division", "sophie.martin@ac-orleans-tours.fr", -1, {
    "À quoi sert cette procédure": "Réunir le conseil départemental de l'Éducation nationale avec des documents envoyés à temps.",
    Quand: "Trois semaines avant la séance pour les convocations ; huit jours avant pour les documents.",
  }, false);
  simple("Clôturer la campagne des congés d'été", "Vérifier les tableaux, relancer, transmettre au chef de division.", "Division", "helene.morin@ac-orleans-tours.fr", -30, {
    "À quoi sert cette procédure": "S'assurer que chaque bureau garde une présence en juillet et en août.",
    Quand: "Fin avril, une fois les demandes saisies.",
  }, true);
  // 0.21.0 : un papier à en-tête fictif (adresses et numéros factices ; pas de bloc-marque réel).
  ajouterLigne(table("Configuration"), {
    Cle: "PapierEnTete",
    Valeur: JSON.stringify({
      service: "Division de la Prospective\net des Moyens",
      ville: "Chartres",
      adresse: "1 rue de l'Exemple\n28000 Chartres",
      indicatif: "02 00 00",
      largeurBloc: 9.5,
      bureaux: {
        "1D": { libelle: "Bureau des moyens du 1er degré", telephone: "02 00 00 00 10", mels: "ce.moyens1d@exemple.fr" },
        "2D": { libelle: "Bureau des moyens du 2nd degré", telephone: "02 00 00 00 20", mels: "ce.moyens2d@exemple.fr" },
      },
    }),
  });
  // 0.20.3 : deux documents de travail.
  const docTexte = (blocs: [string, string][]) => ({
    type: "doc",
    content: blocs.map(([t, x]) => (t === "h" ? { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: x }] } : para(x))),
  });
  const document = (titre: string, par: string, jour: number, d: ReturnType<typeof docTexte>) => {
    const json = JSON.stringify(d);
    ajouterLigne(pr, { Nature: "Document", Titre: titre, Resume: "", Bureau: "Division", Contenu: json, Initial: json, Texte: texteDuDocument(d), Version: 0, Marque: 0, Validations: "[]", CreePar: par, CreeLe: jourS(jour, 9), ModifieePar: par, ModifieeLe: jourS(jour, 11, 20), Archivee: false });
  };
  document("Compte rendu de la réunion de division", "marc.durand@ac-orleans-tours.fr", -3, docTexte([
    ["p", "Présents : toute la division."], ["h", "Carte scolaire"], ["p", "Les tableaux des mesures sont à rendre pour le 15 janvier."], ["h", "Congés de Noël"], ["p", "Le tableau est ouvert ; la permanence est assurée les 29 et 30 décembre."],
  ]));
  document("Note sur les effectifs de 6e à la rentrée 2027", "julie.bernard@ac-orleans-tours.fr", -6, docTexte([
    ["p", "Objet : prévision des effectifs de 6e par collège."], ["h", "Contexte"], ["p", "La baisse démographique se poursuit dans le sud du département."],
  ]));
  ajouterLigne(table("Messages"), { Fil: `Procedures:${procId}`, Dossier: 0, Auteur: helene, Texte: "J'ai repris les étapes d'après la note de service de cette année.", Quand: jourS(-10, 14, 30) });
}

/**
 * 0.26.0 : une liste partagée par une collègue (fictive), avec deux écoles fictives de l'annuaire
 * du banc et une vue de la carte, pour voir les listes de l'équipe sans rien saisir.
 */
function reperesFictifs() {
  const maintenant = Math.floor(Date.now() / 1000);
  const l = table("Listes");
  const r = table("Reperes");
  const p = table("Placements");
  const liste = ajouterLigne(l, { Nom: "Écoles à relancer", Proprietaire: "helene.morin@ac-orleans-tours.fr", Partagee: true, Favoris: false, Ordre: 1, Description: "Enquête de rentrée : pas encore de réponse.", CreeLe: maintenant - 86400 });
  const r1 = ajouterLigne(r, { Cle: "fiche:uai:0289901A", Type: "fiche", Cible: JSON.stringify({ cle: "uai:0289901A" }), Titre: "École élémentaire des Tilleuls", Detail: "Chartres · 0289901A", CreePar: "helene.morin@ac-orleans-tours.fr", CreeLe: maintenant - 86400 });
  const r2 = ajouterLigne(r, { Cle: "fiche:uai:0289977X", Type: "fiche", Cible: JSON.stringify({ cle: "uai:0289977X" }), Titre: "École des Peupliers (fermée)", Detail: "Bonneval · 0289977X", CreePar: "helene.morin@ac-orleans-tours.fr", CreeLe: maintenant - 86400 * 400 });
  ajouterLigne(p, { Repere: r1, Liste: liste, Note: "Appeler après 16 h", Ordre: 1, AjoutePar: "helene.morin@ac-orleans-tours.fr", AjouteLe: maintenant - 86400 });
  ajouterLigne(p, { Repere: r2, Liste: liste, Ordre: 2, AjoutePar: "helene.morin@ac-orleans-tours.fr", AjouteLe: maintenant - 86400 });
}

/**
 * §BANC-POSTE — Le logiciel pour Windows au banc : avec « npm run dev -- --mode poste », l'outil se croit
 * dans le logiciel et appelle le programme (window.__TAURI__) ; en développement, faute de programme, il
 * se tourne vers celui-ci, qui répond avec le faux document, comme le ferait Grist par la clé API.
 * Fichiers et liens : rien ne sort du banc, chaque geste est noté dans banc.poste (et la console).
 */
const gestesPoste: unknown[][] = [];
let reseauCoupe = params.get("reseau") === "coupe";
(window as unknown as { banc: Record<string, unknown> }).banc.reseau = (coupe: boolean) => (reseauCoupe = coupe);
(window as unknown as { banc: Record<string, unknown> }).banc.poste = gestesPoste;
(window as unknown as { banc: Record<string, unknown> }).banc.nouveauCourriel = nouveauCourriel;
(window as unknown as { banc: Record<string, unknown> }).banc.envois = envois;
const reglagesBanc = { serveur: "https://grist.numerique.gouv.fr", document: "BancEssai2026", cle_grist: true, cle_albert: params.get("albert") === "oui" };
// Lot H (§POSTE-PREMIER-LANCEMENT) : « ?premier=oui » simule un poste neuf (rien de réglé) ; « ?lien=oui », un
// lancement par « Ouvrir dans le logiciel » (§POSTE-LIEN-PROFOND), qui apporte l'adresse du document.
if (params.get("premier") === "oui") Object.assign(reglagesBanc, { serveur: "", document: "", cle_grist: false });
let lienBanc: unknown = params.get("lien") === "oui" ? { page: "#/", document: "https://grist.numerique.gouv.fr/api/docs/BancEssai2026" } : null;
let demarrageBanc = false;
// Lot 10 (§POSTE-PAR-DEFAUT) : « ?ouvrir=pdf » (ou eml, ics, mailto) simule un fichier ouvert depuis l'Explorateur.
const OUVERTS_BANC: Record<string, { nom: string; chemin: string; adresse?: string }> = {
  pdf: { nom: "demande-fictive.pdf", chemin: "formulaires/demande-fictive.pdf" },
  eml: { nom: "courriel-fictif.eml", chemin: "ouverture/courriel-fictif.eml" },
  ics: { nom: "invitation-fictive.ics", chemin: "ouverture/invitation-fictive.ics" },
  mailto: { nom: "", chemin: "", adresse: "mailto:ce.0280000x@exemple.fr?subject=Effectifs%20(exemple%20fictif)&body=Bonjour%2C%0A%0AMerci%20de%20votre%20envoi." },
};
let ouvertsBanc: unknown[] = (params.get("ouvrir") ?? "").split(",").filter((g) => OUVERTS_BANC[g]).map((g, i) => ({ jeton: `o${i + 1}`, genre: g, nom: OUVERTS_BANC[g].nom, taille: 24_000, adresse: OUVERTS_BANC[g].adresse ?? "" }));
const defautsBanc: Record<string, boolean> = { pdf: false, eml: true, ics: false, mailto: false };
let dernierFichierBanc = 100;
const liensBanc = new Map<string, { octets: Uint8Array; date: number }>();
(window as unknown as { banc: Record<string, unknown> }).banc.enregistrerLiens = () => {
  for (const c of liensBanc.values()) {
    c.octets = new Uint8Array([...c.octets, 33]);
    c.date = Date.now();
  }
};
const copiesBanc = new Map<string, { octets: Uint8Array; date: number }>();
(window as unknown as { banc: Record<string, unknown> }).banc.modifierCopies = () => {
  for (const c of copiesBanc.values()) {
    c.octets = new Uint8Array([...c.octets, 32]);
    c.date = Date.now();
  }
};
const repondre = (statut: number, corps: unknown) => ({ statut, corps: JSON.stringify(corps), erreur: "", chemin: "par le proxy 10.0.0.1:8080 (banc d'essai)", duree_ms: 40 });
const ecouteurs = new Map<string, Set<(e: { payload: unknown }) => void>>();
const emettre = (nom: string, payload: unknown) => ecouteurs.get(nom)?.forEach((f) => f({ payload }));
(window as unknown as { __BANC_TAURI__: unknown }).__BANC_TAURI__ = {
  event: {
    async listen(nom: string, f: (e: { payload: unknown }) => void) {
      if (!ecouteurs.has(nom)) ecouteurs.set(nom, new Set());
      ecouteurs.get(nom)!.add(f);
      return () => ecouteurs.get(nom)?.delete(f);
    },
    // Lot F (§POSTE-FENETRES) : au banc, une seule fenêtre ; l'événement revient à elle seule.
    async emit(nom: string, payload: unknown) {
      emettre(nom, payload);
    },
  },
  core: {
    async invoke(commande: string, a: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }) {
      const args = ArrayBuffer.isView(a) ? {} : ((a ?? {}) as Record<string, unknown>);
      const nom = decodeURIComponent(options?.headers?.["x-nom"] ?? "");
      gestesPoste.push([commande, args, nom]);
      switch (commande) {
        case "reglages":
          return { ...reglagesBanc };
        case "enregistrer_reglages":
          {
            const r = (args.r ?? {}) as Record<string, unknown>;
            if (r.serveur) reglagesBanc.serveur = String(r.serveur);
            if (r.document) reglagesBanc.document = String(r.document);
            if (r.cle_grist) reglagesBanc.cle_grist = true;
          }
          return { ...reglagesBanc };
        case "oublier":
          return { ...reglagesBanc };
        case "ouvert_en_attente": {
          const l = ouvertsBanc;
          ouvertsBanc = [];
          return l;
        }
        case "ouvert_vu":
        case "ouvert_avec":
        case "ouvert_dossier":
          return null;
        case "ouvert_lire": {
          const n = Number(String(args.jeton).slice(1)) - 1;
          const g = (params.get("ouvrir") ?? "").split(",")[n];
          if (!g || !OUVERTS_BANC[g]?.chemin) throw "Ce fichier n'est plus disponible : rouvrez-le depuis l'Explorateur.";
          return (await (await fetch(new URL(OUVERTS_BANC[g].chemin, location.href))).arrayBuffer());
        }
        case "defaut_etat":
          return Object.entries(defautsBanc).map(([genre, choisi]) => ({ genre, inscrit: true, choisi }));
        case "defaut_parametres":
          return null;
        case "lien_en_attente": {
          const l = lienBanc;
          lienBanc = null;
          return l;
        }
        // §BANC-MAIL : un serveur de courriel simulé (banc-essai/mail.ts).
        case "mail_comptes":
        case "mail_enregistrer":
        case "mail_oublier":
        case "mail_essayer":
        case "mail_operation":
        case "mail_message":
        case "mail_envoyer":
        case "mail_deposer":
          return commandeMail(commande, args, emettre, ArrayBuffer.isView(a) ? { octets: a as Uint8Array, entetes: options?.headers ?? {} } : undefined);
        case "verifier":
          if (args.quoi === "profil") return repondre(200, { name: utilisateur.Name, email: utilisateur.Email });
          if (args.quoi === "document") return repondre(200, { tables: [...tables.keys()].map((id) => ({ id })) });
          return reglagesBanc.cle_albert ? repondre(200, { data: [{ id: "albert-large" }] }) : { ...repondre(0, ""), erreur: "clé Albert manquante" };
        case "grist": {
          // Lot G (§POSTE-HORS-LIGNE) : « ?reseau=coupe » simule un poste sans réseau (bascule : banc.reseau(true/false)).
          if (reseauCoupe) throw "Erreur réseau : connexion impossible (banc d'essai, réseau coupé)";
          const chemin = String(args.chemin);
          const corps = args.corps ? JSON.parse(String(args.corps)) : undefined;
          if (chemin === "tables") return JSON.stringify({ tables: [...tables.keys()].map((id) => ({ id })) });
          const t = /^tables\/([^/]+)\/data$/.exec(chemin);
          if (t) {
            if (!tables.has(decodeURIComponent(t[1]))) throw `Grist a répondu 404 : Table not found "${t[1]}"`;
            return JSON.stringify(enColonnes(decodeURIComponent(t[1])));
          }
          if (chemin === "apply") {
            try {
              return JSON.stringify(appliquer(corps as Valeur[][]));
            } catch (e) {
              throw `Grist a répondu 400 : ${(e as Error).message}`;
            }
          }
          if (chemin === "attachments") return JSON.stringify({ records: [{ id: 1 }] });
          throw `Grist a répondu 404 : ${chemin} (non simulé au banc)`;
        }
        case "grist_fichier_lire": {
          const r = await fetch(`/banc-api/docs/banc/attachments/${args.id}/download?auth=jeton-banc`);
          const type = r.headers.get("content-type") ?? "application/octet-stream";
          const octets = new Uint8Array(await r.arrayBuffer());
          const sortie = new Uint8Array(type.length + 1 + octets.length);
          sortie.set(new TextEncoder().encode(`${type}\n`));
          sortie.set(octets, type.length + 1);
          return sortie.buffer;
        }
        case "grist_fichier_envoyer":
          // Des numéros distincts, pour suivre les versions d'une pièce (§PIECES-VERSIONS).
          return JSON.stringify([++dernierFichierBanc]);
        case "grist_telecharger":
          return `C:\\Users\\agent\\Downloads\\Banc d'essai.${String(args.chemin).includes("xlsx") ? "xlsx" : "grist"}`;
        case "enregistrer_fichier":
        case "ouvrir_fichier":
          return `C:\\Users\\agent\\Downloads\\${nom}`;
        case "albert_modeles":
          return JSON.stringify({ data: [{ id: "whisper-large-v3" }, { id: "gemma-4-31b-it" }, { id: "gpt-oss-120b" }] });
        case "albert_discuter":
          await new Promise((ok) => setTimeout(ok, 1200));
          // §POSTE-ALBERT-REDIGER au banc : une réécriture fictive, reconnaissable, qui garde les champs.
          {
            const msgs = (args.messages ?? []) as { role: string; content: string }[];
            // §POSTE-ALBERT-COMPLETION au banc : une fin de phrase fictive.
            if (msgs[0]?.content.includes("Vous complétez")) return "dans les meilleurs délais, et au plus tard le 15 janvier.";
            // §POSTE-ALBERT-RELECTEUR au banc : une remarque sur « par contre » ou « il faut que », s'il y en a.
            if (msgs[0]?.content.includes("Vous relisez")) {
              const t = msgs[1]?.content ?? "";
              const m = /par contre|il faut que/i.exec(t);
              if (!m) return "[]";
              const sugg = /contre/i.test(m[0]) ? (m[0][0] === "P" ? "En revanche" : "en revanche") : "il convient que";
              return JSON.stringify([{ extrait: m[0], suggestion: sugg, type: "style", message: "Tournure orale : une formule plus soutenue convient mieux à un courrier." }]);
            }
            // §TABLEUR-ALBERT au banc : une formule juste, une inventée, puis la correction au second essai.
            if (msgs[0]?.content.includes("tableur « Calculer »")) {
              const q = msgs[1]?.content ?? "";
              const P = (formule: string, ligne_par_ligne: boolean, titre: string, explication: string) => ({ formule, ligne_par_ligne, titre, explication });
              if (q.includes("impossible") && !q.includes("a été refusé")) return JSON.stringify({ reponse: "Voici.", propositions: [P("=MOYENNEMAGIQUE(E2:E11)", false, "", "Une fonction qui n'existe pas.")] });
              if (q.includes("impossible")) return JSON.stringify({ reponse: "La moyenne suffit ici.", propositions: [P("=MOYENNE(E2:E11)", false, "Moyenne", "La moyenne des élèves.")] });
              return JSON.stringify({ reponse: "Vous pouvez additionner les élèves des écoles primaires, ou calculer leur part sur chaque ligne.", propositions: [P('=SOMME.SI(D2:D11;"Primaire";E2:E11)', false, "Élèves en primaire", "Additionne les élèves des lignes dont le genre est « Primaire »."), P("=E2/SOMME(E$2:E$11)", true, "Part des élèves", "La part de chaque école dans le total des élèves.")] });
            }
            if (msgs[0]?.content.includes("à rédiger")) {
              const demande = msgs[1]?.content ?? "";
              const texte = demande.includes("Texte :\n") ? demande.split("Texte :\n")[1] : "Madame, Monsieur,\nJe me permets de revenir vers vous au sujet des prévisions d'effectifs de «Commune», attendues avant le 15 janvier.";
              return "Voici le texte proposé :\n\n" + texte.replace(/\bmerci\b/i, "je vous remercie").replace(/ ,/g, ",").replace(/\s*$/, "") + " Je vous remercie par avance de votre diligence.";
            }
          }
          return '```json\n{"resume":"Note fictive du banc d\'essai : la DSDEN demande aux écoles de saisir leurs prévisions d\'effectifs pour la rentrée 2027. Les directeurs valident dans ONDE, puis les IEN contrôlent.","points":["Saisie des prévisions dans ONDE","Validation par les directeurs puis les IEN"],"demandes":["Saisir les prévisions avant le 16 janvier 2027"],"cites":["École fictive des Tilleuls","Circonscription fictive Nord"]}\n```';
        case "version_logiciel":
          return "0.4.0";
        case "maj_verifier":
          return params.get("maj") === "oui" ? { version: "0.4.1", notes: "Corrections (banc d'essai)." } : null;
        case "maj_installer":
          // 0.9.1 : la progression, comme le programme l'annonce (§POSTE-MAJ-PROGRESSION).
          for (let i = 1; i <= 10; i++) {
            await new Promise((ok) => setTimeout(ok, 300));
            emettre("maj-progression", [i * 1_200_000, 12_000_000]);
          }
          emettre("maj-installation", null);
          await new Promise((ok) => setTimeout(ok, 1500));
          return null;
        // Lot D : les copies de travail (Word, Excel) ; banc.modifierCopies() simule un enregistrement dans Word.
        case "piece_modifier": {
          const chemin = `C:\\Users\\agent\\AppData\\Local\\fr.dsden28.pilotage-dpm\\Pièces en cours\\${options?.headers?.["x-piece"]}\\${nom}`;
          if (options?.headers?.["x-remplacer"] !== "non" || !copiesBanc.has(chemin)) copiesBanc.set(chemin, { octets: a as Uint8Array, date: Date.now() });
          console.info("[banc poste] ouvert dans Word :", chemin);
          return { chemin, date: copiesBanc.get(chemin)!.date };
        }
        // 0.99.0 (§POSTE-BUREAUTIQUE) : Word et Excel au banc, un document fictif à la place de la conversion.
        case "convertir_bureautique": {
          await new Promise((ok) => setTimeout(ok, 700));
          const texte = `Conversion simulée au banc d'essai : ${nom}`;
          if (options?.headers?.["x-vers"] === "pdf") {
            const { PDFDocument, StandardFonts } = await import("pdf-lib");
            const d = await PDFDocument.create();
            d.addPage([595, 842]).drawText(texte.replace(/[^\x20-\xff]/g, "?"), { x: 60, y: 770, size: 12, font: await d.embedFont(StandardFonts.Helvetica) });
            return (await d.save()).slice().buffer;
          }
          const { docxDepuisDocument } = await import("../src/lib/exportWord");
          return docxDepuisDocument({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: texte }] }] }, nom).slice().buffer;
        }
        case "piece_date":
          return copiesBanc.get(String(args.chemin))?.date ?? null;
        case "piece_lire": {
          const c = copiesBanc.get(String(args.chemin));
          if (!c) throw "la copie de travail n'existe plus";
          return c.octets.slice().buffer;
        }
        case "piece_rouvrir":
          if (!copiesBanc.has(String(args.chemin))) throw "la copie de travail n'existe plus";
          return null;
        case "piece_oublier":
          copiesBanc.delete(String(args.chemin));
          return null;
        // Lot E : fichiers liés ; banc.enregistrerLiens() simule un enregistrement dans Word.
        case "lien_choisir": {
          const chemin = "C:\\Users\\agent\\Documents\\Rentrée 2027\\Prévisions effectifs.xlsx";
          liensBanc.set(chemin, { octets: new TextEncoder().encode("classeur fictif v1"), date: Date.now() });
          return { chemin, nom: "Prévisions effectifs.xlsx", date: liensBanc.get(chemin)!.date };
        }
        case "lien_date":
          return liensBanc.get(String(args.chemin))?.date ?? null;
        case "lien_lire": {
          const c = liensBanc.get(String(args.chemin));
          if (!c) throw "ce fichier n'a pas été lié depuis ce poste";
          return c.octets.slice().buffer;
        }
        case "lien_ouvrir":
          return null;
        case "lien_oublier":
          liensBanc.delete(String(args.chemin));
          return null;
        case "regler_fond":
        case "notifier":
          console.info("[banc poste]", commande, args);
          return null;
        case "demarrage_auto":
          return demarrageBanc;
        case "regler_demarrage_auto":
          demarrageBanc = Boolean(args.actif);
          return demarrageBanc;
        case "ouvrir_chemin":
        case "ouvrir_lien":
        case "ouvrir_fenetre":
          console.info("[banc poste]", commande, args);
          return null;
      }
      throw `commande inconnue au banc : ${commande}`;
    },
  },
};
