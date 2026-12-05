/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TCHAT — Version 0.27.0 (lot 17b) : les règles de la messagerie, sans interface ni chiffrement
 * (celui-ci est dans src/technique/chiffrement.ts). Testées dans lot027.test.ts.
 *
 * Tables Grist (§SCHEMA-TCHAT) :
 *  - ClesPostes : les postes de chaque agent (clé publique), et sa clé de secours ;
 *  - Conversations : directes (deux personnes) ou de groupe ; membres, version de la clé ;
 *  - Enveloppes : la clé d'une conversation (à une version), scellée pour un poste ;
 *  - MessagesTchat : les messages chiffrés (texte, réaction), avec leur date de visibilité ;
 *  - LecturesTchat : jusqu'où chacun a lu (les accusés de lecture, décision du 5 décembre 2026).
 */
import { Repere } from "./reperes";
import { Agent, nomAgent } from "./agents";
import { feriesDe } from "./delais";

export type EtatPoste = "attente" | "confirme" | "retire";

export interface Poste {
  id: number;
  agent: number;
  /** Qui a créé la ligne (formule de déclenchement user.Email) : un poste n'est fiable que créé par son agent. */
  email: string;
  nature: "poste" | "secours";
  nom: string;
  publique: JsonWebKey | null;
  priveeChiffree: string;
  etat: EtatPoste;
  creeLe: number;
  /** « premier » (premier poste de l'agent), « secours », ou « poste:12 » (confirmé par son poste 12). */
  confirmePar: string;
  confirmeLe: number;
}

export interface Conversation {
  id: number;
  nature: "directe" | "groupe";
  /** Nom d'un groupe, chiffré avec la clé de la conversation (version 1). */
  nomChiffre: string;
  membres: number[];
  version: number;
  creePar: string;
  creeLe: number;
  dernierMessage: number;
}

export interface Enveloppe {
  id: number;
  conversation: number;
  version: number;
  poste: number;
  contenu: string;
}

export interface MessageTchat {
  id: number;
  conversation: number;
  version: number;
  auteur: string;
  quand: number;
  /** Envoi différé : le message n'apparaît qu'à partir de cet instant (0 : tout de suite). */
  visibleLe: number;
  contenu: string;
  supprime: boolean;
}

export interface LectureTchat {
  id: number;
  conversation: number;
  agent: number;
  dernierLu: number;
  quand: number;
}

/** Ce que contient un message, une fois déchiffré. */
export type Contenu =
  /** 0.28.2 : `reperes` porte les « # » du texte (marqueurs `#[[r:0]]`), les « @ » s'écrivent `@[[a:12]]`. */
  | { t: "texte"; texte: string; reponse?: number; reperes?: Repere[] }
  | { t: "reaction"; cible: number; emoji: string; retire?: boolean }
  | { t: "nom"; nom: string }
  /** 0.28.0 : un repère partagé (« où j'en suis », ou un élément choisi), avec un mot. */
  | { t: "repere"; repere: Repere; mot?: string; ici?: boolean; direct?: Direct }
  /** 0.28.1 : je suis (ou ne suis plus) un partage en direct. */
  | { t: "suivi"; cible: number; actif: boolean }
  /** 0.28.2 : un message épinglé (ou détaché) dans la conversation. */
  | { t: "epingle"; cible: number; retire?: boolean }
  /** 0.28.3 : un sondage (dont un sondage de dates), ses votes, et les autocollants maison. */
  | { t: "sondage"; question: string; options: OptionSondage[]; multiple?: boolean; dates?: boolean; clos?: boolean }
  | { t: "vote"; cible: number; choix: number[] }
  | { t: "autocollant"; id: string };

/** Une réponse possible d'un sondage ; pour un sondage de dates, le jour (« 2026-12-15 ») et l'horaire. */
export interface OptionSondage {
  libelle: string;
  jour?: string;
  debut?: string;
  fin?: string;
}

/** 0.28.1 : un partage en direct, réécrit tant qu'il est actif. */
export interface Direct {
  actif: boolean;
  depuis: number;
  /** Dernière mise à jour (secondes). */
  le: number;
}

/** Un partage en direct est vivant s'il est actif et a donné des nouvelles depuis moins de deux minutes. */
export const directVivant = (c: Contenu | null | undefined, maintenant: number) => Boolean(c?.t === "repere" && c.direct?.actif && maintenant - c.direct.le < 120);

