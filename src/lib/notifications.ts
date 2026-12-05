/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NOTIFICATIONS-REGLES — Les notifications, affichées dans l'outil seulement (un courriel
 * demanderait un serveur, que nous n'avons pas).
 *
 * Trois mécanismes distincts, qu'il vaut mieux connaître avant d'en ajouter un quatrième :
 *   - les notifications d'une personne vers une autre (affectation, demande, aide, modification)
 *     sont écrites par le widget de l'auteur, dans le même lot d'actions que la modification ;
 *   - les rappels d'échéance sont créés par le widget du destinataire lui-même, à l'ouverture, avec
 *     une clé unique, pour ne jamais faire doublon ;
 *   - les messages non lus du mini-tchat sont calculés à partir des lectures : rien n'est stocké.
 * Chaque type se désactive dans « Mes réglages » ; un type désactivé n'est ni écrit ni affiché.
 */
import { Action } from "../donnees/actions";
import { Dossier, Jalon, Lecture, Message, Notification, Tache } from "../donnees/modele";
import { Agent, nomAgent, normaliserEmail } from "./agents";
import type { Procedure } from "./procedures";
import { dateCourte, joursEntre } from "./dates";
import { cleFil, nonLus, peutVoirFil } from "./discussions";
import { dossierClos, encadrement } from "./dossiers";
import { encadre } from "./droits";
import { lireParametres } from "./parametres";
import { defMeteo } from "./personnalisation";
import { estClos, TypeNotification } from "./referentiels";

export const DEFS_NOTIFICATIONS: { type: TypeNotification; titre: string; texte: string; icone: string }[] = [
  { type: "affectation", titre: "Affectations", texte: "On me confie un dossier ou une tâche, ou on m'ajoute en appui.", icone: "fr-icon-user-add-line" },
  { type: "demande", titre: "Demandes qui me sont adressées", texte: "Signature, validation ou demande d'un collègue.", icone: "fr-icon-edit-line" },
  { type: "demandeTraitee", titre: "Réponses à mes demandes", texte: "Une demande que j'ai faite a été traitée.", icone: "fr-icon-checkbox-circle-line" },
  { type: "aide", titre: "Propositions d'aide", texte: "Un collègue propose son aide sur un dossier que je pilote ou que j'encadre.", icone: "fr-icon-shake-hands-line" },
  { type: "merci", titre: "Remerciements", texte: "Un collègue me remercie pour un coup de main.", icone: "fr-icon-heart-line" },
  { type: "retour", titre: "Réponses à mes retours", texte: "L'administrateur de l'outil répond à une idée ou à un souci que j'ai signalé.", icone: "fr-icon-feedback-line" },
  { type: "conges", titre: "Congés", texte: "Un tableau de congés s'ouvre ou est validé, ou quelqu'un pose un congé pour moi.", icone: "fr-icon-sun-line" },
  { type: "evenement", titre: "Calendrier de la division", texte: "On m'invite à un événement, ou un événement où je suis invité change.", icone: "fr-icon-calendar-2-line" },
  { type: "echeance", titre: "Échéances", texte: "Une échéance arrive dans 3 jours ou moins, ou est dépassée.", icone: "fr-icon-calendar-event-line" },
  { type: "modification", titre: "Modifications de mes dossiers", texte: "Quelqu'un modifie un dossier ou une tâche où je suis affecté.", icone: "fr-icon-edit-box-line" },
  { type: "message", titre: "Nouveaux messages", texte: "Messages non lus dans les discussions que je suis.", icone: "fr-icon-chat-3-line" },
  { type: "partage", titre: "Envois de collègues", texte: "Un collègue m'envoie une fiche, un dossier, une vue de la carte, un document…", icone: "fr-icon-send-plane-line" },
];

export const iconeNotification = (type: string) => DEFS_NOTIFICATIONS.find((d) => d.type === type)?.icone ?? "fr-icon-notification-3-line";

/** La personne accepte-t-elle ce type de notification ? (Oui par défaut.) */
export function accepte(a: Agent | undefined, type: TypeNotification): boolean {
  if (!a) return false;
  return lireParametres(a.parametres ?? "").notifications[type] !== false;
}

export interface NouvelleNotification {
  destinataires: number[];
  type: TypeNotification;
  titre: string;
  texte: string;
  dossier: number;
  lien?: string;
}

