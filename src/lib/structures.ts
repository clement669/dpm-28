/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §STRUCTURES — Version 0.39.0 (lot 22) : la structure pédagogique d'une école.
 *
 * La moyenne d'élèves par classe ne suffit pas : 3 PS, 20 MS, 15 GS… et 2 CM2 donnent une moyenne
 * basse, mais on ne fait pas une classe « PS-CM2 ». Une classe réunit des niveaux voisins (PS-MS,
 * CE2-CM1-CM2…), en nombre limité, sans dépasser un effectif maximal. Ce module cherche, pour un
 * nombre de classes donné, la meilleure répartition possible :
 *
 * - les élèves sont pris dans l'ordre des niveaux (TPS et PS ensemble, puis MS, GS, CP… CM2) ;
 * - une classe prend une suite d'élèves : elle couvre des niveaux voisins, et un niveau peut se
 *   partager entre deux classes (une partie des CE1 en CP-CE1, l'autre en CE1-CE2) ;
 * - une classe ne dépasse pas l'effectif maximal (plus bas pour un cours à trois niveaux ou plus) ;
 * - en éducation prioritaire, si on le choisit, la GS, le CP et le CE1 sont dédoublés : classes d'un
 *   seul niveau, de 12 élèves au plus.
 *
 * Une répartition « tient » si aucune classe n'a plus de niveaux que le maximum réglé, sauf quand
 * le nombre de classes l'impose (classe unique, §STRUCTURES-LIMITE). Parmi celles qui tiennent, je
 * retiens la plus équilibrée (la classe la plus chargée la plus légère), puis celle qui a le moins
 * de cours multiples, puis le moins de niveaux partagés. Si aucune ne tient, je rends celle qui a
 * le moins de niveaux par classe.
 *
 * Le calcul est exact (programmation dynamique sur les élèves) et rapide : une école de 300 élèves
 * en 12 classes se calcule en quelques millisecondes.
 */
import type { NiveauHistorique } from "./historique";

export interface ReglagesStructures {
  /** Niveaux au plus dans une classe (3 par défaut : un cours triple). */
  niveauxMax: number;
  /** Effectif maximal d'une classe d'un ou deux niveaux. */
  effectifMax: number;
  /** Effectif maximal d'une classe de trois niveaux ou plus. */
  effectifMaxMulti: number;
  /** Dédoublement de la GS, du CP et du CE1 en éducation prioritaire. */
  dedoublement: boolean;
  effectifDedouble: number;
}

export const STRUCTURES_DEFAUT: ReglagesStructures = { niveauxMax: 3, effectifMax: 28, effectifMaxMulti: 25, dedoublement: true, effectifDedouble: 12 };

const entier = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.round(Number(String(v ?? "").replace(",", ".")));
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

export function lireStructures(o: unknown): ReglagesStructures {
  const x = (o && typeof o === "object" ? o : {}) as Partial<ReglagesStructures>;
  return {
    niveauxMax: entier(x.niveauxMax, 1, 9, STRUCTURES_DEFAUT.niveauxMax),
    effectifMax: entier(x.effectifMax, 5, 40, STRUCTURES_DEFAUT.effectifMax),
    effectifMaxMulti: entier(x.effectifMaxMulti, 5, 40, STRUCTURES_DEFAUT.effectifMaxMulti),
    dedoublement: typeof x.dedoublement === "boolean" ? x.dedoublement : STRUCTURES_DEFAUT.dedoublement,
    effectifDedouble: entier(x.effectifDedouble, 5, 30, STRUCTURES_DEFAUT.effectifDedouble),
  };
}

/** Les niveaux de la structure, dans l'ordre (la TPS rejoint la PS). */
export const NIVEAUX_STRUCTURE = ["ps", "ms", "gs", "cp", "ce1", "ce2", "cm1", "cm2"] as const;
export type NiveauStructure = (typeof NIVEAUX_STRUCTURE)[number];
export const LIBELLES_STRUCTURE: Record<NiveauStructure, string> = { ps: "PS", ms: "MS", gs: "GS", cp: "CP", ce1: "CE1", ce2: "CE2", cm1: "CM1", cm2: "CM2" };
const DEDOUBLES: NiveauStructure[] = ["gs", "cp", "ce1"];
const MATERNELLE: NiveauStructure[] = ["ps", "ms", "gs"];

/** Les effectifs par niveau de structure, depuis les niveaux de l'outil (TPS comptée avec la PS). */
export function effectifsStructure(niveaux: Partial<Record<NiveauHistorique, number>>): Record<NiveauStructure, number> {
  const r = Object.fromEntries(NIVEAUX_STRUCTURE.map((n) => [n, Math.max(0, Math.round(niveaux[n] ?? 0))])) as Record<NiveauStructure, number>;
  r.ps += Math.max(0, Math.round(niveaux.tps ?? 0));
  return r;
}

export interface ClasseStructure {
  /** Les niveaux de la classe et le nombre d'élèves de chacun. */
  parts: { niveau: NiveauStructure; eleves: number }[];
  eleves: number;
}

export interface Structure {
  classes: ClasseStructure[];
  /** Le plus de niveaux dans une même classe. */
  niveauxMax: number;
  /** La classe la plus chargée. */
  effectifMax: number;
  /** Le nombre de niveaux partagés entre deux classes. */
  partages: number;
  /** Vrai si la répartition respecte les réglages (niveaux par classe, effectifs). */
  tient: boolean;
}

/** Une classe en mots : « CE2-CM1-CM2 22 ». */
export const texteClasse = (c: ClasseStructure) => `${c.parts.map((p) => LIBELLES_STRUCTURE[p.niveau]).join("-")} ${c.eleves}`;
export const texteStructure = (s: Structure) => s.classes.map(texteClasse).join(" · ");

interface Cout {
  amp: number;
  max: number;
  /** Les niveaux en plus du premier, additionnés sur les classes (un cours double compte 1). */
  extra: number;
  partages: number;
  depuis: number;
}
// Dans les règles : la classe la plus chargée la plus légère (à un élève près : 23 ou 24 se valent),
// puis le moins de cours multiples (une classe à cheval sur la maternelle et l'élémentaire compte
// double), puis le moins de niveaux partagés. Hors des règles : le moins de niveaux par classe d'abord.
const bande = (n: number) => Math.ceil(n / 2);
const dansLesRegles = (a: Cout | null, b: Cout) =>
  !a || bande(b.max) < bande(a.max) || (bande(b.max) === bande(a.max) && (b.extra < a.extra || (b.extra === a.extra && (b.partages < a.partages || (b.partages === a.partages && b.max < a.max)))));
const horsRegles = (a: Cout | null, b: Cout) => !a || b.amp < a.amp || (b.amp === a.amp && dansLesRegles({ ...a, amp: 0 }, { ...b, amp: 0 }));

/**
 * La meilleure répartition des élèves en `classes` classes, ou null si aucune ne respecte les
 * effectifs maximaux. `prioritaire` : école en éducation prioritaire (dédoublement possible).
 * Une répartition qui dépasse le nombre de niveaux par classe est rendue avec `tient` à faux.
 */
export function repartir(effectifs: Record<NiveauStructure, number>, classes: number, r: ReglagesStructures, prioritaire = false): Structure | null {
  // Les mêmes effectifs reviennent à chaque mesure simulée : le résultat est gardé.
  const cle = `${NIVEAUX_STRUCTURE.map((n) => effectifs[n]).join(",")}|${classes}|${prioritaire ? 1 : 0}|${r.niveauxMax},${r.effectifMax},${r.effectifMaxMulti},${r.dedoublement ? 1 : 0},${r.effectifDedouble}`;
  if (CACHE.has(cle)) return CACHE.get(cle)!;
  if (CACHE.size > 5000) CACHE.clear();
  const s = repartirSansCache(effectifs, classes, r, prioritaire);
  CACHE.set(cle, s);
  return s;
}

const CACHE = new Map<string, Structure | null>();

function repartirSansCache(effectifs: Record<NiveauStructure, number>, classes: number, r: ReglagesStructures, prioritaire: boolean): Structure | null {
  // D'abord dans les règles (pas plus de niveaux par classe que la limite) ; sinon, la répartition
  // qui s'en écarte le moins, rendue avec `tient` à faux.
  const limite = limiteNiveaux(effectifs, classes, r);
  return programmer(effectifs, classes, r, prioritaire, limite) ?? programmer(effectifs, classes, r, prioritaire, Infinity);
}

function programmer(effectifs: Record<NiveauStructure, number>, classes: number, r: ReglagesStructures, prioritaire: boolean, limite: number): Structure | null {
  const meilleur = Number.isFinite(limite) ? dansLesRegles : horsRegles;
  // La suite des élèves, chacun avec son niveau.
  const niveaux: NiveauStructure[] = [];
  for (const n of NIVEAUX_STRUCTURE) for (let k = 0; k < effectifs[n]; k++) niveaux.push(n);
  const total = niveaux.length;
  if (classes <= 0) return null;
  if (total === 0) return { classes: [], niveauxMax: 0, effectifMax: 0, partages: 0, tient: true };
  if (classes > total) return null;
  const dedouble = (n: NiveauStructure) => prioritaire && r.dedoublement && DEDOUBLES.includes(n);
  // Le premier élève de chaque niveau : un découpage ailleurs partage un niveau.
  const debutNiveau = (p: number) => p === 0 || p === total || niveaux[p] !== niveaux[p - 1];
  const capMax = Math.max(r.effectifMax, r.effectifMaxMulti, r.effectifDedouble);
  // dp[c][p] : la meilleure façon de placer les p premiers élèves dans c classes.
  const dp: (Cout | null)[][] = Array.from({ length: classes + 1 }, () => new Array<Cout | null>(total + 1).fill(null));
  dp[0][0] = { amp: 0, max: 0, extra: 0, partages: 0, depuis: -1 };
  for (let c = 1; c <= classes; c++) {
    for (let p = c; p <= total - (classes - c); p++) {
      let best: Cout | null = null;
      // La classe prend les élèves q..p-1 ; ses niveaux se comptent en remontant.
      let amp = 0;
      let dernier: NiveauStructure | null = null;
      let aDedouble = false;
      let mat = false;
      let elem = false;
      for (let q = p - 1; q >= Math.max(c - 1, p - capMax); q--) {
        if (niveaux[q] !== dernier) {
          amp++;
          dernier = niveaux[q];
          if (dedouble(niveaux[q])) aDedouble = true;
          if (MATERNELLE.includes(niveaux[q])) mat = true;
          else elem = true;
        }
        const taille = p - q;
        const cap = aDedouble ? r.effectifDedouble : amp >= 3 ? r.effectifMaxMulti : r.effectifMax;
        if ((aDedouble && amp > 1) || amp > limite) break;
        if (taille > cap) {
          if (taille > capMax) break;
          continue;
        }
        const avant = dp[c - 1][q];
        if (!avant) continue;
        const cout: Cout = { amp: Math.max(avant.amp, amp), max: Math.max(avant.max, taille), extra: avant.extra + amp - 1 + (mat && elem ? 1 : 0), partages: avant.partages + (debutNiveau(q) ? 0 : 1), depuis: q };
        if (meilleur(best, cout)) best = cout;
      }
      dp[c][p] = best;
    }
  }
  const fin = dp[classes][total];
  if (!fin) return null;
  // Reconstitution des classes.
  const bornes: [number, number][] = [];
  let p = total;
  for (let c = classes; c > 0; c--) {
    const x = dp[c][p]!;
    bornes.unshift([x.depuis, p]);
    p = x.depuis;
  }
  const lesClasses: ClasseStructure[] = bornes.map(([a, b]) => {
    const parts: { niveau: NiveauStructure; eleves: number }[] = [];
    for (let k = a; k < b; k++) {
      const d = parts[parts.length - 1];
      if (d && d.niveau === niveaux[k]) d.eleves++;
      else parts.push({ niveau: niveaux[k], eleves: 1 });
    }
    return { parts, eleves: b - a };
  });
  return { classes: lesClasses, niveauxMax: fin.amp, effectifMax: fin.max, partages: fin.partages, tient: fin.amp <= limiteNiveaux(effectifs, classes, r) };
}

/**
 * §STRUCTURES-LIMITE — Le nombre de niveaux admis par classe : le maximum réglé, ou davantage quand l'école n'a pas assez
 * de classes pour faire autrement (une classe unique réunit tous ses niveaux ; deux classes pour huit
 * niveaux en font quatre chacune). Une petite école rurale n'est donc pas signalée pour sa structure
 * habituelle ; seuls ses effectifs comptent.
 */
export function limiteNiveaux(effectifs: Record<NiveauStructure, number>, classes: number, r: ReglagesStructures): number {
  const presents = NIVEAUX_STRUCTURE.filter((n) => effectifs[n] > 0).length;
  return Math.max(r.niveauxMax, Math.ceil(presents / Math.max(1, classes)));
}

/** Le plus petit nombre de classes qui permet une répartition qui tient (null au-delà de 40). */
export function classesNecessaires(effectifs: Record<NiveauStructure, number>, r: ReglagesStructures, prioritaire = false): number | null {
  const total = NIVEAUX_STRUCTURE.reduce((s, n) => s + effectifs[n], 0);
  if (!total) return 0;
  for (let c = Math.max(1, Math.ceil(total / Math.max(r.effectifMax, r.effectifMaxMulti, r.effectifDedouble))); c <= Math.min(40, total); c++) {
    const s = repartir(effectifs, c, r, prioritaire);
    if (s?.tient) return c;
  }
  return null;
}

/** Pourquoi une répartition ne tient pas, en mots. */
export function raisonStructure(s: Structure | null, classes: number, r: ReglagesStructures): string {
  if (!s) return `aucune répartition en ${classes} classe${classes > 1 ? "s" : ""} ne reste sous l'effectif maximal`;
  if (!s.tient) return `il faudrait un cours à ${s.niveauxMax} niveaux (${r.niveauxMax} au plus, sauf quand le nombre de classes l'impose)`;
  return "";
}