/** Qui suit un partage en direct : la dernière décision de chacun fait foi. */
export function suiveurs(cible: number, liste: MessageTchat[], contenus: Map<number, Contenu | null>): string[] {
  const etat = new Map<string, boolean>();
  for (const m of [...liste].sort((a, b) => a.id - b.id)) {
    const c = contenus.get(m.id);
    if (c?.t === "suivi" && c.cible === cible) etat.set(m.auteur.toLowerCase(), c.actif);
  }
  return [...etat].filter(([, oui]) => oui).map(([a]) => a);
}

/**
 * Les contenus « de service », qui ne s'affichent pas comme des bulles et ne comptent pas comme
 * non lus : réactions, renommages, puis (0.28.x) suivis, épingles, votes.
 */
const CACHES = new Set(["reaction", "nom", "suivi", "epingle", "vote"]);
export const estCache = (c: Contenu | null | undefined) => Boolean(c && CACHES.has(c.t));

/** L'aperçu d'un message, pour la liste des conversations (les mentions en clair si l'on sait nommer). */
export function apercu(c: Contenu | null | undefined, nom?: (agent: number) => string): string {
  if (!c) return "…";
  // 0.29.2 : sans les marques de mise en forme (**gras**, *italique*, ~~barré~~).
  if (c.t === "texte") return texteEnClair(c, nom).replace(/\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g, (_, a, b, d) => a ?? b ?? d);
  if (c.t === "repere") return `${c.direct ? "En direct" : c.ici ? "Où j'en suis" : "Repère"} : ${c.repere.titre}`;
  if (c.t === "sondage") return `Sondage : ${c.question}`;
  if (c.t === "autocollant") return "Autocollant";
  return "…";
}

export const REACTIONS = ["👍", "❤️", "😄", "🎉", "👀", "✅"];

/** Le contexte lié au chiffrement d'une conversation à une version (§CHIFFREMENT-ENVELOPPE). */
export const contexteCle = (conversation: number, version: number) => `${conversation}:${version}`;

/**
 * §TCHAT-POSTES-FIABLES — Les postes (et la clé de secours) auxquels on peut remettre les clés d'un
 * agent : confirmés, créés par l'agent lui-même, et confirmés par une voie qui se vérifie : premier
 * poste de l'agent, clé de secours, ou un autre de ses postes fiables, créé avant lui. Une ligne
 * glissée dans la table par quelqu'un d'autre ne reçoit donc rien.
 */
export function postesFiables(postes: Poste[], agent: Agent): Poste[] {
  const siens = postes.filter((p) => p.agent === agent.id && p.email.toLowerCase() === agent.email.toLowerCase() && p.etat === "confirme" && p.publique);
  const fiables = new Map<number, Poste>();
  const tries = [...siens].sort((a, b) => a.creeLe - b.creeLe || a.id - b.id);
  const premier = tries.find((p) => p.nature === "poste" && p.confirmePar === "premier");
  let change = true;
  while (change) {
    change = false;
    for (const p of tries) {
      if (fiables.has(p.id)) continue;
      const par = p.confirmePar;
      const ok =
        (p === premier) ||
        (p.nature === "poste" && par === "secours" && tries.some((s) => s.nature === "secours" && fiables.has(s.id))) ||
        (par.startsWith("poste:") && fiables.has(Number(par.slice(6))) && fiables.get(Number(par.slice(6)))!.creeLe <= p.creeLe && fiables.get(Number(par.slice(6)))!.nature === "poste");
      if (ok) {
        fiables.set(p.id, p);
        change = true;
      }
    }
  }
  return tries.filter((p) => fiables.has(p.id));
}

/** Les postes d'un agent en attente de confirmation (créés par lui). */
export const postesEnAttente = (postes: Poste[], agent: Agent) =>
  postes.filter((p) => p.agent === agent.id && p.nature === "poste" && p.etat === "attente" && p.email.toLowerCase() === agent.email.toLowerCase());

/** La clé de secours active d'un agent. */
export const secoursDe = (postes: Poste[], agent: Agent) => postesFiables(postes, agent).find((p) => p.nature === "secours");

/**
 * §TCHAT-ENVELOPPES-MANQUANTES — Pour une conversation et une version de clé, les postes fiables des
 * membres qui n'ont pas encore leur enveloppe.
 */
