/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-MODELE — Version 0.110.0 : un classeur en mémoire, tel que l'outil le garde. Les fichiers Excel et
 * LibreOffice en sont des traductions, à l'entrée (§CLASSEUR-LIRE-XLSX) et à la sortie (§CLASSEUR-ECRIRE-XLSX,
 * §CLASSEUR-ECRIRE-ODS).
 *
 * Une cellule porte ce qu'on a tapé (une valeur `v`, ou une formule `f` avec son dernier résultat dans `v`) et
 * un style. Les styles sont partagés : deux cellules de même allure ont le même objet (§CLASSEUR-STYLES), ce
 * qui rend la comparaison immédiate et le classeur léger. On ne modifie donc jamais un style ni une cellule en
 * place : on en pose une nouvelle.
 */
import type { SourceEcoles } from "./ecoles";
import { Plage } from "./refs";

/** Une erreur de calcul (« #N/A », « #DIV/0! »…), dans son écriture anglaise. */
export interface Erreur {
  e: string;
}
export type Valeur = string | number | boolean | Erreur | null;
export const estErreur = (v: unknown): v is Erreur => typeof v === "object" && v !== null && "e" in v;

/** Un trait de bordure : son genre (« thin », « medium », « double »…, les mots d'Excel) et sa couleur. */
export interface Trait {
  g: string;
  c?: string;
}
/** L'allure d'une cellule ; ce qui manque est l'allure par défaut du classeur. Couleurs : « RRGGBB ». */
export interface Style {
  police?: string;
  taille?: number;
  gras?: boolean;
  ital?: boolean;
  soul?: "single" | "double" | "singleAccounting" | "doubleAccounting";
  barre?: boolean;
  indice?: "superscript" | "subscript";
  coul?: string;
  fond?: string;
  /** Un motif de remplissage autre que l'aplat, et sa couleur. */
  motif?: string;
  motifCoul?: string;
  /** Le format d'affichage, dans l'écriture des fichiers (« #,##0.00 », « dd/mm/yyyy »). */
  fmt?: string;
  h?: "left" | "center" | "right" | "justify" | "fill" | "centerContinuous" | "distributed";
  v?: "top" | "center" | "justify" | "distributed";
  renvoi?: boolean;
  reduit?: boolean;
  retrait?: number;
  rot?: number;
  /** Bordures : haut, bas, gauche, droite, et les deux diagonales. */
  bh?: Trait;
  bb?: Trait;
  bg?: Trait;
  bd?: Trait;
  dm?: Trait;
  dd?: Trait;
  /** Modifiable dans une feuille protégée ; formule masquée. */
  libre?: boolean;
  masquee?: boolean;
}

/** Un morceau d'un texte aux allures mêlées. */
export interface Morceau {
  t: string;
  s?: Style;
}

export interface Cellule {
  v?: Valeur;
  /** La formule, dans l'écriture commune (§CLASSEUR-JETONS), sans signe égal. */
  f?: string;
  s?: Style;
  /** Le texte en morceaux, quand il mêle des allures ; `v` en garde le texte entier. */
  r?: Morceau[];
  /** Formule qui peut remplir plusieurs cases (FILTRE, UNIQUE, A1:A9*2…) : hauteur et largeur remplies la dernière fois. */
  mat?: [number, number];
  /** Un lien : adresse, ou « #Feuille!A1 ». */
  lien?: string;
  /** Une note accrochée à la cellule. */
  note?: { t: string; par?: string };
}

/** Une ligne ou une colonne : sa taille (points pour une ligne, caractères pour une colonne), son style. */
export interface Dim {
  t?: number;
  /** Hauteur calculée d'après le contenu, et non choisie. */
  auto?: true;
  cache?: true;
  s?: Style;
  /** Niveau de plan (groupes repliables). */
  niveau?: number;
}

export interface CritereFiltre {
  /** Colonne, comptée depuis le début du filtre. */
  c: number;
  /** Les textes gardés ; `vides` : les cases vides aussi. */
  valeurs?: string[];
  vides?: boolean;
  /** Ou une à deux conditions. */
  conditions?: { op: string; v: string }[];
  et?: boolean;
}
export interface Filtre {
  plage: Plage;
  criteres: CritereFiltre[];
}

