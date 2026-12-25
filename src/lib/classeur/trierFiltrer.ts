/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-TRIER — Version 0.111.0 : trier un tableau et le filtrer. Trier déplace vraiment les lignes, formules
 * comprises ; filtrer ne fait que cacher celles qu'on ne veut pas voir, et se défait sans rien changer.
 */
import { CritereFiltre, Dim, estErreur, Feuille, Filtre, Valeur } from "./modele";
import { Op, Reglages } from "./operations";
import { valeurDe } from "./parcourir";
import { dansPlage, Plage } from "./refs";
import { corps } from "./tableaux";
import { montrer } from "./formats";
import { motif } from "../calcul/valeurs";
import { nombreDe } from "./saisie";
import { cle } from "./refs";

export interface CleDeTri {
  /** La colonne, dans la feuille. */
  c: number;
  sens: 1 | -1;
}
const NATUREL = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const rang = (v: Valeur) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : typeof v === "boolean" ? 2 : 3);
/** L'ordre d'Excel : nombres, textes, VRAI/FAUX, erreurs ; les vides à la fin dans les deux sens. */
function comparer(a: Valeur, b: Valeur, sens: 1 | -1): number {
  const va = a === null || a === "";
  const vb = b === null || b === "";
  if (va || vb) return va === vb ? 0 : va ? 1 : -1;
  const r = rang(a) - rang(b);
  if (r) return r * sens;
  if (typeof a === "number") return (a - (b as number)) * sens;
  if (typeof a === "string") return NATUREL.compare(a, b as string) * sens;
  return estErreur(a) ? 0 : (Number(a) - Number(b)) * sens;
}

/** §CLASSEUR-TRIER-GESTE — Trie les lignes de `p` (sans sa ligne de titres). Rien si c'est déjà dans l'ordre. */
export function trier(f: Feuille, p: Plage, cles: CleDeTri[]): Op[] {
  const n = p.l2 - p.l1 + 1;
  const vs = Array.from({ length: n }, (_, i) => cles.map((k) => valeurDe(f, p.l1 + i, k.c)));
  // Une ligne filtrée ne bouge pas : on ne déplace que ce que l'on voit.
  const visibles = vs.map((_, i) => i).filter((i) => !f.ligs.get(p.l1 + i)?.cache);
  const ordre = [...visibles].sort((a, b) => {
    for (let k = 0; k < cles.length; k++) {
      const r = comparer(vs[a][k], vs[b][k], cles[k].sens);
      if (r) return r;
    }
    return a - b;
  });
  const de = vs.map((_, i) => i);
  visibles.forEach((i, r) => (de[i] = ordre[r]));
  return de.every((x, i) => x === i) ? [] : [{ o: "tri", f: f.id, p, de }];
}

/** Pourquoi cette plage ne se trie pas, ou "". */
export function refusTri(f: Feuille, p: Plage): string {
  if (f.fusions.some((x) => x.l1 <= p.l2 && x.l2 >= p.l1 && x.c1 <= p.c2 && x.c2 >= p.c1)) return "Des cases fusionnées s'y trouvent : annulez la fusion avant de trier.";
  for (const [k, c] of f.cel) {
    const l = Math.floor(k / 16384);
    if (c.mat && c.mat[0] * c.mat[1] > 1 && l <= p.l2 && l + c.mat[0] > p.l1 && k % 16384 <= p.c2 && (k % 16384) + c.mat[1] > p.c1) return "Une formule y remplit plusieurs cases : son résultat ne peut pas être trié sur place (la fonction TRIER le fait).";
  }
  return "";
}

/** Ce qu'on lit dans une case, pour la liste des cases à cocher d'un filtre. */
export const luDans = (f: Feuille, l: number, c: number) => montrer(valeurDe(f, l, c), f.cel.get(cle(l, c))?.s?.fmt).t;

