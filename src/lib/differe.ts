/**
 * Règle des 3 secondes : un changement d'avancement n'est enregistré qu'après 3 secondes.
 * Pendant ce délai, on peut l'annuler (clic sur le cercle) ou changer d'avis ; revenir à la
 * valeur de départ annule tout. Rien n'arrive dans l'historique tant que le délai court.
 *
 * Cette partie ne contient que la logique (testée) ; les minuteurs sont dans le composant React.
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