export function enveloppesManquantes(c: Conversation, version: number, membres: Agent[], postes: Poste[], enveloppes: Enveloppe[]): Poste[] {
  const deja = new Set(enveloppes.filter((e) => e.conversation === c.id && e.version === version).map((e) => e.poste));
  return membres.filter((a) => c.membres.includes(a.id)).flatMap((a) => postesFiables(postes, a)).filter((p) => !deja.has(p.id));
}

/** La conversation directe entre deux personnes, si elle existe. */
export function conversationDirecte(convs: Conversation[], a: number, b: number): Conversation | undefined {
  return convs.find((c) => c.nature === "directe" && c.membres.length === 2 && c.membres.includes(a) && c.membres.includes(b));
}

/** Le nom d'une conversation vue par un agent : l'autre personne, ou le nom du groupe (ou ses membres). */
export function titreConversation(c: Conversation, agents: Agent[], moi: number, nomGroupe?: string): string {
  const autres = c.membres.filter((id) => id !== moi).map((id) => agents.find((a) => a.id === id)).filter((a): a is Agent => Boolean(a));
  if (c.nature === "directe") return autres[0] ? nomAgent(autres[0]) : "Conversation";
  if (nomGroupe?.trim()) return nomGroupe.trim();
  return autres.map((a) => a.prenom || nomAgent(a)).join(", ") || "Groupe";
}

export const estVisible = (m: MessageTchat, maintenant: number) => !m.visibleLe || m.visibleLe <= maintenant;

/** Les messages d'une conversation, dans l'ordre ; un message différé n'est vu que de son auteur avant l'heure. */
export function messagesDe(messages: MessageTchat[], conversation: number, moi: string, maintenant: number): MessageTchat[] {
  return messages.filter((m) => m.conversation === conversation && (estVisible(m, maintenant) || m.auteur.toLowerCase() === moi.toLowerCase())).sort((a, b) => a.id - b.id);
}

/** Jusqu'où un agent a lu une conversation. */
export const dernierLu = (lectures: LectureTchat[], conversation: number, agent: number) =>
  Math.max(0, ...lectures.filter((l) => l.conversation === conversation && l.agent === agent).map((l) => l.dernierLu));

/** Les messages des autres, visibles et non lus (les réactions et les renommages ne comptent pas). */
export function nonLusTchat(messages: MessageTchat[], lectures: LectureTchat[], c: Conversation, moi: Agent, maintenant: number, contenus?: Map<number, Contenu | null>): number {
  const lu = dernierLu(lectures, c.id, moi.id);
  return messages.filter(
    (m) => m.conversation === c.id && m.id > lu && !m.supprime && estVisible(m, maintenant) && m.auteur.toLowerCase() !== moi.email.toLowerCase() && (!contenus || !estCache(contenus.get(m.id))),
  ).length;
}

/**
 * §TCHAT-ACCUSES — Qui a lu un message (les membres, hors son auteur, dont la lecture va jusqu'à
 * lui). En tête-à-tête, l'interface dit « Vu » ; en groupe, les petites pastilles des avatars.
 */
export function lecteurs(m: MessageTchat, c: Conversation, lectures: LectureTchat[], agents: Agent[]): Agent[] {
  return c.membres
    .map((id) => agents.find((a) => a.id === id))
    .filter((a): a is Agent => Boolean(a) && a!.email.toLowerCase() !== m.auteur.toLowerCase())
    .filter((a) => dernierLu(lectures, c.id, a.id) >= m.id);
}

/** Pour chaque lecteur, le dernier de mes messages qu'il a lu : les pastilles ne s'affichent qu'une fois, sous celui-là. */
export function dernieresLectures(liste: MessageTchat[], c: Conversation, lectures: LectureTchat[], agents: Agent[]): Map<number, Agent[]> {
  const r = new Map<number, Agent[]>();
  for (const a of agents.filter((x) => c.membres.includes(x.id))) {
    const lu = dernierLu(lectures, c.id, a.id);
    const cible = [...liste].reverse().find((m) => m.id <= lu && m.auteur.toLowerCase() !== a.email.toLowerCase());
    if (cible) r.set(cible.id, [...(r.get(cible.id) ?? []), a]);
  }
  return r;
}

