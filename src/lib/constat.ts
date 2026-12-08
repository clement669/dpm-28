/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONSTAT — Version 0.30.0 : le constat des effectifs des écoles, rattaché à l'annuaire.
 *
 * Le constat de rentrée (fichier « Constat PUBLIC … diffusion ») donne, école par école : le type, la
 * circonscription, le RPI, le milieu (urbain, rural, rural éloigné), le territoire éducatif rural,
 * l'IPS, l'éducation prioritaire, les effectifs par niveau (TPS à CM2, UEMA, ULIS), les classes et
 * les moyennes, et l'élémentaire qu'alimente chaque maternelle (colonne « ALIMENTE (UAI) »).
 *
 * On l'importe tel quel dans la table Grist « Constats » : une ligne par école et par rentrée
 * (format « long » : les rentrées s'ajoutent, une nouvelle importation d'une même rentrée la
 * remplace). Les écoles sont reconnues par leur UAI ; la fiche de l'annuaire les montre.
 *
 * Les colonnes du fichier sont reconnues par leur intitulé (casse, accents, retours à la ligne et
 * points ignorés) : une colonne ajoutée, retirée ou déplacée d'une année à l'autre ne gêne pas.
 */
import { normaliser } from "../donnees/valeurs";

export type CleConstat =
  | "uai" | "type" | "nom" | "commune" | "circo" | "rpi" | "rpiDetail" | "milieu" | "ruralEloigne" | "ter" | "ips" | "educationPrioritaire"
  | "dispoTPS" | "tps" | "ps" | "ms" | "gs" | "uema" | "effMat" | "clMat" | "moyMat" | "moyMatHorsDispo" | "moyMatHorsTPS" | "dispoUEMA"
  | "cp" | "ce1" | "ce2" | "cm1" | "cm2" | "effElem" | "clElem" | "moyElem" | "effULIS" | "rgtULIS" | "effTotal" | "clTotal" | "moyEcole" | "alimente";

/**
 * §CONSTAT-COLONNES — Chaque donnée : sa colonne Grist, son genre, et les intitulés du fichier qui la
 * désignent (normalisés : minuscules, sans accents ni ponctuation). Source unique pour le schéma,
 * l'import et l'affichage.
 */
export const COLONNES_CONSTAT: { cle: CleConstat; colonne: string; nombre: boolean; intitules: string[] }[] = [
  { cle: "uai", colonne: "UAI", nombre: false, intitules: ["uai", "rne", "uai ecole"] },
  { cle: "type", colonne: "Type", nombre: false, intitules: ["type"] },
  { cle: "nom", colonne: "Nom", nombre: false, intitules: ["nom", "nom ecole", "appellation"] },
  { cle: "commune", colonne: "Commune", nombre: false, intitules: ["commune"] },
  { cle: "circo", colonne: "Circonscription", nombre: false, intitules: ["circo", "circonscription"] },
  { cle: "rpi", colonne: "RPI", nombre: false, intitules: ["rpi"] },
  { cle: "rpiDetail", colonne: "RPIDetail", nombre: false, intitules: ["n nom situation locale situation departementale", "rpi detail", "detail rpi"] },
  { cle: "milieu", colonne: "Milieu", nombre: false, intitules: ["u r", "urbain rural"] },
  { cle: "ruralEloigne", colonne: "RuralEloigne", nombre: false, intitules: ["rural eloigne"] },
  { cle: "ter", colonne: "TER", nombre: false, intitules: ["ter", "territoire educatif rural"] },
  { cle: "ips", colonne: "IPS", nombre: true, intitules: ["ips"] },
  { cle: "educationPrioritaire", colonne: "EducationPrioritaire", nombre: false, intitules: ["education prioritaire", "ep"] },
  { cle: "dispoTPS", colonne: "DispoTPS", nombre: true, intitules: ["dispo tps"] },
  { cle: "tps", colonne: "TPS", nombre: true, intitules: ["tps"] },
  { cle: "ps", colonne: "PS", nombre: true, intitules: ["ps"] },
  { cle: "ms", colonne: "MS", nombre: true, intitules: ["ms"] },
  { cle: "gs", colonne: "GS", nombre: true, intitules: ["gs"] },
  { cle: "uema", colonne: "UEMA", nombre: true, intitules: ["uema"] },
  { cle: "effMat", colonne: "EffMat", nombre: true, intitules: ["eff mat"] },
  { cle: "clMat", colonne: "ClMat", nombre: true, intitules: ["cl mat"] },
  { cle: "moyMat", colonne: "MoyMat", nombre: true, intitules: ["moy mat"] },
  { cle: "moyMatHorsDispo", colonne: "MoyMatHorsDispo", nombre: true, intitules: ["moy mat hors dispo", "moymat hors dispo"] },
  { cle: "moyMatHorsTPS", colonne: "MoyMatHorsTPS", nombre: true, intitules: ["moy mat hors tps"] },
  { cle: "dispoUEMA", colonne: "DispoUEMA", nombre: true, intitules: ["dispo uema"] },
  { cle: "cp", colonne: "CP", nombre: true, intitules: ["cp"] },
  { cle: "ce1", colonne: "CE1", nombre: true, intitules: ["ce1"] },
  { cle: "ce2", colonne: "CE2", nombre: true, intitules: ["ce2"] },
  { cle: "cm1", colonne: "CM1", nombre: true, intitules: ["cm1"] },
  { cle: "cm2", colonne: "CM2", nombre: true, intitules: ["cm2"] },
  { cle: "effElem", colonne: "EffElem", nombre: true, intitules: ["eff elem"] },
  { cle: "clElem", colonne: "ClElem", nombre: true, intitules: ["cl elem"] },
  { cle: "moyElem", colonne: "MoyElem", nombre: true, intitules: ["moy elem"] },
  { cle: "effULIS", colonne: "EffULIS", nombre: true, intitules: ["eff ulis"] },
  { cle: "rgtULIS", colonne: "RgtULIS", nombre: true, intitules: ["rgt ulis"] },
  { cle: "effTotal", colonne: "EffTotal", nombre: true, intitules: ["eff total ecole", "eff total"] },
  { cle: "clTotal", colonne: "ClTotal", nombre: true, intitules: ["total cl ecole", "total cl"] },
  { cle: "moyEcole", colonne: "MoyEcole", nombre: true, intitules: ["moy ecole"] },
  { cle: "alimente", colonne: "Alimente", nombre: false, intitules: ["alimente uai", "alimente"] },
];

