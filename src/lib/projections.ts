/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROJECTIONS — Version 0.35.0 (lot 22) : la projection des effectifs des rentrées suivantes.
 *
 * Le principe, rentrée après rentrée, école par école :
 *
 * 1. **Glissement des cohortes, pondéré par un taux de passage.** Les élèves d'un niveau passent au
 *    niveau suivant (MS → GS, CP → CE1…), multipliés par le taux de passage de l'école : sur les
 *    trois derniers passages connus, le nombre d'élèves arrivés au niveau suivant divisé par le
 *    nombre d'élèves du niveau de départ (taux « lissé sur 3 ans », les trois passages additionnés).
 *    Un taux calculé sur moins de 10 élèves n'est pas fiable : on prend alors celui du département
 *    (tous les passages de toutes les écoles additionnés), et à défaut 1. Un taux est tenu entre
 *    0,5 et 1,5.
 * 2. **De la grande section au CP**, les élèves changent souvent d'école : le CP d'une école
 *    élémentaire vient des grandes sections des maternelles qui l'alimentent (colonne « ALIMENTE »
 *    du constat), et de ses propres grandes sections pour une école primaire. Le taux de passage
 *    GS → CP est calculé de la même façon, sur ces grandes sections additionnées.
 * 3. **TPS et PS** n'ont pas de niveau d'avant : depuis 0.41.0, elles suivent les naissances de la
 *    commune de l'école (§PROJECTIONS-NAISSANCES) ; à défaut, elles prolongent la tendance de
 *    l'école, c'est-à-dire l'évolution annuelle moyenne de sa maternelle (ou, à défaut, de tous ses
 *    élèves) sur les trois dernières rentrées, tenue entre −15 % et +15 % par an.
 * 4. Les ULIS et UEMA restent au niveau de la dernière rentrée ; le nombre de classes aussi (une
 *    ouverture ou une fermeture se simule à part).
 *
 * Quand la dernière rentrée connue d'une école ne détaille pas sa maternelle (données publiées), son
 * total de maternelle est réparti également entre PS, MS et GS : la projection est alors dite
 * « estimée ».
 *
 * **Contrôle a posteriori** (§PROJECTIONS-CONTROLE) : on refait la projection d'une rentrée déjà
 * connue à partir de la précédente, avec les seules données de l'époque, et on la compare au
 * réel. Il en sort un biais (la projection a-t-elle tendance à trop prévoir ?) et une erreur
 * moyenne, qui servent à corriger la projection ou à l'entourer d'une fourchette.
 */
import { Naissances, Rapport, rapportNaissances, totalParAn } from "./naissances";
import { effectifsStructure, raisonStructure, repartir, Structure, STRUCTURES_DEFAUT } from "./structures";
import { Fragilite, FRAGILITE_DEFAUT, fragiliteDe, seuilAssoupli } from "./fragilite";
import type { EcoleCS, ReglagesCS, TypeEcole } from "./carteScolaire";
import { Constat } from "./constat";
import { diagnostic, Diagnostic, seuilDe } from "./seuils";
import { Annee, NIVEAUX_HISTORIQUE, NiveauHistorique } from "./historique";

export type Niveau = NiveauHistorique;
const MATERNELLE: Niveau[] = ["tps", "ps", "ms", "gs"];
const ELEMENTAIRE: Niveau[] = ["cp", "ce1", "ce2", "cm1", "cm2"];

/** Les passages d'un niveau au suivant (sans la GS → CP, à part). */
export const PASSAGES: [Niveau, Niveau][] = [
  ["ps", "ms"],
  ["ms", "gs"],
  ["cp", "ce1"],
  ["ce1", "ce2"],
  ["ce2", "cm1"],
  ["cm1", "cm2"],
];
export type CleTaux = `${Niveau}>${Niveau}`;
export const CLES_TAUX: CleTaux[] = ["ps>ms", "ms>gs", "gs>cp", "cp>ce1", "ce1>ce2", "ce2>cm1", "cm1>cm2"];
export const LIBELLES_TAUX: Record<CleTaux, string> = {
  "ps>ms": "PS → MS", "ms>gs": "MS → GS", "gs>cp": "GS → CP", "cp>ce1": "CP → CE1", "ce1>ce2": "CE1 → CE2", "ce2>cm1": "CE2 → CM1", "cm1>cm2": "CM1 → CM2",
} as Record<CleTaux, string>;

export const TAUX_MIN = 0.5;
export const TAUX_MAX = 1.5;
export const EFFECTIF_MIN_TAUX = 10;
export const TENDANCE_MAX = 0.15;
const PASSAGES_LISSES = 3;

