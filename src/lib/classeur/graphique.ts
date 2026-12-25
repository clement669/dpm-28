/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-GRAPHIQUE — Version 0.119.0 : les graphiques d'une feuille. Un graphique cite des colonnes et des lignes ;
 * ses chiffres se relisent à chaque changement, filtre compris. L'outil choisit seul un genre, une colonne
 * d'étiquettes et une colonne de valeurs ; on corrige ensuite ce qui ne convient pas.
 *
 * Un seul axe, toujours : deux mesures d'échelles différentes font deux graphiques.
 */
import { estDate, montrer } from "./formats";
import { estErreur, Feuille, Graphique } from "./modele";
import { allureDe } from "./operations";
import { valeurDe } from "./parcourir";
import { COLONNES_MAX, dansPlage, Decalage, decalerIndice, decalerIntervalle, lettres, LIGNES_MAX, Plage } from "./refs";
import { corps } from "./tableaux";
import { Zone, zoneDe } from "./verifier";

/** Six teintes, dans cet ordre : distinctes aussi pour les daltoniens, sur fond clair comme sur fond sombre. */
export const TEINTES = ["417DC4", "E4794A", "A558A0", "B8901F", "6A6AF4", "009081"];
export const SERIES_GRAPHIQUE = TEINTES.length;
const MAX: Record<Graphique["genre"], number> = { colonnes: 40, barres: 40, courbe: 400, secteurs: 6 };

const uai = /^\d{7}[A-Z]$/i;
const nomme = (f: Feuille, tete: number, c: number) => ((v) => (v === null || estErreur(v) ? "" : montrer(v, allureDe(f, tete, c)?.fmt).t.replace(/\s+/g, " ").trim()))(tete < 0 ? null : valeurDe(f, tete, c)) || `Colonne ${lettres(c)}`;

export interface ColonneGraphique {
  c: number;
  nom: string;
  nombres: number;
  textes: number;
  differentes: number;
  date: boolean;
  codes: boolean;
}
/** Ce que contient chaque colonne d'une zone : de quoi proposer étiquettes et valeurs. */
export function colonnesGraphique(f: Feuille, l1: number, l2: number, tete: number, c1: number, c2: number): ColonneGraphique[] {
  const r: ColonneGraphique[] = [];
  for (let c = c1; c <= Math.min(c2, c1 + 199); c++) {
    const x: ColonneGraphique = { c, nom: nomme(f, tete, c), nombres: 0, textes: 0, differentes: 0, date: false, codes: false };
    const vues = new Set<unknown>();
    let codes = 0;
    for (let l = l1; l <= Math.min(l2, l1 + 4999); l++) {
      const v = valeurDe(f, l, c);
      if (v === null || v === "" || estErreur(v)) continue;
      vues.add(v);
      if (typeof v === "number") {
        x.nombres++;
        if (!x.date && estDate(allureDe(f, l, c)?.fmt)) x.date = true;
      } else {
        x.textes++;
        if (typeof v === "string" && uai.test(v)) codes++;
      }
    }
    x.differentes = vues.size;
    x.codes = codes > 0 && codes === x.textes;
    if (vues.size) r.push(x);
  }
  return r;
}
/** Les lignes d'un graphique : celles de son tableau s'il en suit un. */
export function lignesDe(f: Feuille, g: Graphique): { l1: number; l2: number; tete: number } {
  const t = g.suit ? f.tableaux.find((x) => dansPlage(x.plage, g.l1, g.series[0]?.c ?? g.cat)) : undefined;
  if (t && [g.cat, ...g.series.map((x) => x.c)].every((c) => c < 0 || (c >= t.plage.c1 && c <= t.plage.c2))) return { l1: corps(t).l1, l2: corps(t).l2, tete: t.titres ? t.plage.l1 : -1 };
  return { l1: g.l1, l2: g.l2, tete: g.tete };
}
export const colonnesAutour = (f: Feuille, g: Graphique): ColonneGraphique[] => {
  const { l1, l2, tete } = lignesDe(f, g);
  const c = g.series[0]?.c ?? g.cat;
  const z = zoneDe(f, { l1, l2: l1, c1: c, c2: c }, l1, c);
  return colonnesGraphique(f, l1, l2, tete, Math.min(z.donnees.c1, g.cat < 0 ? c : g.cat, ...g.series.map((x) => x.c)), Math.max(z.donnees.c2, g.cat, ...g.series.map((x) => x.c)));
};
const annees = (f: Feuille, x: ColonneGraphique, l1: number, l2: number) => {
  if (x.date) return true;
  if (!x.nombres || x.textes) return false;
  for (let l = l1; l <= Math.min(l2, l1 + 200); l++) {
    const v = valeurDe(f, l, x.c);
    if (v !== null && (typeof v !== "number" || !Number.isInteger(v) || v < 1950 || v > 2100)) return false;
  }
  return x.differentes > 1;
};