/** Un tableau nommé d'Excel. `plage` comprend la ligne des titres et celle des totaux. */
export interface TableauNomme {
  nom: string;
  plage: Plage;
  /** `champ` (0.115.0) : la donnée de l'annuaire que montre la colonne (§CLASSEUR-ECOLES). */
  colonnes: { nom: string; formule?: string; total?: string; totalTexte?: string; totalFormule?: string; champ?: string }[];
  titres: boolean;
  totaux: boolean;
  filtre: CritereFiltre[] | null;
  style?: string;
  lignesAlternees?: boolean;
  colonnesAlternees?: boolean;
  premiere?: boolean;
  derniere?: boolean;
  /** 0.115.0 : les critères de la liste d'établissements, pour l'actualiser (§CLASSEUR-ECOLES-ACTUALISER). */
  source?: SourceEcoles;
}

/** 0.114.0 : des colonnes qu'on replie sous un bouton (§CLASSEUR-RABATS). `plie` : l'état pour qui n'y a pas encore touché. */
export interface Rabat {
  id: string;
  nom: string;
  c1: number;
  c2: number;
  plie?: true;
}

/** 0.120.0 : une vue enregistrée (§CLASSEUR-VUES). Lignes et colonnes se comptent depuis le début de la feuille. */
export interface VueFeuille {
  id: string;
  nom: string;
  /** Les colonnes masquées, par suites. */
  cachees: [number, number][];
  /** Les critères des filtres ; `l` : la ligne de titres du filtre. */
  criteres: (CritereFiltre & { l: number })[];
  /** L'étendue du filtre de la feuille, pour le reposer s'il a été retiré. */
  plage?: Plage;
  /** Les rabats repliés. */
  plies: string[];
}

/** 0.119.0 : un graphique posé sur la feuille (§CLASSEUR-GRAPHIQUE). */
export interface Graphique {
  id: string;
  genre: "colonnes" | "barres" | "courbe" | "secteurs";
  /** Les lignes de données, et la ligne des titres (-1 : aucune). */
  l1: number;
  l2: number;
  tete: number;
  /** Les lignes sont celles du tableau où il puise, même quand il grandit. */
  suit?: true;
  /** La colonne des étiquettes (-1 : le numéro de la ligne). */
  cat: number;
  /** Les colonnes de valeurs, chacune avec sa teinte, qu'elle garde. */
  series: { c: number; t: number }[];
  /** Une seule ligne par étiquette : total, moyenne ou nombre de lignes. */
  grouper?: "somme" | "moyenne" | "nombre";
  tri?: "desc" | "asc";
  empile?: true;
  /** Le nombre écrit sur chaque barre ou point. */
  valeurs?: true;
  /** Sans titre choisi, l'outil l'écrit d'après les colonnes. */
  titre?: string;
  /** Le coin haut gauche : une case, puis un décalage ; la taille, en pixels à 100 %. */
  l: number;
  c: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
}

/** Une règle de saisie : liste déroulante, nombre borné, date… */
export interface Validation {
  plages: Plage[];
  type: string;
  op?: string;
  f1?: string;
  f2?: string;
  videPermis?: boolean;
  sansFleche?: boolean;
  /** 0.113.0 : la case se dessine en case à cocher ou en bouton à bascule (§CLASSEUR-COCHER). */
  forme?: "case" | "bascule";
  /** Message d'erreur (titre, texte, sévérité) et d'invite. */
  erreur?: { titre?: string; texte?: string; genre?: string } | false;
  invite?: { titre?: string; texte?: string } | false;
}

/** Une mise en forme conditionnelle. */
export interface RegleMfc {
  type: string;
  op?: string;
  formules: string[];
  s?: Style;
  priorite: number;
  stop?: true;
  /** Attributs propres au type (« text », « rank », « percent », « timePeriod »…). */
  autres?: Record<string, string>;
  /** Échelle de couleurs, barres, icônes : les bornes et les couleurs. */
  bornes?: { type: string; val?: string }[];
  couleurs?: string[];
  icones?: string;
}
export interface MiseEnForme {
  plages: Plage[];
  regles: RegleMfc[];
}

/** Les réglages d'impression, dans les mots des fichiers Excel, gardés tels quels. */
export interface Impression {
  marges?: Record<string, string>;
  page?: Record<string, string>;
  options?: Record<string, string>;
  ajuster?: boolean;
  entete?: { attrs: Record<string, string>; textes: Record<string, string> };
  sautsLignes?: number[];
  sautsColonnes?: number[];
}