/** Une rentrée d'une école, telle que la projection la manipule. */
export interface Etat {
  niveaux: Record<Niveau, number>;
  ulis: number;
  uema: number;
  classes: number | null;
  /** Les classes ordinaires, sans les dispositifs (base des élèves par classe). */
  divisions: number | null;
  /** Vrai si la maternelle a été répartie faute de détail (ou si l'état vient d'une telle rentrée). */
  estime: boolean;
  projete: boolean;
}

export const elevesDe = (e: Etat) => NIVEAUX_HISTORIQUE.reduce((s, n) => s + e.niveaux[n], 0) + e.ulis + e.uema;
/** Élèves par division (sans ULIS ni UEMA), avec `divisions` classes ordinaires. */
export const edDe = (e: Etat, divisions = e.divisions) => (divisions && divisions > 0 ? Math.round((NIVEAUX_HISTORIQUE.reduce((s, n) => s + e.niveaux[n], 0) / divisions) * 100) / 100 : null);
const vide = (): Record<Niveau, number> => Object.fromEntries(NIVEAUX_HISTORIQUE.map((n) => [n, 0])) as Record<Niveau, number>;

/** Une rentrée connue, mise en forme ; null si les niveaux manquent (une rentrée sans détail). */
export function etatDepuisAnnee(a: Annee, uema = 0): Etat | null {
  const niveaux = vide();
  let detaille = false;
  for (const n of NIVEAUX_HISTORIQUE) {
    if (a.niveaux[n] !== undefined) {
      niveaux[n] = a.niveaux[n]!;
      detaille = true;
    }
  }
  if (!detaille && !a.maternelle) return null;
  const matDetaillee = MATERNELLE.some((n) => a.niveaux[n] !== undefined);
  let estime = false;
  if (!matDetaillee && (a.maternelle ?? 0) > 0) {
    // Maternelle sans détail : répartie également entre PS, MS et GS.
    const t = a.maternelle!;
    niveaux.ps = Math.round(t / 3);
    niveaux.ms = Math.round(t / 3);
    niveaux.gs = t - niveaux.ps - niveaux.ms;
    estime = true;
  }
  return { niveaux, ulis: a.ulis ?? 0, uema, classes: a.classes, divisions: a.divisions, estime, projete: false };
}

/** Le taux d'un passage, et d'où il vient. */
export interface Taux {
  valeur: number;
  source: "école" | "département" | "défaut";
  /** Élèves au départ et à l'arrivée, sur les passages retenus (pour l'expliquer). */
  depart: number;
  arrivee: number;
  /** Les rentrées de départ retenues. */
  rentrees: number[];
}

const borne = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export interface ContexteProjection {
  /** Les rentrées connues de chaque école, mises en forme. */
  etats: Map<string, Map<number, Etat>>;
  /** Pour chaque école élémentaire ou primaire : les maternelles qui l'alimentent. */
  alimentees: Map<string, string[]>;
  /** Pour chaque maternelle : l'école qu'elle alimente. */
  alimente: Map<string, string>;
  /** Les rentrées connues de chaque école, triées (pour la tendance). */
  series: Map<string, Annee[]>;
  /** Ne voir que les rentrées jusqu'à celle-ci (contrôle a posteriori). */
  jusqua: number;
  /** 0.41.0 : les naissances par commune et la commune de chaque école (§NAISSANCES), si on les a. */
  naissances?: { n: Naissances; departement: Map<number, number>; communeDe: Map<string, string> };
}

/** Le contexte, à partir des séries et du dernier constat (pour savoir qui alimente qui). */
export function contexte(series: Map<string, Annee[]>, constats: Constat[], jusqua = Infinity, naissances?: { n: Naissances; communeDe: Map<string, string> }): ContexteProjection {
  const etats = new Map<string, Map<number, Etat>>();
  const uemaDe = new Map<string, number>();
  for (const c of constats) uemaDe.set(`${c.uai}|${c.rentree.slice(0, 4)}`, c.uema ?? 0);
  for (const [uai, serie] of series) {
    const m = new Map<number, Etat>();
    for (const a of serie) {
      if (a.an > jusqua) continue;
      const e = etatDepuisAnnee(a, uemaDe.get(`${uai}|${a.an}`) ?? 0);
      if (e) m.set(a.an, e);
    }
    if (m.size) etats.set(uai, m);
  }
  const derniere = constats.reduce((a, c) => (c.rentree > a ? c.rentree : a), "");
  const alimente = new Map<string, string>();
  const alimentees = new Map<string, string[]>();
  for (const c of constats) {
    if (c.rentree !== derniere || !c.alimente || c.alimente === c.uai) continue;
    alimente.set(c.uai, c.alimente);
    alimentees.set(c.alimente, [...(alimentees.get(c.alimente) ?? []), c.uai]);
  }
  return {
    etats,
    alimentees,
    alimente,
    series: new Map([...series].map(([u, s]) => [u, s.filter((a) => a.an <= jusqua)])),
    jusqua,
    naissances: naissances && naissances.n.size ? { ...naissances, departement: totalParAn(naissances.n) } : undefined,
  };
}

