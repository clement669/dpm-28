/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-OPERATIONS — Version 0.111.0 : tout ce qu'on peut faire à un classeur, sous forme de petits gestes
 * qui s'écrivent, se rejouent et s'annulent.
 *
 * Un écran ne modifie jamais le classeur directement : il demande un geste (`Op`) à `appliquer`. Celle-ci rend
 * les gestes contraires (pour « Annuler ») et les cases touchées (pour le moteur de calcul). Les mêmes gestes
 * partent dans le journal du document, où les collègues les rejouent : ils doivent donc donner exactement le
 * même résultat partout, sans rien lire d'autre que le classeur.
 */
import { recopier, suivreDecalage, suivreDeplacement, suivreFeuille } from "./jetons";
import { Cellule, Classeur, Dim, Feuille, Morceau, NomDefini, nomLibre, nouvelleFeuille, Style, style, Trait, Valeur } from "./modele";
import { Axe, cle, colonneDe, COLONNES_MAX, contient, dansPlage, Decalage, decalerIndice, decalerPlage, ligneDe, LIGNES_MAX, Plage, seCroisent } from "./refs";
import { suivreGraphiques } from "./graphique";
import { suivreVues } from "./vues";
import { suivreRabats } from "./rabats";
import { deserialiserFeuille, FeuilleSerie, serialiserFeuille } from "./serie";

/** Ce qu'on met dans une case, sans toucher à son allure (sauf `s`, qui s'y ajoute). */
export interface Contenu {
  v?: Valeur;
  f?: string;
  r?: Morceau[];
  lien?: string;
  mat?: [number, number];
  s?: Partial<Style>;
}
/** Les traits d'une sélection : pourtour (haut, bas, gauche, droite) et intérieur. null retire le trait. */
export interface Bords {
  h?: Trait | null;
  b?: Trait | null;
  g?: Trait | null;
  d?: Trait | null;
  ih?: Trait | null;
  iv?: Trait | null;
  /** Les diagonales de chaque case : montante, descendante. */
  dm?: Trait | null;
  dd?: Trait | null;
}
/** Un changement d'allure ; null (ou undefined) efface un réglage, `true` au lieu d'un objet efface tout. */
export type Allure = { [K in keyof Style]?: Style[K] | null };
/** Les réglages d'une feuille qui se remplacent d'un bloc. */
export type Reglages = { [K in "fusions" | "tableaux" | "rabats" | "graphiques" | "vues" | "valid" | "mfc" | "figer" | "filtre" | "onglet" | "etat" | "sansQuadrillage" | "zoom" | "impression" | "hauteurDefaut" | "largeurDefaut"]?: Feuille[K] | null };

export type Op =
  | { o: "cel"; f: string; d: [number, number, Contenu | null][] }
  | { o: "pos"; f: string; d: [number, number, Cellule | null][] }
  | { o: "sty"; f: string; p: Plage[]; s?: Allure | true; bords?: Bords }
  | { o: "stys"; f: string; d: [number, number, Style | null][] }
  | { o: "note"; f: string; l: number; c: number; n: Cellule["note"] | null }
  /** `nom` : le nom de la feuille au moment du geste, pour recaler les formules des collègues (§CLASSEUR-RECALER). */
  | { o: "dec"; f: string; axe: Axe; a: number; n: number; nu?: true; nom?: string }
  | { o: "dims"; f: string; axe: Axe; d: [number, Dim | null][] }
  | { o: "fus"; f: string; p: Plage; oui: boolean }
  | { o: "tri"; f: string; p: Plage; de: number[] }
  | { o: "dep"; f: string; p: Plage; f2: string; l: number; c: number; nom?: string; nom2?: string }
  | { o: "prop"; f: string; v: Reglages }
  | { o: "feuPlus"; id: string; nom: string; rang: number; de?: string }
  | { o: "feuMoins"; f: string; nom?: string }
  | { o: "feuRemet"; rang: number; feuille: FeuilleSerie }
  | { o: "feuNom"; f: string; nom: string; avant?: string }
  | { o: "feuRang"; f: string; rang: number }
  | { o: "noms"; v: NomDefini[] };

