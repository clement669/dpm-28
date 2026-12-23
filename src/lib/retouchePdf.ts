/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RETOUCHE-PDF — Version 0.100.0 : retoucher un PDF, pour corriger une date, un nom, un chiffre. Modifier
 * « en place » le texte d'un PDF n'est pas fiable (ses polices ne contiennent souvent que les lettres
 * utilisées) : on fait comme un correcteur soigneux. On choisit les mots à changer, on retape ; l'outil
 * efface l'ancien texte sous la couleur du papier et pose le nouveau, dans une police proche, à la
 * même taille, sur la même ligne, dans la couleur de l'encre d'origine.
 *
 * Ce fichier ne dépend pas du navigateur (testable).
 */

export type Famille = "sans" | "serif" | "mono";
export interface Style {
  famille: Famille;
  gras: boolean;
  italique: boolean;
}
export type Couleur = [number, number, number];

/** Un mot de la page, en part de la page vue (0 à 1, depuis le coin haut gauche). */
export interface MotRetouche {
  texte: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** La ligne de base (le bas des lettres sans jambage), en part de la hauteur. */
  base: number;
  /** La taille du texte, en points. */
  taille: number;
  style: Style;
}

/** Une retouche : la zone effacée, le nouveau texte et sa mise en forme. */
export interface Retouche {
  id: string;
  page: number;
  /** Le début du nouveau texte (part de la largeur) : là où commençait l'ancien. */
  tx: number;
  /** La zone à effacer (part de la page). */
  x: number;
  y: number;
  l: number;
  h: number;
  base: number;
  ancien: string;
  texte: string;
  taille: number;
  style: Style;
  encre: Couleur;
  fond: Couleur;
}

/**
 * La police la plus proche d'après son nom dans le PDF (« ABCDEF+TimesNewRomanPS-BoldMT ») et la
 * famille que donne le lecteur de PDF (« serif », « sans-serif », « monospace »).
 */
export function styleDePolice(nom: string, famille = ""): Style {
  const n = nom.replace(/^[A-Z]{6}\+/, "");
  const serif = /times|georgia|garamond|cambria|book ?antiqua|palatino|serif(?!.*sans)|roman|minion|caslon|century/i.test(n) && !/sans/i.test(n);
  const mono = /courier|mono|consol|lucida ?console/i.test(n);
  return {
    famille: mono || /monospace/i.test(famille) ? "mono" : serif || (/^serif$/i.test(famille) && !/sans|arial|helvet|calibri|marianne|verdana|tahoma/i.test(n)) ? "serif" : "sans",
    gras: /bold|black|heavy|semibold|demi|,b\b|-b\b/i.test(n),
    italique: /italic|oblique|,i\b|-i\b/i.test(n),
  };
}

/** Les mots dans l'ordre de lecture : ligne par ligne (mêmes hauteurs à peu près), de gauche à droite. */
export function ordreDeLecture<T extends { x0: number; y0: number; y1: number }>(mots: T[]): T[] {
  return [...mots].sort((a, b) => {
    const ha = a.y1 - a.y0;
    const hb = b.y1 - b.y0;
    const memeLigne = Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) < Math.min(ha, hb) * 0.5;
    return memeLigne ? a.x0 - b.x0 : a.y0 - b.y0;
  });
}

/** Les mots de `a` à `b` (inclus), dans l'ordre de lecture, d'une même ligne seulement. */
export function motsEntre<T extends { x0: number; y0: number; y1: number }>(mots: T[], a: T, b: T): T[] {
  const ordre = ordreDeLecture(mots);
  let i = ordre.indexOf(a);
  let j = ordre.indexOf(b);
  if (i < 0 || j < 0) return [a];
  if (i > j) [i, j] = [j, i];
  const h = a.y1 - a.y0;
  return ordre.slice(i, j + 1).filter((m) => Math.abs((m.y0 + m.y1) / 2 - (a.y0 + a.y1) / 2) < h * 0.6);
}

