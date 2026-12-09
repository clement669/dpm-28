/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-EVOLUTION — Version 0.37.0 (lot 22) : l'évolution des écoles sur la carte.
 *
 * Deux mesures, sur trois ans (de la dernière rentrée publiée à celle d'il y a trois ans) :
 *  - les **élèves**, en pourcentage ;
 *  - les **élèves par classe**, en écart (+1,2 élève par classe).
 * Deux façons de les montrer :
 *  - un **dégradé** sur les communes : leurs écoles additionnées (écoles fermées entre-temps
 *    comprises, pour ne pas confondre un regroupement avec une hausse), et, si on le demande,
 *    **lissé** avec les communes voisines (moyenne pondérée par les élèves) : on voit les tendances
 *    d'un territoire plutôt que les sauts d'une petite commune ;
 *  - des **triangles** sur les écoles : vers le haut pour une hausse, vers le bas pour une baisse,
 *    d'autant plus grands que l'évolution est forte.
 * Couleurs divergentes : bleu pour une hausse, orangé pour une baisse, gris au milieu ; l'échelle
 * est bornée (±15 % ; ±2 élèves par classe) pour que quelques extrêmes n'écrasent pas le reste.
 */
import type { EcoleCS } from "./carteScolaire";

export type MesureEvolution = "eleves" | "ed";
export const BORNES: Record<MesureEvolution, number> = { eleves: 0.15, ed: 2 };

export interface EvolutionZone {
  de: number;
  a: number;
  /** Élèves : variation relative ; élèves par classe : écart. */
  valeur: number;
  eleves: number;
  edDe: number | null;
  edA: number | null;
}

/** Les totaux d'un ensemble d'écoles à une rentrée (élèves, élèves ordinaires, classes ordinaires). */
function totaux(ecoles: EcoleCS[], an: number) {
  let eleves = 0;
  let ordinaires = 0;
  let divisions = 0;
  let vu = false;
  for (const e of ecoles) {
    // La valeur de la rentrée, publiée ou constatée (le constat fait foi pour son année).
    const a = e.serie.find((x) => x.an === an);
    if (!a) continue;
    vu = true;
    eleves += a.eleves;
    if (a.ed !== null && a.divisions) {
      ordinaires += a.ed * a.divisions;
      divisions += a.divisions;
    }
  }
  return vu ? { eleves, ed: divisions ? ordinaires / divisions : null } : null;
}

/** L'évolution d'un ensemble d'écoles entre deux rentrées publiées. */
export function evolutionDe(ecoles: EcoleCS[], de: number, a: number, mesure: MesureEvolution): EvolutionZone | null {
  const x = totaux(ecoles, de);
  const y = totaux(ecoles, a);
  if (!x || !y || x.eleves <= 0) return null;
  const valeur = mesure === "eleves" ? (y.eleves - x.eleves) / x.eleves : x.ed !== null && y.ed !== null ? y.ed - x.ed : null;
  if (valeur === null) return null;
  return { de: x.eleves, a: y.eleves, valeur, eleves: y.eleves, edDe: x.ed, edA: y.ed };
}

/** L'évolution de chaque commune (ses écoles additionnées, fermées comprises). */
export function evolutionsCommunes(ecoles: EcoleCS[], de: number, a: number, mesure: MesureEvolution): Map<string, EvolutionZone> {
  const parCommune = new Map<string, EcoleCS[]>();
  for (const e of ecoles) if (e.codeCommune) parCommune.set(e.codeCommune, [...(parCommune.get(e.codeCommune) ?? []), e]);
  const r = new Map<string, EvolutionZone>();
  for (const [code, es] of parCommune) {
    const v = evolutionDe(es, de, a, mesure);
    if (v) r.set(code, v);
  }
  return r;
}

/**
 * Le lissage : la valeur d'une commune devient la moyenne de la sienne et de celles de ses voisines,
 * pondérée par leurs élèves. Une commune sans école prend celle de ses voisines qui en ont.
 */
export function lisser(valeurs: Map<string, EvolutionZone>, voisines: Map<string, Set<string>>, codes: string[]): Map<string, number> {
  const r = new Map<string, number>();
  for (const code of codes) {
    let somme = 0;
    let poids = 0;
    for (const k of [code, ...(voisines.get(code) ?? [])]) {
      const v = valeurs.get(k);
      if (!v) continue;
      // La commune elle-même compte double : le lissage adoucit, il n'efface pas.
      const p = v.eleves * (k === code ? 2 : 1);
      somme += v.valeur * p;
      poids += p;
    }
    if (poids) r.set(code, somme / poids);
  }
  return r;
}

const ARRETS: [number, [number, number, number]][] = [
  [-1, [169, 70, 0]],
  [-0.66, [217, 115, 58]],
  [-0.33, [242, 184, 146]],
  [0, [229, 229, 229]],
  [0.33, [166, 191, 230]],
  [0.66, [91, 133, 207]],
  [1, [38, 72, 154]],
];

/** La couleur d'une valeur, sur l'échelle divergente bornée à ±borne. */
export function couleurEvolution(valeur: number, borne: number): string {
  const t = Math.max(-1, Math.min(1, valeur / borne));
  for (let i = 1; i < ARRETS.length; i++) {
    const [x1, c1] = ARRETS[i];
    const [x0, c0] = ARRETS[i - 1];
    if (t <= x1) {
      const f = (t - x0) / (x1 - x0);
      const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
    }
  }
  return "rgb(38, 72, 154)";
}

/** Le dégradé de la légende (CSS). */
export const DEGRADE_LEGENDE = `linear-gradient(90deg, ${ARRETS.map(([x, c]) => `rgb(${c.join(",")}) ${((x + 1) / 2) * 100}%`).join(", ")})`;

/** La valeur en mots : « +4,2 % » ou « −1,3 élève par classe ». */
export function texteEvolution(valeur: number, mesure: MesureEvolution): string {
  const s = valeur > 0 ? "+" : valeur < 0 ? "−" : "";
  if (mesure === "eleves") return `${s}${Math.abs(valeur * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  const v = Math.abs(valeur).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return `${s}${v} élève${Math.abs(valeur) >= 2 ? "s" : ""} par classe`;
}

/** Le triangle d'une école (SVG), orienté et dimensionné selon l'évolution. */
export function triangleEvolution(valeur: number, borne: number): { html: string; taille: number } {
  const t = Math.min(1, Math.abs(valeur) / borne);
  const taille = Math.round(10 + 12 * t);
  const couleur = couleurEvolution(valeur, borne);
  const stable = Math.abs(valeur) < borne * 0.05;
  const forme = stable
    ? `<circle cx="12" cy="12" r="4" />`
    : valeur > 0
      ? `<path d="M12 3 L21 20 L3 20 Z" />`
      : `<path d="M12 21 L3 4 L21 4 Z" />`;
  return { html: `<svg viewBox="0 0 24 24" width="${taille}" height="${taille}" aria-hidden="true" style="fill:${couleur}">${forme}</svg>`, taille };
}
