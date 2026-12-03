/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-REGLES — Les congés de la division (lot 11), repris du tableau Excel « Congés DPM ».
 *
 * On y retrouve tout ce que faisait le fichier, et que l'équipe connaît par cœur : les
 * demi-journées, les jours fériés calculés, les fermetures du service, les indisponibilités
 * longues, le nombre minimum de présents, la phrase de décompte (« 3 jours à poser, du lundi 21 au
 * mercredi 23 décembre ») et la validation par le chef de division.
 *
 * Une règle qui a son histoire (version 0.14.2) : pendant une fermeture du service, tout le monde
 * est en congé, et ces jours se posent à la pointeuse ; ils COMPTENT donc dans le décompte de
 * chacun, à la différence des jours fériés. Un premier jet les retirait du décompte, ce qui n'était
 * pas la règle de la division ; on me l'a fait remarquer à juste titre.
 *
 * Les jours sont des dates Grist (secondes à minuit UTC).
 */
import { Conge, Fermeture, Indisponibilite, Periode } from "../donnees/modele";
import { Agent, estAdministrateur, estChefDivision, nomAgent } from "./agents";
import { personnesEncadrees } from "./droits";
import { paques, Vacances, VACANCES_ZONE_B } from "./moments";

export const JOUR = 86400;
export const MOMENTS = ["Matin", "Après-midi"] as const;
export type Moment = (typeof MOMENTS)[number];
export const SEUIL_DEFAUT = 2;
export const CLE_SEUIL = "SeuilPresents";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const utc = (j: number) => new Date(j * 1000);
export const jourDe = (annee: number, mois: number, jour: number) => Date.UTC(annee, mois, jour) / 1000;
/** « 2026-12-21 » → jour Grist. */
export const depuisIso = (iso: string) => {
  const [a, m, j] = iso.split("-").map(Number);
  return jourDe(a, m - 1, j);
};
export const versIso = (j: number) => utc(j).toISOString().slice(0, 10);
export const estWeekEnd = (j: number) => [0, 6].includes(utc(j).getUTCDay());

/**
 * §CONGES-FERIES — Les jours fériés d'une année, calculés (Pâques et ses suites comprises).
 *
 * Jours fériés légaux d'une année, avec leur nom.
 */
export function feriesNommes(annee: number): Map<number, string> {
  const p = paques(annee);
  const pq = (n: number) => jourDe(p.getFullYear(), p.getMonth(), p.getDate() + n);
  return new Map([
    [jourDe(annee, 0, 1), "Jour de l'an"],
    [pq(1), "Lundi de Pâques"],
    [jourDe(annee, 4, 1), "Fête du Travail"],
    [jourDe(annee, 4, 8), "Victoire 1945"],
    [pq(39), "Ascension"],
    [pq(50), "Lundi de Pentecôte"],
    [jourDe(annee, 6, 14), "Fête nationale"],
    [jourDe(annee, 7, 15), "Assomption"],
    [jourDe(annee, 10, 1), "Toussaint"],
    [jourDe(annee, 10, 11), "Armistice 1918"],
    [jourDe(annee, 11, 25), "Noël"],
  ]);
}

/** Nom du jour férié, sinon null. */
export function ferie(j: number): string | null {
  return feriesNommes(utc(j).getUTCFullYear()).get(j) ?? null;
}

/** Dernier jour d'une fermeture (le premier s'il n'y en a qu'un). */
export const finFermeture = (f: Fermeture) => (f.jourFin && f.jourFin > f.jour ? f.jourFin : f.jour);

/** Lot 13 : fermeture obligatoire du service qui couvre ce jour (période du premier au dernier jour). */
export function fermetureDu(j: number, fermetures: Fermeture[]): Fermeture | undefined {
  return fermetures.find((f) => f.jour <= j && j <= finFermeture(f));
}

/** Jour non travaillé au bureau (férié ou fermeture du service) : son nom, sinon null. */
export function jourFerme(j: number, fermetures: Fermeture[]): string | null {
  return ferie(j) ?? fermetureDu(j, fermetures)?.libelle ?? null;
}

/**
 * §CONGES-FERMETURES — Un jour de fermeture du service est un congé imposé : compté, non modifiable.
 *
 * Lot 13 : demi-journée de congé imposée par une fermeture du service. Tout le monde est en
 * congé, et chacun doit poser ces jours à la pointeuse : ils comptent dans le décompte (sauf
 * week-ends et jours fériés, qu'on ne pose pas), sans alerte de permanence.
 */
