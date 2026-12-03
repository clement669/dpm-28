/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SITUATIONS-REGLES — Les situations (« à envoyer », « en attente de signature »…) et les demandes internes.
 *
 * Plusieurs situations peuvent être actives en même temps sur une tâche ou un dossier, comme dans
 * la vraie vie. Une situation qui vise une personne de la division (validation, signature, demande
 * à un collègue) devient une « demande interne » : elle apparaît dans « À faire pour moi » de cette
 * personne, qui la marque comme faite. Les durées de ces situations nourrissent les indicateurs
 * d'attente, qui distinguent enfin l'attente du travail.
 */
import { Dossier, Situation, Tache } from "../donnees/modele";
import { Agent, estCheffeBureau, estChefDivision, nomAgent } from "./agents";
import { TypeSituation } from "./referentiels";

export type Famille = "travail" | "interne" | "externe";

export interface DefSituation {
  type: TypeSituation;
  /** Libellé court pour les pastilles. */
  court: string;
  famille: Famille;
  icone: string;
  /** Qui est visé : une personne de la division, un interlocuteur extérieur, ou personne. */
  cible: "agent" | "externe" | "aucune";
  /** Libellé du bouton de la personne visée. */
  action?: string;
  aide: string;
}

export const DEFS_SITUATIONS: DefSituation[] = [
  { type: "À envoyer", court: "À envoyer", famille: "travail", icone: "fr-icon-send-plane-line", cible: "aucune", aide: "C'est prêt, il reste à l'envoyer." },
  { type: "En attente de réponse", court: "Réponse", famille: "externe", icone: "fr-icon-mail-line", cible: "externe", aide: "Vous attendez la réponse d'un interlocuteur extérieur (mairie, rectorat…)." },
  { type: "En attente de validation", court: "Validation", famille: "interne", icone: "fr-icon-checkbox-circle-line", cible: "agent", action: "Valider", aide: "Votre encadrement doit valider. La demande lui est adressée." },
  { type: "En attente de signature", court: "Signature", famille: "interne", icone: "fr-icon-edit-line", cible: "agent", action: "C'est signé", aide: "Un document attend une signature. La demande est adressée au signataire." },
  { type: "Demande à un collègue", court: "Demande", famille: "interne", icone: "fr-icon-question-answer-line", cible: "agent", action: "C'est fait", aide: "Vous avez besoin d'un collègue de la division (relecture, chiffres…)." },
];

export function defSituation(type: string): DefSituation {
  return DEFS_SITUATIONS.find((d) => d.type === type) ?? { type: type as TypeSituation, court: type, famille: "travail", icone: "fr-icon-time-line", cible: "aucune", aide: "" };
}

export const estActive = (s: Situation) => s.fin === null;

/** Situations actives d'une tâche (ou du dossier lui-même si tache = 0), les plus anciennes d'abord. */
export function situationsActives(situations: Situation[], dossier: number, tache = 0): Situation[] {
  return situations.filter((s) => estActive(s) && s.dossier === dossier && s.tache === tache).sort((a, b) => a.debut - b.debut || a.id - b.id);
}

/** Toutes les situations actives d'un dossier, tâches comprises. */
export function situationsDuDossier(situations: Situation[], dossier: number): Situation[] {
  return situations.filter((s) => estActive(s) && s.dossier === dossier);
}

/**
 * Personne proposée pour une validation : la cheffe du bureau pilote, ou le chef de division si
 * le dossier est piloté par « Division », s'il n'y a pas de cheffe, ou si c'est elle qui demande.
 */
export function valideurPropose(d: Dossier, agents: Agent[], demandeur?: Agent): Agent | undefined {
  const actifs = agents.filter((a) => a.actif && a.id !== demandeur?.id);
  const chef = actifs.find(estChefDivision);
  if (d.bureauPilote === "Division" || !d.bureauPilote) return chef;
  return actifs.find((a) => estCheffeBureau(a) && a.bureaux.includes(d.bureauPilote)) ?? chef;
}

/**
 * §SITUATIONS-PROPOSER — La personne proposée d'office : la cheffe du bureau pour une validation, le chef pour une signature.
 *
 * Personne proposée par défaut selon le type (signature : le chef de division).
 */
export function ciblePropose(type: string, d: Dossier, agents: Agent[], demandeur?: Agent): Agent | undefined {
  if (type === "En attente de validation") return valideurPropose(d, agents, demandeur);
  if (type === "En attente de signature") return agents.find((a) => a.actif && estChefDivision(a) && a.id !== demandeur?.id);
  return undefined;
}

/**
 * §SITUATIONS-DEMANDES — Les demandes qui m'attendent (« À faire pour moi »).
 *
 * Demandes internes adressées à une personne, les plus anciennes d'abord.
 */
export function demandesPour(moi: number, situations: Situation[]): Situation[] {
  return situations
    .filter((s) => estActive(s) && s.aupresAgent === moi && defSituation(s.type).cible === "agent")
    .sort((a, b) => a.debut - b.debut || a.id - b.id);
}

/**
 * Peut lever une situation : quiconque peut modifier le dossier, et la personne visée par la
 * demande (même si elle ne voit pas le dossier en détail).
 */
export function peutLever(s: Situation, moi: Agent | undefined, peutModifierDossier: boolean): boolean {
  if (!moi) return false;
  return peutModifierDossier || s.aupresAgent === moi.id;
}

/** Libellé complet : « En attente de signature · Marc Durand », « En attente de réponse · Mairie ». */
export function libelleSituation(s: Situation, agents: Agent[]): string {
  const def = defSituation(s.type);
  const aupres = def.cible === "agent" ? nomAgent(agents.find((a) => a.id === s.aupresAgent)) : def.cible === "externe" ? s.aupresExterne : "";
  return [s.type, aupres].filter(Boolean).join(" · ");
}

/** Durée depuis le début : « depuis aujourd'hui », « depuis 1 jour », « depuis 12 jours ». */
export function depuis(debut: number, maintenant = Date.now() / 1000): string {
  const jours = Math.floor((maintenant - debut) / 86400);
  if (jours <= 0) return "depuis aujourd'hui";
  return `depuis ${jours} jour${jours > 1 ? "s" : ""}`;
}

/** Titre de l'objet concerné : la tâche, ou le dossier. */
export function objetDeLaSituation(s: Situation, dossiers: Dossier[], taches: Tache[]): string {
  if (s.tache) return taches.find((t) => t.id === s.tache)?.titre ?? "tâche supprimée";
  return dossiers.find((d) => d.id === s.dossier)?.titre ?? "dossier supprimé";
}

/** Interlocuteurs extérieurs déjà utilisés, pour l'autocomplétion (les plus fréquents d'abord). */
export function interlocuteursConnus(situations: Situation[]): string[] {
  const compte = new Map<string, number>();
  for (const s of situations) if (s.aupresExterne.trim()) compte.set(s.aupresExterne.trim(), (compte.get(s.aupresExterne.trim()) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([n]) => n);
}
