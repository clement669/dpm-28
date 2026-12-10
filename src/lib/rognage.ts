/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ROGNAGE — Version 0.44.0 : les calculs du rognage d'un PDF (outil « Rogner un PDF »,
 * §BOITE-ROGNER), sans rien dessiner : ils se testent seuls (§TESTS-0-44).
 *
 * Un cadre se donne en fractions de la page telle qu'on la voit à l'écran (déjà pivotée, déjà
 * rognée si elle l'était) : gauche, haut, droite, bas, de 0 à 1, l'origine en haut à gauche.
 * Un PDF, lui, compte en points depuis le coin bas gauche de la page non pivotée : il faut donc
 * défaire la rotation d'affichage puis retourner l'axe vertical.
 */

export interface Cadre {
  g: number;
  h: number;
  d: number;
  b: number;
}

/** La page entière. */
export const PAGE_ENTIERE: Cadre = { g: 0, h: 0, d: 1, b: 1 };

/** Le plus petit côté qu'un cadre peut garder (5 % de la page) : un rognage ne vide jamais la page. */
export const COTE_MINIMAL = 0.05;

/** Un cadre remis dans la page, dans le bon sens, et pas plus petit que le minimum. */
export function cadreValide(c: Cadre): Cadre {
  const borne = (v: number, defaut: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : defaut);
  const [g0, h0, d0, b0] = [borne(c.g, 0), borne(c.h, 0), borne(c.d, 1), borne(c.b, 1)];
  let g = Math.min(g0, d0);
  let d = Math.max(g0, d0);
  let h = Math.min(h0, b0);
  let b = Math.max(h0, b0);
  if (d - g < COTE_MINIMAL) [g, d] = g + COTE_MINIMAL <= 1 ? [g, g + COTE_MINIMAL] : [1 - COTE_MINIMAL, 1];
  if (b - h < COTE_MINIMAL) [h, b] = h + COTE_MINIMAL <= 1 ? [h, h + COTE_MINIMAL] : [1 - COTE_MINIMAL, 1];
  return { g, h, d, b };
}

/** Vrai si le cadre garde (presque) toute la page : rien à rogner. */
export const estPageEntiere = (c: Cadre) => c.g < 0.002 && c.h < 0.002 && c.d > 0.998 && c.b > 0.998;

/** Le cadre qui contient tous les autres (pour un même cadre sur toutes les pages). */
export function union(cadres: Cadre[]): Cadre {
  if (!cadres.length) return PAGE_ENTIERE;
  return {
    g: Math.min(...cadres.map((c) => c.g)),
    h: Math.min(...cadres.map((c) => c.h)),
    d: Math.max(...cadres.map((c) => c.d)),
    b: Math.max(...cadres.map((c) => c.b)),
  };
}

/**
 * Le cadre vu à l'écran, ramené à la page non pivotée (toujours en fractions, origine en haut à
 * gauche). `rotation` est la rotation d'affichage du PDF, en degrés dans le sens horaire.
 */
export function defairePivotement(c: Cadre, rotation: number): Cadre {
  const r = (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
  if (r === 90) return { g: c.h, h: 1 - c.d, d: c.b, b: 1 - c.g };
  if (r === 180) return { g: 1 - c.d, h: 1 - c.b, d: 1 - c.g, b: 1 - c.h };
  if (r === 270) return { g: 1 - c.b, h: c.g, d: 1 - c.h, b: c.d };
  return { ...c };
}

export interface Boite {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * La nouvelle zone visible de la page, en points PDF : le cadre vu à l'écran, posé dans la zone
 * visible actuelle (`visible`, la CropBox du PDF) d'une page pivotée de `rotation` degrés.
 */
export function boiteRognee(c: Cadre, visible: Boite, rotation: number): Boite {
  const u = defairePivotement(cadreValide(c), rotation);
  const gauche = visible.x + u.g * visible.width;
  const droite = visible.x + u.d * visible.width;
  const haut = visible.y + (1 - u.h) * visible.height;
  const bas = visible.y + (1 - u.b) * visible.height;
  return { x: gauche, y: bas, width: droite - gauche, height: haut - bas };
}

/**
 * Les marges blanches d'une page dessinée en niveaux de gris (`l` × `h` points) : le cadre qui
 * enserre tout ce qui n'est pas du papier, avec une petite marge autour (`marge`, en fraction).
 * Un point compte comme encre s'il est nettement plus sombre que le papier (seuil 235 sur 255) ;
 * une ligne ou une colonne ne compte que si elle en porte au moins 3 points (et 0,5 % de sa
 * longueur) : une poussière de scan ne retient pas le cadre. Page blanche : la page entière.
 */
export function margesBlanches(gris: Uint8Array | Uint8ClampedArray, l: number, h: number, marge = 0.015, seuil = 235): Cadre {
  const parLigne = new Uint32Array(h);
  const parColonne = new Uint32Array(l);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      if (gris[y * l + x] < seuil) {
        parLigne[y]++;
        parColonne[x]++;
      }
    }
  }
  const minLigne = Math.max(3, Math.round(l * 0.005));
  const minColonne = Math.max(3, Math.round(h * 0.005));
  let haut = 0;
  while (haut < h && parLigne[haut] < minLigne) haut++;
  if (haut === h) return PAGE_ENTIERE;
  let bas = h - 1;
  while (bas > haut && parLigne[bas] < minLigne) bas--;
  let gauche = 0;
  while (gauche < l && parColonne[gauche] < minColonne) gauche++;
  let droite = l - 1;
  while (droite > gauche && parColonne[droite] < minColonne) droite--;
  if (gauche >= l) return PAGE_ENTIERE;
  return cadreValide({ g: gauche / l - marge, h: haut / h - marge, d: (droite + 1) / l + marge, b: (bas + 1) / h + marge });
}

/** Le cadre déplacé par un de ses coins (0 haut gauche, 1 haut droit, 2 bas droit, 3 bas gauche). */
export function deplacerCoin(c: Cadre, coin: number, x: number, y: number): Cadre {
  const n = { ...c };
  if (coin === 0 || coin === 3) n.g = Math.min(x, c.d - COTE_MINIMAL);
  else n.d = Math.max(x, c.g + COTE_MINIMAL);
  if (coin === 0 || coin === 1) n.h = Math.min(y, c.b - COTE_MINIMAL);
  else n.b = Math.max(y, c.h + COTE_MINIMAL);
  return cadreValide(n);
}

/** Le cadre déplacé tout entier, sans sortir de la page. */
export function deplacerCadre(c: Cadre, dx: number, dy: number): Cadre {
  const l = c.d - c.g;
  const h = c.b - c.h;
  const g = Math.min(1 - l, Math.max(0, c.g + dx));
  const t = Math.min(1 - h, Math.max(0, c.h + dy));
  return { g, h: t, d: g + l, b: t + h };
}

/** Les coins d'un cadre, dans l'ordre des poignées. */
export const coinsDuCadre = (c: Cadre) => [
  { x: c.g, y: c.h },
  { x: c.d, y: c.h },
  { x: c.d, y: c.b },
  { x: c.g, y: c.b },
];
