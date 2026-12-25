/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-AXES — Version 0.111.0 : où commence chaque ligne et chaque colonne de la grille, en pixels, sans
 * parcourir le million de lignes d'une feuille : seules les tailles qui sortent de l'ordinaire comptent.
 */
import { Dim, Feuille } from "./modele";
import { Axe, COLONNES_MAX, LIGNES_MAX } from "./refs";

export class Echelle {
  /** Les indices hors norme, dans l'ordre, et leur décalage cumulé (après eux). */
  private i: number[] = [];
  private t: number[] = [];
  private cumul: number[] = [];
  constructor(
    readonly defaut: number,
    tailles: Iterable<[number, number]>,
  ) {
    let d = 0;
    for (const [i, t] of [...tailles].sort((a, b) => a[0] - b[0])) {
      if (t === defaut) continue;
      d += t - defaut;
      this.i.push(i);
      this.t.push(t);
      this.cumul.push(d);
    }
  }
  /** Combien d'indices hors norme avant celui-ci. */
  private avant(i: number): number {
    let a = 0;
    let b = this.i.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.i[m] < i) a = m + 1;
      else b = m;
    }
    return a;
  }
  debut(i: number): number {
    const n = this.avant(i);
    return i * this.defaut + (n ? this.cumul[n - 1] : 0);
  }
  taille(i: number): number {
    const n = this.avant(i);
    return this.i[n] === i ? this.t[n] : this.defaut;
  }
  /** L'indice qui occupe cette position (une ligne cachée n'en occupe aucune). */
  a(x: number): number {
    if (x <= 0) {
      let i = 0;
      while (this.taille(i) === 0 && i < LIGNES_MAX) i++;
      return i;
    }
    let a = 0;
    let b = Math.max(1, LIGNES_MAX);
    while (a < b - 1) {
      const m = (a + b) >> 1;
      if (this.debut(m) <= x) a = m;
      else b = m;
    }
    return a;
  }
}

/** Les pixels d'une largeur de colonne d'Excel (en caractères), et l'inverse. */
export const pixelsColonne = (t: number) => Math.max(0, Math.trunc(((256 * t + Math.trunc(128 / 7)) / 256) * 7));
export const largeurDe = (px: number) => Math.round((px / 7) * 256) / 256;
/** Les pixels d'une hauteur de ligne (en points), et l'inverse. */
export const pixelsLigne = (t: number) => Math.round((t * 4) / 3);
export const hauteurDe = (px: number) => Math.round(px * 0.75 * 100) / 100;
export const LARGEUR_DEFAUT = 80;
export const HAUTEUR_DEFAUT = 20;

export const pixelsDim = (axe: Axe, d: Dim | undefined, defaut: number) => (d?.cache ? 0 : d?.t === undefined ? defaut : axe === "c" ? pixelsColonne(d.t) : pixelsLigne(d.t));
/** §CLASSEUR-AXES-FEUILLE — L'échelle d'une feuille ; `auto` : les hauteurs que le contenu réclame (texte sur plusieurs lignes) ; `zoom` : 1 pour 100 %. */
export function echelleDe(f: Feuille, axe: Axe, auto?: Map<number, number>, zoom = 1, replies: { c1: number; c2: number }[] = []): Echelle {
  const defaut = axe === "c" ? (f.largeurDefaut ? pixelsColonne(f.largeurDefaut) : LARGEUR_DEFAUT) : f.hauteurDefaut ? pixelsLigne(f.hauteurDefaut) : HAUTEUR_DEFAUT;
  const t = new Map<number, number>();
  auto?.forEach((h, i) => h > defaut && t.set(i, h));
  (axe === "c" ? f.cols : f.ligs).forEach((d, i) => {
    if (d.cache || (d.t !== undefined && !(d.auto && auto?.has(i)))) t.set(i, pixelsDim(axe, d, defaut));
  });
  // 0.114.0 : les colonnes d'un rabat plié ne prennent pas de place (§CLASSEUR-RABATS).
  if (axe === "c") for (const r of replies) for (let c = r.c1; c <= r.c2; c++) t.set(c, 0);
  if (zoom === 1) return new Echelle(defaut, t);
  return new Echelle(Math.round(defaut * zoom), [...t].map(([i, x]) => [i, x && Math.max(1, Math.round(x * zoom))]));
}

/** La prochaine ligne ou colonne visible dans ce sens ; la même s'il n'y en a plus. */
export function voisinVisible(e: Echelle, axe: Axe, i: number, sens: 1 | -1): number {
  const max = (axe === "l" ? LIGNES_MAX : COLONNES_MAX) - 1;
  let j = i + sens;
  while (j >= 0 && j <= max && e.taille(j) === 0) j += sens;
  return j < 0 || j > max ? i : j;
}