/** Les réactions à un message : emoji → auteurs (la dernière réaction de chacun fait foi). */
export function reactionsDe(cible: number, liste: MessageTchat[], contenus: Map<number, Contenu | null>): Map<string, string[]> {
  const parAuteur = new Map<string, Map<string, boolean>>();
  for (const m of liste) {
    const c = contenus.get(m.id);
    if (c?.t !== "reaction" || c.cible !== cible) continue;
    const a = m.auteur.toLowerCase();
    const x = parAuteur.get(a) ?? new Map<string, boolean>();
    x.set(c.emoji, !c.retire);
    parAuteur.set(a, x);
  }
  const r = new Map<string, string[]>();
  for (const [a, x] of parAuteur) for (const [e, oui] of x) if (oui) r.set(e, [...(r.get(e) ?? []), a]);
  return r;
}

/**
 * §TCHAT-HORAIRES — L'envoi différé suggéré (décision du 5 décembre 2026) : le week-end, un jour
 * férié, ou hors de 7 h 30 à 17 h 30, l'outil propose d'envoyer le message au prochain jour ouvré à
 * 8 h 30. Une simple suggestion : rien n'empêche d'envoyer tout de suite.
 */
export function envoiDiffereSuggere(d: Date): Date | null {
  const ouvre = (x: Date) => x.getDay() !== 0 && x.getDay() !== 6 && !feriesDe(x.getFullYear()).has(cleJour(x));
  const minutes = d.getHours() * 60 + d.getMinutes();
  if (ouvre(d) && minutes >= 7 * 60 + 30 && minutes < 17 * 60 + 30) return null;
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 30);
  if (!(ouvre(d) && minutes < 7 * 60 + 30)) s.setDate(s.getDate() + 1);
  while (!ouvre(s)) s.setDate(s.getDate() + 1);
  return s;
}
const cleJour = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;

/** « demain à 8 h 30 », « lundi à 8 h 30 », « le 2 janvier à 8 h 30 ». */
export function quandLisible(cible: Date, maintenant: Date): string {
  const j0 = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).getTime();
  const j1 = new Date(cible.getFullYear(), cible.getMonth(), cible.getDate()).getTime();
  const ecart = Math.round((j1 - j0) / 86400000);
  const heure = `${cible.getHours()} h ${String(cible.getMinutes()).padStart(2, "0")}`.replace(" h 00", " h");
  if (ecart === 0) return `aujourd'hui à ${heure}`;
  if (ecart === 1) return `demain à ${heure}`;
  if (ecart < 7) return `${cible.toLocaleDateString("fr-FR", { weekday: "long" })} à ${heure}`;
  return `le ${cible.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} à ${heure}`;
}

/** Deux messages se suivent (même auteur, moins de 5 minutes d'écart) : le second ne répète pas l'avatar. */
export const suite = (a: MessageTchat | undefined, b: MessageTchat) => Boolean(a && a.auteur.toLowerCase() === b.auteur.toLowerCase() && b.quand - a.quand < 300 && sameDay(a.quand, b.quand));
export const sameDay = (a: number, b: number) => new Date(a * 1000).toDateString() === new Date(b * 1000).toDateString();

/* ———————————————————————————————— §TCHAT-MENTIONS — 0.28.2 : « @ » et « # » dans un message */

const MARQUEUR = /@\[\[a:(\d+)\]\]|#\[\[r:(\d+)\]\]/g;

export type Morceau = string | { agent: number } | { repere: Repere };

/** Le texte d'un message en morceaux : texte, personnes mentionnées, repères. */
export function morceauxMessage(texte: string, reperes: Repere[] = []): Morceau[] {
  const r: Morceau[] = [];
  let debut = 0;
  for (const x of texte.matchAll(MARQUEUR)) {
    if (x.index! > debut) r.push(texte.slice(debut, x.index));
    if (x[1]) r.push({ agent: Number(x[1]) });
    else {
      const rep = reperes[Number(x[2])];
      r.push(rep ? { repere: rep } : x[0]);
    }
    debut = x.index! + x[0].length;
  }
  if (debut < texte.length) r.push(texte.slice(debut));
  return r;
}

/** Le texte lisible, mentions comprises (« @Hélène », « #Carte scolaire 2027 »). */
export function texteEnClair(c: Extract<Contenu, { t: "texte" }>, nom?: (agent: number) => string): string {
  return morceauxMessage(c.texte, c.reperes)
    .map((m) => (typeof m === "string" ? m : "agent" in m ? `@${nom?.(m.agent) ?? "quelqu'un"}` : `#${m.repere.titre}`))
    .join("");
}

