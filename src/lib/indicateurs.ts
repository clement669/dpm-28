/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INDICATEURS-CALCULS — Les indicateurs (lot 6), tous calculés dans le widget à partir des tables
 * existantes : dossiers, tâches, situations (temps d'attente), historique (dates de clôture,
 * activité).
 *
 * Les indicateurs agrégés, sans nom de personne, sont visibles de tous. Les indicateurs par
 * personne (charge, dossiers sans mouvement) ne sont visibles que de la personne concernée et de sa
 * hiérarchie : c'est un choix du cadrage. Aucun indicateur ne mesure les connexions, les clics ni
 * les pauses ; l'outil aide à comprendre où passe le temps, il ne surveille personne.
 */
import { Dossier, EntreeHistorique, Etiquette, Jalon, Message, Notification, Situation, Tache } from "../donnees/modele";
import { Agent, normaliserEmail } from "./agents";
import { joursEntre, statutEcheance } from "./dates";
import { dossierClos } from "./dossiers";
import { encadre } from "./droits";
import { estClos } from "./referentiels";
import { defSituation, Famille } from "./situations";

const JOUR = 86400;

export type Perimetre = "tous" | "1D" | "2D" | "Division";
export type Periode = "annee" | "12mois" | "tout";

export function dansPerimetre(d: Dossier, p: Perimetre): boolean {
  return p === "tous" || d.bureauPilote === p;
}

/** Début de l'année scolaire (1er septembre) contenant ce jour, au format Grist (secondes). */
export function debutAnneeScolaire(jour: number): number {
  const d = new Date(jour * 1000);
  const annee = d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return Date.UTC(annee, 8, 1) / 1000;
}

export function libelleAnneeScolaire(jour: number): string {
  const a = new Date(debutAnneeScolaire(jour) * 1000).getUTCFullYear();
  return `${a}-${a + 1}`;
}

/** Bornes [début, fin] de la période, en secondes. */
export function bornes(p: Periode, maintenant: number, jour: number): [number, number] {
  if (p === "annee") return [debutAnneeScolaire(jour), maintenant];
  if (p === "12mois") return [maintenant - 365 * JOUR, maintenant];
  return [0, maintenant];
}

export interface ChiffresCles {
  ouverts: number;
  enRetard: number;
  proches: number;
  clos: number;
}

export function chiffresCles(dossiers: Dossier[], jour: number, closLe: Map<string, number>, [debut, fin]: [number, number]): ChiffresCles {
  const actifs = dossiers.filter((d) => !d.archive);
  const ouverts = actifs.filter((d) => !dossierClos(d));
  return {
    ouverts: ouverts.length,
    enRetard: ouverts.filter((d) => statutEcheance(d.echeance, false, jour) === "retard").length,
    proches: ouverts.filter((d) => statutEcheance(d.echeance, false, jour) === "proche").length,
    clos: actifs.filter((d) => dossierClos(d) && (closLe.get(`Dossiers:${d.id}`) ?? 0) >= debut && (closLe.get(`Dossiers:${d.id}`) ?? 0) <= fin).length,
  };
}

/**
 * Date de clôture de chaque dossier ou tâche (« Dossiers:12 ») : dernier passage à « Terminé » ou
 * « Abandonné » dans l'historique.
 */
export function datesDeCloture(historique: EntreeHistorique[]): Map<string, number> {
  const r = new Map<string, number>();
  for (const e of historique) {
    if (e.champ !== "Avancement" || !estClos(e.apres) || !e.quand) continue;
    const cle = `${e.table}:${e.ligne}`;
    if (e.quand > (r.get(cle) ?? 0)) r.set(cle, e.quand);
  }
  return r;
}

/**
 * Échéances tenues : dossiers et tâches terminés (pas abandonnés) qui avaient une échéance, clos
 * pendant la période, au plus tard le jour de l'échéance.
 *
 * §INDICATEURS-TENUES-OUVERTES — 0.87.0 : comptent aussi, comme non tenues, les échéances de la période
 * déjà passées sur des éléments encore ouverts (`ouvertes`). Sans elles, un dossier en retard et toujours
 * ouvert n'entrait nulle part : la page affichait « 100 % » à côté de « 2 en retard ». Si `jour` n'est pas
 * donné, on garde l'ancien calcul (terminés seulement).
 */
