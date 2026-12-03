/**
 * Lot 15 : préfixe de sortie de la téléphonie (MiCollab : « 0 » avant un numéro extérieur).
 * Réglage propre à chaque appareil : actif par défaut sur un ordinateur, jamais sur un
 * téléphone mobile (« 0 02… » y deviendrait un appel international).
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
