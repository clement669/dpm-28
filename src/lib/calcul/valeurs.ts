/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-VALEURS — Version 0.111.0 : ce que manipule le moteur de calcul : une valeur seule, un tableau de
 * valeurs (Mat), un morceau de feuille (Ref), une fonction écrite par la personne (Lambda) ; et les règles
 * d'Excel pour passer d'un type à l'autre (« VRAI » compte 1, un texte qui dit un nombre vaut ce nombre).
 */
import { complet } from "../classeur/formats";
import { Classeur, Erreur, estErreur, Feuille, Valeur } from "../classeur/modele";
import { Plage } from "../classeur/refs";
import { nombreDe } from "../classeur/saisie";
import type { Arbre } from "./ast";

const erreurs = new Map<string, Erreur>();
export function err(e: string): Erreur {
  let r = erreurs.get(e);
  if (!r) erreurs.set(e, (r = Object.freeze({ e })));
  return r;
}
export const NA = err("#N/A");
export const VALEUR = err("#VALUE!");
export const DIV0 = err("#DIV/0!");
export const NOMBRE = err("#NUM!");
export const REFERENCE = err("#REF!");
export const NOM = err("#NAME?");
export const VIDE = err("#CALC!");
export const PROPAGATION = err("#SPILL!");
/** Une formule qui dépend d'elle-même. N'existe pas dans Excel (qui affiche 0) : le fichier reçoit 0. */
export const BOUCLE = err("#BOUCLE!");

export class Mat {
  constructor(
    readonly h: number,
    readonly w: number,
    /** Ligne après ligne. */
    readonly d: Valeur[],
  ) {}
  at(l: number, c: number): Valeur {
    return this.d[l * this.w + c];
  }
}
export class Ref {
  constructor(
    readonly f: Feuille,
    readonly p: Plage,
  ) {}
  get h() {
    return this.p.l2 - this.p.l1 + 1;
  }
  get w() {
    return this.p.c2 - this.p.c1 + 1;
  }
  get un() {
    return this.p.l1 === this.p.l2 && this.p.c1 === this.p.c2;
  }
}
export class Lambda {
  constructor(
    readonly params: string[],
    readonly corps: Arbre,
    readonly ctx: Contexte,
  ) {}
}
/** Un argument laissé vide (« SI(A1;;3) »). */
export const OMIS: unique symbol = Symbol("omis");
export type V = Valeur | Mat | Ref | Lambda | typeof OMIS;

/** Le classement d'une plage pour y chercher vite (§CALCUL-INDEX). */
export interface Index {
  /** « n12 » ou « tferry » → les rangs où la valeur se trouve, dans l'ordre. */
  rangs: Map<string, number[]>;
}

/** Ce que les fonctions demandent au moteur. */
export interface Lecteur {
  cl: Classeur;
  feuille(nom: string): Feuille | undefined;
  lire(f: Feuille, l: number, c: number): Valeur;
  /** La plage, sans ses lignes et colonnes au-delà de ce qui est rempli. */
  borner(r: Ref): Ref;
  index(r: Ref): Index;
  ligneCachee(f: Feuille, l: number, filtre: boolean): boolean;
  estTotal(f: Feuille, l: number, c: number): boolean;
  repandu(f: Feuille, l: number, c: number): Ref | null;
  /** La date et l'heure du calcul, en numéro de jour. */
  maintenant: number;
}
export interface Contexte {
  m: Lecteur;
  f: Feuille;
  l: number;
  c: number;
  vars?: Map<string, V>;
}

/** Une clé de recherche : les textes sans égard aux majuscules, comme Excel (mais les accents comptent). */
export const cleValeur = (v: Valeur) => (typeof v === "number" ? `n${v}` : typeof v === "string" ? `t${v.toLowerCase()}` : typeof v === "boolean" ? `b${v}` : v === null ? "" : `e${v.e}`);