export function echeancesTenues(dossiers: Dossier[], taches: Tache[], closLe: Map<string, number>, [debut, fin]: [number, number], jour?: number): { tenues: number; total: number; ouvertes: number } {
  let tenues = 0;
  let total = 0;
  let ouvertes = 0;
  const dossiersClos = new Set(dossiers.filter(dossierClos).map((d) => d.id));
  const compter = (cle: string, echeance: number | null, avancement: string, ferme: boolean) => {
    if (echeance === null) return;
    if (!estClos(avancement) && !ferme) {
      // Encore ouvert : non tenu si l'échéance (de la période) est passée d'au moins un jour.
      if (jour !== undefined && echeance >= debut && echeance <= fin && echeance + JOUR <= jour) {
        total++;
        ouvertes++;
      }
      return;
    }
    const quand = closLe.get(cle);
    if (avancement !== "Terminé" || !quand || quand < debut || quand > fin) return;
    total++;
    // L'échéance vaut pour toute la journée.
    if (quand < echeance + JOUR) tenues++;
  };
  for (const d of dossiers) compter(`Dossiers:${d.id}`, d.echeance, d.avancement, d.archive);
  for (const t of taches) compter(`Taches:${t.id}`, t.echeance, t.avancement, dossiersClos.has(t.dossier));
  return { tenues, total, ouvertes };
}

/** Jours d'une situation compris dans la période (jusqu'à maintenant si elle est en cours). */
export function joursDansPeriode(s: Situation, [debut, fin]: [number, number]): number {
  const a = Math.max(s.debut, debut);
  const b = Math.min(s.fin ?? fin, fin);
  return b > a ? (b - a) / JOUR : 0;
}

export interface TempsParFamille {
  travail: number;
  interne: number;
  externe: number;
}

/**
 * §INDICATEURS-TEMPS — Les jours de travail, d'attente interne et d'attente extérieure, sur une période.
 *
 * Jours cumulés de situations, par famille (plusieurs situations simultanées s'additionnent).
 */
export function tempsParFamille(situations: Situation[], periode: [number, number]): TempsParFamille {
  const r: TempsParFamille = { travail: 0, interne: 0, externe: 0 };
  for (const s of situations) r[defSituation(s.type).famille as Famille] += joursDansPeriode(s, periode);
  return r;
}

export interface Ligne {
  libelle: string;
  valeur: number;
  detail?: string;
}

/** Interlocuteurs extérieurs qui font le plus attendre (jours cumulés). */
export function interlocuteurs(situations: Situation[], periode: [number, number], max = 6): Ligne[] {
  const parNom = new Map<string, { nom: string; jours: number; n: number }>();
  for (const s of situations) {
    if (defSituation(s.type).famille !== "externe" || !s.aupresExterne.trim()) continue;
    const jours = joursDansPeriode(s, periode);
    if (!jours) continue;
    const cle = s.aupresExterne.trim().toLowerCase();
    const x = parNom.get(cle) ?? { nom: s.aupresExterne.trim(), jours: 0, n: 0 };
    x.jours += jours;
    x.n++;
    parNom.set(cle, x);
  }
  return [...parNom.values()]
    .sort((a, b) => b.jours - a.jours)
    .slice(0, max)
    .map((x) => ({ libelle: x.nom, valeur: x.jours, detail: `${x.n} attente${x.n > 1 ? "s" : ""}` }));
}

/** Durée moyenne des situations terminées pendant la période, par type. */
export function dureesMoyennes(situations: Situation[], [debut, fin]: [number, number]): Ligne[] {
  const parType = new Map<string, number[]>();
  for (const s of situations) {
    if (s.fin === null || s.fin < debut || s.fin > fin) continue;
    parType.set(s.type, [...(parType.get(s.type) ?? []), (s.fin - s.debut) / JOUR]);
  }
  return [...parType]
    .map(([type, d]) => ({ libelle: type, valeur: d.reduce((a, b) => a + b, 0) / d.length, detail: `${d.length} terminée${d.length > 1 ? "s" : ""}` }))
    .sort((a, b) => b.valeur - a.valeur);
}

