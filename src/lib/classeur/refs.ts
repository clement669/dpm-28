/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-REFS — Version 0.110.0 : les adresses d'un tableur (« B2 », « A1:C9 »), dans les deux sens.
 *
 * Partout dans le code, lignes et colonnes se comptent à partir de zéro ; seules les écritures montrées à
 * la personne, et celles des fichiers, commencent à 1 et à A.
 */
export const LIGNES_MAX = 1048576;
export const COLONNES_MAX = 16384;

/** Un rectangle de cellules, bornes comprises. */
export interface Plage {
  l1: number;
  c1: number;
  l2: number;
  c2: number;
}

/** La clé d'une cellule dans une feuille : un seul nombre, dans l'ordre de lecture. */
export const cle = (l: number, c: number) => l * COLONNES_MAX + c;
export const ligneDe = (k: number) => Math.floor(k / COLONNES_MAX);
export const colonneDe = (k: number) => k % COLONNES_MAX;

/** 0 → A, 26 → AA. */
export function lettres(c: number): string {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** A → 0, AA → 26. */
export function colonne(t: string): number {
  let n = 0;
  for (let i = 0; i < t.length; i++) n = n * 26 + (t.charCodeAt(i) & 31);
  return n - 1;
}

export const adresse = (l: number, c: number) => lettres(c) + (l + 1);

/** « A1:C9 », ou « A1 » pour une seule cellule. */
export const ecrirePlage = (p: Plage) => (p.l1 === p.l2 && p.c1 === p.c2 ? adresse(p.l1, p.c1) : `${adresse(p.l1, p.c1)}:${adresse(p.l2, p.c2)}`);

/** « A1 », « $A$1:C9 », « A:C », « 2:5 » → le rectangle (dans l'ordre), ou null. */
export function lirePlage(t: string): Plage | null {
  const m = /^\$?([A-Za-z]{1,3})?\$?(\d{1,7})?(?::\$?([A-Za-z]{1,3})?\$?(\d{1,7})?)?$/.exec(t.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const seul = !t.includes(":");
  if (seul && (!m[1] || !m[2])) return null;
  if (!seul && (Boolean(m[1]) !== Boolean(m[3]) || Boolean(m[2]) !== Boolean(m[4]))) return null;
  const c1 = m[1] ? colonne(m[1].toUpperCase()) : 0;
  const l1 = m[2] ? Number(m[2]) - 1 : 0;
  const c2 = seul ? c1 : m[3] ? colonne(m[3].toUpperCase()) : COLONNES_MAX - 1;
  const l2 = seul ? l1 : m[4] ? Number(m[4]) - 1 : LIGNES_MAX - 1;
  if (l1 < 0 || l2 < 0 || Math.max(l1, l2) >= LIGNES_MAX || Math.max(c1, c2) >= COLONNES_MAX) return null;
  return { l1: Math.min(l1, l2), c1: Math.min(c1, c2), l2: Math.max(l1, l2), c2: Math.max(c1, c2) };
}

export const dansPlage = (p: Plage, l: number, c: number) => l >= p.l1 && l <= p.l2 && c >= p.c1 && c <= p.c2;
export const seCroisent = (a: Plage, b: Plage) => a.l1 <= b.l2 && b.l1 <= a.l2 && a.c1 <= b.c2 && b.c1 <= a.c2;
export const contient = (a: Plage, b: Plage) => a.l1 <= b.l1 && a.l2 >= b.l2 && a.c1 <= b.c1 && a.c2 >= b.c2;

/** Ligne ou colonne : le sens d'une insertion ou d'une suppression. */
export type Axe = "l" | "c";
/** Des lignes ou des colonnes insérées avant `a` (n > 0), ou supprimées à partir de `a` (n < 0). */
export interface Decalage {
  axe: Axe;
  a: number;
  n: number;
}

/** Où va l'indice `i` après le décalage ; -1 s'il a été supprimé. */
export function decalerIndice(i: number, d: Decalage): number {
  if (i < d.a) return i;
  if (d.n > 0) return i + d.n;
  return i < d.a - d.n ? -1 : i + d.n;
}

/** Un intervalle après le décalage : il s'étend si l'on insère dedans, se réduit si l'on y supprime, null s'il disparaît. */
export function decalerIntervalle(i1: number, i2: number, d: Decalage, max: number): [number, number] | null {
  // Une colonne ou une ligne entière le reste.
  if (i1 === 0 && i2 === max - 1) return [i1, i2];
  if (d.n > 0) return [i1 >= d.a ? Math.min(max - 1, i1 + d.n) : i1, i2 >= d.a ? Math.min(max - 1, i2 + d.n) : i2];
  const fin = d.a - d.n; // premier indice gardé après la suppression
  if (i1 >= d.a && i2 < fin) return null;
  const n1 = i1 < d.a ? i1 : i1 < fin ? d.a : i1 + d.n;
  const n2 = i2 < d.a ? i2 : i2 < fin ? d.a - 1 : i2 + d.n;
  return [n1, n2];
}

export function decalerPlage(p: Plage, d: Decalage): Plage | null {
  if (d.axe === "l") {
    const r = decalerIntervalle(p.l1, p.l2, d, LIGNES_MAX);
    return r && { ...p, l1: r[0], l2: r[1] };
  }
  const r = decalerIntervalle(p.c1, p.c2, d, COLONNES_MAX);
  return r && { ...p, c1: r[0], c2: r[1] };
}
