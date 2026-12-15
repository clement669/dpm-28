/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PASTILLE-GLISSANTE — Version 0.86.0 : la brique commune de « l'entrée active qui glisse ». Dans un
 * menu ou une liste, une seule pastille douce se place sous l'entrée survolée ou choisie au clavier, et
 * glisse de l'une à l'autre au lieu de clignoter d'une case à la suivante. Elle apparaît sur place (sans
 * venir d'ailleurs) et s'efface quand le pointeur et le clavier ont quitté la liste.
 *
 * Usage : usePastilleGlissante(refDuConteneur, ".selecteur-des-entrees"). Le conteneur doit être
 * positionné (relative, absolute…) ; les entrées passent au-dessus de la pastille (styles §MATIERE-PASTILLE).
 */
import { RefObject, useEffect } from "react";

export function usePastilleGlissante(ref: RefObject<HTMLElement | null>, selecteur: string, actif = true) {
  useEffect(() => {
    const boite = ref.current;
    if (!boite || !actif) return;
    const pastille = document.createElement("span");
    pastille.className = "m-pastille";
    pastille.setAttribute("aria-hidden", "true");
    boite.prepend(pastille);
    let visible = false;
    let sous: HTMLElement | null = null;

    const placer = (cible: HTMLElement | null) => {
      if (!cible) {
        visible = false;
        sous = null;
        pastille.classList.remove("m-pastille--visible");
        return;
      }
      const a = boite.getBoundingClientRect();
      const b = cible.getBoundingClientRect();
      const x = b.left - a.left - boite.clientLeft + boite.scrollLeft;
      const y = b.top - a.top - boite.clientTop + boite.scrollTop;
      // Première apparition : sur place, sans glisser depuis l'ancienne position.
      if (!visible) pastille.classList.add("m-pastille--sur-place");
      pastille.style.transform = `translate(${x}px, ${y}px)`;
      pastille.style.width = `${b.width}px`;
      pastille.style.height = `${b.height}px`;
      pastille.style.borderRadius = getComputedStyle(cible).borderRadius;
      pastille.classList.toggle("m-pastille--courante", cible.getAttribute("aria-current") === "page");
      if (!visible) {
        void pastille.offsetWidth;
        pastille.classList.remove("m-pastille--sur-place");
      }
      pastille.classList.add("m-pastille--visible");
      visible = true;
      sous = cible;
    };
    const entree = (t: EventTarget | null) => (t instanceof Element ? (t.closest(selecteur) as HTMLElement | null) : null);
    const survol = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const c = entree(e.target);
      if (c && c !== sous && boite.contains(c)) placer(c);
      // Sur un autre bouton (la recherche du menu), la pastille s'efface : elle ne montre pas deux choses.
      else if (!c && e.target instanceof Element && e.target.closest("a, button")) placer(null);
    };
    const focus = (e: FocusEvent) => {
      const c = entree(e.target);
      // Seulement au clavier : un clic pose déjà la pastille par le survol.
      if (c && boite.contains(c) && (e.target as HTMLElement).matches(":focus-visible")) placer(c);
    };
    const sortie = () => {
      const f = document.activeElement;
      const auClavier = f instanceof HTMLElement && boite.contains(f) && f.matches(":focus-visible");
      placer(auClavier ? entree(f) : null);
    };
    const perteFocus = (e: FocusEvent) => {
      if (!boite.contains(e.relatedTarget as Node | null)) placer(null);
    };
    boite.addEventListener("pointerover", survol);
    boite.addEventListener("pointerleave", sortie);
    boite.addEventListener("focusin", focus);
    boite.addEventListener("focusout", perteFocus);
    return () => {
      boite.removeEventListener("pointerover", survol);
      boite.removeEventListener("pointerleave", sortie);
      boite.removeEventListener("focusin", focus);
      boite.removeEventListener("focusout", perteFocus);
      pastille.remove();
    };
  }, [actif]); // eslint-disable-line react-hooks/exhaustive-deps
}
