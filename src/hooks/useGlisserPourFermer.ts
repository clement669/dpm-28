/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GLISSER-FERMER — Version 0.86.0 : un panneau ouvert sur la droite se referme en le poussant vers la
 * droite, comme on range une feuille : deux doigts sur le pavé tactile (Windows, Mac) ou le doigt sur un
 * téléphone. Le panneau suit le geste ; lâché assez loin ou lancé assez vite, il part (sortie animée
 * commune, §SORTIE-ANIMEE) ; sinon il revient à sa place avec un léger ressort.
 *
 * Le geste n'est pas pris quand il vise une zone qui défile elle-même en largeur (un tableau large), ni
 * avec Ctrl (zoom). Le calcul est dans src/lib/glisser.ts.
 */
import { RefObject, useEffect, useRef } from "react";
import { doitFermer, gesteHorizontal, suivreGeste } from "../lib/glisser";
import { animationsReduites } from "./useSortie";

/** Une zone, entre la cible et le panneau, peut-elle encore défiler dans ce sens ? */
function defileEnLargeur(cible: EventTarget | null, panneau: HTMLElement, sens: number): boolean {
  // Une carte, un curseur ou un dessin gardent leurs gestes ; [data-sans-glisse] fait de même ailleurs.
  if (cible instanceof Element && cible.closest("[data-sans-glisse], .leaflet-container, canvas, input[type='range'], .ProseMirror")) return true;
  for (let n = cible instanceof Element ? cible : null; n && n !== panneau; n = n.parentElement) {
    if (n.scrollWidth <= n.clientWidth + 1) continue;
    const ox = getComputedStyle(n).overflowX;
    if (ox !== "auto" && ox !== "scroll") continue;
    if (sens < 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
  }
  return false;
}

export function useGlisserPourFermer(ref: RefObject<HTMLElement | null>, partir: () => void, actif = true) {
  const fermer = useRef(partir);
  fermer.current = partir;
  useEffect(() => {
    const el = ref.current;
    if (!el || !actif) return;
    let decalage = 0;
    let parti = false;
    let fin = 0;
    let dernier = { t: 0, x: 0 };
    let vitesse = 0;

    const poser = (px: number) => {
      decalage = px;
      el.style.transition = "none";
      el.style.transform = px ? `translateX(${px}px)` : "";
    };
    const conclure = () => {
      window.clearTimeout(fin);
      if (parti) return;
      if (doitFermer(decalage, el.offsetWidth, vitesse)) {
        parti = true;
        // La sortie animée repart d'où le geste a laissé le panneau.
        el.style.setProperty("--glisse", `${decalage}px`);
        el.style.transition = "";
        fermer.current();
        return;
      }
      el.style.transition = animationsReduites() ? "none" : "transform 0.32s var(--m-ressort)";
      el.style.transform = "";
      decalage = 0;
      vitesse = 0;
    };
    const noter = (x: number) => {
      const t = performance.now();
      if (dernier.t) vitesse = (x - dernier.x) / Math.max(1, t - dernier.t);
      dernier = { t, x };
    };

    // Deux doigts sur le pavé tactile : le navigateur envoie des « molettes » horizontales. Doigts vers la
    // droite = deltaX négatif (réglage par défaut de Windows et du Mac).
    const molette = (e: WheelEvent) => {
      if (parti || e.ctrlKey || !gesteHorizontal(e.deltaX, e.deltaY)) return;
      if (!decalage && defileEnLargeur(e.target, el, e.deltaX < 0 ? -1 : 1)) return;
      e.preventDefault();
      const px = suivreGeste(decalage - e.deltaX);
      noter(px);
      poser(px);
      window.clearTimeout(fin);
      fin = window.setTimeout(conclure, 140);
    };

    // Le doigt (téléphone, écran tactile) ou le stylet : on ne prend que les gestes franchement horizontaux.
    let depart: { x: number; y: number; id: number; pris: boolean } | null = null;
    const appui = (e: PointerEvent) => {
      if (parti || e.pointerType === "mouse" || !e.isPrimary) return;
      depart = { x: e.clientX, y: e.clientY, id: e.pointerId, pris: false };
      dernier = { t: 0, x: 0 };
    };
    const bouge = (e: PointerEvent) => {
      if (!depart || e.pointerId !== depart.id) return;
      const dx = e.clientX - depart.x;
      const dy = e.clientY - depart.y;
      if (!depart.pris) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (!gesteHorizontal(dx, dy) || dx < 0 || defileEnLargeur(e.target, el, -1)) {
          depart = null;
          return;
        }
        depart.pris = true;
        el.setPointerCapture?.(e.pointerId);
      }
      const px = suivreGeste(dx);
      noter(px);
      poser(px);
    };
    const leve = (e: PointerEvent) => {
      if (!depart || e.pointerId !== depart.id) return;
      const pris = depart.pris;
      depart = null;
      if (pris) conclure();
    };

    el.addEventListener("wheel", molette, { passive: false });
    el.addEventListener("pointerdown", appui);
    el.addEventListener("pointermove", bouge);
    el.addEventListener("pointerup", leve);
    el.addEventListener("pointercancel", leve);
    return () => {
      window.clearTimeout(fin);
      el.removeEventListener("wheel", molette);
      el.removeEventListener("pointerdown", appui);
      el.removeEventListener("pointermove", bouge);
      el.removeEventListener("pointerup", leve);
      el.removeEventListener("pointercancel", leve);
    };
  }, [actif]); // eslint-disable-line react-hooks/exhaustive-deps
}
