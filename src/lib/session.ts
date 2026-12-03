/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SESSION-REGLES — Les règles des sessions : heure courante, clé unique, et connexions abandonnées
 * (sans signal depuis douze heures) à nettoyer. Le procédé est expliqué en §SESSION-GRIST.
 */
import { Ligne } from "./colonnes";

/** Durée au-delà de laquelle une connexion sans signal est considérée comme abandonnée. */
export const DUREE_VIE_SESSION_S = 12 * 3600;
/** Fréquence à laquelle le widget signale qu'il est toujours ouvert. */
export const INTERVALLE_SIGNAL_MS = 5 * 60 * 1000;

/** Heure actuelle en secondes (format des colonnes Date/heure de Grist). */
export function maintenantS(): number {
  return Math.floor(Date.now() / 1000);
}

/** Génère une clé de session unique et difficile à deviner. */
export function nouvelleCle(): string {
  return crypto.randomUUID();
}

/**
 * Renvoie les identifiants des connexions abandonnées : dernier signal plus ancien que la durée
 * de vie, ou absent. Les onglets fermés brutalement ne préviennent pas toujours le widget :
 * ce nettoyage, fait à chaque ouverture, évite que la table ne grossisse indéfiniment.
 */
export function connexionsPerimees(lignes: Ligne[], maintenant: number, dureeVie = DUREE_VIE_SESSION_S): number[] {
  return lignes
    .filter((l) => {
      const signal = typeof l.DernierSignal === "number" ? l.DernierSignal : 0;
      return maintenant - signal > dureeVie;
    })
    .map((l) => l.id);
}