/** Le message me mentionne-t-il ? */
export const mentionne = (c: Contenu | null | undefined, agent: number) => Boolean(c?.t === "texte" && c.texte.includes(`@[[a:${agent}]]`));

/** Une mention insérée par les suggestions : le texte inséré, et ce qu'il désigne. */
export interface Insertion {
  texte: string;
  agent?: number;
  repere?: Repere;
}

/**
 * Le texte à envoyer : chaque mention encore présente telle qu'insérée devient un marqueur ; une
 * mention retouchée à la main redevient du simple texte (rien n'est deviné).
 */
export function encoderMentions(texte: string, insertions: Insertion[]): { texte: string; reperes: Repere[] } {
  let t = texte;
  const reperes: Repere[] = [];
  for (const i of [...insertions].sort((a, b) => b.texte.length - a.texte.length)) {
    const pos = t.indexOf(i.texte);
    if (pos < 0) continue;
    let marque: string;
    if (i.agent) marque = `@[[a:${i.agent}]]`;
    else if (i.repere) {
      reperes.push(i.repere);
      marque = `#[[r:${reperes.length - 1}]]`;
    } else continue;
    t = t.slice(0, pos) + marque + t.slice(pos + i.texte.length);
  }
  return { texte: t, reperes };
}

/** Le mot en cours de frappe après « @ » ou « # », juste avant le curseur. */
export function motEnCours(avant: string): { signe: "@" | "#"; requete: string; debut: number } | null {
  const x = /(^|\s)([@#])([^@#\n]{0,30})$/.exec(avant);
  if (!x) return null;
  const requete = x[3];
  if (requete.split(" ").length > 3 || /^\s/.test(requete)) return null;
  return { signe: x[2] as "@" | "#", requete, debut: x.index + x[1].length };
}

/** Les messages épinglés d'une conversation (la dernière décision fait foi), du plus récent au plus ancien. */
export function epingles(liste: MessageTchat[], contenus: Map<number, Contenu | null>): number[] {
  const etat = new Map<number, boolean>();
  for (const m of [...liste].sort((a, b) => a.id - b.id)) {
    const c = contenus.get(m.id);
    if (c?.t === "epingle") etat.set(c.cible, !c.retire);
  }
  const supprimes = new Set(liste.filter((m) => m.supprime).map((m) => m.id));
  return [...etat].filter(([id, oui]) => oui && !supprimes.has(id)).map(([id]) => id).reverse();
}

/* ———————————————————————————————— §TCHAT-SONDAGES — 0.28.3 */

/** Les votes d'un sondage : pour chaque réponse, qui l'a choisie (le dernier vote de chacun fait foi). */
export function votesDe(cible: number, liste: MessageTchat[], contenus: Map<number, Contenu | null>): Map<number, string[]> {
  const dernier = new Map<string, number[]>();
  for (const m of [...liste].sort((a, b) => a.id - b.id)) {
    const c = contenus.get(m.id);
    if (c?.t === "vote" && c.cible === cible) dernier.set(m.auteur.toLowerCase(), c.choix);
  }
  const r = new Map<number, string[]>();
  for (const [qui, choix] of dernier) for (const i of choix) r.set(i, [...(r.get(i) ?? []), qui]);
  return r;
}

/** La réponse en tête (la première en cas d'égalité), ou -1 sans vote. */
export function reponseEnTete(votes: Map<number, string[]>, n: number): number {
  let meilleure = -1;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const v = votes.get(i)?.length ?? 0;
    if (v > max) {
      max = v;
      meilleure = i;
    }
  }
  return meilleure;
}

/** « mardi 15 décembre, 14 h – 15 h 30 » pour une réponse d'un sondage de dates. */
export function libelleOption(o: OptionSondage): string {
  if (!o.jour) return o.libelle;
  const [a, mo, j] = o.jour.split("-").map(Number);
  const d = new Date(a, mo - 1, j).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const h = (x?: string) => (x ? x.replace(/^0/, "").replace(":", " h ").replace(" h 00", " h") : "");
  return `${d}${o.debut ? `, ${h(o.debut)}${o.fin ? ` – ${h(o.fin)}` : ""}` : ""}`;
}