export interface Effet {
  /** Les gestes qui remettent tout comme avant, dans l'ordre. */
  inverse: Op[];
  /** Les cases dont le contenu a changé. */
  cases: { f: Feuille; k: number }[];
  /** Lignes, colonnes ou feuilles ont bougé : le moteur relit tout. */
  structure?: boolean;
  /** Des lignes ont été cachées ou montrées. */
  lignes?: boolean;
}

/** Complète un geste avec le nom actuel des feuilles, et un nom de feuille libre s'il en crée ou en renomme une. */
export function nommer(cl: Classeur, op: Op): Op {
  const nom = (id: string) => cl.feuilles.find((x) => x.id === id)?.nom ?? "";
  switch (op.o) {
    case "dec":
    case "feuMoins":
      return { ...op, nom: nom(op.f) };
    case "dep":
      return { ...op, nom: nom(op.f), nom2: nom(op.f2) };
    case "feuNom":
      return { ...op, avant: nom(op.f), nom: nomLibre(op.nom, cl.feuilles.filter((x) => x.id !== op.f).map((x) => x.nom)) };
    default:
      return op;
  }
}

const vide = (): Effet => ({ inverse: [], cases: [] });
const propre = (c: Cellule): Cellule | null => {
  const r: Cellule = {};
  if (c.v !== undefined && c.v !== null) r.v = c.v;
  if (c.f !== undefined) {
    r.f = c.f;
    r.v = c.v;
  }
  if (c.r && c.f === undefined && typeof c.v === "string") r.r = c.r.map((m) => (m.s ? { t: m.t, s: style(m.s) } : { t: m.t }));
  if (c.s) r.s = style(c.s);
  if (c.mat && c.f !== undefined) r.mat = c.mat;
  if (c.lien) r.lien = c.lien;
  if (c.note) r.note = c.note;
  return Object.keys(r).some((k) => (r as Record<string, unknown>)[k] !== undefined) ? r : null;
};
function mettre(f: Feuille, k: number, c: Cellule | null): void {
  const p = c && propre(c);
  if (p) f.cel.set(k, p);
  else f.cel.delete(k);
}
/** L'allure d'une case, même vide : la sienne, sinon celle de sa ligne, sinon celle de sa colonne. */
export const allureDe = (f: Feuille, l: number, c: number): Style | undefined => {
  const x = f.cel.get(cle(l, c));
  return x ? x.s : (f.ligs.get(l)?.s ?? f.cols.get(c)?.s);
};
const fusionner = (s: Style | undefined, plus: Allure | true): Style | undefined => (plus === true ? undefined : style({ ...s, ...plus } as Style));

export const estColonnes = (p: Plage) => p.l1 === 0 && p.l2 === LIGNES_MAX - 1;
export const estLignes = (p: Plage) => p.c1 === 0 && p.c2 === COLONNES_MAX - 1;