/** Les conditions proposées ; dans le classeur, elles s'écrivent avec les mots et les jokers d'Excel (« equal », « *bourg* »). */
export type GenreCondition = "contient" | "sans" | "debut" | "fin" | "equal" | "notEqual" | "greaterThan" | "greaterThanOrEqual" | "lessThan" | "lessThanOrEqual";
export const CONDITIONS: [GenreCondition, string][] = [
  ["contient", "contient"], ["sans", "ne contient pas"], ["debut", "commence par"], ["fin", "finit par"], ["equal", "est égal à"], ["notEqual", "est différent de"],
  ["greaterThan", "est plus grand que"], ["greaterThanOrEqual", "est au moins"], ["lessThan", "est plus petit que"], ["lessThanOrEqual", "est au plus"],
];
type Condition = NonNullable<CritereFiltre["conditions"]>[number];
export function versCondition(g: GenreCondition, t: string): Condition {
  const n = nombreDe(t);
  const x = t.replace(/[*?~]/g, "~$&");
  if (g === "contient") return { op: "equal", v: `*${x}*` };
  if (g === "sans") return { op: "notEqual", v: `*${x}*` };
  if (g === "debut") return { op: "equal", v: `${x}*` };
  if (g === "fin") return { op: "equal", v: `*${x}` };
  return { op: g, v: n === null ? x : String(n) };
}
export function depuisCondition(c: Condition): { g: GenreCondition; t: string } {
  const m = /^(\*?)([\s\S]*?)(\*?)$/.exec(c.v)!;
  const t = m[2].replace(/~([*?~])/g, "$1");
  if (c.op === "equal" && (m[1] || m[3])) return { g: m[1] && m[3] ? "contient" : m[3] ? "debut" : "fin", t };
  if (c.op === "notEqual" && m[1] && m[3]) return { g: "sans", t };
  return { g: c.op as GenreCondition, t: c.v !== "" && Number.isFinite(Number(c.v)) ? c.v.replace(".", ",") : t };
}
const nu = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cette valeur passe-t-elle ce critère ? `lu` : comment elle s'affiche. */
export function garde(x: CritereFiltre, v: Valeur, lu: string): boolean {
  const vide = v === null || v === "";
  if (x.valeurs || x.vides !== undefined) return vide ? Boolean(x.vides) : (x.valeurs ?? []).includes(lu);
  if (!x.conditions?.length) return true;
  const tient = (c: Condition) => {
    const n = c.v === "" ? null : Number(c.v);
    const egale = () => (n !== null && Number.isFinite(n) && typeof v === "number" ? v === n : motif(nu(c.v)).test(nu(lu)));
    if (c.op === "equal") return egale();
    if (c.op === "notEqual") return !egale();
    if (vide) return false;
    const r = n !== null && Number.isFinite(n) ? (typeof v === "number" ? v - n : NaN) : typeof v === "string" ? NATUREL.compare(v, c.v.replace(/~([*?~])/g, "$1")) : NaN;
    return c.op === "greaterThan" ? r > 0 : c.op === "greaterThanOrEqual" ? r >= 0 : c.op === "lessThan" ? r < 0 : r <= 0;
  };
  return x.et ? x.conditions.every(tient) : x.conditions.some(tient);
}
/** 0.114.0 : le filtre de la feuille et ceux de ses tableaux, vus de la même façon. */
export interface ZoneFiltre extends Filtre {
  /** Le nom du tableau ; undefined pour le filtre de la feuille. */
  tableau?: string;
}
export const zonesFiltre = (f: Feuille): ZoneFiltre[] => [
  ...(f.filtre ? [f.filtre] : []),
  ...f.tableaux.filter((t) => t.titres && t.filtre).map((t) => ({ plage: { ...t.plage, l2: corps(t).l2 }, criteres: t.filtre!, tableau: t.nom })),
];
export const zoneEn = (f: Feuille, l: number, c: number) => zonesFiltre(f).find((z) => dansPlage(z.plage, l, c));
/** Les lignes de données d'un filtre : sans ses titres. */
export const lignesFiltrees = (x: Filtre) => ({ l1: x.plage.l1 + 1, l2: x.plage.l2 });

/** Cette ligne est-elle de celles qu'un filtre cache ? */
export const cacheePar = (f: Feuille, x: Filtre, l: number) => l > x.plage.l1 && l <= x.plage.l2 && x.criteres.some((y) => !garde(y, valeurDe(f, l, x.plage.c1 + y.c), luDans(f, l, x.plage.c1 + y.c)));

/** §CLASSEUR-FILTRER — Pose (ou retire, avec null) un filtre et cache les lignes qui n'y passent pas. */
export function filtrer(f: Feuille, filtre: Filtre | null, tableau?: string): Op[] {
  const d = new Map<number, Dim | null>();
  const changer = (l: number, cache: boolean) => {
    const x = f.ligs.get(l);
    if (Boolean(x?.cache) === cache || d.has(l)) return;
    const { cache: _c, ...reste } = x ?? {};
    const n: Dim = cache ? { ...reste, cache: true } : reste;
    d.set(l, Object.keys(n).length ? n : null);
  };
  const zones = zonesFiltre(f);
  const avant = zones.find((z) => z.tableau === tableau);
  // Deux tableaux côte à côte partagent leurs lignes : ce que l'un cache, l'autre ne le montre pas.
  const autres = zones.filter((z) => z !== avant && z.criteres.length);
  const voir = (l: number) => changer(l, (filtre !== null && cacheePar(f, filtre, l)) || autres.some((x) => cacheePar(f, x, l)));
  for (const x of [filtre, avant]) if (x) for (let l = lignesFiltrees(x).l1; l <= lignesFiltrees(x).l2; l++) voir(l);
  const v: Reglages = tableau === undefined ? { filtre } : { tableaux: f.tableaux.map((t) => (t.nom === tableau ? { ...t, filtre: filtre && filtre.criteres } : t)) };
  const r: Op[] = [{ o: "prop", f: f.id, v }];
  if (d.size) r.push({ o: "dims", f: f.id, axe: "l", d: [...d] });
  return r;
}

/** Les valeurs d'une colonne filtrable, avec leur nombre, dans l'ordre ; « vide » à part. */
export function valeursDuFiltre(f: Feuille, x: Filtre, c: number): { valeurs: { t: string; n: number }[]; vides: number } {
  const { l1, l2 } = lignesFiltrees(x);
  const m = new Map<string, { t: string; n: number; v: Valeur }>();
  let vides = 0;
  const autres = x.criteres.filter((y) => y.c !== c);
  for (let l = l1; l <= l2; l++) {
    // Ce que les autres colonnes cachent déjà n'est pas proposé, comme dans Excel.
    if (autres.some((y) => !garde(y, valeurDe(f, l, x.plage.c1 + y.c), luDans(f, l, x.plage.c1 + y.c)))) continue;
    const v = valeurDe(f, l, x.plage.c1 + c);
    if (v === null || v === "") {
      vides++;
      continue;
    }
    const t = luDans(f, l, x.plage.c1 + c);
    const y = m.get(t);
    if (y) y.n++;
    else m.set(t, { t, n: 1, v });
  }
  return { valeurs: [...m.values()].sort((a, b) => comparer(a.v, b.v, 1)).map(({ t, n }) => ({ t, n })), vides };
}
