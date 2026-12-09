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
  /** 0.42.0 : extraction ONDE — les écoles sans prévision saisie, et les validations. */
  nonSaisies?: string[];
  validations?: { directeur: number; ien: number; dasen: number; ecoles: number };
  /** Ce qui ressemble à une erreur de saisie (des élèves de maternelle sur la ligne ULIS…). */
  alertes?: string[];
  format?: "onde";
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
  // 0.42.0 : l'extraction des prévisions d'ONDE a sa propre forme (§PREVISIONS-ONDE).
  const onde = lireExtractionOnde(lignes, ecoles);
  if (onde) return onde;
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

// ---------------------------------------------------------------------------
/**
 * §PREVISIONS-ONDE — Version 0.42.0 : l'extraction « Consultation des prévisions au niveau
 * départemental pour l'année suivante » d'ONDE, telle quelle (CSV ou classeur).
 *
 * Quatre lignes d'en-tête (titre, périodes de traitement, secteur), deux lignes de regroupements,
 * puis la ligne d'intitulés : UAI, sigle, dénomination, commune, circonscription, trois validations
 * (directeur, IEN, DASEN : O ou N), une colonne sans titre qui dit la nature de la ligne, les niveaux
 * TPS à CM2, puis les dispositifs (UEMA, UEEA…). Chaque école a trois lignes :
 * - « Hors ULIS » : les élèves des classes ordinaires, niveau par niveau ;
 * - « ULIS » : les élèves de l'ULIS, par niveau d'inscription (additionnés) ;
 * - « Total » : les deux, et les dispositifs.
 * Une école dont rien n'est saisi (cellules vides) est signalée, pas importée. La rentrée est l'année
 * qui suit la période de traitement (« pour l'année suivante »).
 */