/** §CLASSEUR-GRAPHIQUE-PROPOSER — Un graphique tout fait d'après la sélection, ou la raison pour laquelle il n'y en a pas. */
export function proposerGraphique(f: Feuille, sel: Plage, l: number, c: number, id: string): Graphique | string {
  const z: Zone = zoneDe(f, sel, l, c);
  const { l1, l2 } = z.donnees;
  const large = sel.c1 !== sel.c2;
  const toutes = zoneDe(f, { l1: l, l2: l, c1: c, c2: c }, l, c).donnees;
  const dedans = colonnesGraphique(f, l1, l2, z.titres, z.donnees.c1, z.donnees.c2);
  // Une seule colonne choisie : ses étiquettes sont à côté.
  const autour = large ? dedans : colonnesGraphique(f, l1, l2, z.titres, Math.min(toutes.c1, z.donnees.c1), Math.max(toutes.c2, z.donnees.c2));
  const temps = autour.find((x) => annees(f, x, l1, l2));
  const chiffres = (large ? dedans : autour).filter((x) => x.nombres > x.textes && x !== temps);
  const active = chiffres.find((x) => x.c === c);
  const series = large ? chiffres.slice(0, SERIES_GRAPHIQUE) : [active ?? chiffres[0]].filter(Boolean);
  const mots = autour.filter((x) => x.textes >= x.nombres && !x.codes);
  // La colonne de texte où l'on est, sinon celle qui distingue le mieux les lignes.
  const cat = mots.find((x) => x.c === c && !active) ?? (temps && (!mots.length || temps.differentes === l2 - l1 + 1) ? temps : [...mots].sort((a, b) => b.differentes - a.differentes)[0] ?? temps ?? autour.find((x) => x.codes));
  if (!series.length && !cat) return "Il faut au moins une colonne remplie : placez-vous dans vos données, puis recommencez.";
  if (l2 <= l1 && series.length < 2) return "Une seule ligne de données ne fait pas un graphique.";
  const repetee = Boolean(cat) && cat!.differentes < Math.min(l2, l1 + 4999) - l1 + 1 && cat !== temps && cat!.textes + cat!.nombres > cat!.differentes;
  const n = cat ? cat.differentes : l2 - l1 + 1;
  const genre: Graphique["genre"] = cat && cat === temps ? "courbe" : n > 8 ? "barres" : "colonnes";
  const t = f.tableaux.find((x) => dansPlage(x.plage, l1, z.donnees.c1));
  const bord = Math.max(toutes.c2, z.donnees.c2) + 2;
  // Plusieurs graphiques : le suivant se pose sous le dernier.
  const pose = (f.graphiques ?? []).filter((x) => x.c >= bord - 1 && x.c <= bord + 1);
  const y = pose.length ? pose.reduce((a, b) => (a.l * 20 + a.dy + a.h > b.l * 20 + b.dy + b.h ? a : b)) : null;
  return {
    id, genre, l1, l2, tete: z.titres, cat: cat?.c ?? -1, series: series.map((x, i) => ({ c: x.c, t: i })),
    ...(t ? { suit: true as const } : {}),
    ...(!series.length ? { grouper: "nombre" as const } : repetee ? { grouper: "somme" as const } : {}),
    ...(genre === "barres" ? { tri: "desc" as const } : {}),
    l: y ? Math.min(LIGNES_MAX - 1, y.l + Math.ceil((y.dy + y.h) / 20) + 1) : Math.max(0, z.titres < 0 ? l1 : z.titres), c: Math.min(COLONNES_MAX - 1, y ? y.c : bord), dx: 0, dy: 0, w: 480, h: genre === "barres" ? Math.min(440, 110 + 24 * Math.min(14, n)) : 300,
  };
}

