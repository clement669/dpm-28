/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALENDRIER-BARRES — Version 0.90.0 : dans le calendrier de la division, une absence de plusieurs
 * jours n'est plus une pastille par jour mais une barre continue sur la semaine, avec le nom une
 * seule fois, comme dans tout agenda moderne.
 *
 * Ici, le seul calcul : découper chaque semaine en barres (jours consécutifs d'absence d'une même
 * personne) et leur donner une ligne, la première libre, pour que deux barres ne se chevauchent pas.
 */

export interface BarreAbsence {
  agent: number;
  /** Indices des jours dans la semaine (0 = lundi), bornes comprises. */
  debut: number;
  fin: number;
  /** Ligne de la barre dans la semaine (0 = la première). */
  ligne: number;
}

/** Les barres d'une semaine ; `absents(jour)` donne les agents absents ce jour-là. */
export function barresAbsences(semaine: number[], absents: (jour: number) => number[]): BarreAbsence[] {
  const parJour = semaine.map((j) => new Set(absents(j)));
  const barres: Omit<BarreAbsence, "ligne">[] = [];
  parJour.forEach((agents, i) => {
    for (const a of agents) {
      if (i > 0 && parJour[i - 1].has(a)) continue; // déjà dans la barre de la veille
      let fin = i;
      while (fin + 1 < parJour.length && parJour[fin + 1].has(a)) fin++;
      barres.push({ agent: a, debut: i, fin });
    }
  });
  // Les plus longues d'abord à jour égal, puis la première ligne libre.
  barres.sort((x, y) => x.debut - y.debut || y.fin - x.fin || x.agent - y.agent);
  const finDeLigne: number[] = [];
  const res = barres.map((b) => {
    let ligne = finDeLigne.findIndex((f) => f < b.debut);
    if (ligne < 0) ligne = finDeLigne.length;
    finDeLigne[ligne] = b.fin;
    return { ...b, ligne };
  });
  return res.sort((x, y) => x.debut - y.debut || x.ligne - y.ligne);
}