export function appliquer(cl: Classeur, op: Op): Effet {
  const f = "f" in op ? cl.feuilles.find((x) => x.id === op.f) : undefined;
  // Une feuille supprimée entre-temps par un collègue : le geste n'a plus d'objet.
  if ("f" in op && !f) return vide();
  switch (op.o) {
    case "cel":
      return poser(f!, op.d.map(([l, c, x]) => {
        const k = cle(l, c);
        const v = f!.cel.get(k);
        const s = v ? v.s : (f!.ligs.get(l)?.s ?? f!.cols.get(c)?.s);
        return [k, { s: x?.s ? fusionner(s, x.s) : s, note: v?.note, ...(x ? { v: x.v, f: x.f, r: x.r, lien: x.lien, mat: x.mat } : {}) }];
      }));
    case "pos":
      return poser(f!, op.d.map(([l, c, x]) => [cle(l, c), x]));
    case "sty":
      return allures(f!, op);
    case "stys": {
      const e = vide();
      const avant: [number, number, Style | null][] = [];
      for (const [l, c, s] of op.d) {
        const k = cle(l, c);
        const x = f!.cel.get(k);
        avant.push([l, c, x?.s ?? null]);
        mettre(f!, k, { ...x, s: style(s) });
      }
      e.inverse.push({ o: "stys", f: op.f, d: avant.reverse() });
      return e;
    }
    case "note": {
      const k = cle(op.l, op.c);
      const x = f!.cel.get(k);
      if (!x && !op.n) return vide();
      mettre(f!, k, { ...x, s: x ? x.s : allureDe(f!, op.l, op.c), note: op.n ?? undefined });
      return { inverse: [x ? { ...op, n: x.note ?? null } : { o: "pos", f: op.f, d: [[op.l, op.c, null]] }], cases: [] };
    }
    case "dec":
      return decaler(cl, f!, op);
    case "dims": {
      const m = op.axe === "l" ? f!.ligs : f!.cols;
      const avant: [number, Dim | null][] = op.d.map(([i]) => [i, m.get(i) ?? null]);
      let lignes = false;
      for (const [i, d] of op.d) {
        if (Boolean(m.get(i)?.cache) !== Boolean(d?.cache)) lignes = op.axe === "l";
        poserDim(m, i, d);
      }
      return { inverse: [{ ...op, d: avant.reverse() }], cases: [], lignes };
    }
    case "fus":
      return fusions(f!, op);
    case "tri": {
      const { p, de } = op;
      const h = p.l2 - p.l1 + 1;
      // Une permutation incomplète (la plage a changé entre-temps) ne s'applique pas à moitié.
      if (de.length !== h || new Set(de).size !== h || de.some((i) => i < 0 || i >= h)) return vide();
      const avant = new Map<number, Cellule | undefined>();
      for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) avant.set(cle(l, c), f!.cel.get(cle(l, c)));
      const cases: Effet["cases"] = [];
      const abimees: [number, number, Cellule | null][] = [];
      de.forEach((d, i) => {
        if (d === i) return;
        for (let c = p.c1; c <= p.c2; c++) {
          const x = avant.get(cle(p.l1 + d, c));
          const k = cle(p.l1 + i, c);
          if (!x && !f!.cel.has(k)) continue;
          const g = x?.f === undefined ? undefined : recopier(x.f, i - d, 0);
          // Une référence sortie de la feuille est devenue #REF! : le retour du tri ne suffirait pas à la refaire.
          if (g !== undefined && recopier(g, d - i, 0) !== x!.f) abimees.push([p.l1 + d, c, x!]);
          mettre(f!, k, x ? (g !== undefined ? { ...x, f: g } : x) : null);
          cases.push({ f: f!, k });
        }
      });
      const retour = new Array<number>(h);
      de.forEach((d, i) => (retour[d] = i));
      return { inverse: [{ ...op, de: retour }, ...(abimees.length ? [{ o: "pos" as const, f: op.f, d: abimees }] : [])], cases };
    }
    case "dep":
      return deplacer(cl, f!, op);
    case "prop": {
      const avant: Record<string, unknown> = {};
      const cible = f as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(op.v)) {
        avant[k] = cible[k] ?? null;
        if (v === null || v === undefined) {
          if (["fusions", "tableaux", "valid", "mfc"].includes(k)) cible[k] = [];
          else delete cible[k];
        } else cible[k] = v;
      }
      // Un tableau qui change de taille ou de nom change ce que ses formules désignent.
      return { inverse: [{ ...op, v: avant as Reglages }], cases: [], structure: "tableaux" in op.v, lignes: "filtre" in op.v };
    }
    case "feuPlus": {
      if (cl.feuilles.some((x) => x.id === op.id)) return vide();
      const nom = nomLibre(op.nom, cl.feuilles.map((x) => x.nom));
      const modele = op.de ? cl.feuilles.find((x) => x.id === op.de) : undefined;
      const n = modele ? copier(modele, op.id, nom, cl) : nouvelleFeuille(nom, op.id);
      cl.feuilles.splice(Math.min(op.rang, cl.feuilles.length), 0, n);
      return { inverse: [{ o: "feuMoins", f: op.id }], cases: [], structure: true };
    }
    case "feuMoins": {
      if (cl.feuilles.length < 2) return vide();
      const rang = cl.feuilles.indexOf(f!);
      const inverse: Op[] = [{ o: "feuRemet", rang, feuille: serialiserFeuille(f!) }];
      if (cl.noms.some((n) => n.feuille === f!.id || n.f.includes(f!.nom))) inverse.push({ o: "noms", v: cl.noms });
      cl.feuilles.splice(rang, 1);
      inverse.push(...reformuler(cl, (t) => suivreFeuille(t, f!.nom, null)).inverse);
      cl.noms = cl.noms.filter((n) => n.feuille !== f!.id).map((n) => ({ ...n, f: suivreFeuille(n.f, f!.nom, null) }));
      return { inverse, cases: [], structure: true };
    }
    case "feuRemet": {
      if (cl.feuilles.some((x) => x.id === op.feuille.id)) return vide();
      const n = deserialiserFeuille(op.feuille);
      n.nom = nomLibre(n.nom, cl.feuilles.map((x) => x.nom));
      cl.feuilles.splice(Math.min(op.rang, cl.feuilles.length), 0, n);
      return { inverse: [{ o: "feuMoins", f: n.id }], cases: [], structure: true };
    }
    case "feuNom": {
      const avant = f!.nom;
      const nom = nomLibre(op.nom, cl.feuilles.filter((x) => x !== f).map((x) => x.nom));
      if (nom === avant) return vide();
      reformuler(cl, (t) => suivreFeuille(t, avant, nom));
      cl.noms = cl.noms.map((n) => ({ ...n, f: suivreFeuille(n.f, avant, nom) }));
      f!.nom = nom;
      return { inverse: [{ ...op, nom: avant }], cases: [], structure: true };
    }
    case "feuRang": {
      const rang = cl.feuilles.indexOf(f!);
      cl.feuilles.splice(rang, 1);
      cl.feuilles.splice(Math.max(0, Math.min(op.rang, cl.feuilles.length)), 0, f!);
      return { inverse: [{ ...op, rang }], cases: [] };
    }
    case "noms": {
      const avant = cl.noms;
      cl.noms = op.v;
      return { inverse: [{ o: "noms", v: avant }], cases: [], structure: true };
    }
  }
}