/**
 * §PROJECTIONS-NAISSANCES — 0.41.0 : le rapport des naissances de la commune de l'école entre les
 * générations qui entrent en PS (ou en TPS) à deux rentrées qui se suivent. Null sans naissances
 * pour ces années : la tendance de l'école prend alors le relais.
 */
export function rapportEntree(ctx: ContexteProjection, uai: string, rentree: number, niveau: "ps" | "tps"): Rapport | null {
  const x = ctx.naissances;
  const commune = x?.communeDe.get(uai);
  if (!x || !commune) return null;
  const age = niveau === "ps" ? 3 : 2;
  return rapportNaissances(x.n, [commune], rentree - 1 - age, rentree - age, x.departement);
}

/** Les grandes sections qui arrivent au CP d'une école, une rentrée donnée (les siennes et celles des maternelles qui l'alimentent). */
function gsVers(ctx: ContexteProjection, uai: string, an: number, etats = ctx.etats): { uai: string; gs: number }[] {
  const r: { uai: string; gs: number }[] = [];
  const propre = etats.get(uai)?.get(an);
  if (propre && propre.niveaux.gs > 0) r.push({ uai, gs: propre.niveaux.gs });
  for (const m of ctx.alimentees.get(uai) ?? []) {
    const e = etats.get(m)?.get(an);
    if (e) r.push({ uai: m, gs: e.niveaux.gs });
  }
  return r;
}

/** Les passages observés d'une école pour un taux (départ, arrivée, rentrée de départ), les plus récents d'abord. */
function passagesObserves(ctx: ContexteProjection, uai: string, cle: CleTaux): { depart: number; arrivee: number; an: number }[] {
  const m = ctx.etats.get(uai);
  if (!m) return [];
  const [de, vers] = cle.split(">") as [Niveau, Niveau];
  const r: { depart: number; arrivee: number; an: number }[] = [];
  for (const an of [...m.keys()].sort((a, b) => b - a)) {
    const suivant = m.get(an + 1);
    if (!suivant || suivant.estime) continue;
    const e = m.get(an)!;
    let depart: number;
    if (cle === "gs>cp") {
      // Les GS de l'école et de ses maternelles, à condition de les connaître vraiment.
      const sources = gsVers(ctx, uai, an).filter((x) => !ctx.etats.get(x.uai)?.get(an)?.estime);
      depart = sources.reduce((s, x) => s + x.gs, 0);
      if (!sources.length) continue;
    } else {
      if (e.estime && MATERNELLE.includes(de)) continue;
      depart = e.niveaux[de];
    }
    const arrivee = suivant.niveaux[vers];
    if (depart <= 0 && arrivee <= 0) continue;
    r.push({ depart, arrivee, an });
  }
  return r;
}

/** Les taux du département : tous les passages récents de toutes les écoles, additionnés. */
export function tauxDepartement(ctx: ContexteProjection): Record<CleTaux, Taux> {
  const r = {} as Record<CleTaux, Taux>;
  for (const cle of CLES_TAUX) {
    let depart = 0;
    let arrivee = 0;
    const ans = new Set<number>();
    for (const uai of ctx.etats.keys())
      for (const p of passagesObserves(ctx, uai, cle).slice(0, PASSAGES_LISSES)) {
        // Une école sans élève au départ ne dit rien d'un passage.
        if (p.depart <= 0) continue;
        depart += p.depart;
        arrivee += p.arrivee;
        ans.add(p.an);
      }
    r[cle] = depart >= EFFECTIF_MIN_TAUX
      ? { valeur: borne(arrivee / depart, TAUX_MIN, TAUX_MAX), source: "département", depart, arrivee, rentrees: [...ans].sort() }
      : { valeur: 1, source: "défaut", depart, arrivee, rentrees: [] };
  }
  return r;
}

