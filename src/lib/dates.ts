/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DATES-ECHEANCES — Les dates d'échéance.
 *
 * Grist stocke une date comme le nombre de secondes à minuit UTC ce jour-là ; on compare donc des
 * « jours » entiers, sans heure, pour éviter les surprises de fuseau horaire (et elles sont
 * nombreuses, surtout au passage à l'heure d'été).
 */
const JOUR = 86400;

/** Aujourd'hui (date locale du poste) au format Grist. */
export function aujourdhui(maintenant = new Date()): number {
  return Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()) / 1000;
}

/**
 * §DATE-JOUR-LOCAL — 0.87.0 : la date du jour « AAAA-MM-JJ » à l'heure du poste. `toISOString()` la donne
 * en heure de Greenwich : entre minuit et 1 h (2 h l'été), elle valait la veille.
 */
export function jourLocalIso(maintenant = new Date()): string {
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}`;
}

export function joursEntre(debut: number, fin: number): number {
  return Math.round((fin - debut) / JOUR);
}

export type StatutEcheance = "aucune" | "close" | "retard" | "proche" | "ok";

/** Une échéance est « proche » dans les 7 jours (aujourd'hui compris). */
export const SEUIL_PROCHE_JOURS = 7;

export function statutEcheance(echeance: number | null, clos: boolean, jour: number): StatutEcheance {
  if (clos) return "close";
  if (echeance === null) return "aucune";
  const reste = joursEntre(jour, echeance);
  if (reste < 0) return "retard";
  if (reste < SEUIL_PROCHE_JOURS) return "proche";
  return "ok";
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** « 15 déc. » (avec l'année si elle diffère de l'année en cours). */
export function dateCourte(echeance: number, jour: number): string {
  const d = new Date(echeance * 1000);
  const annee = d.getUTCFullYear() !== new Date(jour * 1000).getUTCFullYear() ? ` ${d.getUTCFullYear()}` : "";
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}${annee}`;
}

/** « aujourd'hui », « demain », « dans 5 jours », « hier », « il y a 3 jours ». */
export function echeanceRelative(echeance: number, jour: number): string {
  const n = joursEntre(jour, echeance);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return "demain";
  if (n === -1) return "hier";
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`;
}

/** Horodatage lisible : « 2 déc. à 14:05 ». */
export function horodatage(secondes: number): string {
  const d = new Date(secondes * 1000);
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return `${d.getDate()} ${MOIS[d.getMonth()]} à ${heure}`;
}