function poserDim(m: Map<number, Dim>, i: number, d: Dim | null): void {
  const x: Dim = { ...d, s: style(d?.s) };
  for (const k of Object.keys(x) as (keyof Dim)[]) if (x[k] === undefined || x[k] === null) delete x[k];
  if (Object.keys(x).length) m.set(i, x);
  else m.delete(i);
}

function poser(f: Feuille, d: [number, Cellule | null][]): Effet {
  const avant: [number, number, Cellule | null][] = [];
  const cases: Effet["cases"] = [];
  for (const [k, c] of d) {
    if (k < 0 || ligneDe(k) >= LIGNES_MAX) continue;
    avant.push([ligneDe(k), colonneDe(k), f.cel.get(k) ?? null]);
    mettre(f, k, c);
    cases.push({ f, k });
  }
  // À l'envers : si une case figure deux fois, c'est son tout premier état qui doit revenir.
  return { inverse: [{ o: "pos", f: f.id, d: avant.reverse() }], cases };
}

function allures(f: Feuille, op: Extract<Op, { o: "sty" }>): Effet {
  const avant: [number, number, Style | null][] = [];
  const vus = new Set<number>();
  const dims: Record<Axe, [number, Dim | null][]> = { l: [], c: [] };
  for (const p of op.p) {
    const change = (l: number, c: number) => {
      const k = cle(l, c);
      const x = f.cel.get(k);
      let s = x ? x.s : allureDe(f, l, c);
      if (op.s) s = fusionner(s, op.s);
      if (op.bords) {
        const b = op.bords;
        const plus: Allure = {};
        const trait = (cote: "bh" | "bb" | "bg" | "bd" | "dm" | "dd", t: Trait | null | undefined) => {
          if (t !== undefined) plus[cote] = t;
        };
        trait("bh", l === p.l1 ? b.h : b.ih);
        trait("bb", l === p.l2 ? b.b : b.ih);
        trait("bg", c === p.c1 ? b.g : b.iv);
        trait("bd", c === p.c2 ? b.d : b.iv);
        trait("dm", b.dm);
        trait("dd", b.dd);
        s = fusionner(s, plus);
      }
      if (x?.s === s) return;
      if (!vus.has(k)) {
        vus.add(k);
        avant.push([l, c, x?.s ?? null]);
      }
      mettre(f, k, { ...x, s });
    };
    const entiere: Axe | null = estColonnes(p) ? "c" : estLignes(p) ? "l" : null;
    if (!entiere) {
      for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) change(l, c);
      continue;
    }
    // Des colonnes (ou lignes) entières : l'allure va sur la colonne, et sur les cases déjà là.
    const m = entiere === "c" ? f.cols : f.ligs;
    const [a, z] = entiere === "c" ? [p.c1, p.c2] : [p.l1, p.l2];
    for (let i = a; i <= Math.min(z, a + 16383); i++) {
      const d = m.get(i);
      dims[entiere].push([i, d ?? null]);
      poserDim(m, i, { ...d, s: op.s ? fusionner(d?.s, op.s) : d?.s });
    }
    for (const k of [...f.cel.keys()]) if (dansPlage(p, ligneDe(k), colonneDe(k))) change(ligneDe(k), colonneDe(k));
  }
  const inverse: Op[] = [{ o: "stys", f: f.id, d: avant }];
  for (const axe of ["l", "c"] as Axe[]) if (dims[axe].length) inverse.push({ o: "dims", f: f.id, axe, d: dims[axe] });
  return { inverse, cases: [] };
}