/** Le taux d'une école pour un passage (le sien s'il repose sur assez d'élèves, sinon celui du département). */
export function tauxEcole(ctx: ContexteProjection, uai: string, cle: CleTaux, departement: Record<CleTaux, Taux>): Taux {
  const p = passagesObserves(ctx, uai, cle).slice(0, PASSAGES_LISSES);
  const depart = p.reduce((s, x) => s + x.depart, 0);
  const arrivee = p.reduce((s, x) => s + x.arrivee, 0);
  if (depart >= EFFECTIF_MIN_TAUX) return { valeur: borne(arrivee / depart, TAUX_MIN, TAUX_MAX), source: "école", depart, arrivee, rentrees: p.map((x) => x.an).sort() };
  return departement[cle];
}

/** La tendance annuelle d'une école (maternelle, sinon tous ses élèves) sur ses trois dernières rentrées. */
export function tendance(ctx: ContexteProjection, uai: string): { valeur: number; base: "maternelle" | "élèves" | "aucune"; de?: number; a?: number } {
  const s = ctx.series.get(uai) ?? [];
  const der = s[s.length - 1];
  if (!der) return { valeur: 0, base: "aucune" };
  const avant = s.find((a) => a.an === der.an - 3) ?? s.find((a) => a.an === der.an - 2) ?? s.find((a) => a.an === der.an - 1);
  if (!avant) return { valeur: 0, base: "aucune" };
  const ecart = der.an - avant.an;
  const mat = (a: Annee) => a.maternelle ?? MATERNELLE.reduce((x, n) => x + (a.niveaux[n] ?? 0), 0);
  const [v0, v1, base] = mat(avant) > 0 && mat(der) > 0 ? [mat(avant), mat(der), "maternelle" as const] : [avant.eleves, der.eleves, "élèves" as const];
  if (v0 <= 0) return { valeur: 0, base: "aucune" };
  return { valeur: borne(Math.pow(v1 / v0, 1 / ecart) - 1, -TENDANCE_MAX, TENDANCE_MAX), base, de: avant.an, a: der.an };
}

export interface ProjectionEcole {
  uai: string;
  /** La dernière rentrée connue (point de départ). */
  base: number;
  /** Les rentrées, connues puis projetées, de la base à la cible. */
  annees: Map<number, Etat>;
  taux: Record<CleTaux, Taux>;
  tendance: ReturnType<typeof tendance>;
  /** 0.41.0 : le rapport des naissances appliqué à la PS de chaque rentrée projetée (§PROJECTIONS-NAISSANCES). */
  naissancesPS: Map<number, Rapport>;
}

/**
 * §PROJECTIONS-CALCUL — Projette toutes les écoles jusqu'à la rentrée `cible`, rentrée par rentrée
 * (les GS projetées des maternelles servent au CP projeté des élémentaires de l'année d'après).
 */
export function projeter(ctx: ContexteProjection, cible: number): Map<string, ProjectionEcole> {
  const departement = tauxDepartement(ctx);
  const r = new Map<string, ProjectionEcole>();
  const etats = new Map<string, Map<number, Etat>>();
  const plusRecente = Math.max(...[...ctx.etats.values()].map((m) => Math.max(...m.keys())));
  for (const [uai, m] of ctx.etats) {
    const base = Math.max(...m.keys());
    // Une école absente des deux dernières rentrées connues a fermé : elle ne se projette pas.
    if (base < plusRecente - 1) continue;
    etats.set(uai, new Map([[base, m.get(base)!]]));
    const taux = Object.fromEntries(CLES_TAUX.map((c) => [c, tauxEcole(ctx, uai, c, departement)])) as Record<CleTaux, Taux>;
    r.set(uai, { uai, base, annees: etats.get(uai)!, taux, tendance: tendance(ctx, uai), naissancesPS: new Map() });
  }
  const debut = Math.min(...[...r.values()].map((p) => p.base));
  for (let an = debut; an < cible; an++) {
    for (const p of r.values()) {
      const e = p.annees.get(an);
      if (!e || p.annees.has(an + 1)) continue;
      const n = vide();
      const g = 1 + p.tendance.valeur;
      // TPS et PS : les naissances de la commune quand on les a, sinon la tendance de l'école.
      const rPs = rapportEntree(ctx, p.uai, an + 1, "ps");
      const rTps = rapportEntree(ctx, p.uai, an + 1, "tps");
      if (rPs) p.naissancesPS.set(an + 1, rPs);
      n.tps = Math.round(e.niveaux.tps * (rTps?.valeur ?? g));
      n.ps = Math.round(e.niveaux.ps * (rPs?.valeur ?? g));
      for (const [de, vers] of PASSAGES) n[vers] = Math.round(e.niveaux[de] * p.taux[`${de}>${vers}` as CleTaux].valeur);
      // GS → CP : ses propres GS et celles des maternelles qui l'alimentent (projetées au besoin).
      const sources = gsVers(ctx, p.uai, an, etats);
      const gs = sources.reduce((s, x) => s + x.gs, 0);
      if (sources.length) n.cp = Math.round(gs * p.taux["gs>cp"].valeur);
      else {
        // Aucune grande section connue (une élémentaire dont on ne sait pas qui l'alimente) : la moyenne
        // de ses trois derniers CP, prolongée par sa tendance.
        const cps = [...ctx.etats.get(p.uai)!.entries()].filter(([a]) => a <= an).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, x]) => x.niveaux.cp);
        n.cp = cps.length ? Math.round((cps.reduce((s, x) => s + x, 0) / cps.length) * g) : 0;
      }
      // Une maternelle n'a pas d'élémentaire ; une élémentaire n'a pas de maternelle à elle.
      const aMaternelle = MATERNELLE.some((x) => e.niveaux[x] > 0);
      const aElementaire = ELEMENTAIRE.some((x) => e.niveaux[x] > 0) || (ctx.alimentees.get(p.uai)?.length ?? 0) > 0;
      if (!aMaternelle) for (const x of MATERNELLE) n[x] = 0;
      if (!aElementaire) for (const x of ELEMENTAIRE) n[x] = 0;
      p.annees.set(an + 1, { niveaux: n, ulis: e.ulis, uema: e.uema, classes: e.classes, divisions: e.divisions, estime: e.estime, projete: true });
    }
  }
  return r;
}