export function impose(agent: number, j: number, fermetures: Fermeture[], indispos: Indisponibilite[]): boolean {
  return !estWeekEnd(j) && ferie(j) === null && fermetureDu(j, fermetures) !== undefined && !indisponible(agent, j, indispos);
}

/** Demi-journées imposées d'une personne (à partir d'un jour), sous la forme de congés, pour l'export .ics. */
export function congesImposes(agent: number, fermetures: Fermeture[], indispos: Indisponibilite[], depuis: number): Conge[] {
  const r: Conge[] = [];
  for (const f of fermetures) {
    for (let j = Math.max(f.jour, depuis); j <= finFermeture(f); j += JOUR) {
      if (impose(agent, j, fermetures, indispos)) for (const moment of MOMENTS) r.push({ id: 0, agent, jour: j, moment } as Conge);
    }
  }
  return r;
}

/** Jours ouvrés (du lundi au vendredi) d'une période, fériés compris (ils seront grisés). */
export function joursDeLaPeriode(p: Pick<Periode, "debut" | "fin">): number[] {
  const jours: number[] = [];
  if (!p.debut || !p.fin || p.fin < p.debut) return jours;
  for (let j = p.debut; j <= p.fin && jours.length < 400; j += JOUR) if (!estWeekEnd(j)) jours.push(j);
  return jours;
}

export function indisponible(agent: number, j: number, indispos: Indisponibilite[]): boolean {
  return indispos.some((i) => i.agent === agent && i.debut <= j && (i.fin === null || j <= i.fin));
}

/** Une demi-journée peut-elle recevoir un congé ? (ni week-end, ni fermé, ni indisponibilité.) */
export function posable(agent: number, j: number, fermetures: Fermeture[], indispos: Indisponibilite[]): boolean {
  return !estWeekEnd(j) && jourFerme(j, fermetures) === null && !indisponible(agent, j, indispos);
}

export const cleConge = (agent: number, j: number, moment: string) => `${agent}:${j}:${moment}`;

/** Ensemble des demi-journées posées (clés agent:jour:moment). */
export function ensembleConges(conges: Conge[]): Set<string> {
  return new Set(conges.map((c) => cleConge(c.agent, c.jour, c.moment)));
}

/** Seuil de présents d'une période (réglage commun si elle n'en a pas). */
export function seuilDe(p: Periode | undefined, configuration: Record<string, string>): number {
  if (p?.seuil) return p.seuil;
  const n = Number(configuration[CLE_SEUIL]);
  return Number.isInteger(n) && n > 0 ? n : SEUIL_DEFAUT;
}

// ---------------------------------------------------------------------------
// Textes

/** « 4 jours et une demi-journée », « une demi-journée », « 0 jour ». */
export function quantite(nDemi: number): string {
  const j = Math.floor(nDemi / 2);
  if (nDemi === 0) return "0 jour";
  let s = j > 0 ? `${j} jour${j > 1 ? "s" : ""}` : "";
  if (nDemi % 2) s = j > 0 ? `${s} et une demi-journée` : "une demi-journée";
  return s;
}

/** « lundi 21 décembre », ou « lundi 21 » sans le mois. */
export function texteJour(j: number, avecMois = true): string {
  const d = utc(j);
  const n = d.getUTCDate();
  return `${JOURS[d.getUTCDay()]} ${n === 1 ? "1er" : n}${avecMois ? ` ${MOIS[d.getUTCMonth()]}` : ""}`;
}

/**
 * §CONGES-DECOMPTE — Les dates de la phrase de décompte, à la manière du fichier Excel.
 *
 * « 21 déc. – 1er janv. 2027 » (dates d'une période).
 */
export function texteDates(debut: number, fin: number): string {
  const court = (j: number, annee: boolean) => {
    const d = utc(j);
    const n = d.getUTCDate();
    return `${n === 1 ? "1er" : n} ${MOIS[d.getUTCMonth()]}${annee ? ` ${d.getUTCFullYear()}` : ""}`;
  };
  if (debut === fin) return `le ${court(debut, true)}`;
  const memeAnnee = utc(debut).getUTCFullYear() === utc(fin).getUTCFullYear();
  if (memeAnnee && utc(debut).getUTCMonth() === utc(fin).getUTCMonth()) {
    const n = utc(debut).getUTCDate();
    return `du ${n === 1 ? "1er" : n} au ${court(fin, true)}`;
  }
  return `du ${court(debut, !memeAnnee)} au ${court(fin, true)}`;
}