function fusions(f: Feuille, op: Extract<Op, { o: "fus" }>): Effet {
  const avant = f.fusions;
  const reste = avant.filter((x) => !seCroisent(x, op.p));
  const inverse: Op[] = [{ o: "prop", f: f.id, v: { fusions: avant } }];
  let cases: Effet["cases"] = [];
  if (op.oui) {
    // Excel ne garde que la case en haut à gauche : la première remplie, ici, pour ne rien perdre d'évident. Sa formule
    // reste une formule : son résultat du moment peut différer d'un poste à l'autre.
    const { l1, c1, l2, c2 } = op.p;
    const d: [number, Cellule | null][] = [];
    let premiere: Cellule | undefined;
    for (let l = l1; l <= l2; l++)
      for (let c = c1; c <= c2; c++) {
        const x = f.cel.get(cle(l, c));
        if (!x || (x.v === undefined && x.f === undefined)) continue;
        premiere ??= x;
        if (l !== l1 || c !== c1) d.push([cle(l, c), { s: x.s, note: x.note }]);
      }
    if (premiere) d.push([cle(l1, c1), { ...premiere, s: allureDe(f, l1, c1) }]);
    const e = poser(f, d);
    inverse.push(...e.inverse);
    cases = e.cases;
    reste.push(op.p);
  }
  f.fusions = reste;
  return { inverse, cases };
}

/** Réécrit les formules de tout le classeur ; rend de quoi remettre celles qui ont changé. */
function reformuler(cl: Classeur, fn: (formule: string, feuille: Feuille) => string, garder?: (vieille: string, neuve: string, f: Feuille) => boolean): { inverse: Op[] } {
  const inverse: Op[] = [];
  for (const f of cl.feuilles) {
    const d: [number, number, Cellule | null][] = [];
    for (const [k, c] of f.cel) {
      if (c.f === undefined) continue;
      const n = fn(c.f, f);
      if (n === c.f) continue;
      if (!garder || garder(c.f, n, f)) d.push([ligneDe(k), colonneDe(k), c]);
      f.cel.set(k, { ...c, f: n });
    }
    if (d.length) inverse.push({ o: "pos", f: f.id, d });
    const r: Reglages = {};
    const valid = f.valid.map((v) => ({ ...v, f1: v.f1 && fn(v.f1, f), f2: v.f2 && fn(v.f2, f) }));
    if (valid.some((v, i) => v.f1 !== f.valid[i].f1 || v.f2 !== f.valid[i].f2)) {
      r.valid = f.valid;
      f.valid = valid;
    }
    const mfc = f.mfc.map((m) => ({ ...m, regles: m.regles.map((x) => ({ ...x, formules: x.formules.map((y) => fn(y, f)) })) }));
    if (JSON.stringify(mfc) !== JSON.stringify(f.mfc)) {
      r.mfc = f.mfc;
      f.mfc = mfc;
    }
    if (Object.keys(r).length) inverse.push({ o: "prop", f: f.id, v: r });
  }
  return { inverse };
}