/** Les écoles d'origine des élèves de CP d'une rentrée projetée (pour le camembert). */
export function originesCP(ctx: ContexteProjection, projections: Map<string, ProjectionEcole>, uai: string, an: number): { uai: string; gs: number; part: number }[] {
  const etats = new Map([...projections].map(([u, p]) => [u, p.annees]));
  const s = gsVers(ctx, uai, an - 1, etats).filter((x) => x.gs > 0);
  const total = s.reduce((t, x) => t + x.gs, 0);
  return s.map((x) => ({ ...x, part: total ? x.gs / total : 0 })).sort((a, b) => b.gs - a.gs);
}

// ---------------------------------------------------------------------------
// Contrôle a posteriori

export interface Controle {
  /** Rentrée projetée, à partir de la précédente. */
  an: number;
  ecoles: number;
  projete: number;
  reel: number;
  /** (projeté − réel) / réel, sur l'ensemble : positif si la projection prévoyait trop. */
  biais: number;
  /** Erreur absolue moyenne par école, en élèves et en part de l'effectif. */
  erreurMoyenne: number;
  erreurRelative: number;
  /** L'erreur de chaque école (projeté − réel), en élèves. */
  parEcole: Map<string, number>;
}

/**
 * §PROJECTIONS-CONTROLE — Refait la projection de chacune des `combien` dernières rentrées connues à
 * partir de la précédente, avec les seules données de l'époque, et la compare au réel.
 */
export function controler(series: Map<string, Annee[]>, constats: Constat[], derniere: number, combien = 3, naissances?: { n: Naissances; communeDe: Map<string, string> }): Controle[] {
  const r: Controle[] = [];
  for (let an = derniere; an > derniere - combien; an--) {
    // Les naissances des années utiles (an − 3 et avant) étaient déjà connues à la rentrée an − 1.
    const ctx = contexte(series, constats.filter((c) => Number(c.rentree.slice(0, 4)) <= an - 1), an - 1, naissances);
    const p = projeter(ctx, an);
    const parEcole = new Map<string, number>();
    let projete = 0;
    let reel = 0;
    let absolu = 0;
    for (const [uai, pe] of p) {
      if (pe.base !== an - 1) continue;
      const vrai = series.get(uai)?.find((a) => a.an === an);
      const proj = pe.annees.get(an);
      if (!vrai || !proj) continue;
      const e = elevesDe(proj);
      parEcole.set(uai, e - vrai.eleves);
      projete += e;
      reel += vrai.eleves;
      absolu += Math.abs(e - vrai.eleves);
    }
    if (!parEcole.size || !reel) continue;
    r.push({ an, ecoles: parEcole.size, projete, reel, biais: (projete - reel) / reel, erreurMoyenne: absolu / parEcole.size, erreurRelative: absolu / reel, parEcole });
  }
  return r;
}

/** La marge d'une école : son erreur absolue moyenne passée, sinon l'erreur relative moyenne du département. */
export function marge(controles: Controle[], uai: string, projete: number): number {
  return justesseEcole(controles, uai, projete).marge;
}