export function lireExtractionOnde(lignes: string[][], ecoles: EcoleConnue[] = []): FeuillePrevisions | null {
  // ONDE ne donne qu'une dénomination générique (« ECOLE PRIMAIRE PUBLIQUE ») : le nom connu de l'école est plus parlant.
  const connue = new Map(ecoles.map((e) => [e.uai.toUpperCase(), e]));
  const norme = (t: unknown) => intitule(String(t ?? ""));
  const h = lignes.slice(0, 30).findIndex((l) => l.some((c) => norme(c) === "uai") && l.some((c) => norme(c) === "sigle"));
  if (h < 0) return null;
  const tete = lignes[h].map(norme);
  const iUai = tete.indexOf("uai");
  // La colonne qui dit la nature de la ligne : celle où l'on lit « Hors ULIS », « ULIS », « Total ».
  const iNature = tete.findIndex((_, j) => lignes.slice(h + 1, h + 40).some((l) => norme(l[j]) === "hors ulis"));
  if (iUai < 0 || iNature < 0) return null;
  const iNiveau = new Map(NIVEAUX_HISTORIQUE.map((n) => [n, tete.indexOf(n)]));
  if ([...iNiveau.values()].some((j) => j < 0)) return null;
  const dernierNiveau = Math.max(...iNiveau.values());
  // Après CM2 : les élèves d'un niveau indéterminé (sous « Ordinaire », comptés au total seulement),
  // puis les dispositifs (UEMA, UEEA, UEE : la colonne UEMA du modèle).
  const groupes = lignes[h - 2] ?? [];
  const groupe = (j: number) => {
    for (let k = j; k >= 0; k--) if (norme(groupes[k])) return norme(groupes[k]);
    return "";
  };
  const iApres = tete.map((_, j) => j).filter((j) => j > dernierNiveau);
  const iDispositifs = iApres.filter((j) => groupe(j) !== "ordinaire");
  const iIndetermines = iApres.filter((j) => groupe(j) === "ordinaire");
  const iValid = ["directeur", "ien", "dasen"].map((q) => tete.findIndex((t) => t.includes("valide") && t.includes(q)));
  const iNom = tete.findIndex((t) => t === "denomination" || t === "nom");
  const iCommune = tete.indexOf("commune");
  const nb = (v: unknown) => {
    const t = String(v ?? "").replace(/\s/g, "").replace(",", ".");
    return t === "" ? null : Number.isFinite(Number(t)) ? Number(t) : null;
  };
  const parUai = new Map<string, { nature: Map<string, string[]>; libelle: string; valid: boolean[] }>();
  for (const l of lignes.slice(h + 1)) {
    const uai = (String(l[iUai] ?? "").toUpperCase().match(UAI) ?? [])[1];
    if (!uai) continue;
    const e = connue.get(uai);
    const x = parUai.get(uai) ?? { nature: new Map(), libelle: (e ? [e.nom, e.commune] : [l[iNom], l[iCommune]]).filter(Boolean).join(", "), valid: iValid.map((j) => j >= 0 && /^o/i.test(String(l[j] ?? ""))) };
    x.nature.set(norme(l[iNature]), l);
    parUai.set(uai, x);
  }
  const sortie: LignePrevision[] = [];
  const nonSaisies: string[] = [];
  const alertes: string[] = [];
  const v = { directeur: 0, ien: 0, dasen: 0, ecoles: 0 };
  for (const [uai, x] of parUai) {
    const hors = x.nature.get("hors ulis");
    const ulisL = x.nature.get("ulis");
    const total = x.nature.get("total");
    const somme = (l: string[] | undefined, js: number[]) => js.reduce((s, j) => s + (nb(l?.[j]) ?? 0), 0);
    const saisie = [hors, ulisL, total].some((l) => l && [...iNiveau.values(), ...iApres].some((j) => nb(l[j]) !== null));
    if (!saisie) {
      nonSaisies.push(`${x.libelle} (${uai})`);
      continue;
    }
    v.ecoles++;
    if (x.valid[0]) v.directeur++;
    if (x.valid[1]) v.ien++;
    if (x.valid[2]) v.dasen++;
    const niveaux: Partial<Record<NiveauHistorique, number>> = {};
    for (const [n, j] of iNiveau) niveaux[n] = nb(hors?.[j]) ?? 0;
    const ulis = somme(ulisL, [...iNiveau.values()]);
    // L'ULIS école accueille des élèves d'élémentaire : de la maternelle sur sa ligne est une erreur probable.
    const ulisMaternelle = somme(ulisL, (["tps", "ps", "ms", "gs"] as const).map((n) => iNiveau.get(n)!));
    if (ulisMaternelle) alertes.push(`${x.libelle} (${uai}) : ${ulisMaternelle} élève${ulisMaternelle > 1 ? "s" : ""} de maternelle sur la ligne ULIS, comptés en ULIS — à vérifier dans ONDE`);
    const dispositifs = somme(total ?? hors, iDispositifs);
    const tout = total ? somme(total, [...iNiveau.values(), ...iApres]) : Object.values(niveaux).reduce((s, n) => s + (n ?? 0), 0) + ulis + dispositifs + somme(hors, iIndetermines);
    sortie.push({ uai, niveaux, ulis, uema: dispositifs, total: tout, classes: null, libelle: x.libelle || uai });
  }
  // « Période de traitement directeurs;03/11/2026 » : les prévisions portent sur l'année suivante.
  const entete = lignes.slice(0, h).flat().join(" ");
  const dates = [...entete.matchAll(/\b\d{2}\/\d{2}\/(20\d\d)\b/g)].map((m) => Number(m[1]));
  const suivante = /annee suivante/.test(norme(entete));
  const ans = annees(entete);
  return {
    rentree: dates.length ? Math.max(...dates) + (suivante ? 1 : 0) : ans.length ? Math.max(...ans) : null,
    lignes: sortie,
    reconnues: ["uai", "nom", "commune", ...NIVEAUX_HISTORIQUE, "ulis", "uema", "total"],
    ignorees: [],
    orphelines: [],
    nonSaisies,
    validations: v,
    alertes,
    format: "onde",
  };
}