export interface SerieDessinee {
  nom: string;
  teinte: number;
  v: (number | null)[];
  fmt?: string;
}
export interface DonneesGraphique {
  titre: string;
  etiquettes: string[];
  series: SerieDessinee[];
  /** Ce que l'on n'a pas pu montrer. */
  note: string;
  /** Les chiffres sont ceux des cases, dans leur ordre : Excel peut les suivre. */
  direct: boolean;
}
const DITS = { somme: "", moyenne: "moyenne", nombre: "nombre" } as const;

/** §CLASSEUR-GRAPHIQUE-DONNEES — Les chiffres à dessiner : lignes visibles, regroupées et triées s'il le faut. */
export function donneesGraphique(f: Feuille, g: Graphique): DonneesGraphique {
  const { l1, l2, tete } = lignesDe(f, g);
  const compte = g.grouper === "nombre";
  const cols = compte ? [] : g.series;
  let direct = !g.grouper && !g.tri;
  let lignes: { e: string; v: (number | null)[] }[] = [];
  const formats = cols.map((x) => {
    for (let l = l1; l <= Math.min(l2, l1 + 50); l++) {
      const s = allureDe(f, l, x.c)?.fmt;
      if (s) return s;
    }
    return undefined;
  });
  const lire = (l: number) => cols.map((x) => ((v) => (typeof v === "number" ? v : null))(valeurDe(f, l, x.c)));
  const etiquette = (l: number) => {
    if (g.cat < 0) return `Ligne ${l + 1}`;
    const v = valeurDe(f, l, g.cat);
    return v === null || v === "" ? "" : estErreur(v) ? v.e : montrer(v, allureDe(f, l, g.cat)?.fmt).t.replace(/\s+/g, " ").trim();
  };
  if (g.grouper) {
    const m = new Map<string, { e: string; n: number; s: number[]; k: number[] }>();
    for (let l = l1; l <= l2; l++) {
      if (f.ligs.get(l)?.cache) continue;
      const e = etiquette(l);
      const v = lire(l);
      if (!e && v.every((x) => x === null)) continue;
      const cle = e.toLowerCase();
      const x = m.get(cle) ?? { e: e || "(vide)", n: 0, s: cols.map(() => 0), k: cols.map(() => 0) };
      x.n++;
      v.forEach((y, i) => { if (y !== null) (x.s[i] += y, x.k[i]++); });
      m.set(cle, x);
    }
    lignes = [...m.values()].map((x) => ({ e: x.e, v: compte ? [x.n] : x.s.map((y, i) => (!x.k[i] ? null : g.grouper === "moyenne" ? y / x.k[i] : y)) }));
  } else {
    for (let l = l1; l <= l2; l++) {
      if (f.ligs.get(l)?.cache) continue;
      const v = lire(l);
      const e = etiquette(l);
      if (e || v.some((x) => x !== null)) lignes.push({ e, v });
      else direct = false;
    }
  }
  if (g.tri) lignes.sort((a, b) => (g.tri === "desc" ? -1 : 1) * ((a.v[0] ?? -Infinity) - (b.v[0] ?? -Infinity)) || a.e.localeCompare(b.e, "fr"));
  let note = "";
  const max = MAX[g.genre];
  if (g.genre === "secteurs") {
    const avant = lignes.length;
    lignes = lignes.filter((x) => (x.v[0] ?? 0) > 0);
    if (lignes.length < avant) (note = "Les valeurs nulles ou négatives ne se montrent pas en secteurs.", direct = false);
    if (lignes.length > max) {
      const tries = [...lignes].sort((a, b) => b.v[0]! - a.v[0]!);
      const gardes = new Set(tries.slice(0, max - 1));
      const reste = lignes.filter((x) => !gardes.has(x));
      lignes = [...lignes.filter((x) => gardes.has(x)), { e: `Autres (${reste.length})`, v: [reste.reduce((a, x) => a + x.v[0]!, 0)] }];
      direct = false;
    }
  } else if (lignes.length > max) {
    note = `Les ${max} premières lignes sur ${lignes.length}.${g.grouper ? "" : " Filtrez la feuille ou regroupez pour tout voir."}`;
    lignes = lignes.slice(0, max);
    direct = false;
  }
  const noms = compte ? [{ nom: "Nombre", teinte: 0 }] : cols.map((x) => ({ nom: nomme(f, tete, x.c), teinte: x.t }));
  const parmi = g.cat >= 0 ? nomme(f, tete, g.cat) : "";
  const quoi = compte ? "Nombre de lignes" : noms.map((x) => x.nom).slice(0, 3).join(", ") + (noms.length > 3 ? "…" : "");
  const auto = `${quoi}${g.grouper && !compte && DITS[g.grouper] ? ` (${DITS[g.grouper]})` : ""}${parmi ? ` par ${parmi.toLowerCase() === parmi.toUpperCase() || /^[A-ZÉ]{2}/.test(parmi) ? parmi : parmi[0].toLowerCase() + parmi.slice(1)}` : ""}`;
  return { titre: g.titre ?? auto, etiquettes: lignes.map((x) => x.e), series: noms.map((x, i) => ({ ...x, v: lignes.map((y) => y.v[i] ?? null), fmt: compte ? undefined : g.grouper === "moyenne" ? formats[i] ?? "0.0" : formats[i] })).slice(0, g.genre === "secteurs" ? 1 : undefined), note, direct };
}