export function versNombre(v: Valeur): number {
  if (typeof v === "number") return v;
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const n = nombreDe(v);
    if (n === null) throw VALEUR;
    return n;
  }
  throw v;
}
export function versTexte(v: Valeur): string {
  if (typeof v === "string") return v;
  if (v === null) return "";
  if (typeof v === "number") return complet(v);
  if (typeof v === "boolean") return v ? "VRAI" : "FAUX";
  throw v;
}
export function versLogique(v: Valeur): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (v === null) return false;
  if (typeof v === "string") {
    const h = v.trim().toUpperCase();
    if (h === "VRAI" || h === "TRUE") return true;
    if (h === "FAUX" || h === "FALSE") return false;
    throw VALEUR;
  }
  throw v;
}

const ordre = new Intl.Collator("fr", { sensitivity: "accent" });
const rangType = (v: Valeur) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : typeof v === "boolean" ? 2 : 3);
/** Négatif, nul ou positif : les nombres avant les textes, les textes avant VRAI et FAUX. */
export function comparer(a: Valeur, b: Valeur): number {
  if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
  if (a === null) a = b === null || typeof b === "number" ? 0 : typeof b === "string" ? "" : false;
  if (b === null) b = typeof a === "number" ? 0 : typeof a === "string" ? "" : false;
  if (typeof a === "string" && typeof b === "string") return a === b ? 0 : ordre.compare(a, b);
  const r = rangType(a) - rangType(b);
  return r || Number(a) - Number(b);
}
export const egal = (a: Valeur, b: Valeur) => comparer(a, b) === 0;

/** Un tableau de valeurs, quelle que soit la forme de l'argument. */
export function enMat(v: V, m: Lecteur): Mat {
  if (v instanceof Mat) return v;
  if (v instanceof Ref) {
    const r = v.un ? v : m.borner(v);
    const { l1, c1 } = r.p;
    const [h, w] = [r.h, r.w];
    const d = new Array<Valeur>(h * w);
    for (let l = 0, i = 0; l < h; l++) for (let c = 0; c < w; c++) d[i++] = m.lire(r.f, l1 + l, c1 + c);
    return new Mat(h, w, d);
  }
  if (v instanceof Lambda) throw VALEUR;
  return new Mat(1, 1, [v === OMIS ? null : v]);
}
/** Une valeur seule : la première d'un tableau, la case d'une référence. */
export function seule(v: V, x: Contexte): Valeur {
  if (v instanceof Ref) {
    if (v.un) return x.m.lire(v.f, v.p.l1, v.p.c1);
    return croiser(v, x);
  }
  if (v instanceof Mat) return v.d[0];
  if (v === OMIS) return null;
  if (v instanceof Lambda) return VIDE;
  return v;
}
/** Une plage là où il faut une valeur : la case de la même ligne (ou colonne) que la formule. */
export function croiser(v: Ref, x: Contexte): Valeur {
  const p = v.p;
  if (p.c1 === p.c2 && x.l >= p.l1 && x.l <= p.l2) return x.m.lire(v.f, x.l, p.c1);
  if (p.l1 === p.l2 && x.c >= p.c1 && x.c <= p.c2) return x.m.lire(v.f, p.l1, x.c);
  return VALEUR;
}
export const estMulti = (v: V): v is Mat | Ref => (v instanceof Mat && v.d.length !== 1) || (v instanceof Ref && !v.un);

/** Applique `fn` case par case à des arguments de tailles compatibles (une ligne ou une colonne seule se répète). */
export function etendre(args: V[], x: Contexte, fn: (v: Valeur[]) => Valeur): Mat {
  const ms = args.map((a) => enMat(a, x.m));
  const h = Math.max(...ms.map((m) => m.h));
  const w = Math.max(...ms.map((m) => m.w));
  const d = new Array<Valeur>(h * w);
  const v = new Array<Valeur>(ms.length);
  for (let l = 0; l < h; l++)
    for (let c = 0; c < w; c++) {
      let hors = false;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        const li = m.h === 1 ? 0 : l;
        const co = m.w === 1 ? 0 : c;
        if (li >= m.h || co >= m.w) hors = true;
        else v[i] = m.d[li * m.w + co];
      }
      d[l * w + c] = hors ? NA : garde(() => fn(v));
    }
  return new Mat(h, w, d);
}
/** Les fonctions signalent une erreur en la lançant : on la rattrape ici, comme valeur. */
export function garde<T>(fn: () => T): T | Erreur {
  try {
    return fn();
  } catch (e) {
    if (estErreur(e) && !(e instanceof Error)) return e;
    if (e instanceof RangeError) return NOMBRE;
    throw e;
  }
}