/**
 * §NOTIFICATIONS-ECRIRE — Les notifications à écrire avec une modification, en respectant les choix de chacun.
 *
 * Actions d'écriture des notifications : jamais à soi-même, jamais à une personne inactive ou qui
 * a désactivé ce type. Les modifications d'un même dossier non encore lues sont regroupées en une
 * seule notification (« et 2 autres modifications »).
 */
export function actionsNotifications(nouvelles: NouvelleNotification[], auteur: number, agents: Agent[], existantes: Notification[], quand: number): Action[] {
  const actions: Action[] = [];
  const dejaTraites = new Set<string>();
  for (const n of nouvelles) {
    for (const id of new Set(n.destinataires)) {
      const dest = agents.find((a) => a.id === id);
      if (!id || id === auteur || !dest?.actif || !accepte(dest, n.type)) continue;
      const cle = `${id}:${n.type}:${n.dossier}`;
      if (n.type === "modification" && dejaTraites.has(cle)) continue;
      dejaTraites.add(cle);
      const lien = n.lien ?? `#/dossiers/${n.dossier}`;
      const groupee = n.type === "modification" ? existantes.find((e) => !e.lue && e.destinataire === id && e.type === "modification" && e.dossier === n.dossier) : undefined;
      if (groupee) {
        actions.push(["UpdateRecord", "Notifications", groupee.id, { Titre: n.titre, Texte: n.texte, Nombre: groupee.nombre + 1, CreeLe: quand }]);
      } else {
        actions.push(["AddRecord", "Notifications", null, { Destinataire: id, Type: n.type, Titre: n.titre, Texte: n.texte, Lien: lien, Dossier: n.dossier, Nombre: 1, Lue: false, CreeLe: quand }]);
      }
    }
  }
  return actions;
}

const CHAMPS: Record<string, string> = {
  Titre: "a renommé",
  Avancement: "a changé l'avancement de",
  Echeance: "a changé l'échéance de",
  Description: "a modifié la description de",
  BureauPilote: "a changé le bureau pilote de",
  Type: "a changé le type de",
  Responsable: "a changé le responsable de",
  Contributeurs: "a changé les personnes en appui de",
  Date: "a changé la date de",
  Note: "a modifié la note de",
  Meteo: "a changé la météo de",
};

const ids = (v: unknown): number[] => {
  if (Array.isArray(v)) return (v[0] === "L" ? v.slice(1) : v).map(Number).filter((n) => n > 0);
  const n = Number(v);
  return n > 0 ? [n] : [];
};

interface DonneesNotif {
  agents: Agent[];
  dossiers: Dossier[];
  taches: Tache[];
  jalons: Jalon[];
}

/** Personnes affectées à un dossier ou à une tâche (responsable et appui). */
function affectes(d: Dossier | undefined, t?: Tache): number[] {
  const r = new Set<number>();
  if (d) [d.responsable, ...d.contributeurs].forEach((x) => r.add(x));
  if (t) [t.responsable, ...t.contributeurs].forEach((x) => r.add(x));
  r.delete(0);
  return [...r];
}

/**
 * §NOTIFICATIONS-MODIFICATION — Qui prévenir d'une modification, et de quoi.
 *
 * Notifications d'une modification : « affectation » pour les personnes nouvellement confiées,
 * « modification » pour les autres personnes affectées.
 */