/** §PROJECTIONS-MARGE-ECOLE — 0.39.1 : la justesse passée d'une école, et la marge qui en découle. */
export interface JustesseEcole {
  /** Les écarts passés de l'école (projeté − réel), de la rentrée la plus récente à la plus ancienne. */
  ecarts: { an: number; ecart: number }[];
  /** L'écart moyen (en valeur absolue) de l'école seule, ou null sans contrôle. */
  propre: number | null;
  /** L'écart attendu d'une école de cette taille (erreur relative moyenne du département × effectif). */
  commune: number;
  /** La marge retenue : l'école seule, tempérée par l'écart commun quand elle a peu de contrôles. */
  marge: number;
  /** « dessous » ou « dessus » si tous ses contrôles (3 au moins) se trompent dans le même sens. */
  sens: "dessous" | "dessus" | null;
}

/**
 * La marge d'une école : son propre écart passé, rejoué sur les dernières rentrées (§PROJECTIONS-
 * CONTROLE). Avec peu de contrôles, une moyenne d'un ou deux écarts est fragile : je la tempère par
 * l'écart attendu d'une école de cette taille, avec un poids n / (n + 2) pour l'école (2 contrôles :
 * moitié-moitié ; 5 contrôles : 5/7 pour l'école).
 */
export function justesseEcole(controles: Controle[], uai: string, projete: number): JustesseEcole {
  const ecarts = controles.map((c) => ({ an: c.an, ecart: c.parEcole.get(uai) })).filter((x): x is { an: number; ecart: number } => x.ecart !== undefined);
  const rel = controles.length ? controles.reduce((s, c) => s + c.erreurRelative, 0) / controles.length : 0.05;
  const commune = Math.max(1, Math.round(projete * rel));
  if (!ecarts.length) return { ecarts, propre: null, commune, marge: commune, sens: null };
  const propre = ecarts.reduce((s, x) => s + Math.abs(x.ecart), 0) / ecarts.length;
  const w = ecarts.length / (ecarts.length + 2);
  const sens = ecarts.length >= 3 && ecarts.every((x) => x.ecart < 0) ? "dessous" : ecarts.length >= 3 && ecarts.every((x) => x.ecart > 0) ? "dessus" : null;
  return { ecarts, propre: Math.round(propre * 10) / 10, commune, marge: Math.max(1, Math.round(w * propre + (1 - w) * commune)), sens };
}

/** Le biais moyen des contrôles (0 s'il n'y en a pas). */
export const biaisMoyen = (controles: Controle[]) => (controles.length ? controles.reduce((s, c) => s + c.biais, 0) / controles.length : 0);

/** Une projection corrigée du biais passé (si elle prévoyait 3 % de trop, on retire ces 3 %). */
export const corriger = (projete: number, biais: number) => Math.round(projete / (1 + biais));

// ---------------------------------------------------------------------------
// Les lignes du tableau (école ou RPI)

/** Les élèves des classes ordinaires (sans ULIS ni UEMA). */
export const ordinairesDe = (e: Etat) => NIVEAUX_HISTORIQUE.reduce((s, n) => s + e.niveaux[n], 0);

/** Plusieurs rentrées additionnées (les écoles d'un RPI). */
export function sommeEtats(etats: Etat[]): Etat {
  const niveaux = Object.fromEntries(NIVEAUX_HISTORIQUE.map((n) => [n, etats.reduce((s, e) => s + e.niveaux[n], 0)])) as Etat["niveaux"];
  const total = (k: "classes" | "divisions") => (etats.every((e) => e[k] === null) ? null : etats.reduce((s, e) => s + (e[k] ?? 0), 0));
  return { niveaux, ulis: etats.reduce((s, e) => s + e.ulis, 0), uema: etats.reduce((s, e) => s + e.uema, 0), classes: total("classes"), divisions: total("divisions"), estime: etats.some((e) => e.estime), projete: etats.some((e) => e.projete) };
}

