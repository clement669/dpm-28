/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-VERROU — Version 0.35.4 : tant qu'une fenêtre ou un panneau est ouvert, la page
 * derrière ne défile plus. Sur un téléphone, le doigt faisait défiler la page au lieu de la
 * fenêtre, et le bas des fenêtres longues devenait inaccessible. Un compteur gère les fenêtres
 * ouvertes l'une sur l'autre : le verrou tombe quand la dernière se ferme.
 */
import { useEffect } from "react";

let ouvertes = 0;

export function useVerrouDefilement() {
  useEffect(() => {
    ouvertes++;
    document.documentElement.classList.add("modale-ouverte");
    return () => {
      ouvertes = Math.max(0, ouvertes - 1);
      if (!ouvertes) document.documentElement.classList.remove("modale-ouverte");
    };
  }, []);
}
