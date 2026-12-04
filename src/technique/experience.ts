/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXPERIENCE-SUIVI — Version 0.25.0 : l'expérience de l'agent pendant qu'il travaille.
 *
 * Elle vit ici, en mémoire, et se gagne sans attendre (§EXPERIENCE) ; elle part dans les réglages
 * de l'agent (Grist) une minute après le dernier gain, tout de suite à un changement de niveau, et
 * quand la page passe à l'arrière-plan. Un enregistrement par minute au plus : l'outil n'écrit pas
 * à chaque clic. En mode « en tant que », rien ne se gagne.
 *
 * Deux postes ouverts en même temps : chacun garde son compte et l'envoie ; à la relecture, le plus
 * grand l'emporte. Quelques points peuvent se perdre ainsi, sans conséquence.
 */
import { useSyncExternalStore } from "react";
import { ActionXp, aujourdhuiXp, Experience, gagner, niveauDe } from "../lib/experience";

let etat: Experience | null = null;
let bloque = false;
let enregistreur: ((e: Experience) => Promise<void>) | null = null;
let minuteur: number | undefined;
let aEnvoyer = false;
const abonnes = new Set<() => void>();
const surNiveau = new Set<(niveau: number) => void>();
const DELAI_MS = 60_000;

const prevenir = () => abonnes.forEach((f) => f());

/** L'expérience lue dans les réglages (à l'ouverture, puis à chaque relecture). Le plus grand compte l'emporte. */
export function chargerExperience(e: Experience) {
  if (!etat || e.xp > etat.xp) {
    etat = e;
    prevenir();
  }
}

/** Branché par l'application : comment enregistrer, et si l'on peut gagner (pas en « en tant que »). */
export function brancherExperience(e: ((x: Experience) => Promise<void>) | null, peutGagner: boolean) {
  enregistreur = e;
  bloque = !peutGagner;
}

export const experienceCourante = () => etat;

export function enregistrerExperience() {
  window.clearTimeout(minuteur);
  minuteur = undefined;
  if (!aEnvoyer || !etat || !enregistreur) return;
  aEnvoyer = false;
  void enregistreur(etat).catch(() => {
    aEnvoyer = true;
  });
}

/** §EXPERIENCE-GAGNER — Un geste de l'agent. */
export function gagnerXp(action: ActionXp, fois = 1) {
  if (!etat || bloque || fois < 1) return;
  const avant = niveauDe(etat.xp).niveau;
  etat = gagner(etat, action, aujourdhuiXp(), fois).experience;
  aEnvoyer = true;
  const apres = niveauDe(etat.xp).niveau;
  prevenir();
  if (apres > avant) {
    surNiveau.forEach((f) => f(apres));
    enregistrerExperience();
  } else if (minuteur === undefined) minuteur = window.setTimeout(enregistrerExperience, DELAI_MS);
}

export function surMonteeDeNiveau(f: (niveau: number) => void): () => void {
  surNiveau.add(f);
  return () => surNiveau.delete(f);
}

export function useExperience(): Experience | null {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => etat,
    () => etat,
  );
}

/** Pour les tests : repartir de zéro. */
export function oublierExperience() {
  etat = null;
  aEnvoyer = false;
  window.clearTimeout(minuteur);
  minuteur = undefined;
}