/** Les mots d'une ligne : tous ceux à la hauteur de `m`. */
export function ligneDe<T extends { x0: number; y0: number; y1: number }>(mots: T[], m: T): T[] {
  const h = m.y1 - m.y0;
  return ordreDeLecture(mots.filter((x) => Math.abs((x.y0 + x.y1) / 2 - (m.y0 + m.y1) / 2) < h * 0.6));
}

/** Le texte et le cadre de plusieurs mots (une sélection). */
export function selection(mots: MotRetouche[]) {
  const o = ordreDeLecture(mots);
  return {
    texte: o.map((m) => m.texte).join(" "),
    x0: Math.min(...o.map((m) => m.x0)),
    y0: Math.min(...o.map((m) => m.y0)),
    x1: Math.max(...o.map((m) => m.x1)),
    y1: Math.max(...o.map((m) => m.y1)),
    base: o.map((m) => m.base).sort((a, b) => a - b)[Math.floor(o.length / 2)],
    // La taille la plus fréquente (un mot en exposant ne la change pas).
    taille: o.map((m) => m.taille).sort((a, b) => a - b)[Math.floor(o.length / 2)],
    style: o[0].style,
  };
}

/**
 * Le papier et l'encre d'une zone d'image (RVBA, en points d'image) : le papier, la couleur la plus
 * fréquente sur le pourtour de la zone (un scan est rarement tout blanc) ; l'encre, la moyenne des
 * points les plus foncés de l'intérieur (un texte bleu reste bleu).
 */
export function papierEtEncre(d: Uint8ClampedArray, L: number, H: number, z: { x: number; y: number; l: number; h: number }): { fond: Couleur; encre: Couleur } {
  const x0 = Math.max(0, Math.floor(z.x));
  const y0 = Math.max(0, Math.floor(z.y));
  const x1 = Math.min(L - 1, Math.ceil(z.x + z.l));
  const y1 = Math.min(H - 1, Math.ceil(z.y + z.h));
  const tour: number[][] = [];
  const dedans: number[][] = [];
  const point = (x: number, y: number) => {
    const i = (y * L + x) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const bord = x - x0 < 2 || x1 - x < 2 || y - y0 < 2 || y1 - y < 2;
      (bord ? tour : dedans).push(point(x, y));
    }
  const clair = (p: number[]) => p[0] + p[1] + p[2];
  // Le papier : la médiane des points du pourtour, les plus clairs d'abord (on évite une lettre voisine).
  const t = [...tour].sort((a, b) => clair(b) - clair(a));
  const papier = t.slice(0, Math.max(1, Math.ceil(t.length * 0.6)));
  const mediane = (k: number) => papier.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(papier.length / 2)];
  const fond: Couleur = papier.length ? [mediane(0), mediane(1), mediane(2)] : [255, 255, 255];
  const f = [...dedans].sort((a, b) => clair(a) - clair(b));
  const fonces = f.slice(0, Math.max(1, Math.ceil(f.length * 0.08))).filter((p) => clair(fond) - clair(p) > 120);
  const moyenne = (k: number) => Math.round(fonces.reduce((s, p) => s + p[k], 0) / fonces.length);
  // Sans encre franche (une zone vide), le noir.
  const encre: Couleur = fonces.length ? [moyenne(0), moyenne(1), moyenne(2)] : [0, 0, 0];
  return { fond, encre };
}

/**
 * La taille d'un texte reconnu sur un scan, d'après la hauteur de sa ligne : celle-ci va du haut des
 * majuscules au bas des jambages, soit un peu moins que la taille du corps.
 */
export const tailleDeLigne = (hauteurPt: number) => Math.round(hauteurPt * 0.96 * 2) / 2;

/** Un identifiant de retouche. */
export const idRetouche = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Ce que le nouveau texte dépasse de l'ancien, en millimètres (0 s'il tient). */
export function depassement(largeurNouveau: number, largeurAncienne: number, ptParMm = 72 / 25.4): number {
  const d = (largeurNouveau - largeurAncienne) / ptParMm;
  return d > 0.5 ? Math.round(d) : 0;
}