/** Passe en revue toutes les valeurs des arguments ; `direct` : écrite dans la formule, et non lue dans une case. */
export function chaque(args: V[], x: Contexte, fn: (v: Valeur, direct: boolean) => void): void {
  for (const a of args) {
    if (a instanceof Ref) {
      const r = a.un ? a : x.m.borner(a);
      const { l1, l2, c1, c2 } = r.p;
      for (let l = l1; l <= l2; l++) for (let c = c1; c <= c2; c++) fn(x.m.lire(r.f, l, c), false);
    } else if (a instanceof Mat) for (const v of a.d) fn(v, false);
    else if (a instanceof Lambda) throw VALEUR;
    else fn(a === OMIS ? null : a, true);
  }
}
/** Les nombres des arguments : dans une plage, seuls les vrais nombres comptent. */
export function nombres(args: V[], x: Contexte): number[] {
  const r: number[] = [];
  chaque(args, x, (v, direct) => {
    if (typeof v === "number") r.push(v);
    else if (v !== null && typeof v === "object") throw v;
    else if (direct) r.push(versNombre(v));
  });
  return r;
}

/** §CALCUL-CRITERE — « >10 », « <>fait », « Ferry* » : le test d'un NB.SI, d'un SOMME.SI. */
export interface Critere {
  test: (v: Valeur) => boolean;
  /** Une égalité simple : la valeur attendue, pour chercher par l'index. */
  egal?: number | string;
}
export function motif(t: string, entier = true): RegExp {
  let r = "";
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "~" && /[*?~]/.test(t[i + 1] ?? "")) r += `\\${t[++i]}`;
    else if (t[i] === "*") r += "[\\s\\S]*";
    else if (t[i] === "?") r += "[\\s\\S]";
    else r += t[i].replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
  }
  return new RegExp(entier ? `^${r}$` : r, "iu");
}
export const aJoker = (t: string) => /[*?~]/.test(t);
export function critere(v: Valeur): Critere {
  if (v !== null && typeof v === "object") return { test: (y) => typeof y === "object" && y !== null && y.e === v.e };
  if (v === null) return { test: (y) => y === 0, egal: 0 };
  if (typeof v === "boolean") return { test: (y) => y === v };
  if (typeof v === "number") return { test: (y) => y === v || (typeof y === "string" && nombreDe(y) === v), egal: v };
  const m = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(v)!;
  const op = m[1] ?? "=";
  const t = m[2];
  const n = nombreDe(t);
  const logique = /^(vrai|true)$/i.test(t) ? true : /^(faux|false)$/i.test(t) ? false : null;
  if (op === "=" || op === "<>") {
    let eg: (y: Valeur) => boolean;
    if (t === "") eg = m[1] ? (y) => y === null : (y) => y === null || y === "";
    else if (n !== null) eg = (y) => y === n || (typeof y === "string" && nombreDe(y) === n);
    else if (logique !== null) eg = (y) => y === logique;
    else if (aJoker(t)) {
      const re = motif(t);
      eg = (y) => typeof y === "string" && re.test(y);
    } else {
      const bas = t.toLowerCase();
      eg = (y) => typeof y === "string" && y.toLowerCase() === bas;
    }
    if (op === "<>") return { test: (y) => !eg(y) };
    return { test: eg, egal: t === "" || logique !== null || (n === null && aJoker(t)) ? undefined : (n ?? t.toLowerCase()) };
  }
  const bon = (c: number) => (op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0);
  if (n !== null) return { test: (y) => typeof y === "number" && bon(y - n) };
  return { test: (y) => typeof y === "string" && bon(ordre.compare(y, t)) };
}