export type LigneConstat = { [K in CleConstat]: K extends "uai" | "type" | "nom" | "commune" | "circo" | "rpi" | "rpiDetail" | "milieu" | "ruralEloigne" | "ter" | "educationPrioritaire" | "alimente" ? string : number | null };

/** Une ligne de la table Grist « Constats ». */
export interface Constat extends LigneConstat {
  id: number;
  /** « 2026-2027 ». */
  rentree: string;
  source: string;
  importeLe: number;
  importePar: string;
}

/** Un intitulé de colonne, réduit à l'essentiel : « Eff. \nMat » → « eff mat ». */
export function intitule(s: string): string {
  return normaliser(s).replace(/[^a-z0-9]+/g, " ").trim();
}

/** La rentrée écrite dans un titre : « Rentrée Scolaire 2026-2027 » → « 2026-2027 ». */
export function rentreeDe(texte: string): string {
  const m = texte.match(/(20\d\d)\s*[-–/]\s*(20\d\d)/);
  if (m && Number(m[2]) === Number(m[1]) + 1) return `${m[1]}-${m[2]}`;
  const r = texte.match(/\b(?:RS|rentr[ée]e)\s*(20\d\d)\b/i);
  return r ? `${r[1]}-${Number(r[1]) + 1}` : "";
}

const UAI = /^\d{7}[A-Z]$/;

