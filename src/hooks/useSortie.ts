/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SORTIE-ANIMEE — Version 0.86.0 : la brique commune des sorties en douceur (fenêtres, panneaux
 * latéraux, messagerie). « partir » pose l'état de sortie (l'écran ajoute sa classe « --sortie »), puis
 * appelle la vraie fermeture une fois l'animation jouée ; tout de suite si le poste demande moins
 * d'animations. Un second appel pendant la sortie ne fait rien.
 */
import { useCallback, useRef, useState } from "react";

/** Durée commune d'une sortie (la charte : toujours plus rapide que l'entrée). */
export const DUREE_SORTIE = 200;

export const animationsReduites = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

export function useSortie(onFermer: () => void, duree = DUREE_SORTIE): [boolean, () => void] {
  const [sortie, setSortie] = useState(false);
  const surFermer = useRef(onFermer);
  surFermer.current = onFermer;
  const enCours = useRef(false);
  const partir = useCallback(() => {
    if (enCours.current) return;
    enCours.current = true;
    if (animationsReduites()) return surFermer.current();
    setSortie(true);
    window.setTimeout(() => {
      enCours.current = false;
      setSortie(false);
      surFermer.current();
    }, duree - 10);
  }, [duree]);
  return [sortie, partir];
}