/** Des graduations rondes, zéro compris (sauf pour une courbe, qui peut s'en passer). */
export function graduer(min: number, max: number, n: number, zero = true): number[] {
  let [a, b] = zero ? [Math.min(0, min), Math.max(0, max)] : [min, max];
  if (a === b) [a, b] = a === 0 ? [0, 1] : [Math.min(0, a), Math.max(0, b)];
  const brut = (b - a) / Math.max(1, n);
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= brut * 0.999)!;
  const r: number[] = [];
  for (let i = Math.floor(a / pas + 1e-9); i <= Math.ceil(b / pas - 1e-9); i++) r.push(Number((i * pas).toPrecision(12)));
  return r;
}

/** §CLASSEUR-GRAPHIQUE-SUIVRE — Les graphiques après une insertion ou une suppression de lignes ou de colonnes. */
export function suivreGraphiques(gs: Graphique[], d: Decalage): Graphique[] {
  const ancre = (i: number) => ((j) => (j < 0 ? d.a : j))(decalerIndice(i, d));
  return gs.flatMap((g) => {
    if (d.axe === "l") {
      const p = decalerIntervalle(g.l1, g.l2, d, LIGNES_MAX);
      return p ? [{ ...g, l1: p[0], l2: p[1], tete: g.tete < 0 ? -1 : decalerIndice(g.tete, d), l: ancre(g.l) }] : [];
    }
    const cat = g.cat < 0 ? -1 : decalerIndice(g.cat, d);
    const series = g.series.map((x) => ({ ...x, c: decalerIndice(x.c, d) })).filter((x) => x.c >= 0);
    return series.length || (g.grouper === "nombre" && cat >= 0) ? [{ ...g, cat, series, c: ancre(g.c) }] : [];
  });
}
/** Une colonne a changé de place : le graphique la suit. */
export const deplacerColonnes = (gs: Graphique[], z: Plage, place: (c: number) => number): Graphique[] =>
  gs.map((g) => {
    if (g.l1 > z.l2 || g.l2 < z.l1) return g;
    const p = (c: number) => (c >= z.c1 && c <= z.c2 ? place(c) : c);
    return { ...g, cat: g.cat < 0 ? -1 : p(g.cat), series: g.series.map((x) => ({ ...x, c: p(x.c) })) };
  });
