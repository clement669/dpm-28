/**
 * Droits, gérés dans le widget (choix du cadrage : données non sensibles).
 *
 * - Agent : détail et modification de ses dossiers (responsable, contributeur, ou tâche confiée).
 * - Cheffe de bureau : en plus, tous les dossiers dont son bureau est pilote.
 * - Chef de division : tout.
 */
import { Dossier, Tache } from "../donnees/modele";
import { Agent } from "./agents";
import { implication } from "./dossiers";
import { BUREAUX_PILOTES } from "./referentiels";

export function estChefDivision(a: Agent | undefined): boolean {
  return a?.role === "Chef de division";
}

export function encadre(a: Agent | undefined, d: Dossier): boolean {
  if (!a) return false;
  if (estChefDivision(a)) return true;
  return a.role === "Cheffe de bureau" && d.bureauPilote !== "Division" && a.bureaux.includes(d.bureauPilote);
}

export function peutVoirDetail(a: Agent | undefined, d: Dossier, taches: Tache[]): boolean {
  if (!a) return false;
  return encadre(a, d) || implication(d, taches, a.id) !== null;
}

/** Au lot 1, voir le détail d'un dossier permet de le modifier. */
export const peutModifier = peutVoirDetail;

/** Bureaux pilotes qu'une personne peut choisir en créant un dossier. */
export function bureauxPilotesPossibles(a: Agent | undefined): string[] {
  if (!a) return [];
  if (estChefDivision(a)) return [...BUREAUX_PILOTES];
  const siens = a.bureaux.filter((b) => b !== "Division");
  return siens.length ? siens : ["1D", "2D"];
}
