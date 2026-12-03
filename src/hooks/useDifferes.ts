/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AVANCEMENT-MINUTEURS — Les minuteurs de la règle des 3 secondes, côté interface.
 *
 * La logique pure (quand valider, quand annuler) est dans lib/differe.ts (§AVANCEMENT-DIFFERE) ;
 * ce crochet ne fait que tenir les minuteurs et prévenir l'écran.
 */
/** Minuteurs de la règle des 3 secondes (logique pure dans lib/differe.ts). */
import { useCallback, useEffect, useRef, useState } from "react";
import { Attente, DELAI_ANNULATION_MS, demander } from "../lib/differe";

export type Validation = (cle: string, attente: Attente<string>) => void;

export function useDifferes(valider: Validation) {
  const [attentes, setAttentes] = useState<Record<string, Attente<string>>>({});
  const courantes = useRef<Record<string, Attente<string>>>({});
  const minuteurs = useRef(new Map<string, number>());
  const validerRef = useRef(valider);
  validerRef.current = valider;

  const publier = () => setAttentes({ ...courantes.current });

  const retirer = (cle: string) => {
    window.clearTimeout(minuteurs.current.get(cle));
    minuteurs.current.delete(cle);
    delete courantes.current[cle];
  };

  const demanderChangement = useCallback((cle: string, actuelle: string, nouvelle: string) => {
    const attente = demander(courantes.current[cle], actuelle, nouvelle, Date.now());
    retirer(cle);
    if (attente) {
      courantes.current[cle] = attente;
      minuteurs.current.set(
        cle,
        window.setTimeout(() => {
          retirer(cle);
          publier();
          validerRef.current(cle, attente);
        }, DELAI_ANNULATION_MS),
      );
    }
    publier();
  }, []);

  const annuler = useCallback((cle: string) => {
    retirer(cle);
    publier();
  }, []);

  // En quittant la page (ou l'écran) pendant le délai : on enregistre sans attendre.
  useEffect(() => {
    const vider = () => {
      for (const [cle, attente] of Object.entries(courantes.current)) {
        retirer(cle);
        validerRef.current(cle, attente);
      }
    };
    window.addEventListener("pagehide", vider);
    return () => {
      window.removeEventListener("pagehide", vider);
      vider();
    };
  }, []);

  return { attentes, demanderChangement, annuler };
}
