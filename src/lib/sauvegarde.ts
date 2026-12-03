/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAUVEGARDE-RAPPEL — Lot 13 : la sauvegarde locale du document, et le rappel discret à l'administrateur
 * quand la dernière date de plus d'une semaine.
 */

export const CLE_SAUVEGARDE = "DerniereSauvegarde";
export const CLE_SAUVEGARDE_PAR = "DerniereSauvegardePar";
/** Au-delà, l'espace technicien le signale (sans alerte ni notification). */
export const RYTHME_SAUVEGARDE_JOURS = 7;

/** Jours depuis la dernière sauvegarde (null : jamais faite). */
export function joursDepuisSauvegarde(configuration: Record<string, string>, maintenantMs = Date.now()): number | null {
  const s = Number(configuration[CLE_SAUVEGARDE]);
  if (!s) return null;
  return Math.max(0, Math.floor((maintenantMs / 1000 - s) / 86400));
}

/** Phrase courte pour la tuile de l'espace technicien, ou null si tout va bien. */
export function rappelSauvegarde(configuration: Record<string, string>, maintenantMs = Date.now()): string | null {
  const n = joursDepuisSauvegarde(configuration, maintenantMs);
  if (n === null) return "Pas encore de sauvegarde sur un poste";
  if (n < RYTHME_SAUVEGARDE_JOURS) return null;
  return `Dernière sauvegarde il y a ${n} jours`;
}
