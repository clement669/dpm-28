/** Listes de valeurs partagées par le schéma Grist et l'interface. */

/**
 * Rôles : ces valeurs sont des codes enregistrés dans Grist (on ne les change pas). L'affichage est
 * accordé selon le genre de la personne (voir libelleRole dans lib/agents).
 */
export const ROLES = ["Agent", "Cheffe de bureau", "Chef de division"] as const;
export type Role = (typeof ROLES)[number];

export const GENRES = ["Féminin", "Masculin", "Non précisé"] as const;

/** Bureaux de rattachement d'un agent (choix multiple). */
export const BUREAUX = ["1D", "2D", "Division"] as const;

/** Bureau pilote d'un dossier : décide qui l'encadre. */
export const BUREAUX_PILOTES = ["1D", "2D", "Division"] as const;

export const TYPES_DOSSIER = ["Ponctuel", "Annuel", "Permanent"] as const;

export const AVANCEMENTS = ["À faire", "En cours", "Terminé", "Abandonné"] as const;
export type Avancement = (typeof AVANCEMENTS)[number];

/** Un dossier ou une tâche « clos » ne compte plus dans les échéances. */
export function estClos(avancement: string): boolean {
  return avancement === "Terminé" || avancement === "Abandonné";
}