export function notificationsModification(
  table: string,
  ligne: number,
  avant: Record<string, unknown>,
  apres: Record<string, unknown>,
  auteur: Agent | undefined,
  data: DonneesNotif,
): NouvelleNotification[] {
  const changes = Object.keys(apres).filter((c) => JSON.stringify(avant[c] ?? null) !== JSON.stringify(apres[c] ?? null));
  if (!changes.length) return [];
  const qui = nomAgent(auteur) || "Quelqu'un";
  const t = table === "Taches" ? data.taches.find((x) => x.id === ligne) : undefined;
  const j = table === "Jalons" ? data.jalons.find((x) => x.id === ligne) : undefined;
  const dossierId = table === "Dossiers" ? ligne : t?.dossier ?? j?.dossier ?? 0;
  const d = data.dossiers.find((x) => x.id === dossierId);
  if (!d) return [];

  // Affectations : personnes présentes après la modification et absentes avant.
  const nouveaux = new Set<number>();
  for (const champ of ["Responsable", "Contributeurs"]) {
    if (!changes.includes(champ)) continue;
    const anciens = ids(avant[champ]);
    for (const id of ids(apres[champ])) if (!anciens.includes(id)) nouveaux.add(id);
  }
  const resultat: NouvelleNotification[] = [];
  for (const id of nouveaux) {
    const enAppui = changes.includes("Contributeurs") && ids(apres.Contributeurs).includes(id);
    resultat.push({
      destinataires: [id],
      type: "affectation",
      titre: t ? "Nouvelle tâche pour vous" : enAppui ? "Vous êtes en appui" : "Nouveau dossier pour vous",
      texte: t
        ? `${qui} vous a confié la tâche « ${t.titre} » (dossier « ${d.titre} »).`
        : enAppui
          ? `${qui} vous a ajouté en appui sur le dossier « ${d.titre} ».`
          : `${qui} vous a confié le dossier « ${d.titre} ».`,
      dossier: d.id,
    });
  }

  // Modifications : les autres personnes affectées (à la tâche et au dossier).
  const autres = affectes(d, t).filter((id) => !nouveaux.has(id));
  const champ = changes[0];
  const objet = t ? `la tâche « ${t.titre} »` : j ? `le jalon « ${j.titre} »` : `le dossier « ${d.titre} »`;
  let detail = `${qui} ${CHAMPS[champ] ?? "a modifié"} ${objet}`.replace(/ de le /, " du ");
  if (champ === "Avancement") detail += ` : ${String(apres.Avancement)}`;
  if (champ === "Meteo") detail += apres.Meteo ? ` : ${defMeteo(String(apres.Meteo))?.emoji ?? ""} ${(defMeteo(String(apres.Meteo))?.libelle ?? String(apres.Meteo)).toLowerCase()}` : " (effacée)";
  if (champ === "Titre") detail = `${qui} a renommé ${t ? "une tâche" : j ? "un jalon" : "le dossier"} en « ${String(apres.Titre)} »`;
  if (autres.length) resultat.push({ destinataires: autres, type: "modification", titre: d.titre, texte: `${detail}.`, dossier: d.id });
  return resultat;
}

/** Création d'un dossier, d'une tâche ou d'un jalon : affectation et modification. */
export function notificationsCreation(table: string, valeurs: Record<string, unknown>, titre: string, auteur: Agent | undefined, data: DonneesNotif, ligne: number): NouvelleNotification[] {
  const qui = nomAgent(auteur) || "Quelqu'un";
  const resultat: NouvelleNotification[] = [];
  if (table === "Dossiers") {
    const resp = ids(valeurs.Responsable)[0];
    if (resp) resultat.push({ destinataires: [resp], type: "affectation", titre: "Nouveau dossier pour vous", texte: `${qui} vous a confié le dossier « ${titre} ».`, dossier: ligne });
    const appui = ids(valeurs.Contributeurs);
    if (appui.length) resultat.push({ destinataires: appui, type: "affectation", titre: "Vous êtes en appui", texte: `${qui} vous a ajouté en appui sur le dossier « ${titre} ».`, dossier: ligne });
    return resultat;
  }
  const d = data.dossiers.find((x) => x.id === ids(valeurs.Dossier)[0]);
  if (!d) return [];
  const resp = table === "Taches" ? ids(valeurs.Responsable)[0] : 0;
  if (resp) resultat.push({ destinataires: [resp], type: "affectation", titre: "Nouvelle tâche pour vous", texte: `${qui} vous a confié la tâche « ${titre} » (dossier « ${d.titre} »).`, dossier: d.id });
  const autres = affectes(d).filter((id) => id !== resp);
  const quoi = table === "Taches" ? "la tâche" : table === "Jalons" ? "le jalon" : "l'élément";
  if (autres.length) resultat.push({ destinataires: autres, type: "modification", titre: d.titre, texte: `${qui} a ajouté ${quoi} « ${titre} ».`, dossier: d.id });
  return resultat;
}

export interface Rappel {
  cle: string;
  titre: string;
  texte: string;
  dossier: number;
}

/** Échéance proche (dans 3 jours ou moins). */
export const SEUIL_RAPPEL_JOURS = 3;

