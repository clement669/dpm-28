/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DROITS-REGLES — Les droits : qui voit et qui modifie quoi.
 *
 * Ils sont gérés dans le widget, et non par les règles d'accès de Grist : c'est un choix du
 * cadrage, justifié par des données peu sensibles, une équipe réduite et des collègues peu
 * familiers de l'informatique. Le résumé :
 *   - un agent voit et modifie le détail de ses dossiers (responsable, en appui, ou tâche confiée) ;
 *     ailleurs, il ne voit que le titre, l'avancement et l'échéance ;
 *   - une cheffe de bureau voit en plus tous les dossiers dont son bureau est pilote, et y affecte
 *     les agents rattachés à son bureau ;
 *   - le chef de division voit tout, et affecte qui il veut ;
 *   - l'administrateur de l'outil gère l'équipe (fiches agents) et les réglages communs.
 *
 * Note à mon successeur : ces droits protègent de la maladresse, non de la malveillance ; une
 * personne déterminée, éditrice du document, peut tout lire dans Grist. Si un jour des données
 * sensibles entraient dans l'outil, il faudrait les doubler de règles d'accès Grist.
 */
import { Dossier, Tache } from "../donnees/modele";
import { Agent, estAdministrateur, estCheffeBureau, estChefDivision } from "./agents";
import { implication } from "./dossiers";
import { BUREAUX_PILOTES } from "./referentiels";

export { estChefDivision } from "./agents";

/** Bureaux dont une personne assure l'encadrement. */
export function bureauxEncadres(a: Agent | undefined): string[] {
  if (estChefDivision(a)) return [...BUREAUX_PILOTES];
  if (estCheffeBureau(a)) return a!.bureaux.filter((b) => b !== "Division");
  return [];
}

export function encadre(a: Agent | undefined, d: Dossier): boolean {
  if (!a) return false;
  if (estChefDivision(a)) return true;
  return estCheffeBureau(a) && d.bureauPilote !== "Division" && a.bureaux.includes(d.bureauPilote);
}

/** §DROITS-VOIR-DETAIL — Peut-on voir (et donc modifier) le détail de ce dossier ? */
export function peutVoirDetail(a: Agent | undefined, d: Dossier, taches: Tache[]): boolean {
  if (!a) return false;
  return encadre(a, d) || implication(d, taches, a.id) !== null;
}

/** Voir le détail d'un dossier permet de le modifier (titre, tâches, avancement…). */
export const peutModifier = peutVoirDetail;

/** Changer le responsable ou les contributeurs : réservé à l'encadrement du dossier. */
export const peutAffecter = encadre;

/**
 * §DROITS-AFFECTER — Les personnes qu'on peut affecter à un dossier de tel bureau.
 *
 * Personnes à qui l'on peut confier un dossier (ou une tâche) de ce bureau pilote.
 */
export function agentsAffectables(a: Agent | undefined, bureauPilote: string, agents: Agent[]): Agent[] {
  if (!a) return [];
  const actifs = agents.filter((x) => x.actif);
  if (estChefDivision(a)) return actifs;
  if (estCheffeBureau(a) && a.bureaux.includes(bureauPilote)) {
    return actifs.filter((x) => x.id === a.id || x.bureaux.includes(bureauPilote));
  }
  return [a];
}

/** Bureaux pilotes qu'une personne peut choisir en créant un dossier. */
export function bureauxPilotesPossibles(a: Agent | undefined): string[] {
  if (!a) return [];
  if (estChefDivision(a)) return [...BUREAUX_PILOTES];
  const siens = a.bureaux.filter((b) => b !== "Division");
  return siens.length ? siens : ["1D", "2D"];
}

/**
 * Personnes visibles dans la tour de contrôle « Pilotage », soi-même en premier.
 * Chef de division : tout le monde. Cheffe de bureau : les agents rattachés à son bureau.
 */
export function personnesEncadrees(a: Agent | undefined, agents: Agent[]): Agent[] {
  if (!a || !(estChefDivision(a) || estCheffeBureau(a))) return [];
  const bureaux = bureauxEncadres(a);
  const autres = agents
    .filter((x) => x.actif && x.id !== a.id)
    .filter((x) => estChefDivision(a) || x.bureaux.some((b) => bureaux.includes(b)))
    .sort((x, y) => `${x.prenom} ${x.nom}`.localeCompare(`${y.prenom} ${y.nom}`, "fr"));
  return [a, ...autres];
}

/** Gérer l'équipe (rôles, bureaux, fiches) : administrateur de l'outil ou chef de division. */
export const peutGererEquipe = estAdministrateur;
