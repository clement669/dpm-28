/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PREVISIONS — Version 0.35.2 (lot 22) : les prévisions d'effectifs des directeurs d'école.
 *
 * Chaque année, les directeurs donnent leurs prévisions pour la rentrée suivante ; la division les
 * rassemble dans un tableau Excel. Ce tableau n'a pas de format fixe : je le lis donc avec
 * souplesse.
 *
 *  - La ligne d'intitulés est celle (parmi les 40 premières) où je reconnais le plus de colonnes ;
 *    un intitulé fusionné au-dessus (« Prévisions 2027 » au-dessus de « CP CE1… ») est pris en compte.
 *  - Une colonne est reconnue par son intitulé, débarrassé des mots qui ne disent pas la donnée
 *    (« prév. », « effectif », « nb », « RS », l'année…) : « Prév. CP RS2027 » est le CP.
 *  - Si une donnée a plusieurs colonnes (le constat de l'année et la prévision, par exemple), je
 *    retiens celle qui parle de prévision, sinon celle de l'année la plus lointaine.
 *  - L'école est reconnue par son UAI (en colonne, ou trouvé dans les cellules de la ligne), à
 *    défaut par son nom et sa commune, comparés à ceux des écoles connues.
 *  - La rentrée est lue dans le titre, le nom de la feuille ou les intitulés ; elle se corrige avant
 *    l'import.
 *
 * Les prévisions vont dans la table Grist « Previsions » : une ligne par école et par rentrée. Une
 * nouvelle importation remplace les prévisions des mêmes écoles pour la même rentrée.
 */
import { intitule } from "./constat";
import { NIVEAUX_HISTORIQUE, NiveauHistorique } from "./historique";

export type ClePrevision = NiveauHistorique | "uai" | "nom" | "commune" | "ulis" | "uema" | "total" | "classes";

/** Chaque donnée, sa colonne Grist et les intitulés qui la désignent (une fois nettoyés). */
export const COLONNES_PREVISIONS: { cle: ClePrevision; colonne: string; intitules: string[] }[] = [
  { cle: "uai", colonne: "UAI", intitules: ["uai", "rne", "code uai", "code rne", "uai ecole", "rne ecole", "numero ecole", "n ecole", "code ecole", "identifiant"] },
  { cle: "nom", colonne: "", intitules: ["nom", "ecole", "nom ecole", "nom de l ecole", "etablissement", "appellation", "denomination", "libelle"] },
  { cle: "commune", colonne: "", intitules: ["commune", "ville", "localite", "nom commune"] },
  { cle: "tps", colonne: "TPS", intitules: ["tps", "toute petite section", "toutes petites sections", "t ps"] },
  { cle: "ps", colonne: "PS", intitules: ["ps", "petite section", "petites sections"] },
  { cle: "ms", colonne: "MS", intitules: ["ms", "moyenne section", "moyennes sections"] },
  { cle: "gs", colonne: "GS", intitules: ["gs", "grande section", "grandes sections"] },
  { cle: "cp", colonne: "CP", intitules: ["cp"] },
  { cle: "ce1", colonne: "CE1", intitules: ["ce1", "ce 1"] },
  { cle: "ce2", colonne: "CE2", intitules: ["ce2", "ce 2"] },
  { cle: "cm1", colonne: "CM1", intitules: ["cm1", "cm 1"] },
  { cle: "cm2", colonne: "CM2", intitules: ["cm2", "cm 2"] },
  { cle: "ulis", colonne: "ULIS", intitules: ["ulis", "clis", "ulis ecole"] },
  { cle: "uema", colonne: "UEMA", intitules: ["uema"] },
  { cle: "total", colonne: "Total", intitules: ["total", "total ecole", "total eleves", "total general", "eleves", "ensemble"] },
  { cle: "classes", colonne: "Classes", intitules: ["classes", "classe", "cl", "total cl", "total cl ecole", "divisions", "structure"] },
];

/** Les mots qui accompagnent un intitulé sans en changer le sens. */
const BRUIT = /^(prev|previ|prevision|previsions|previsionnel|prevu|prevus|prevues|effectif|effectifs|eff|nb|nbre|nombre|de|d|des|du|la|le|les|l|rentree|rs|an|annee|scolaire|en|a|au|pour|\d{4}|rs\d{2,4}|\d{2})$/;
const PREVISION = /\b(prev|previ|prevision|previsions|previsionnel|prevu|prevus|prevues)\b/;

/** Un intitulé ramené à la donnée qu'il désigne : « Prév. CP RS2027 » → « cp ». */
export function nettoyerIntitule(texte: string): string {
  return intitule(texte)
    .split(" ")
    .filter((m) => m && !BRUIT.test(m))
    .join(" ");
}

const UAI = /\b(\d{7}[A-Z])\b/;
const annees = (t: string) => [...t.matchAll(/(?:^|\D)(20\d\d)(?!\d)/g)].map((x) => Number(x[1]));

export interface LignePrevision {
  uai: string;
  niveaux: Partial<Record<NiveauHistorique, number>>;
  ulis: number | null;
  uema: number | null;
  /** Le total donné, à défaut la somme des niveaux, de l'ULIS et de l'UEMA. */
  total: number;
  classes: number | null;
  /** Ce que la ligne portait pour la reconnaître (pour le bilan). */
  libelle: string;
}

export interface FeuillePrevisions {
  /** L'année de la rentrée lue dans le fichier (2027 pour 2027-2028), ou null. */
  rentree: number | null;
  lignes: LignePrevision[];
  reconnues: ClePrevision[];
  ignorees: string[];
  /** Les lignes d'école non rattachées à une école connue. */
  orphelines: string[];
}

/** Ce que l'on sait d'une école pour la retrouver par son nom. */
export interface EcoleConnue {
  uai: string;
  nom: string;
  commune: string;
}

/** Un nom d'école comparable : sans « école », ni genre, ni statut, ni accents. */
export function nomComparable(nom: string): string {
  return intitule(nom)
    .replace(/\b(ecole|ec|groupe scolaire|gs|elementaire|elem|maternelle|mat|primaire|prim|publique|public|privee|prive|pu|pr|e e|e m|e p|ee|em|ep)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nombre(s: string): number | null {
  const t = (s ?? "").replace(/\s/g, "").replace(",", ".");
  if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** Les intitulés d'une ligne, complétés par la ligne du dessus (cellules fusionnées reportées vers la droite). */
function intitulesAvecDessus(lignes: string[][], i: number): string[] {
  const l = lignes[i] ?? [];
  const dessus = lignes[i - 1] ?? [];
  let report = "";
  const n = Math.max(l.length, dessus.length);
  const r: string[] = [];
  for (let j = 0; j < n; j++) {
    if ((dessus[j] ?? "").trim()) report = dessus[j];
    else if ((l[j] ?? "").trim() === "") report = "";
    r.push(`${report} ${l[j] ?? ""}`.trim());
  }
  return r;
}

/** La donnée que désigne un intitulé, ou null. Un intitulé réduit à « Effectif 2027 » ou « Prévisions » est le total. */
function donneeDe(texte: string): ClePrevision | null {
  const propre = nettoyerIntitule(texte) || (/\b(effectifs?|eff|previsions?|previsionnel|total)\b/.test(intitule(texte)) ? "total" : "");
  return propre ? (COLONNES_PREVISIONS.find((c) => c.intitules.includes(propre))?.cle ?? null) : null;
}

/**
 * Les colonnes reconnues d'une ligne d'intitulés : pour chaque donnée, la meilleure colonne. Chaque
 * intitulé est lu seul, puis, s'il ne dit rien, avec celui du dessus ; le texte du dessus compte
 * toujours pour départager deux colonnes (« Prévisions 2027 » l'emporte sur « Constat 2026 »).
 */
function reconnaitre(seuls: string[], combines: string[]): { colonnes: Map<ClePrevision, number>; ignorees: number[] } {
  const candidats = new Map<ClePrevision, { j: number; score: number }[]>();
  const toutes = combines.flatMap(annees);
  const plusLoin = toutes.length ? Math.max(...toutes) : 0;
  combines.forEach((t, j) => {
    const cle = donneeDe(seuls[j] ?? "") ?? donneeDe(t);
    if (!cle) return;
    const score = (PREVISION.test(intitule(t)) ? 2 : 0) + (plusLoin && annees(t).includes(plusLoin) ? 1 : 0);
    candidats.set(cle, [...(candidats.get(cle) ?? []), { j, score }]);
  });
  const colonnes = new Map<ClePrevision, number>();
  const ignorees: number[] = [];
  for (const [cle, cs] of candidats) {
    // La meilleure ; à égalité, la plus à droite (les prévisions suivent d'ordinaire le constat).
    const tri = [...cs].sort((a, b) => b.score - a.score || b.j - a.j);
    colonnes.set(cle, tri[0].j);
    ignorees.push(...tri.slice(1).map((x) => x.j));
  }
  return { colonnes, ignorees };
}

const NIVEAUX_ET_TOTAL: ClePrevision[] = [...NIVEAUX_HISTORIQUE, "total"];

/**
 * §PREVISIONS-LECTURE — Une feuille du tableau des prévisions. `ecoles` sert à retrouver une école
 * sans UAI par son nom (et sa commune) ; `titre` est le nom de la feuille (où la rentrée peut être
 * écrite). Null si la feuille ne ressemble pas à un tableau de prévisions.
 */
export function lireFeuillePrevisions(lignes: string[][], ecoles: EcoleConnue[], titre = ""): FeuillePrevisions | null {
  // La ligne d'intitulés : celle où je reconnais le plus de niveaux.
  let meilleure = -1;
  let score = 0;
  for (let i = 0; i < Math.min(lignes.length, 40); i++) {
    const { colonnes } = reconnaitre(lignes[i] ?? [], intitulesAvecDessus(lignes, i));
    const s = NIVEAUX_ET_TOTAL.filter((k) => colonnes.has(k)).length + (colonnes.has("uai") || colonnes.has("nom") ? 1 : 0);
    if (s > score) {
      score = s;
      meilleure = i;
    }
  }
  if (meilleure < 0 || score < 2) return null;
  const titres = intitulesAvecDessus(lignes, meilleure);
  const { colonnes, ignorees } = reconnaitre(lignes[meilleure], titres);
  if (!NIVEAUX_ET_TOTAL.some((k) => colonnes.has(k))) return null;

  // Les écoles connues, par nom comparable (et commune).
  const parNom = new Map<string, EcoleConnue[]>();
  for (const e of ecoles) {
    const k = nomComparable(e.nom);
    if (k) parNom.set(k, [...(parNom.get(k) ?? []), e]);
  }
  const retrouver = (nom: string, commune: string): string => {
    const k = nomComparable(nom);
    const cs = parNom.get(k) ?? [];
    const c = intitule(commune);
    // La commune, si elle est donnée, doit concorder ; elle départage aussi deux écoles du même nom.
    const dans = c ? cs.filter((e) => intitule(e.commune) === c) : cs;
    return dans.length === 1 ? dans[0].uai : "";
  };

  const sortie: LignePrevision[] = [];
  const orphelines: string[] = [];
  const vus = new Set<string>();
  const cellule = (l: string[], cle: ClePrevision) => {
    const j = colonnes.get(cle);
    return j === undefined ? "" : (l[j] ?? "").replace(/\s+/g, " ").trim();
  };
  for (const l of lignes.slice(meilleure + 1)) {
    const niveaux: Partial<Record<NiveauHistorique, number>> = {};
    for (const n of NIVEAUX_HISTORIQUE) {
      const v = nombre(cellule(l, n));
      if (v !== null) niveaux[n] = v;
    }
    const totalDonne = nombre(cellule(l, "total"));
    const ulis = nombre(cellule(l, "ulis"));
    const uema = nombre(cellule(l, "uema"));
    const somme = Object.values(niveaux).reduce((s, x) => s + (x ?? 0), 0) + (ulis ?? 0) + (uema ?? 0);
    if (!Object.keys(niveaux).length && totalDonne === null) continue;
    // L'école : l'UAI de sa colonne, sinon un UAI écrit ailleurs sur la ligne, sinon son nom.
    const nom = cellule(l, "nom");
    const commune = cellule(l, "commune");
    let uai = (cellule(l, "uai").toUpperCase().match(UAI) ?? [])[1] ?? "";
    if (!uai) uai = (l.map((x) => (x ?? "").toUpperCase().match(UAI)?.[1]).find(Boolean) ?? "") as string;
    if (!uai && nom) uai = retrouver(nom, commune);
    const libelle = [nom, commune].filter(Boolean).join(", ") || uai;
    // Une ligne de total (« Total circonscription ») n'est pas une école.
    if (!uai) {
      if (nom && !/^(total|sous total|ensemble|circo)/i.test(intitule(nom))) orphelines.push(libelle);
      continue;
    }
    if (vus.has(uai)) continue;
    vus.add(uai);
    sortie.push({ uai, niveaux, ulis, uema, total: totalDonne ?? somme, classes: nombre(cellule(l, "classes")), libelle });
  }
  if (!sortie.length && !orphelines.length) return null;
  const avant = [titre, ...lignes.slice(0, meilleure).flat(), ...titres].join(" ");
  const ans = annees(avant);
  return {
    rentree: ans.length ? Math.max(...ans) : null,
    lignes: sortie,
    reconnues: [...colonnes.keys()],
    ignorees: ignorees.map((j) => (lignes[meilleure][j] ?? titres[j]).replace(/\s+/g, " ").trim()).filter(Boolean),
    orphelines,
  };
}

// ---------------------------------------------------------------------------
// Les prévisions enregistrées

export interface Prevision extends Omit<LignePrevision, "libelle"> {
  id: number;
  /** L'année de la rentrée (2027 pour 2027-2028). */
  rentree: number;
  source: string;
  importeLe: number;
}

/** La ligne Grist convertie (modèle). */
export function versPrevision(l: Record<string, unknown> & { id: number }): Prevision {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const niveaux: Partial<Record<NiveauHistorique, number>> = {};
  for (const c of COLONNES_PREVISIONS) if ((NIVEAUX_HISTORIQUE as readonly string[]).includes(c.cle) && n(l[c.colonne]) !== null) niveaux[c.cle as NiveauHistorique] = n(l[c.colonne])!;
  return {
    id: l.id,
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    uai: String(l.UAI ?? "").toUpperCase(),
    niveaux,
    ulis: n(l.ULIS),
    uema: n(l.UEMA),
    total: n(l.Total) ?? 0,
    classes: n(l.Classes),
    source: String(l.Source ?? ""),
    importeLe: Number(l.ImporteLe) || 0,
  };
}

/** Les valeurs Grist d'une prévision à enregistrer. */
export function versLigneGrist(p: LignePrevision, rentree: number): Record<string, unknown> {
  const r: Record<string, unknown> = { Rentree: `${rentree}-${rentree + 1}`, UAI: p.uai, Total: p.total, Classes: p.classes, ULIS: p.ulis, UEMA: p.uema };
  for (const n of NIVEAUX_HISTORIQUE) r[n.toUpperCase()] = p.niveaux[n] ?? null;
  return r;
}

/**
 * §PREVISIONS-ECARTS — Un écart notable entre deux effectifs : au moins `eleves` élèves ET au moins
 * `part` de la référence (pour ne pas alerter sur 3 élèves dans une grande école, ni sur 20 % d'une
 * classe unique de 10 élèves).
 */
export interface SeuilEcart {
  eleves: number;
  part: number;
}
export const ECART_DEFAUT: SeuilEcart = { eleves: 5, part: 0.05 };

export function ecartNotable(valeur: number, reference: number, s: SeuilEcart = ECART_DEFAUT): boolean {
  const d = Math.abs(valeur - reference);
  return d >= s.eleves && (reference > 0 ? d / reference >= s.part : true);
}