/**
 * Délai moyen (création → clôture) des dossiers terminés pendant la période, par étiquette
 * d'équipe ou officielle (les étiquettes personnelles ne comptent pas).
 */
export function delaiParEtiquette(dossiers: Dossier[], etiquettes: Etiquette[], closLe: Map<string, number>, [debut, fin]: [number, number]): Ligne[] {
  const parEtiquette = new Map<number, number[]>();
  for (const d of dossiers) {
    const quand = closLe.get(`Dossiers:${d.id}`);
    if (d.avancement !== "Terminé" || !d.creeLe || !quand || quand < debut || quand > fin) continue;
    for (const id of d.etiquettes) parEtiquette.set(id, [...(parEtiquette.get(id) ?? []), (quand - d.creeLe) / JOUR]);
  }
  return [...parEtiquette]
    .map(([id, d]) => ({ e: etiquettes.find((x) => x.id === id), d }))
    .filter((x) => x.e && x.e.type !== "Personnelle")
    .map(({ e, d }) => ({ libelle: e!.nom, valeur: d.reduce((a, b) => a + b, 0) / d.length, detail: `${d.length} dossier${d.length > 1 ? "s" : ""}` }))
    .sort((a, b) => b.valeur - a.valeur);
}

/** Échéances de dossiers et de tâches par mois de l'année scolaire (septembre → août). */
export function saisonnalite(dossiers: Dossier[], taches: Tache[], jalons: Jalon[], jour: number): { mois: string; valeur: number; courant: boolean }[] {
  const debut = new Date(debutAnneeScolaire(jour) * 1000);
  const noms = ["sept.", "oct.", "nov.", "déc.", "janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août"];
  const comptes = new Array(12).fill(0) as number[];
  const ajouter = (date: number | null) => {
    if (date === null) return;
    const d = new Date(date * 1000);
    const i = (d.getUTCFullYear() - debut.getUTCFullYear()) * 12 + d.getUTCMonth() - 8;
    if (i >= 0 && i < 12) comptes[i]++;
  };
  const ids = new Set(dossiers.map((d) => d.id));
  dossiers.forEach((d) => ajouter(d.echeance));
  taches.filter((t) => ids.has(t.dossier)).forEach((t) => ajouter(t.echeance));
  jalons.filter((j) => ids.has(j.dossier)).forEach((j) => ajouter(j.date));
  const actuel = new Date(jour * 1000);
  const iActuel = (actuel.getUTCFullYear() - debut.getUTCFullYear()) * 12 + actuel.getUTCMonth() - 8;
  return comptes.map((valeur, i) => ({ mois: noms[i], valeur, courant: i === iActuel }));
}

/** Dernière activité d'un dossier : création, historique, messages. */
export function derniereActivite(d: Dossier, historique: EntreeHistorique[], messages: Message[], taches: Tache[]): number {
  const idsTaches = new Set(taches.filter((t) => t.dossier === d.id).map((t) => t.id));
  let max = d.creeLe ?? 0;
  for (const e of historique) {
    if (!e.quand) continue;
    if (e.dossier === d.id || (e.table === "Dossiers" && e.ligne === d.id) || (e.table === "Taches" && idsTaches.has(e.ligne))) max = Math.max(max, e.quand);
  }
  for (const m of messages) if (m.dossier === d.id) max = Math.max(max, m.quand);
  return max;
}

export const SEUIL_DORMANT_JOURS = 21;

/** Dossiers ouverts sans mouvement depuis 3 semaines, les plus anciens d'abord. */
export function dormants(dossiers: Dossier[], historique: EntreeHistorique[], messages: Message[], taches: Tache[], maintenant: number): { dossier: Dossier; jours: number }[] {
  return dossiers
    .filter((d) => !d.archive && !dossierClos(d) && d.type !== "Permanent")
    .map((d) => ({ dossier: d, jours: Math.floor((maintenant - derniereActivite(d, historique, messages, taches)) / JOUR) }))
    .filter((x) => x.jours >= SEUIL_DORMANT_JOURS)
    .sort((a, b) => b.jours - a.jours);
}

export interface Charge {
  agent: Agent;
  responsable: number;
  appui: number;
  taches: number;
  retards: number;
  attentes: number;
}