interface DemiJournee {
  jour: number;
  moment: Moment;
}

/** Demi-journées d'une période, dans l'ordre. */
export function demiJournees(jours: number[]): DemiJournee[] {
  return jours.flatMap((jour) => MOMENTS.map((moment) => ({ jour, moment })));
}

function textePeriode(deb: DemiJournee, fin: DemiJournee): string {
  if (deb.jour === fin.jour) {
    return `le ${texteJour(deb.jour)}${deb.moment === fin.moment ? (deb.moment === "Matin" ? " matin" : " après-midi") : ""}`;
  }
  const memeMois = utc(deb.jour).getUTCMonth() === utc(fin.jour).getUTCMonth() && utc(deb.jour).getUTCFullYear() === utc(fin.jour).getUTCFullYear();
  const apm = deb.moment === "Après-midi";
  return `du ${texteJour(deb.jour, !memeMois || apm)}${apm ? " après-midi" : ""} au ${texteJour(fin.jour)}${fin.moment === "Matin" ? " matin" : ""}`;
}

export interface Decompte {
  /** Nombre de demi-journées posées. */
  demi: number;
  /** Phrase complète, comme dans le tableau Excel. */
  phrase: string;
  /** Début de la phrase à mettre en valeur (« 3 jours à poser »). */
  quantite: string;
  indisponible: boolean;
}

/**
 * Décompte d'une personne sur une période. Les demi-journées grises (week-end, férié) ne
 * coupent pas une suite de congés : « du lundi 21 au vendredi 1er janvier ».
 */
export function decompte(agent: number, jours: number[], poses: Set<string>, fermetures: Fermeture[], indispos: Indisponibilite[]): Decompte {
  const blocs: string[] = [];
  let demi = 0;
  let nPosables = 0;
  let debut: DemiJournee | null = null;
  let fin: DemiJournee | null = null;
  for (const d of demiJournees(jours)) {
    const imp = impose(agent, d.jour, fermetures, indispos);
    if (!imp && !posable(agent, d.jour, fermetures, indispos)) continue;
    nPosables++;
    if (imp || poses.has(cleConge(agent, d.jour, d.moment))) {
      demi++;
      debut ??= d;
      fin = d;
    } else if (debut && fin) {
      blocs.push(textePeriode(debut, fin));
      debut = fin = null;
    }
  }
  if (debut && fin) blocs.push(textePeriode(debut, fin));
  if (nPosables === 0 && jours.some((j) => indisponible(agent, j, indispos))) return { demi: 0, phrase: "Indisponibilité longue", quantite: "", indisponible: true };
  if (demi === 0) return { demi: 0, phrase: "Aucun congé posé", quantite: "", indisponible: false };
  const q = `${quantite(demi)} à poser`;
  const liste = blocs.map((b, i) => (i === 0 ? "" : i === blocs.length - 1 ? " et " : ", ") + b).join("");
  return { demi, phrase: `${q}, ${liste}`, quantite: q, indisponible: false };
}

// ---------------------------------------------------------------------------
// Présences

export interface Presence {
  jour: number;
  moment: Moment;
  /** Personnes concernées (actives, pas indisponibles), jour non fermé. */
  concernes: number;
  presents: number;
  /** Personnes en congé ou indisponibles. */
  absents: Agent[];
  ferme: string | null;
}

export function presence(jour: number, moment: Moment, agents: Agent[], poses: Set<string>, fermetures: Fermeture[], indispos: Indisponibilite[]): Presence {
  const ferme = estWeekEnd(jour) ? "Week-end" : jourFerme(jour, fermetures);
  const actifs = agents.filter((a) => a.actif);
  if (ferme) return { jour, moment, concernes: 0, presents: 0, absents: [], ferme };
  const absents: Agent[] = [];
  let concernes = 0;
  for (const a of actifs) {
    if (indisponible(a.id, jour, indispos)) {
      absents.push(a);
      continue;
    }
    concernes++;
    if (poses.has(cleConge(a.id, jour, moment))) absents.push(a);
  }
  return { jour, moment, concernes, presents: concernes - absents.filter((a) => !indisponible(a.id, jour, indispos)).length, absents, ferme: null };
}

