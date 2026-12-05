/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REFERENTIELS — Les listes de valeurs partagées par le schéma Grist et l'interface : rôles,
 * bureaux, avancements, types de situation, de notification, d'étiquette…
 *
 * Elles deviennent des listes de choix dans Grist. Une valeur se peut ajouter sans dommage ; la
 * renommer, en revanche, laisserait les anciennes lignes orphelines : abstenez-vous-en.
 */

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

/** Types d'étiquettes : personnelle (visible de son auteur), d'équipe, officielle (couleur commune). */
export const TYPES_ETIQUETTE = ["Personnelle", "Équipe", "Officielle"] as const;
export type TypeEtiquette = (typeof TYPES_ETIQUETTE)[number];

/** Palette « illustrative » étendue du DSFR, utilisée pour les étiquettes. */
export const COULEURS_ETIQUETTES = [
  "green-tilleul-verveine", "green-bourgeon", "green-emeraude", "green-menthe", "green-archipel",
  "blue-ecume", "blue-cumulus", "purple-glycine", "pink-macaron", "pink-tuile",
  "yellow-tournesol", "yellow-moutarde", "orange-terre-battue", "brown-cafe-creme",
  "brown-caramel", "brown-opera", "beige-gris-galet",
] as const;

/**
 * Situations d'une tâche ou d'un dossier : cumulables, chacune avec son début et sa fin.
 * Ces libellés sont enregistrés dans Grist (on ne les change pas).
 */
export const SITUATIONS = [
  "À envoyer",
  "En attente de réponse",
  "En attente de validation",
  "En attente de signature",
  "Demande à un collègue",
] as const;
export type TypeSituation = (typeof SITUATIONS)[number];

/** Types de notification ; chacun s'active ou se désactive dans « Mes réglages ». */
export const TYPES_NOTIFICATION = ["affectation", "demande", "demandeTraitee", "aide", "merci", "echeance", "modification", "message", "retour", "conges", "evenement", "partage"] as const;

/** Lot 11 : congés. */
export const MOMENTS_JOURNEE = ["Matin", "Après-midi"] as const;
export const STATUTS_PERIODE = ["Ouverte", "Validée"] as const;

/** Retours des agents (lot 9). */
export const TYPES_RETOUR = ["Idée", "Souci", "Question", "Merci"] as const;
export const STATUTS_RETOUR = ["Nouveau", "En cours", "Traité"] as const;

/** Thèmes des blagues. */
export const THEMES_BLAGUES = ["Administration", "Budget", "Locaux", "Démographie", "Carte scolaire", "Jargon", "Informatique"] as const;
export type TypeNotification = (typeof TYPES_NOTIFICATION)[number];
