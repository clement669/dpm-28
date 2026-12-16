/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PRESENCE — Version 0.88.0 : qui a l'outil ouvert en ce moment, pour le statut automatique « En ligne »
 * (§STATUT-AUTO, décision de Clément du 15 décembre 2026).
 *
 * Je ne crée rien de nouveau : chaque outil ouvert a déjà sa ligne dans la table « Connexions », avec un
 * signal toutes les cinq minutes (§SESSION-GRIST). Je relis cette table toutes les deux minutes et je
 * retiens seulement les adresses dont le signal a moins de sept minutes. Je ne garde ni historique ni
 * heure : l'outil dit « En ligne » ou rien, jamais « vu à 14 h 03 ».
 */
import { useSyncExternalStore } from "react";
import { Ligne, texte } from "../lib/colonnes";
import { INTERVALLE_SIGNAL_MS, maintenantS } from "../lib/session";
import { transport } from "./transport";

/** Au-delà, un signal manqué : l'outil a été fermé sans prévenir, ou le poste s'est mis en veille. */
const FRAICHEUR_S = Math.round(INTERVALLE_SIGNAL_MS / 1000) + 120;
const RELECTURE_MS = 2 * 60 * 1000;

let enLigne: ReadonlySet<string> = new Set();
const abonnes = new Set<() => void>();
let minuteur: number | undefined;

/** Les adresses (en minuscules) dont l'outil a donné signe de vie récemment. Fonction pure, testée. */
export function adressesEnLigne(lignes: Ligne[], maintenant: number): Set<string> {
  const r = new Set<string>();
  for (const l of lignes) {
    const signal = typeof l.DernierSignal === "number" ? l.DernierSignal : 0;
    const email = texte(l.Email).trim().toLowerCase();
    if (email && maintenant - signal <= FRAICHEUR_S) r.add(email);
  }
  return r;
}

async function relire() {
  try {
    const nouveau = adressesEnLigne(await transport.lireTable("Connexions"), maintenantS());
    const change = nouveau.size !== enLigne.size || [...nouveau].some((x) => !enLigne.has(x));
    enLigne = nouveau;
    if (change) abonnes.forEach((f) => f());
  } catch {
    // Grist injoignable : on garde la dernière lecture, la suivante corrigera.
  }
}

function abonner(f: () => void) {
  abonnes.add(f);
  if (abonnes.size === 1) {
    void relire();
    minuteur = window.setInterval(() => void relire(), RELECTURE_MS);
  }
  return () => {
    abonnes.delete(f);
    if (abonnes.size === 0) window.clearInterval(minuteur);
  };
}

/** Les adresses en ligne ; se relit toute seule tant qu'un composant s'y intéresse. */
export function usePresence(): ReadonlySet<string> {
  return useSyncExternalStore(abonner, () => enLigne, () => enLigne);
}
