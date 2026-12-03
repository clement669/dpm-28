/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-PREFIXE-SORTIE — Lot 15 : le préfixe de sortie de la téléphonie (le « 0 » de MiCollab).
 *
 * Pour appeler l'extérieur depuis nos postes, MiCollab veut un 0 devant le numéro. Le réglage est
 * propre à chaque appareil, et rangé dans le stockage du navigateur : actif par défaut sur un
 * ordinateur (pointeur précis), jamais sur un téléphone mobile, où « 0 02… » deviendrait un appel
 * international, ce qui n'est guère dans nos moyens.
 */
import { useSyncExternalStore } from "react";

const CLE = "dpm-prefixe-sortie";
const abonnes = new Set<() => void>();

function parDefaut(): string {
  try {
    return window.matchMedia("(pointer: fine)").matches ? "0" : "";
  } catch {
    return "";
  }
}

export function prefixeSortie(): string {
  try {
    const v = localStorage.getItem(CLE);
    if (v !== null) return /^\d{0,2}$/.test(v) ? v : "";
  } catch {
    /* stockage indisponible */
  }
  return parDefaut();
}

export function choisirPrefixeSortie(v: string) {
  try {
    localStorage.setItem(CLE, v);
  } catch {
    /* le choix ne durera que la session */
  }
  abonnes.forEach((f) => f());
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

export const usePrefixeSortie = (): string => useSyncExternalStore(abonner, prefixeSortie, () => "");