function decaler(cl: Classeur, f: Feuille, op: Extract<Op, { o: "dec" }>): Effet {
  const { axe, a, n } = op;
  const d: Decalage = { axe, a, n };
  const max = axe === "l" ? LIGNES_MAX : COLONNES_MAX;
  if (!n || a < 0 || a >= max || (n < 0 && a - n > max)) return vide();
  const rang = (k: number) => (axe === "l" ? ligneDe(k) : colonneDe(k));
  const perdues: [number, number, Cellule | null][] = [];
  const cel = new Map<number, Cellule>();
  for (const [k, c] of f.cel) {
    const i = decalerIndice(rang(k), d);
    if (i < 0 || i >= max) perdues.push([ligneDe(k), colonneDe(k), c]);
    else cel.set(axe === "l" ? cle(i, colonneDe(k)) : cle(ligneDe(k), i), c);
  }
  // Rien ne sort de la feuille : on n'insère pas si la dernière ligne est occupée.
  if (n > 0 && perdues.length) return vide();
  if (n > 0 && a > 0 && !op.nu)
    // Les nouvelles lignes prennent l'allure de celle du dessus (les colonnes, de celle de gauche).
    for (const [k, c] of f.cel) {
      if (rang(k) !== a - 1 || !c.s) continue;
      for (let i = 0; i < n; i++) cel.set(axe === "l" ? cle(a + i, colonneDe(k)) : cle(ligneDe(k), a + i), { s: c.s });
    }
  const dims = axe === "l" ? f.ligs : f.cols;
  const dimsPerdues: [number, Dim | null][] = [];
  const dims2 = new Map<number, Dim>();
  for (const [i, x] of dims) {
    const j = decalerIndice(i, d);
    if (j >= 0 && j < max) dims2.set(j, x);
    else dimsPerdues.push([i, x]);
  }
  if (n > 0 && a > 0 && !op.nu && dims.get(a - 1)) {
    const x = { ...dims.get(a - 1)! };
    delete x.cache;
    if (axe === "l") {
      delete x.t;
      delete x.auto;
    }
    if (Object.keys(x).length) for (let i = 0; i < n; i++) dims2.set(a + i, x);
  }
  const avant: Reglages = { fusions: f.fusions, valid: f.valid, mfc: f.mfc, tableaux: f.tableaux, filtre: f.filtre ?? null, figer: f.figer ?? null, impression: f.impression ?? null, ...(f.rabats && axe === "c" ? { rabats: f.rabats } : {}), ...(f.graphiques ? { graphiques: f.graphiques } : {}), ...(f.vues ? { vues: f.vues } : {}) };
  const plages = (ps: Plage[]) => ps.map((p) => decalerPlage(p, d)).filter((p) => p !== null);
  const tableaux = f.tableaux.flatMap((t) => {
    const p = decalerPlage(t.plage, d);
    if (!p || p.l2 - p.l1 < (t.titres ? 1 : 0)) return [];
    if (axe === "l") return [{ ...t, plage: p }];
    let colonnes = t.colonnes;
    let filtre = t.filtre;
    if (n < 0) {
      const g = (i: number) => i + t.plage.c1 < a || i + t.plage.c1 >= a - n;
      const rangs = t.colonnes.map((_, i) => i).filter(g);
      colonnes = rangs.map((i) => t.colonnes[i]);
      filtre = filtre && filtre.filter((x) => g(x.c)).map((x) => ({ ...x, c: rangs.indexOf(x.c) }));
    } else if (a > t.plage.c1 && a <= t.plage.c2) {
      const pris = t.colonnes.map((c) => c.nom);
      const neuves = Array.from({ length: n }, () => {
        const nom = nomLibre("Colonne1", pris).replace(/^Colonne1 /, "Colonne");
        pris.push(nom);
        return { nom };
      });
      const i0 = a - t.plage.c1;
      colonnes = [...t.colonnes.slice(0, i0), ...neuves, ...t.colonnes.slice(i0)];
      filtre = filtre && filtre.map((x) => (x.c >= i0 ? { ...x, c: x.c + n } : x));
      if (t.titres && !op.nu) neuves.forEach((x, i) => {
        const k = cle(p.l1, a + i);
        cel.set(k, { ...cel.get(k), v: x.nom });
      });
    }
    return [{ ...t, plage: p, colonnes, filtre }];
  });
  f.cel = cel;
  f.repandu = new Map();
  if (axe === "l") f.ligs = dims2;
  else f.cols = dims2;
  f.fusions = plages(f.fusions).filter((p) => p.l1 !== p.l2 || p.c1 !== p.c2);
  f.valid = f.valid.map((v) => ({ ...v, plages: plages(v.plages) })).filter((v) => v.plages.length);
  f.mfc = f.mfc.map((m) => ({ ...m, plages: plages(m.plages) })).filter((m) => m.plages.length);
  f.tableaux = tableaux;
  if (f.rabats) f.rabats = suivreRabats(f.rabats, d);
  if (f.graphiques) f.graphiques = suivreGraphiques(f.graphiques, d);
  if (f.vues) f.vues = suivreVues(f.vues, d);
  if (f.filtre) {
    const p = decalerPlage(f.filtre.plage, d);
    if (!p) delete f.filtre;
    else f.filtre = { plage: p, criteres: axe === "l" ? f.filtre.criteres : f.filtre.criteres.flatMap((x) => {
      const j = decalerIndice(x.c + avant.filtre!.plage.c1, d);
      return j < 0 ? [] : [{ ...x, c: j - p.c1 }];
    }) };
  }
  if (f.figer && a < f.figer[axe]) f.figer = { ...f.figer, [axe]: Math.max(0, n > 0 ? f.figer[axe] + n : Math.max(a, f.figer[axe] + n)) };
  const sauts = axe === "l" ? "sautsLignes" : "sautsColonnes";
  if (f.impression?.[sauts]) f.impression = { ...f.impression, [sauts]: f.impression[sauts].map((i) => decalerIndice(i, d)).filter((i) => i > 0) };

  const retour: Decalage = { axe, a, n: -n };
  const suivre = (t: string, g: Feuille) => suivreDecalage(t, d, f.nom, g.nom);
  // Une formule que le geste contraire remettra d'elle-même n'a pas besoin d'être notée.
  const r = reformuler(cl, suivre, (vieille, neuve, g) => suivreDecalage(neuve, retour, f.nom, g.nom) !== vieille);
  const noms = cl.noms.map((x) => ({ ...x, f: suivreDecalage(x.f, d, f.nom, "") }));
  const nomsChange = noms.some((x, i) => x.f !== cl.noms[i].f);
  const nomsAvant = cl.noms;
  cl.noms = noms;
  const inverse: Op[] = [{ o: "dec", f: f.id, axe, a, n: -n, ...(n < 0 ? { nu: true as const } : {}) }];
  if (n < 0) {
    if (perdues.length) inverse.push({ o: "pos", f: f.id, d: perdues });
    if (dimsPerdues.length) inverse.push({ o: "dims", f: f.id, axe, d: dimsPerdues });
    for (const x of r.inverse) if (x.o === "pos") inverse.push(x.f === f.id ? { ...x, d: x.d.map(([l, c, y]) => (axe === "l" ? [l >= a ? l - n : l, c, y] : [l, c >= a ? c - n : c, y])) } : x);
    else inverse.push(x);
    inverse.push({ o: "prop", f: f.id, v: avant });
    if (nomsChange) inverse.push({ o: "noms", v: nomsAvant });
  } else inverse.push(...r.inverse.filter((x) => x.o === "pos"), { o: "prop", f: f.id, v: avant });
  return { inverse, cases: [], structure: true };
}