/**
 * §NOTIFICATIONS-RAPPELS — Les rappels d'échéance que mon widget doit créer pour moi (3 jours avant, et le dépassement).
 *
 * Rappels d'échéance attendus pour une personne : ses dossiers et tâches (dont elle est
 * responsable) à 3 jours ou moins, ou dépassés ; et, pour l'encadrement, les dossiers en retard
 * de ses bureaux confiés à d'autres. La date fait partie de la clé : une échéance repoussée
 * produira un nouveau rappel le moment venu.
 */
export function rappelsAttendus(moi: Agent | undefined, dossiers: Dossier[], taches: Tache[], agents: Agent[], jour: number): Rappel[] {
  if (!moi) return [];
  const rappels: Rappel[] = [];
  const formuler = (reste: number, echeance: number) =>
    reste < 0 ? `Échéance dépassée (${dateCourte(echeance, jour)})` : reste === 0 ? "Échéance aujourd'hui" : reste === 1 ? "Échéance demain" : `Échéance dans ${reste} jours`;
  const etat = (reste: number) => (reste < 0 ? "retard" : "proche");
  for (const d of dossiers) {
    if (d.archive || dossierClos(d) || d.echeance === null) continue;
    const reste = joursEntre(jour, d.echeance);
    if (reste > SEUIL_RAPPEL_JOURS) continue;
    if (d.responsable === moi.id) {
      rappels.push({ cle: `echeance:Dossiers:${d.id}:${etat(reste)}:${d.echeance}`, titre: formuler(reste, d.echeance), texte: `Dossier « ${d.titre} »`, dossier: d.id });
    } else if (reste < 0 && encadre(moi, d)) {
      const resp = nomAgent(agents.find((a) => a.id === d.responsable)) || "sans responsable";
      rappels.push({ cle: `retard-equipe:Dossiers:${d.id}:${d.echeance}`, titre: "Dossier en retard dans votre équipe", texte: `« ${d.titre} » (${resp}), échéance ${dateCourte(d.echeance, jour)}`, dossier: d.id });
    }
  }
  for (const t of taches) {
    if (t.responsable !== moi.id || estClos(t.avancement) || t.echeance === null) continue;
    const d = dossiers.find((x) => x.id === t.dossier);
    if (!d || d.archive || dossierClos(d)) continue;
    const reste = joursEntre(jour, t.echeance);
    if (reste > SEUIL_RAPPEL_JOURS) continue;
    rappels.push({ cle: `echeance:Taches:${t.id}:${etat(reste)}:${t.echeance}`, titre: formuler(reste, t.echeance), texte: `Tâche « ${t.titre} » · ${d.titre}`, dossier: d.id });
  }
  return rappels;
}

/** Actions qui créent les rappels manquants (une seule fois par clé). */
export function actionsRappels(moi: Agent | undefined, attendus: Rappel[], existantes: Notification[], quand: number): Action[] {
  if (!moi || !accepte(moi, "echeance")) return [];
  const connues = new Set(existantes.filter((n) => n.destinataire === moi.id).map((n) => n.cle));
  return attendus
    .filter((r) => !connues.has(r.cle))
    .map((r) => ["AddRecord", "Notifications", null, { Destinataire: moi.id, Type: "echeance", Titre: r.titre, Texte: r.texte, Lien: `#/dossiers/${r.dossier}`, Dossier: r.dossier, Cle: r.cle, Nombre: 1, Lue: false, CreeLe: quand }]);
}

/** Élément affiché dans le centre de notifications. */
export interface ElementNotification {
  cle: string;
  type: string;
  titre: string;
  texte: string;
  lien: string;
  quand: number;
  lue: boolean;
  nombre: number;
  /** Ligne de la table Notifications (absente pour les messages, calculés). */
  id?: number;
  auteur?: string;
  dossier?: number;
  remercie?: boolean;
}

/** On peut dire merci pour une demande traitée ou une proposition d'aide. */
export const peutRemercier = (e: ElementNotification) => Boolean(e.id && e.auteur && (e.type === "demandeTraitee" || e.type === "aide"));

