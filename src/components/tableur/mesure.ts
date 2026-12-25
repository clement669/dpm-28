/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GRILLE-MESURE — Version 0.111.0 : la largeur des textes, telle que le navigateur les dessinera : pour savoir
 * si un nombre tient dans sa colonne, régler une largeur au contenu, et calculer la hauteur d'un texte qui
 * va à la ligne.
 */
import { zonesFiltre } from "../../lib/classeur/trierFiltrer";
import { echelleDe, HAUTEUR_DEFAUT } from "../../lib/classeur/axes";
import { montrer } from "../../lib/classeur/formats";
import { Cellule, Classeur, Feuille, Style } from "../../lib/classeur/modele";
import { valeurDe } from "../../lib/classeur/parcourir";
import { cle, COLONNES_MAX, dansPlage } from "../../lib/classeur/refs";

const SECOURS: Record<string, string> = { calibri: "Carlito", cambria: "Caladea", arial: '"Liberation Sans"', "times new roman": '"Liberation Serif"', "courier new": '"Liberation Mono"' };
/** La police demandée, puis ses jumelles libres (mêmes largeurs) là où elle n'est pas installée. */
export const famille = (police: string) => `"${police.replace(/["\\]/g, "")}", ${SECOURS[police.toLowerCase()] ? `${SECOURS[police.toLowerCase()]}, ` : ""}${/times|cambria|garamond|georgia/i.test(police) ? "serif" : "Arial, sans-serif"}`;
export const pixels = (points: number) => (points * 4) / 3;
export const policeCss = (s: Style | undefined, d: Classeur["defaut"]) => `${s?.ital ? "italic " : ""}${s?.gras ? "700 " : ""}${pixels(s?.taille ?? d.taille)}px ${famille(s?.police ?? d.police)}`;

let pinceau: CanvasRenderingContext2D | null = null;
const connues = new Map<string, number>();
export function mesurer(texte: string, police: string): number {
  const k = `${police}|${texte}`;
  let w = connues.get(k);
  if (w === undefined) {
    pinceau ??= document.createElement("canvas").getContext("2d")!;
    pinceau.font = police;
    w = pinceau.measureText(texte).width;
    if (connues.size > 50000) connues.clear();
    connues.set(k, w);
  }
  return w;
}
/** Combien de lignes prend ce texte dans cette largeur. */
function lignes(texte: string, police: string, w: number): number {
  let n = 0;
  for (const para of texte.split("\n")) {
    n++;
    let x = 0;
    for (const mot of para.split(/(?<= )/)) {
      const m = mesurer(mot.trimEnd(), police);
      if (x > 0 && x + m > w) {
        n++;
        x = 0;
      }
      if (m > w) n += Math.ceil(m / w) - 1;
      x += mesurer(mot, police);
    }
  }
  return n;
}

const hauteurs = new WeakMap<Cellule, { w: number; t: string; h: number }>();
/** §GRILLE-HAUTEURS — Les lignes que leur contenu oblige à grandir : texte à la ligne, police plus grande. */
export function hauteursAuto(f: Feuille, d: Classeur["defaut"]): Map<number, number> {
  const r = new Map<number, number>();
  const largeurs = echelleDe(f, "c");
  for (const [k, x] of f.cel) {
    const s = x.s;
    if (!s || (!s.renvoi && !((s.taille ?? 0) > d.taille))) continue;
    const l = Math.floor(k / COLONNES_MAX);
    const c = k % COLONNES_MAX;
    const dim = f.ligs.get(l);
    if (dim?.cache || (dim?.t !== undefined && !dim.auto)) continue;
    const v = valeurDe(f, l, c);
    if (v === null || v === "" || f.fusions.some((p) => dansPlage(p, l, c))) continue;
    const w = largeurs.taille(c) - 7;
    const t = montrer(v, s.fmt).t;
    let y = hauteurs.get(x);
    if (!y || y.w !== w || y.t !== t) {
      const px = pixels(s.taille ?? d.taille);
      y = { w, t, h: Math.ceil((s.renvoi && !s.rot && w > 4 ? lignes(t, policeCss(s, d), w) : 1) * px * 1.25 + 3) };
      hauteurs.set(x, y);
    }
    if (y.h > (r.get(l) ?? HAUTEUR_DEFAUT)) r.set(l, y.h);
  }
  return r;
}

/** La largeur que réclame le contenu d'une colonne (en pixels), ou null si elle est vide. */
export function largeurAuContenu(f: Feuille, c: number, d: Classeur["defaut"]): number | null {
  let max = 0;
  const titres = new Set(zonesFiltre(f).map((z) => z.plage.l1));
  const voir = (k: number) => {
    if (k % COLONNES_MAX !== c) return;
    const l = Math.floor(k / COLONNES_MAX);
    if (f.ligs.get(l)?.cache || f.fusions.some((p) => p.c1 !== p.c2 && dansPlage(p, l, c))) return;
    const s = f.cel.get(k)?.s;
    const v = valeurDe(f, l, c);
    if (v === null || v === "" || s?.rot) return;
    const p = policeCss(s, d);
    for (const t of montrer(v, s?.fmt).t.split("\n")) max = Math.max(max, mesurer(t, p) + (s?.retrait ?? 0) * 9 + (titres.has(l) ? 18 : 0));
  };
  for (const k of f.cel.keys()) voir(k);
  for (const k of f.repandu.keys()) if (!f.cel.has(k)) voir(cle(Math.floor(k / COLONNES_MAX), k % COLONNES_MAX));
  return max ? Math.min(600, Math.ceil(max) + 9) : null;
}