function valeurNombre(s: string): number | null {
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export interface FeuilleConstat {
  rentree: string;
  lignes: LigneConstat[];
  /** Les données reconnues (pour le bilan) et les colonnes du fichier laissées de côté. */
  reconnues: CleConstat[];
  ignorees: string[];
}

/**
 * §CONSTAT-LECTURE — Une feuille du fichier : la ligne d'intitulés est la première qui porte « UAI » et
 * « TYPE » ; les écoles sont les lignes dont l'UAI a la forme officielle (7 chiffres et une lettre) ;
 * la ligne des totaux est donc laissée de côté. Renvoie null si la feuille n'est pas un constat.
 */
export function lireFeuilleConstat(lignes: string[][]): FeuilleConstat | null {
  const entete = lignes.findIndex((l) => {
    const t = l.map(intitule);
    return t.includes("uai") && t.includes("type");
  });
  if (entete < 0) return null;
  const titres = lignes[entete].map(intitule);
  const colonnes = new Map<CleConstat, number>();
  const ignorees: string[] = [];
  titres.forEach((t, i) => {
    if (!t) return;
    // Le détail du RPI n'a pas d'intitulé propre : « (N° - NOM - situation locale - situation départementale) ».
    const def = COLONNES_CONSTAT.find((c) => c.intitules.includes(t)) ?? (t.startsWith("n nom situation") ? COLONNES_CONSTAT.find((c) => c.cle === "rpiDetail") : undefined);
    if (def && !colonnes.has(def.cle)) colonnes.set(def.cle, i);
    else if (!/^(id|n|tri |alimente origine)/.test(t)) ignorees.push(lignes[entete][i].replace(/\s+/g, " ").trim());
  });
  if (!colonnes.has("uai")) return null;
  const sortie: LigneConstat[] = [];
  for (const l of lignes.slice(entete + 1)) {
    const uai = (l[colonnes.get("uai")!] ?? "").trim().toUpperCase();
    if (!UAI.test(uai)) continue;
    const ligne = {} as Record<CleConstat, string | number | null>;
    for (const c of COLONNES_CONSTAT) {
      const i = colonnes.get(c.cle);
      const brut = i === undefined ? "" : (l[i] ?? "").replace(/\s+/g, " ").trim();
      ligne[c.cle] = c.nombre ? valeurNombre(brut) : brut;
    }
    ligne.uai = uai;
    ligne.alimente = String(ligne.alimente ?? "").toUpperCase();
    if (!UAI.test(ligne.alimente)) ligne.alimente = "";
    sortie.push(ligne as LigneConstat);
  }
  const avant = lignes.slice(0, entete).flat().join(" ");
  return { rentree: rentreeDe(avant), lignes: sortie, reconnues: [...colonnes.keys()], ignorees };
}

/** La ligne Grist convertie (modèle). */
export function versConstat(l: Record<string, unknown> & { id: number }): Constat {
  const c = { id: l.id, rentree: String(l.Rentree ?? ""), source: String(l.Source ?? ""), importeLe: Number(l.ImporteLe) || 0, importePar: String(l.ImportePar ?? "") } as Constat;
  for (const def of COLONNES_CONSTAT) {
    const v = l[def.colonne];
    (c as unknown as Record<string, unknown>)[def.cle] = def.nombre ? (typeof v === "number" && Number.isFinite(v) ? v : null) : String(v ?? "");
  }
  return c;
}

/* ------------------------------------------------------------------------------------------------
 * §CONSTAT-ECOLE — Ce que la fiche d'une école en montre.
 * --------------------------------------------------------------------------------------------- */

/** Les rentrées connues d'une école, de la plus récente à la plus ancienne. */
export function constatsDe(constats: Constat[], uai: string): Constat[] {
  return constats.filter((c) => c.uai === uai).sort((a, b) => b.rentree.localeCompare(a.rentree));
}

/** Les maternelles qui alimentent cette école, pour une rentrée. */
export function alimenteePar(constats: Constat[], uai: string, rentree: string): Constat[] {
  return constats.filter((c) => c.rentree === rentree && c.alimente === uai).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/**
 * §CONSTAT-TER — Les territoires éducatifs ruraux d'Eure-et-Loir, désignés par une lettre dans le
 * constat. Une lettre inconnue s'affiche telle quelle.
 */
export const TERRITOIRES_RURAUX: Record<string, string> = { T: "Toury", A: "Authon-du-Perche", B: "Brezolles" };

export function territoireRural(lettre: string): string {
  const l = lettre.trim().toUpperCase();
  return TERRITOIRES_RURAUX[l] ? `${TERRITOIRES_RURAUX[l]} (${l})` : lettre;
}

/** Les niveaux, dans l'ordre de la scolarité. */
export const NIVEAUX: { cle: CleConstat; libelle: string; cycle: "mat" | "elem" | "ulis" }[] = [
  { cle: "tps", libelle: "TPS", cycle: "mat" },
  { cle: "ps", libelle: "PS", cycle: "mat" },
  { cle: "ms", libelle: "MS", cycle: "mat" },
  { cle: "gs", libelle: "GS", cycle: "mat" },
  { cle: "uema", libelle: "UEMA", cycle: "mat" },
  { cle: "cp", libelle: "CP", cycle: "elem" },
  { cle: "ce1", libelle: "CE1", cycle: "elem" },
  { cle: "ce2", libelle: "CE2", cycle: "elem" },
  { cle: "cm1", libelle: "CM1", cycle: "elem" },
  { cle: "cm2", libelle: "CM2", cycle: "elem" },
  { cle: "effULIS", libelle: "ULIS", cycle: "ulis" },
];

/** Le genre d'école, d'après le type du constat (E.M.PU, E.E.PU, E.P.PU, E.P.A…). */
export function genreEcole(type: string): "maternelle" | "elementaire" | "primaire" | "" {
  const t = type.toUpperCase().replace(/\s/g, "");
  if (t.startsWith("E.M")) return "maternelle";
  if (t.startsWith("E.E")) return "elementaire";
  if (t.startsWith("E.P")) return "primaire";
  return "";
}

/** Les niveaux à montrer : ceux de l'école, et tout niveau qui a des élèves. */
export function niveauxDe(c: Constat): { cle: CleConstat; libelle: string; cycle: string; effectif: number }[] {
  const g = genreEcole(c.type);
  return NIVEAUX.filter((n) => {
    const v = (c[n.cle] as number | null) ?? 0;
    if (v > 0) return true;
    // UEMA, ULIS et toute petite section : seulement s'il y a des élèves.
    if (n.cle === "uema" || n.cle === "effULIS" || n.cle === "tps") return false;
    return g === "primaire" || g === "" || (g === "maternelle" ? n.cycle === "mat" : n.cycle === "elem");
  }).map((n) => ({ ...n, effectif: (c[n.cle] as number | null) ?? 0 }));
}