/** Charge d'une personne : dossiers ouverts, tâches ouvertes, retards, attentes en cours. */
export function charge(a: Agent, dossiers: Dossier[], taches: Tache[], situations: Situation[], jour: number): Charge {
  const ouverts = dossiers.filter((d) => !d.archive && !dossierClos(d));
  const ids = new Set(ouverts.map((d) => d.id));
  const tachesOuvertes = taches.filter((t) => ids.has(t.dossier) && t.responsable === a.id && !estClos(t.avancement));
  const siens = ouverts.filter((d) => d.responsable === a.id);
  const retards =
    siens.filter((d) => statutEcheance(d.echeance, false, jour) === "retard").length +
    tachesOuvertes.filter((t) => t.echeance !== null && joursEntre(jour, t.echeance) < 0).length;
  const mesTaches = new Set(tachesOuvertes.map((t) => t.id));
  const mesDossiers = new Set(siens.map((d) => d.id));
  const attentes = situations.filter((s) => s.fin === null && defSituation(s.type).famille !== "travail" && (s.tache ? mesTaches.has(s.tache) : mesDossiers.has(s.dossier))).length;
  return { agent: a, responsable: siens.length, appui: ouverts.filter((d) => d.contributeurs.includes(a.id)).length, taches: tachesOuvertes.length, retards, attentes };
}

/** Dossiers dont une personne voit les indicateurs nominatifs : les siens, et ceux qu'elle encadre. */
export function dossiersNominatifs(moi: Agent | undefined, dossiers: Dossier[]): Dossier[] {
  if (!moi) return [];
  return dossiers.filter((d) => encadre(moi, d) || d.responsable === moi.id || d.contributeurs.includes(moi.id));
}

/** « 12 j », « 3,5 j », « < 1 j ». */
export function enJours(j: number): string {
  if (j > 0 && j < 1) return "< 1 j";
  return `${j >= 10 ? Math.round(j) : (Math.round(j * 10) / 10).toLocaleString("fr-FR")} j`;
}

export interface CoupsDeMain {
  /** Dossiers d'autres personnes sur lesquels on aide (en appui, ou une tâche confiée). */
  dossiers: number;
  /** Demandes de collègues traitées ces 90 derniers jours. */
  demandes: number;
  /** Propositions d'aide faites ces 90 derniers jours. */
  aides: number;
  total: number;
}

/**
 * L'entraide d'une personne : elle doit se voir, même quand la personne pilote peu de dossiers
 * elle-même (charte d'expérience). Présentée comme une contribution, jamais comme un classement.
 */
export function coupsDeMain(a: Agent, dossiers: Dossier[], taches: Tache[], situations: Situation[], notifications: Notification[], maintenant: number): CoupsDeMain {
  const ids = new Set<number>();
  for (const d of dossiers) if (!d.archive && d.responsable !== a.id && d.contributeurs.includes(a.id)) ids.add(d.id);
  const parId = new Map(dossiers.map((d) => [d.id, d]));
  for (const t of taches) {
    const d = parId.get(t.dossier);
    if (d && !d.archive && d.responsable !== a.id && t.responsable === a.id) ids.add(d.id);
  }
  const depuis = maintenant - 90 * JOUR;
  const demandes = situations.filter((s) => s.aupresAgent === a.id && s.fin !== null && s.fin >= depuis && defSituation(s.type).cible === "agent").length;
  const e = normaliserEmail(a.email);
  const aides = new Set(notifications.filter((n) => n.type === "aide" && n.creeLe >= depuis && normaliserEmail(n.auteur) === e).map((n) => n.dossier)).size;
  return { dossiers: ids.size, demandes, aides, total: ids.size + demandes + aides };
}

export function texteCoupsDeMain(c: CoupsDeMain): string {
  return [
    c.dossiers ? `en appui sur ${c.dossiers} dossier${c.dossiers > 1 ? "s" : ""}` : "",
    c.demandes ? `${c.demandes} demande${c.demandes > 1 ? "s" : ""} de collègues traitée${c.demandes > 1 ? "s" : ""}` : "",
    c.aides ? `${c.aides} proposition${c.aides > 1 ? "s" : ""} d'aide` : "",
  ].filter(Boolean).join(", ");
}