/** Une ligne du tableau : une école, ou un RPI compté comme un tout. */
export interface LigneProj {
  cle: string;
  nom: string;
  commune: string;
  rpi: string;
  ecoles: EcoleCS[];
  projections: ProjectionEcole[];
  /** La dernière rentrée connue (la plus récente des écoles du groupe) et son libellé. */
  base: number;
  baseTexte: string;
  /** Les rentrées connues puis projetées, additionnées. */
  annees: Map<number, Etat>;
  depart: number;
  brut: number;
  projete: number;
  marge: number;
  /** Élèves des classes ordinaires projetés (corrigés du biais si demandé) et classes ordinaires. */
  ordinaires: number;
  divisions: number | null;
  ed: number | null;
  type: TypeEcole;
  ep: "" | "REP" | "REP+";
  estime: boolean;
  diag: Diagnostic | null;
  /** 0.39.0 : les critères de fragilité et la tolérance appliquée aux seuils (§FRAGILITE). */
  fragilite: Fragilite;
  /** 0.39.0 : la répartition des élèves de la rentrée projetée dans ses classes (§STRUCTURES). */
  structure: Structure | null;
  /** 0.35.3 : la mesure simulée (classes ouvertes ou fermées), les classes et le E/D sans elle. */
  mesure: number;
  divisionsAvant: number | null;
  edAvant: number | null;
  /** L'école qui porte les mesures d'un RPI (celle qui a le plus de classes) ; l'école elle-même sinon. */
  porteur: string;
}

/** Les mesures simulées : classes ouvertes (+) ou fermées (−), par UAI. */
export type Mesures = Record<string, number>;

/**
 * §PROJECTIONS-LIGNES-TOUTES — Version 0.35.3 : les lignes de toutes les écoles projetées (un RPI
 * sur une ligne si demandé), avec leurs mesures. Les mesures d'un RPI s'additionnent.
 */
export function lignesProjection(
  ecoles: EcoleCS[],
  pr: { cible: number; controles: Controle[]; projections: Map<string, ProjectionEcole> },
  biais: number,
  options: { corriger: boolean; rpi: boolean },
  reglages: Pick<ReglagesCS, "seuils" | "vigilance"> & Partial<Pick<ReglagesCS, "fragilite" | "structures">>,
  mesures: Mesures,
): LigneProj[] {
  const r: LigneProj[] = [];
  const groupes = new Map<string, EcoleCS[]>();
  for (const e of ecoles) {
    const p = pr.projections.get(e.uai);
    if (!p || !p.annees.get(pr.cible)) continue;
    if (options.rpi && e.rpi) groupes.set(e.rpi, [...(groupes.get(e.rpi) ?? []), e]);
    else {
      const l = construireLigne([e], [p], pr, biais, options, reglages, "", mesures[e.uai] ?? 0);
      if (l) r.push(l);
    }
  }
  for (const [code, es] of groupes) {
    const l = construireLigne(es, es.map((e) => pr.projections.get(e.uai)!), pr, biais, options, reglages, es.length > 1 ? code : "", es.reduce((s, e) => s + (mesures[e.uai] ?? 0), 0));
    if (l) r.push(l);
  }
  return r;
}

/**
 * Ce que les seuils appellent, pour les lignes encore sans mesure : une ouverture où le seuil
 * d'ouverture est franchi, une fermeture où celui de fermeture l'est (par UAI de l'école qui porte la mesure).
 */
export function mesuresDesSeuils(lignes: LigneProj[]): Mesures {
  const r: Mesures = {};
  for (const l of lignes) {
    if (l.mesure || !l.diag) continue;
    if (l.diag.signal === "ouverture") r[l.porteur] = 1;
    else if (l.diag.signal === "fermeture" && !l.diag.structure && (l.divisions ?? 0) > 1) r[l.porteur] = -1;
  }
  return r;
}

/** La mesure d'une ligne changée de `delta` : reportée sur l'école qui la porte (les autres écoles d'un RPI sont remises à zéro). */
export function changerMesure(mesures: Mesures, l: LigneProj, delta: number): Mesures {
  const r = { ...mesures };
  for (const e of l.ecoles) delete r[e.uai];
  const v = l.mesure + delta;
  if (v) r[l.porteur] = v;
  return r;
}

/**
 * §PROJECTIONS-LIGNES — Version 0.35.1 : une ligne du tableau des projections, pour une école ou
 * pour les écoles d'un RPI additionnées (`rpi` : le code du RPI). Les élèves projetés peuvent être
 * corrigés du biais passé ; le diagnostic de seuil porte sur les élèves des classes ordinaires.
 *
 * 0.35.3 : `mesure` est l'ouverture (+1) ou la fermeture (−1) de classe simulée, appliquée dès la
 * première rentrée projetée ; les élèves par classe et le diagnostic de seuil en tiennent compte.
 */
