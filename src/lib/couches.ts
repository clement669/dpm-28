/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURBES-COUCHES — Version 0.49.0 : des couches superposées dans la vue en courbes plein écran.
 *
 * Une couche, c'est une mesure (élèves, classes, élèves par classe, un niveau…) pour un territoire
 * (l'ensemble, une circonscription, une commune, une école, un collège). On en superpose autant
 * qu'on veut, et autant de courbes de contexte (naissances, logements autorisés, logements
 * commencés), pour mettre plusieurs choses en relation d'un coup d'œil.
 *
 * Pour que tout reste lisible :
 *  - la couleur suit le territoire, le dessin du trait suit la mesure (plein, tirets, points…) ;
 *  - deux axes : à gauche, l'unité de la première mesure choisie ; à droite, les autres (des
 *    élèves et des élèves par classe n'ont pas le même ordre de grandeur). La base 100 ramène tout
 *    sur un seul axe, pour comparer des évolutions ;
 *  - la légende masque ou met en avant un territoire, une mesure ou un contexte, d'un clic ou au
 *    survol.
 */

/** Le dessin du trait de chaque mesure, dans l'ordre du choix (six mesures au plus). */
export const TRAITS_MESURES = ["", "9 5", "2 4", "12 4 2 4", "5 3", "1 3 7 3"];
export const MESURES_MAX = TRAITS_MESURES.length;

/** Le dessin de chaque courbe de contexte : des points, de tailles et d'écarts différents. */
export const TRAITS_CONTEXTES: Record<string, { dash: string; epaisseur: number }> = {
  naissances: { dash: "0.1 5", epaisseur: 2.5 },
  autorises: { dash: "0.1 8", epaisseur: 4 },
  commences: { dash: "0.1 3 4 3", epaisseur: 2 },
};

export type Axe = "g" | "d";

/**
 * L'axe de chaque mesure : à gauche, celles qui ont l'unité de la première ; à droite, les autres.
 * En base 100, tout est sur l'axe de gauche.
 */
export function axesDesMesures(mesures: { cle: string; unite: string }[], base100: boolean): Map<string, Axe> {
  const premiere = mesures[0]?.unite;
  return new Map(mesures.map((m) => [m.cle, base100 || m.unite === premiere ? "g" : "d"]));
}

/** Les unités d'un axe, sans doublon, pour son titre (« élèves », « classes · élèves par classe »). */
export function titreAxe(mesures: { cle: string; unite: string }[], axes: Map<string, Axe>, axe: Axe): string {
  return [...new Set(mesures.filter((m) => axes.get(m.cle) === axe).map((m) => m.unite))].join(" · ");
}

/**
 * Les réglages d'avant la 0.49.0 (une seule mesure, un seul contexte) repris dans les nouveaux
 * (des listes), pour que personne ne perde ses choix.
 */
export function reprendreReglages<T extends Record<string, unknown>>(lus: T): T & { mesures?: string[]; mesuresColleges?: string[]; contextes?: string[] } {
  const r: Record<string, unknown> = { ...lus };
  if (!Array.isArray(r.mesures) && typeof r.mesure === "string") r.mesures = [r.mesure];
  if (!Array.isArray(r.mesuresColleges) && typeof r.mesureCollege === "string") r.mesuresColleges = [r.mesureCollege];
  if (!Array.isArray(r.contextes) && typeof r.superposer === "string") r.contextes = r.superposer ? [r.superposer] : [];
  delete r.mesure;
  delete r.mesureCollege;
  delete r.superposer;
  return r as T & { mesures?: string[]; mesuresColleges?: string[]; contextes?: string[] };
}

/** Une couche est-elle mise en avant par le survol de la légende (« t:… », « m:… » ou « c:… ») ? */
export function enAvant(survol: string | null, couche: { territoire: string; mesure?: string; contexte?: string }): boolean {
  if (!survol) return true;
  const [sorte, cle] = [survol.slice(0, 1), survol.slice(2)];
  if (sorte === "t") return couche.territoire === cle;
  if (sorte === "m") return couche.mesure === cle;
  if (sorte === "c") return couche.contexte === cle;
  return true;
}