export interface Feuille {
  /** Un numéro qui ne change pas, même si la feuille est renommée. */
  id: string;
  nom: string;
  cel: Map<number, Cellule>;
  /** Les cases remplies par la formule d'une voisine : des résultats, jamais une saisie. */
  repandu: Map<number, Valeur>;
  ligs: Map<number, Dim>;
  cols: Map<number, Dim>;
  fusions: Plage[];
  tableaux: TableauNomme[];
  rabats?: Rabat[];
  graphiques?: Graphique[];
  vues?: VueFeuille[];
  valid: Validation[];
  mfc: MiseEnForme[];
  figer?: { l: number; c: number };
  filtre?: Filtre;
  onglet?: string;
  etat?: "hidden" | "veryHidden";
  sansQuadrillage?: true;
  zoom?: number;
  largeurDefaut?: number;
  hauteurDefaut?: number;
  hauteurImposee?: true;
  impression?: Impression;
  protection?: Record<string, string>;
  /** Le chemin de la feuille dans le fichier d'origine : pour y reprendre dessins et graphiques. */
  origine?: string;
}

export interface NomDefini {
  nom: string;
  /** La formule désignée, dans l'écriture commune. */
  f: string;
  /** Limité à une feuille (son id). */
  feuille?: string;
  cache?: true;
}

export interface Classeur {
  feuilles: Feuille[];
  noms: NomDefini[];
  /** L'allure par défaut (police et taille). */
  defaut: { police: string; taille: number };
}

export const nouvelleFeuille = (nom: string, id: string): Feuille => ({ id, nom, cel: new Map(), repandu: new Map(), ligs: new Map(), cols: new Map(), fusions: [], tableaux: [], valid: [], mfc: [] });
export const classeurVide = (): Classeur => ({ feuilles: [nouvelleFeuille("Feuille 1", "f1")], noms: [], defaut: { police: "Arial", taille: 10 } });

/** §CLASSEUR-STYLES — Un seul objet par allure. Un style vide n'existe pas (undefined). */
const connus = new Map<string, Style>();
export function style(s: Style | undefined | null): Style | undefined {
  if (!s) return undefined;
  const nu: Record<string, unknown> = {};
  for (const k of Object.keys(s).sort()) {
    const v = (s as Record<string, unknown>)[k];
    if (v !== undefined && v !== null && v !== false && v !== "" && !(k === "fmt" && /^general$/i.test(String(v)))) nu[k] = v;
  }
  const c = JSON.stringify(nu);
  if (c === "{}") return undefined;
  let r = connus.get(c);
  if (!r) connus.set(c, (r = Object.freeze(nu) as Style));
  return r;
}
/** Une allure, plus quelques changements (undefined efface). */
export const avecStyle = (s: Style | undefined, plus: Partial<Style>) => style({ ...s, ...plus });

/** Un texte de cellule, sans son dernier retour à la ligne ni caractères interdits dans un fichier. */
export const texteSain = (t: string) => t.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").slice(0, 32767);

/** La dernière ligne et la dernière colonne occupées (-1 si la feuille est vide). */
export function etendue(f: Feuille): { l: number; c: number } {
  let l = -1;
  let c = -1;
  for (const k of f.cel.keys()) {
    const li = Math.floor(k / 16384);
    const co = k % 16384;
    if (li > l) l = li;
    if (co > c) c = co;
  }
  for (const k of f.repandu.keys()) {
    l = Math.max(l, Math.floor(k / 16384));
    c = Math.max(c, k % 16384);
  }
  for (const p of f.fusions) {
    l = Math.max(l, p.l2);
    c = Math.max(c, p.c2);
  }
  return { l, c };
}

/** Un nom de feuille permis par Excel, et pas déjà pris. */
export function nomLibre(nom: string, pris: string[]): string {
  const propre = (nom.replace(/[[\]:*?/\\]/g, " ").replace(/^'+|'+$/g, "").trim() || "Feuille").slice(0, 31);
  const bas = new Set(pris.map((n) => n.toLocaleLowerCase("fr")));
  let n = propre;
  for (let i = 2; bas.has(n.toLocaleLowerCase("fr")); i++) n = `${propre.slice(0, 30 - String(i).length)} ${i}`;
  return n;
}
/** Pourquoi ce nom de feuille est refusé, ou "". */
export function refusNomFeuille(nom: string, autres: string[]): string {
  if (!nom.trim()) return "Donnez un nom à la feuille.";
  if (nom.length > 31) return "Un nom de feuille ne dépasse pas 31 caractères.";
  if (/[[\]:*?/\\]/.test(nom)) return "Excel refuse les signes [ ] : * ? / \\ dans un nom de feuille.";
  if (/^'|'$/.test(nom)) return "Un nom de feuille ne commence ni ne finit par une apostrophe.";
  if (autres.some((a) => a.toLocaleLowerCase("fr") === nom.trim().toLocaleLowerCase("fr"))) return "Une autre feuille porte déjà ce nom.";
  return "";
}
