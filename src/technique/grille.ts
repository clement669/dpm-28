/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NUMERISATION-GRILLE — Version 0.21.8 : les traits d'un tableau, repérés sur l'image d'une page.
 *
 * La plupart des tableaux administratifs ont leurs filets. On les cherche directement sur l'image
 * (redressée au préalable, §NUMERISATION-REDRESSER) : une rangée de pixels sombres presque
 * continue sur une bonne longueur est un trait horizontal, une colonne de même un trait vertical.
 * Le tableau retenu est le plus grand ensemble de traits horizontaux reliés par des traits
 * verticaux. Pour chaque case, on regarde ensuite si ses bords sont vraiment tracés : un bord
 * absent fusionne deux cases (§EXTRACTION-GRILLE). Sans filets, l'outil revient à l'alignement des
 * mots (§EXTRACTION-TABLEAU).
 */
import type { Grille } from "../lib/extraction";

const SOMBRE = 150; // niveau de gris sous lequel un pixel est de l'encre
const TROU = 4; // interruption tolérée dans un trait (pixels)
const BANDE = 4; // demi-épaisseur de la bande où l'on cherche un trait

/** L'image en « encre ou pas », pixel par pixel. */
function encre(c: HTMLCanvasElement): { n: Uint8Array; l: number; h: number } {
  const l = c.width;
  const h = c.height;
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, l, h).data;
  const n = new Uint8Array(l * h);
  for (let k = 0, p = 0; k < n.length; k++, p += 4) n[k] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000 < SOMBRE ? 1 : 0;
  return { n, l, h };
}

/** Le plus long trait d'une suite de pixels (interruptions courtes tolérées) : sa longueur, son début, sa fin. */
function plusLong(lire: (k: number) => number, longueur: number): { lg: number; a: number; b: number } {
  let meilleur = { lg: 0, a: 0, b: 0 };
  let debut = -1;
  let dernier = -1;
  for (let k = 0; k < longueur; k++) {
    if (!lire(k)) continue;
    if (debut < 0 || k - dernier > TROU + 1) debut = k;
    dernier = k;
    if (dernier - debut + 1 > meilleur.lg) meilleur = { lg: dernier - debut + 1, a: debut, b: dernier };
  }
  return meilleur;
}

interface Trait {
  pos: number;
  a: number;
  b: number;
}

/** Des lignes (ou colonnes) voisines qui portent le même trait épais n'en font qu'un. */
function regrouper(candidats: Trait[]): Trait[] {
  const sortie: { pos: number[]; a: number; b: number }[] = [];
  for (const t of candidats) {
    const d = sortie[sortie.length - 1];
    if (d && t.pos - d.pos[d.pos.length - 1] <= 3) {
      d.pos.push(t.pos);
      d.a = Math.min(d.a, t.a);
      d.b = Math.max(d.b, t.b);
    } else sortie.push({ pos: [t.pos], a: t.a, b: t.b });
  }
  return sortie.map((d) => ({ pos: Math.round(d.pos.reduce((s, x) => s + x, 0) / d.pos.length), a: d.a, b: d.b }));
}

/** Part des positions de [a, b] où la bande autour du trait contient de l'encre. */
function couverture(e: { n: Uint8Array; l: number; h: number }, horizontal: boolean, pos: number, a: number, b: number): number {
  if (b <= a) return 0;
  let pleins = 0;
  for (let k = a; k <= b; k++) {
    let vu = 0;
    for (let d = -BANDE; d <= BANDE && !vu; d++) {
      const q = pos + d;
      if (horizontal) vu = q >= 0 && q < e.h ? e.n[q * e.l + k] : 0;
      else vu = q >= 0 && q < e.l ? e.n[k * e.l + q] : 0;
    }
    pleins += vu;
  }
  return pleins / (b - a + 1);
}

export function detecterGrille(c: HTMLCanvasElement): Grille | null {
  const e = encre(c);
  const { l, h } = e;
  const horizontaux = regrouper(
    Array.from({ length: h }, (_, y) => ({ pos: y, ...plusLong((x) => e.n[y * l + x], l) }))
      .filter((t) => t.lg >= 0.2 * l)
      .map(({ pos, a, b }) => ({ pos, a, b })),
  );
  const verticaux = regrouper(
    Array.from({ length: l }, (_, x) => ({ pos: x, ...plusLong((y) => e.n[y * l + x], h) }))
      .filter((t) => t.lg >= 0.06 * h)
      .map(({ pos, a, b }) => ({ pos, a, b })),
  );
  if (horizontaux.length < 2 || verticaux.length < 2) return null;

  // Deux traits horizontaux voisins sont du même tableau s'ils sont reliés par au moins deux
  // traits verticaux. On garde la plus longue suite ainsi reliée.
  const relies = (t: Trait, u: Trait) =>
    verticaux.filter((v) => v.a <= t.pos + 2 * BANDE && v.b >= u.pos - 2 * BANDE && v.pos >= Math.max(t.a, u.a) - 2 * BANDE && v.pos <= Math.min(t.b, u.b) + 2 * BANDE).length >= 2;
  let meilleur: [number, number] = [0, 0];
  let debut = 0;
  for (let k = 1; k < horizontaux.length; k++) {
    if (!relies(horizontaux[k - 1], horizontaux[k])) debut = k;
    else if (k - debut > meilleur[1] - meilleur[0]) meilleur = [debut, k];
  }
  if (meilleur[1] === meilleur[0]) return null;
  let hs = horizontaux.slice(meilleur[0], meilleur[1] + 1);
  // Un cadre accolé au-dessus ou au-dessous (coordonnées, signatures) a des traits plus courts que
  // ceux du tableau : ses traits sont écartés, le tableau commence au premier trait de toute sa largeur.
  const largeur = Math.max(...hs.map((t) => t.b)) - Math.min(...hs.map((t) => t.a));
  while (hs.length > 2 && hs[0].b - hs[0].a < 0.8 * largeur) hs = hs.slice(1);
  while (hs.length > 2 && hs[hs.length - 1].b - hs[hs.length - 1].a < 0.8 * largeur) hs = hs.slice(0, -1);
  const haut = hs[0].pos;
  const bas = hs[hs.length - 1].pos;
  const gauche = Math.min(...hs.map((t) => t.a));
  const droite = Math.max(...hs.map((t) => t.b));
  // Les traits verticaux du tableau : dans sa largeur, et tracés sur au moins une de ses rangées.
  const vs = verticaux.filter((v) => v.pos >= gauche - 2 * BANDE && v.pos <= droite + 2 * BANDE && v.b > haut + BANDE && v.a < bas - BANDE);
  if (vs.length < 2) return null;
  const H = hs.map((t) => t.pos);
  const V = vs.map((t) => t.pos);
  const marge = 2 * BANDE + 2;
  const murV = H.slice(0, -1).map((y, i) => V.map((x, j) => j === 0 || j === V.length - 1 || couverture(e, false, x, y + marge, H[i + 1] - marge) >= 0.75));
  const murH = H.map((y, i) => V.slice(0, -1).map((x, j) => i === 0 || i === H.length - 1 || couverture(e, true, y, x + marge, V[j + 1] - marge) >= 0.75));
  return { h: H, v: V, murV, murH };
}
