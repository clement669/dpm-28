/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRAN-ETROIT — Version 0.24.2 : l'écran est-il celui d'un téléphone (moins de 48 em de large) ?
 * Suit les changements (rotation du téléphone, fenêtre redimensionnée).
 */
import { useSyncExternalStore } from "react";

const REQUETE = "(max-width: 47.99em)";

export function useEcranEtroit(): boolean {
  return useSyncExternalStore(
    (rappel) => {
      const m = window.matchMedia?.(REQUETE);
      m?.addEventListener("change", rappel);
      return () => m?.removeEventListener("change", rappel);
    },
    () => Boolean(window.matchMedia?.(REQUETE).matches),
    () => false,
  );
}
