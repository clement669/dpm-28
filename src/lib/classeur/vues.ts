/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-VUES — Version 0.120.0 : les vues enregistrées d'une feuille. Une vue retient, sous un nom, les filtres,
 * les colonnes masquées et les rabats repliés. Elle ne retient pas le tri : trier déplace les lignes de tout le monde.
 */
import type { Dim, Feuille, Filtre, VueFeuille } from "./modele";
import type { Op, Reglages } from "./operations";
import { COLONNES_MAX, dansPlage, Decalage, decalerIndice, decalerIntervalle, decalerPlage, Plage, seCroisent } from "./refs";
import { corps } from "./tableaux";
import { cacheePar, lignesFiltrees, zonesFiltre } from "./trierFiltrer";

type Etat = Omit<VueFeuille, "id" | "nom">;

/** Des numéros rangés en suites : 3, 4, 5, 9 donne [3, 5], [9, 9]. */
function suites(ns: number[]): [number, number][] {
  const r: [number, number][] = [];
  for (const n of [...new Set(ns)].sort((a, b) => a - b)) {
    const d = r[r.length - 1];
    if (d && d[1] === n - 1) d[1] = n;
    else r.push([n, n]);
  }
  return r;
}
/** Deux suites qui se touchent n'en font qu'une. */
const joindre = (xs: [number, number][]) =>
  [...xs].sort((a, b) => a[0] - b[0]).reduce<[number, number][]>((r, [a, b]) => (r.length && r[r.length - 1][1] >= a - 1 ? [...r.slice(0, -1), [r[r.length - 1][0], Math.max(b, r[r.length - 1][1])]] : [...r, [a, b]]), []);
const dedans = (s: [number, number][], c: number) => s.some(([a, b]) => c >= a && c <= b);

/** Ce que la feuille montre en ce moment. `plies` : les rabats repliés à l'écran. */
export function etatVue(f: Feuille, plies: string[]): Etat {
  const criteres = zonesFiltre(f).flatMap((z) => z.criteres.map((x) => ({ ...x, c: z.plage.c1 + x.c, l: z.plage.l1 })));
  return {
    cachees: suites([...f.cols].filter(([, x]) => x.cache).map(([c]) => c)),
    criteres,
    ...(f.filtre?.criteres.length ? { plage: f.filtre.plage } : {}),
    plies: [...plies].sort(),
  };
}
const empreinte = (f: Feuille, v: Etat) =>
  JSON.stringify([joindre(v.cachees), [...v.criteres].sort((a, b) => a.l - b.l || a.c - b.c).map((x) => [x.l, x.c, x.valeurs && [...x.valeurs].sort(), Boolean(x.vides), x.conditions, Boolean(x.et)]), v.plies.filter((id) => f.rabats?.some((r) => r.id === id)).sort()]);
export const VIDE: Etat = { cachees: [], criteres: [], plies: [] };
/** Cette vue est-elle celle qu'on a sous les yeux ? */
export const memeVue = (f: Feuille, a: Etat, b: Etat) => empreinte(f, a) === empreinte(f, b);

/** §CLASSEUR-VUES-APPLIQUER — Les gestes qui mettent la feuille dans l'état d'une vue. */
export function appliquerVue(f: Feuille, v: Etat): Op[] {
  const pour = (p: Plage) => v.criteres.filter((x) => dansPlage(p, x.l, x.c) && x.l === p.l1).map(({ l: _l, ...x }) => ({ ...x, c: x.c - p.c1 })).sort((a, b) => a.c - b.c);
  const avant = zonesFiltre(f);
  const r: Reglages = {};
  const apres: Filtre[] = [];
  const tableaux = f.tableaux.map((t) => {
    const criteres = t.titres ? pour(t.plage) : [];
    if (!t.filtre && !criteres.length) return t;
    if (t.titres) apres.push({ plage: { ...t.plage, l2: corps(t).l2 }, criteres });
    return { ...t, filtre: criteres };
  });
  if (JSON.stringify(tableaux) !== JSON.stringify(f.tableaux)) r.tableaux = tableaux;
  // Le filtre de la feuille a pu être retiré depuis : la vue le repose, sauf si un tableau a pris sa place.
  const p = f.filtre?.plage ?? (v.plage && !f.tableaux.some((t) => seCroisent(t.plage, v.plage!)) ? v.plage : undefined);
  if (p) {
    const criteres = pour(p);
    if (f.filtre || criteres.length) apres.push({ plage: p, criteres });
    if (JSON.stringify(criteres) !== JSON.stringify(f.filtre?.criteres ?? [])) r.filtre = { plage: p, criteres };
  }
  const changer = (m: Map<number, Dim>, d: Map<number, Dim | null>, i: number, cache: boolean) => {
    const { cache: c, ...reste } = m.get(i) ?? {};
    if (Boolean(c) !== cache) d.set(i, cache ? { ...reste, cache: true } : Object.keys(reste).length ? reste : null);
  };
  const ligs = new Map<number, Dim | null>();
  const vues = new Set<number>();
  for (const x of [...avant, ...apres])
    for (let l = lignesFiltrees(x).l1; l <= lignesFiltrees(x).l2; l++)
      if (!vues.has(l)) {
        vues.add(l);
        changer(f.ligs, ligs, l, apres.some((y) => cacheePar(f, y, l)));
      }
  const cols = new Map<number, Dim | null>();
  for (const [c, x] of f.cols) if (x.cache && !dedans(v.cachees, c)) changer(f.cols, cols, c, false);
  for (const [a, b] of v.cachees) for (let c = a; c <= b; c++) changer(f.cols, cols, c, true);
  const ops: Op[] = [];
  if (Object.keys(r).length) ops.push({ o: "prop", f: f.id, v: r });
  if (ligs.size) ops.push({ o: "dims", f: f.id, axe: "l", d: [...ligs] });
  if (cols.size) ops.push({ o: "dims", f: f.id, axe: "c", d: [...cols] });
  return ops;
}

/** Des lignes ou des colonnes arrivent ou s'en vont : les vues suivent. */
export const suivreVues = (vs: VueFeuille[], d: Decalage): VueFeuille[] =>
  vs.map(({ plage, ...v }) => {
    const p = plage && decalerPlage(plage, d);
    return {
      ...v,
      cachees: d.axe === "l" ? v.cachees : v.cachees.map(([a, b]) => decalerIntervalle(a, b, d, COLONNES_MAX)).filter((x) => x !== null),
      criteres: v.criteres.map((x) => ({ ...x, [d.axe]: decalerIndice(x[d.axe], d) })).filter((x) => x[d.axe] >= 0),
      ...(p ? { plage: p } : {}),
    };
  });
/** Une colonne a changé de place : les vues la suivent. */
export const deplacerDansVues = (vs: VueFeuille[], z: Plage, place: (c: number) => number): VueFeuille[] =>
  vs.map((v) => {
    const cachees: number[] = [];
    for (let c = z.c1; c <= z.c2; c++) if (dedans(v.cachees, c)) cachees.push(place(c));
    const autres = v.cachees.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, z.c1 - 1)], [Math.max(a, z.c2 + 1), b]]).filter(([a, b]) => a <= b);
    return { ...v, cachees: joindre([...autres, ...suites(cachees)]), criteres: v.criteres.map((x) => (dansPlage(z, x.l, x.c) ? { ...x, c: place(x.c) } : x)) };
  });