/** Demi-journées où la permanence n'est pas assurée (moins de `seuil` présents). */
export function sousLeSeuil(presences: Presence[], seuil: number): Presence[] {
  return presences.filter((p) => !p.ferme && p.concernes >= seuil && p.presents < seuil);
}

export const libelleDemiJournee = (p: { jour: number; moment: string }) => `${texteJour(p.jour)} ${p.moment === "Matin" ? "matin" : "après-midi"}`;

/** « le lundi 21 décembre, le mardi 22 décembre matin » : une journée entière n'est citée qu'une fois. */
export function texteCreneaux(liste: { jour: number; moment: string }[]): string[] {
  const parJour = new Map<number, string[]>();
  for (const c of liste) parJour.set(c.jour, [...(parJour.get(c.jour) ?? []), c.moment]);
  return [...parJour].map(([j, moments]) => (moments.length >= 2 ? `le ${texteJour(j)}` : `le ${libelleDemiJournee({ jour: j, moment: moments[0] })}`));
}

/** « Hélène et Marc », « Hélène, Marc et Julie ». */
export function enumeration(noms: string[]): string {
  if (noms.length <= 1) return noms.join("");
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

// ---------------------------------------------------------------------------
// Absences pour le calendrier (« absent », jamais le motif)

export interface Absence {
  agent: Agent;
  matin: boolean;
  apresMidi: boolean;
}

export function absencesDuJour(jour: number, agents: Agent[], poses: Set<string>, indispos: Indisponibilite[]): Absence[] {
  if (estWeekEnd(jour)) return [];
  return agents
    .filter((a) => a.actif)
    .map((a) => {
      const indispo = indisponible(a.id, jour, indispos);
      return { agent: a, matin: indispo || poses.has(cleConge(a.id, jour, "Matin")), apresMidi: indispo || poses.has(cleConge(a.id, jour, "Après-midi")) };
    })
    .filter((x) => x.matin || x.apresMidi)
    .sort((x, y) => nomAgent(x.agent).localeCompare(nomAgent(y.agent), "fr"));
}

/** « Hélène absente », « Marc absent le matin », « Absence de Claude l'après-midi ». */
export function texteAbsence(x: Absence): string {
  const quand = x.matin && x.apresMidi ? "" : x.matin ? " le matin" : " l'après-midi";
  const prenom = x.agent.prenom || nomAgent(x.agent);
  if (x.agent.genre === "Féminin") return `${prenom} absente${quand}`;
  if (x.agent.genre === "Masculin") return `${prenom} absent${quand}`;
  return `Absence de ${prenom}${quand}`;
}

// ---------------------------------------------------------------------------
// Droits

/** Créer un tableau, régler les fermetures et les indisponibilités : chef de division ou administrateur. */
export const peutGererConges = (a: Agent | undefined) => estAdministrateur(a);

/** Valider ou rouvrir un tableau : le chef de division (l'administrateur s'il n'y en a pas). */
export function peutValider(a: Agent | undefined, agents: Agent[]): boolean {
  if (estChefDivision(a)) return true;
  return estAdministrateur(a) && !agents.some((x) => x.actif && estChefDivision(x));
}

/** Poser pour quelqu'un : soi-même, les personnes qu'on encadre, ou tout le monde (administrateur). */
export function peutPoserPour(a: Agent | undefined, cible: Agent, agents: Agent[]): boolean {
  if (!a) return false;
  if (a.id === cible.id || estAdministrateur(a)) return true;
  return personnesEncadrees(a, agents).some((x) => x.id === cible.id);
}

// ---------------------------------------------------------------------------
// Écritures

/**
 * Actions pour poser (ou retirer) des demi-journées. Ignore ce qui est déjà dans l'état voulu
 * et ce qui n'est pas posable.
 */
export function actionsConges(
  cibles: { agent: number; jour: number; moment: string }[],
  poser: boolean,
  conges: Conge[],
  fermetures: Fermeture[],
  indispos: Indisponibilite[],
  quand: number,
): unknown[][] {
  const existants = new Map(conges.map((c) => [cleConge(c.agent, c.jour, c.moment), c.id]));
  const vues = new Set<string>();
  const actions: unknown[][] = [];
  for (const c of cibles) {
    const cle = cleConge(c.agent, c.jour, c.moment);
    if (vues.has(cle)) continue;
    vues.add(cle);
    const id = existants.get(cle);
    if (poser && !id && posable(c.agent, c.jour, fermetures, indispos)) actions.push(["AddRecord", "Conges", null, { Agent: c.agent, Jour: c.jour, Moment: c.moment, PoseLe: quand }]);
    if (!poser && id) actions.push(["RemoveRecord", "Conges", id]);
  }
  return actions;
}

// ---------------------------------------------------------------------------
// Périodes proposées (vacances scolaires de la zone B)

export interface Suggestion {
  titre: string;
  debut: number;
  fin: number;
  /** Année scolaire (« 2026-2027 ») quand elle est connue. */
  annee?: string;
  /** Fin estimée (seul le début de l'été est publié). */
  finAConfirmer?: boolean;
}

/** Une période de vacances → tableau proposé, du premier au dernier jour ouvré (comme les tableaux Excel). */
export function suggestionDe(v: Vacances): Suggestion | null {
  let debut = depuisIso(v.debut);
  while (estWeekEnd(debut)) debut += JOUR;
  let fin = depuisIso(v.reprise) - JOUR;
  while (estWeekEnd(fin)) fin -= JOUR;
  if (fin < debut) return null;
  return { titre: `Congés ${v.nom} ${utc(debut).getUTCFullYear()}`, debut, fin, ...(v.annee ? { annee: v.annee } : {}), ...(v.finAConfirmer ? { finAConfirmer: true } : {}) };
}

/** Un tableau existant couvre déjà ces vacances (mêmes dates, ou dates retouchées qui les chevauchent). */
const dejaOuverte = (s: Suggestion, existantes: Periode[]) => existantes.some((p) => p.debut <= s.fin && s.debut <= p.fin);

/** Vacances à venir qui n'ont pas encore de tableau (les trois premières). */
export function periodesSuggerees(jour: number, existantes: Periode[], vacances: Vacances[] = VACANCES_ZONE_B): Suggestion[] {
  return vacances
    .map(suggestionDe)
    .filter((s): s is Suggestion => s !== null && s.fin >= jour && !dejaOuverte(s, existantes))
    .slice(0, 3);
}

/**
 * Lot 13 : années scolaires dont des tableaux restent à ouvrir (vacances pas encore commencées
 * et sans tableau), dans l'ordre. L'administrateur les ouvre toutes en un clic.
 */
export function anneesAOuvrir(jour: number, existantes: Periode[], vacances: Vacances[], ecartees: number[] = []): { annee: string; suggestions: Suggestion[] }[] {
  const parAnnee = new Map<string, Suggestion[]>();
  for (const s of vacances.map(suggestionDe)) {
    if (!s || !s.annee || s.debut <= jour || dejaOuverte(s, existantes) || ecartees.includes(s.debut)) continue;
    parAnnee.set(s.annee, [...(parAnnee.get(s.annee) ?? []), s]);
  }
  return [...parAnnee].sort(([a], [b]) => a.localeCompare(b)).map(([annee, suggestions]) => ({ annee, suggestions }));
}

/** Lot 13 : vacances décochées lors d'une ouverture groupée (premiers jours, Configuration). */
export const CLE_ECARTEES = "PeriodesEcartees";
export function lireEcartees(configuration: Record<string, string>): number[] {
  return (configuration[CLE_ECARTEES] ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).map(depuisIso);
}
export function ecrireEcartees(actuelles: number[], ajout: number[], jour: number): string {
  // On ne garde que l'avenir : la liste ne grossit pas d'année en année.
  return [...new Set([...actuelles, ...ajout])].filter((j) => j >= jour).sort((a, b) => a - b).map(versIso).join(",");
}

/** Périodes en cours ou à venir d'abord (par date), puis les passées (les plus récentes d'abord). */
export function trierPeriodes(periodes: Periode[], jour: number): { actuelles: Periode[]; passees: Periode[] } {
  return {
    actuelles: periodes.filter((p) => p.fin >= jour).sort((a, b) => a.debut - b.debut),
    passees: periodes.filter((p) => p.fin < jour).sort((a, b) => b.debut - a.debut),
  };
}
