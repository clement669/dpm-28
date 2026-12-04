/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DISCUSSIONS-FILS — Le mini-tchat : un fil par dossier, par tâche et par jalon.
 *
 * Ont accès à un fil : l'encadrement du dossier, son responsable et ses personnes en appui et, pour
 * une tâche, son responsable et ses personnes en appui. Un fil est désigné par une clé texte
 * (« dossier:12 », « tache:34 »…) ; les messages et les lectures s'y rattachent.
 */
import { Dossier, Jalon, Lecture, Message, Tache } from "../donnees/modele";
import { Agent, normaliserEmail } from "./agents";
import { encadrement } from "./dossiers";
import { encadre } from "./droits";

export type TypeFil = "Dossiers" | "Taches" | "Jalons" | "Procedures";

export const cleFil = (type: TypeFil, id: number) => `${type}:${id}`;

export function lireCleFil(fil: string): { type: TypeFil; id: number } | null {
  const [type, id] = fil.split(":");
  if ((type === "Dossiers" || type === "Taches" || type === "Jalons" || type === "Procedures") && Number(id) > 0) return { type, id: Number(id) };
  return null;
}

/** Personnes qui participent à un fil (sans doublon). */
export function participants(d: Dossier, agents: Agent[], tache?: Tache): Agent[] {
  const ids = new Set<number>([d.responsable, ...d.contributeurs]);
  if (tache) {
    ids.add(tache.responsable);
    for (const c of tache.contributeurs) ids.add(c);
  }
  const directs = agents.filter((a) => ids.has(a.id));
  const resultat = [...directs];
  for (const a of encadrement(d, agents)) if (!resultat.some((x) => x.id === a.id)) resultat.push(a);
  return resultat;
}

export function peutVoirFil(a: Agent | undefined, d: Dossier, agents: Agent[], tache?: Tache): boolean {
  if (!a) return false;
  return encadre(a, d) || participants(d, agents, tache).some((p) => p.id === a.id);
}

export function messagesDuFil(fil: string, messages: Message[]): Message[] {
  return messages.filter((m) => m.fil === fil).sort((x, y) => x.quand - y.quand || x.id - y.id);
}

/** Dernière lecture d'un fil par une personne (0 si jamais lu). Plusieurs lignes possibles : la plus récente. */
export function derniereLecture(fil: string, email: string, lectures: Lecture[]): number {
  const e = normaliserEmail(email);
  return lectures.filter((l) => l.fil === fil && normaliserEmail(l.lecteur) === e).reduce((max, l) => Math.max(max, l.dernierLu), 0);
}

/** Ligne de lecture à mettre à jour pour cette personne et ce fil (undefined : à créer). */
export function maLecture(fil: string, email: string, lectures: Lecture[]): Lecture | undefined {
  const e = normaliserEmail(email);
  return lectures.filter((l) => l.fil === fil && normaliserEmail(l.lecteur) === e).sort((x, y) => y.dernierLu - x.dernierLu)[0];
}

/**
 * §DISCUSSIONS-NON-LUS — Le nombre de messages non lus d'un fil, pour une personne.
 *
 * Messages des autres arrivés après ma dernière lecture.
 */
export function nonLus(fil: string, email: string, messages: Message[], lectures: Lecture[]): number {
  const lu = derniereLecture(fil, email, lectures);
  const moi = normaliserEmail(email);
  return messages.filter((m) => m.fil === fil && m.quand > lu && normaliserEmail(m.auteur) !== moi).length;
}

/** Participants (hors auteur) qui ont ouvert le fil après l'envoi du message. */
export function luPar(message: Message, personnes: Agent[], lectures: Lecture[]): Agent[] {
  const auteur = normaliserEmail(message.auteur);
  return personnes.filter((p) => normaliserEmail(p.email) !== auteur && derniereLecture(message.fil, p.email, lectures) >= message.quand);
}

/** Total des non-lus d'un dossier, sur les fils que la personne peut voir. */
export function nonLusDuDossier(d: Dossier, a: Agent | undefined, agents: Agent[], taches: Tache[], jalons: Jalon[], messages: Message[], lectures: Lecture[]): number {
  if (!a) return 0;
  let total = 0;
  if (peutVoirFil(a, d, agents)) {
    total += nonLus(cleFil("Dossiers", d.id), a.email, messages, lectures);
    for (const j of jalons) if (j.dossier === d.id) total += nonLus(cleFil("Jalons", j.id), a.email, messages, lectures);
  }
  for (const t of taches) {
    if (t.dossier === d.id && peutVoirFil(a, d, agents, t)) total += nonLus(cleFil("Taches", t.id), a.email, messages, lectures);
  }
  return total;
}