/** Messages non lus : un élément par fil de discussion que la personne peut voir. */
export function elementsMessages(moi: Agent | undefined, dossiers: Dossier[], taches: Tache[], jalons: Jalon[], agents: Agent[], messages: Message[], lectures: Lecture[], procedures: Procedure[] = []): ElementNotification[] {
  if (!moi) return [];
  const resultat: ElementNotification[] = [];
  const fils = new Set(messages.map((m) => m.fil));
  for (const fil of fils) {
    const [type, idTexte] = fil.split(":");
    const id = Number(idTexte);
    // 0.20.2 : la discussion d'une procédure concerne son auteur et ceux qui y ont déjà écrit.
    if (type === "Procedures") {
      const p = procedures.find((x) => x.id === id);
      const concerne = p && (normaliserEmail(p.creePar) === normaliserEmail(moi.email) || messages.some((x) => x.fil === fil && normaliserEmail(x.auteur) === normaliserEmail(moi.email)));
      const n = concerne ? nonLus(fil, moi.email, messages, lectures) : 0;
      if (!p || !n) continue;
      resultat.push({
        cle: `message:${fil}`,
        type: "message",
        titre: `${n} nouveau${n > 1 ? "x" : ""} message${n > 1 ? "s" : ""}`,
        texte: `${p.nature === "Document" ? "Document" : "Procédure"} « ${p.titre} »`,
        lien: `#/${p.nature === "Document" ? "documents" : "procedures"}/${p.id}`,
        quand: messages.filter((x) => x.fil === fil).reduce((max, x) => Math.max(max, x.quand), 0),
        lue: false,
        nombre: 1,
      });
      continue;
    }
    const t = type === "Taches" ? taches.find((x) => x.id === id) : undefined;
    const j = type === "Jalons" ? jalons.find((x) => x.id === id) : undefined;
    const d = dossiers.find((x) => x.id === (type === "Dossiers" ? id : t?.dossier ?? j?.dossier));
    if (!d || !peutVoirFil(moi, d, agents, t)) continue;
    const n = nonLus(cleFil(type as "Dossiers", id), moi.email, messages, lectures);
    if (!n) continue;
    const dernier = messages.filter((m) => m.fil === fil).reduce((max, m) => Math.max(max, m.quand), 0);
    resultat.push({
      cle: `message:${fil}`,
      type: "message",
      titre: `${n} nouveau${n > 1 ? "x" : ""} message${n > 1 ? "s" : ""}`,
      texte: t ? `Tâche « ${t.titre} » · ${d.titre}` : j ? `Jalon « ${j.titre} » · ${d.titre}` : `Dossier « ${d.titre} »`,
      lien: `#/dossiers/${d.id}`,
      quand: dernier,
      lue: false,
      nombre: 1,
    });
  }
  return resultat;
}

/** Contenu du centre de notifications : types acceptés seulement, les plus récents d'abord. */
export function elementsCentre(moi: Agent | undefined, notifications: Notification[], messages: ElementNotification[]): ElementNotification[] {
  if (!moi) return [];
  const stockees = notifications
    .filter((n) => n.destinataire === moi.id && accepte(moi, n.type as TypeNotification))
    .map<ElementNotification>((n) => ({ cle: `n${n.id}`, id: n.id, type: n.type, titre: n.titre, texte: n.texte, lien: n.lien, quand: n.creeLe, lue: n.lue, nombre: n.nombre, auteur: n.auteur, dossier: n.dossier, remercie: n.remercie }));
  const msg = accepte(moi, "message") ? messages : [];
  return [...stockees, ...msg].sort((a, b) => Number(a.lue) - Number(b.lue) || b.quand - a.quand);
}

/** Destinataires d'une proposition d'aide : le responsable et l'encadrement du dossier. */
export function destinatairesAide(d: Dossier, agents: Agent[]): Agent[] {
  const liste = [agents.find((a) => a.id === d.responsable), ...encadrement(d, agents)].filter((a): a is Agent => Boolean(a?.actif));
  return liste.filter((a, i) => liste.findIndex((x) => x.id === a.id) === i);
}

/** Notifications lues depuis plus de 30 jours : supprimées pour garder la table légère. */
export function notificationsAPurger(moi: Agent | undefined, notifications: Notification[], maintenant: number): number[] {
  if (!moi) return [];
  return notifications.filter((n) => n.destinataire === moi.id && n.lue && maintenant - n.creeLe > 30 * 86400).map((n) => n.id);
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », puis la date. */
export function ilYA(quand: number, maintenant = Date.now() / 1000): string {
  const s = Math.max(0, maintenant - quand);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const j = Math.floor(s / 86400);
  return j === 1 ? "hier" : `il y a ${j} jours`;
}