export function construireLigne(
  ecoles: EcoleCS[],
  projections: ProjectionEcole[],
  pr: { cible: number; controles: Controle[] },
  biais: number,
  options: { corriger: boolean },
  reglages: Pick<ReglagesCS, "seuils" | "vigilance"> & Partial<Pick<ReglagesCS, "fragilite" | "structures">>,
  rpi = "",
  mesure = 0,
): LigneProj | null {
  const bases = projections.map((p) => p.base);
  const base = Math.max(...bases);
  const annees = new Map<number, Etat>();
  const avecMesure = (e: Etat): Etat =>
    mesure && e.projete && e.divisions !== null ? { ...e, divisions: Math.max(0, e.divisions + mesure), classes: e.classes === null ? null : Math.max(0, e.classes + mesure) } : e;
  let sansMesure: Etat | undefined;
  for (let an = projections.length > 1 ? base : Math.min(...bases); an <= pr.cible; an++) {
    const etats = projections.map((p) => p.annees.get(an));
    if (!etats.every((e): e is Etat => !!e)) continue;
    const e = projections.length > 1 ? sommeEtats(etats) : etats[0];
    if (an === pr.cible) sansMesure = e;
    annees.set(an, avecMesure(e));
  }
  const fin = annees.get(pr.cible);
  if (!fin || !sansMesure) return null;
  const divisionsAvant = sansMesure.divisions;
  const brut = elevesDe(fin);
  const projete = options.corriger ? corriger(brut, biais) : brut;
  const ordinaires = Math.round(ordinairesDe(fin) * (brut ? projete / brut : 1));
  const types = new Set(ecoles.map((e) => e.type));
  const type: TypeEcole = types.size === 1 ? [...types][0] : "primaire";
  const ep = ecoles.some((e) => e.ep === "REP+") ? "REP+" : ecoles.some((e) => e.ep === "REP") ? "REP" : "";
  const s = seuilDe(reglages.seuils, type, ep);
  const frag = fragiliteDe(ecoles, reglages.fragilite ?? FRAGILITE_DEFAUT);
  // La structure pédagogique (§STRUCTURES) : la répartition en `divisions` classes, et ce qu'elle
  // change au diagnostic de la moyenne.
  const rs = reglages.structures ?? STRUCTURES_DEFAUT;
  const prioritaire = ep !== "";
  const eff = effectifsStructure(fin.niveaux);
  const nb = fin.divisions ?? 0;
  const structure = nb > 0 ? repartir(eff, nb, rs, prioritaire) : null;
  let diag = s ? diagnostic(ordinaires, fin.divisions, seuilAssoupli(s.seuil, frag, reglages.fragilite ?? FRAGILITE_DEFAUT), reglages.vigilance, s.seuil) : null;
  if (s && diag && (diag.signal === "fermeture" || diag.signal === "procheFermeture") && nb > 1) {
    const moins = repartir(eff, nb - 1, rs, prioritaire);
    if (!moins?.tient) diag = { ...diag, structure: "fermetureImpossible", raison: raisonStructure(moins, nb - 1, rs) };
  }
  if (s && nb > 0 && !structure?.tient && (!diag || diag.signal !== "ouverture")) {
    diag = { signal: "ouverture", eleves: 0, seuil: diag?.seuil ?? s.seuil.ouverture ?? 0, structure: "ouvertureNecessaire", raison: raisonStructure(structure, nb, rs) };
  }
  const premiere = ecoles[0];
  return {
    cle: rpi ? `rpi:${rpi}` : premiere.uai,
    nom: rpi ? `RPI ${rpi}` : premiere.nom,
    commune: [...new Set(ecoles.map((e) => e.commune))].join(", "),
    rpi,
    ecoles,
    projections,
    base,
    baseTexte: Math.min(...bases) === base ? String(base) : `${Math.min(...bases)}-${base}`,
    annees,
    depart: projections.reduce((t, p) => t + elevesDe(p.annees.get(p.base)!), 0),
    brut,
    projete,
    marge: projections.reduce((t, p) => t + marge(pr.controles, p.uai, elevesDe(p.annees.get(pr.cible)!)) * (pr.cible - p.base), 0),
    ordinaires,
    divisions: fin.divisions,
    ed: fin.divisions ? Math.round((ordinaires / fin.divisions) * 100) / 100 : null,
    mesure,
    divisionsAvant,
    edAvant: divisionsAvant ? Math.round((ordinaires / divisionsAvant) * 100) / 100 : null,
    porteur: [...ecoles].sort((a, b) => (projections.find((p) => p.uai === b.uai)?.annees.get(base)?.divisions ?? 0) - (projections.find((p) => p.uai === a.uai)?.annees.get(base)?.divisions ?? 0) || a.uai.localeCompare(b.uai))[0].uai,
    type,
    ep,
    estime: projections.some((p) => p.annees.get(p.base)?.estime),
    diag,
    fragilite: frag,
    structure,
  };
}
