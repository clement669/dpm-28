/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AVANCEMENT-DIFFERE — La règle des 3 secondes : la logique.
 *
 * Un changement d'avancement n'est enregistré qu'au bout de 3 secondes. Pendant ce délai, on peut
 * l'annuler (clic sur le cercle) ou changer d'avis ; revenir à la valeur de départ annule tout.
 * Rien n'arrive dans l'historique tant que le délai court : un mauvais clic ne laisse aucune trace,
 * ni dans le journal ni dans les indicateurs.
 *
 * Ce fichier ne contient que la logique, testée ; les minuteurs sont dans le crochet useDifferes
 * (§AVANCEMENT-MINUTEURS).
 */
export const DELAI_ANNULATION_MS = 3000;

export interface Attente<V> {
  /** Valeur enregistrée dans Grist avant le premier clic. */
  initiale: V;
  /** Valeur demandée, affichée en attendant. */
  cible: V;
  /** Heure du dernier clic (ms) : départ du compte à rebours. */
  depuis: number;
}

/**
 * Nouveau clic sur un élément. Renvoie l'attente à conserver, ou null si le changement est
 * annulé (retour à la valeur de départ).
 */
export function demander<V>(existante: Attente<V> | undefined, actuelle: V, nouvelle: V, maintenant: number): Attente<V> | null {
  const initiale = existante ? existante.initiale : actuelle;
  if (nouvelle === initiale) return null;
  return { initiale, cible: nouvelle, depuis: maintenant };
}

/** Part du délai écoulée (0 à 1), pour dessiner le cercle. */
export function avancementDuDelai(attente: Attente<unknown>, maintenant: number, delai = DELAI_ANNULATION_MS): number {
  return Math.min(1, Math.max(0, (maintenant - attente.depuis) / delai));
}
