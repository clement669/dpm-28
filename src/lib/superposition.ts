/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SUPERPOSITION — Version 0.43.0 (lot 22) : une courbe de contexte (naissances, logements neufs)
 * posée sur une courbe d'élèves, dans les courbes plein écran.
 *
 * Les deux grandeurs n'ont pas la même échelle (des centaines d'élèves, des milliers de naissances).
 * Plutôt qu'un second axe, qui fait dire n'importe quoi au croisement de deux courbes, tout passe en
 * base 100, et la courbe de contexte part du même point que la courbe des élèves à leur première
 * rentrée commune : ce qui compte, c'est l'écart qui se creuse ensuite.
 *
 * Les naissances sont décalées de l'âge d'entrée : un enfant né en 2023 entre en PS à la rentrée 2026
 * (trois ans), en 6e à la rentrée 2034 (onze ans). Les logements sont placés à leur année civile.
 */
import type { PointSerie } from "./courbes";
import type { ParCommune } from "./logements";

export type Contexte = "" | "naissances" | "autorises" | "commences";

export const CONTEXTES: { cle: Exclude<Contexte, "">; libelle: string; court: string }[] = [
  { cle: "naissances", libelle: "Naissances", court: "naissances" },
  { cle: "autorises", libelle: "Logements autorisés", court: "logements autorisés" },
  { cle: "commences", libelle: "Logements commencés", court: "logements commencés" },
];

/** L'âge d'entrée : 3 ans pour l'école (la PS), 11 ans pour le collège (la 6e). */
export const decalageNaissances = (degre: "ecoles" | "colleges") => (degre === "colleges" ? 11 : 3);

export interface PointContexte {
  /** La rentrée où le point est placé. */
  an: number;
  /** L'année des naissances ou des logements (an − décalage). */
  source: number;
  valeur: number;
}

/**
 * La somme, rentrée par rentrée, des valeurs des communes données (toutes si null), l'année
 * « rentrée − décalage ». Chaque commune compte pour son poids (1, ou la part de la commune qui va au
 * collège quand elle est partagée entre plusieurs secteurs). Une année n'est gardée que si au moins
 * une des communes la connaît.
 */
export function serieContexte(donnees: ParCommune, communes: Map<string, number> | null, ans: number[], decalage: number): PointContexte[] {
  const r: PointContexte[] = [];
  const poids = communes ?? new Map([...donnees.keys()].map((c) => [c, 1]));
  for (const an of ans) {
    const source = an - decalage;
    let total = 0;
    let connu = false;
    for (const [c, w] of poids) {
      const v = donnees.get(c)?.get(source);
      if (v === undefined) continue;
      total += v * w;
      connu = true;
    }
    if (connu) r.push({ an, source, valeur: Math.round(total * 10) / 10 });
  }
  return r;
}

/**
 * La courbe de contexte à l'échelle de la courbe affichée : à la première rentrée commune, elle vaut
 * ce que vaut la courbe (en base 100 ou non) ; ensuite, elle suit ses propres variations.
 */
export function caler(contexte: PointContexte[], courbe: PointSerie[]): (PointContexte & { indice: number })[] {
  const ref = contexte.find((p) => p.valeur > 0 && courbe.some((q) => q.an === p.an));
  if (!ref) return [];
  const base = courbe.find((q) => q.an === ref.an)!.valeur;
  return contexte.map((p) => ({ ...p, indice: Math.round((p.valeur / ref.valeur) * base * 10) / 10 }));
}