function deplacer(cl: Classeur, f: Feuille, op: Extract<Op, { o: "dep" }>): Effet {
  const g = cl.feuilles.find((x) => x.id === op.f2);
  const { p } = op;
  const [h, w] = [p.l2 - p.l1, p.c2 - p.c1];
  if (!g || op.l < 0 || op.c < 0 || op.l + h >= LIGNES_MAX || op.c + w >= COLONNES_MAX) return vide();
  const vers: Plage = { l1: op.l, c1: op.c, l2: op.l + h, c2: op.c + w };
  const avant = new Map<Feuille, Map<number, Cellule | null>>([[f, new Map()], [g, new Map()]]);
  const noter = (x: Feuille, k: number) => {
    let m = avant.get(x);
    if (!m) avant.set(x, (m = new Map()));
    if (!m.has(k)) m.set(k, x.cel.get(k) ?? null);
  };
  const src = { nom: f.nom, p };
  const dst = { nom: g.nom, l: op.l, c: op.c };
  const parties: [number, Cellule | undefined][] = [];
  for (let l = 0; l <= h; l++) for (let c = 0; c <= w; c++) {
    const k = cle(p.l1 + l, p.c1 + c);
    noter(f, k);
    noter(g, cle(op.l + l, op.c + c));
    const x = f.cel.get(k);
    parties.push([cle(op.l + l, op.c + c), x?.f !== undefined ? { ...x, f: suivreDeplacement(x.f, src, dst, f.nom, g.nom) } : x]);
  }
  for (const k of avant.get(f)!.keys()) if (dansPlage(p, ligneDe(k), colonneDe(k))) f.cel.delete(k);
  const arrivees = new Set<number>();
  for (const [k, x] of parties) {
    mettre(g, k, x ?? null);
    arrivees.add(k);
  }
  for (const x of cl.feuilles)
    for (const [k, c] of x.cel) {
      if (c.f === undefined || (x === g && arrivees.has(k))) continue;
      const t = suivreDeplacement(c.f, src, dst, x.nom, x.nom);
      if (t === c.f) continue;
      noter(x, k);
      x.cel.set(k, { ...c, f: t });
    }
  const inverse: Op[] = [];
  const cases: Effet["cases"] = [];
  for (const [x, m] of avant) {
    inverse.push({ o: "pos", f: x.id, d: [...m].map(([k, c]) => [ligneDe(k), colonneDe(k), c]) });
    for (const k of m.keys()) cases.push({ f: x, k });
  }
  // Les fusions du morceau déplacé partent avec lui.
  const partent = f.fusions.filter((x) => contient(p, x));
  if (partent.length) {
    inverse.push({ o: "prop", f: f.id, v: { fusions: f.fusions } });
    if (g !== f) inverse.push({ o: "prop", f: g.id, v: { fusions: g.fusions } });
    f.fusions = f.fusions.filter((x) => !partent.includes(x));
    g.fusions = [...g.fusions.filter((x) => !seCroisent(x, vers)), ...partent.map((x) => ({ l1: x.l1 + op.l - p.l1, l2: x.l2 + op.l - p.l1, c1: x.c1 + op.c - p.c1, c2: x.c2 + op.c - p.c1 }))];
  }
  return { inverse, cases };
}

/** Une feuille recopiée : ses formules désignent la copie quand elles désignaient l'original. */
function copier(f: Feuille, id: string, nom: string, cl: Classeur): Feuille {
  const n = deserialiserFeuille({ ...serialiserFeuille(f), id, nom });
  for (const [k, c] of n.cel) if (c.f !== undefined) n.cel.set(k, { ...c, f: suivreFeuille(c.f, f.nom, nom) });
  delete n.origine;
  const pris = cl.feuilles.flatMap((x) => x.tableaux.map((t) => t.nom));
  n.tableaux = n.tableaux.map((t) => {
    let i = 2;
    while (pris.includes(`${t.nom}_${i}`)) i++;
    pris.push(`${t.nom}_${i}`);
    return { ...t, nom: `${t.nom}_${i}` };
  });
  return n;
}
