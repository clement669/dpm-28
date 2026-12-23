/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-GESTES — Version 0.103.0 : ce que plusieurs écrans de la boîte mail se partagent : le volet ouvert ou
 * replié, les messages qu'on range (le choix du dossier s'ouvre une seule fois, dans la page), ceux qu'on glisse.
 */
import { useSyncExternalStore } from "react";
import type { Regle } from "../../lib/mailRegles";
import type { Lieu } from "./magasin";

function partage<T>(initial: T) {
  let valeur = initial;
  const abonnes = new Set<() => void>();
  return {
    lire: () => valeur,
    poser(v: T) {
      valeur = v;
      abonnes.forEach((f) => f());
    },
    suivre: (f: () => void) => {
      abonnes.add(f);
      return () => void abonnes.delete(f);
    },
  };
}

const CLE_VOLET = "dpm-mail-volet";
const volet = partage<boolean>(
  (() => {
    try {
      const v = localStorage.getItem(CLE_VOLET);
      return v ? v === "oui" : window.innerWidth >= 1500;
    } catch {
      return true;
    }
  })(),
);
export const lireVolet = volet.lire;
export function changerVolet(oui: boolean) {
  volet.poser(oui);
  try {
    localStorage.setItem(CLE_VOLET, oui ? "oui" : "non");
  } catch {
    /* vaut pour cette fois */
  }
}
export const useVolet = (): [boolean, (oui: boolean) => void] => [useSyncExternalStore(volet.suivre, volet.lire), changerVolet];

/** Des messages d'un même dossier de la boîte. */
export interface Paquet extends Lieu {
  generation: number;
  uids: number[];
}
const aRanger = partage<Paquet | null>(null);
export const classer = aRanger.poser;
export const useARanger = () => useSyncExternalStore(aRanger.suivre, aRanger.lire);

/** Le filtre qu'on règle, ou la liste des filtres. */
const filtre = partage<Regle | "tous" | null>(null);
export const ouvrirFiltre = filtre.poser;
export const useFiltreOuvert = () => useSyncExternalStore(filtre.suivre, filtre.lire);
const enAttente = partage(false);
export const ouvrirAttentes = enAttente.poser;
export const useAttentesOuvertes = () => useSyncExternalStore(enAttente.suivre, enAttente.lire);

/** Le paquet qu'on glisse vers un dossier (le glisser-déposer ne laisse pas lire ses données en route). */
const glisse = partage<Paquet | null>(null);
export const glisser = glisse.poser;
export const useGlisse = () => useSyncExternalStore(glisse.suivre, glisse.lire);
