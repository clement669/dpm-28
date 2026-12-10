/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-DEFILEMENT — Le défilement doux à la molette, dans le logiciel pour Windows seulement.
 *
 * Lenis (bibliothèque légère, licence MIT) adoucit la molette et le pavé tactile ; la page garde son
 * défilement normal : clavier, barre de défilement, lecteurs d'écran et liens internes ne changent pas.
 * Garde-fous :
 *   - rien si Windows demande moins d'animations (prefers-reduced-motion) ;
 *   - les zones qui défilent seules (fenêtres, listes, tableaux) gardent leur défilement (allowNestedScroll),
 *     ainsi que la carte, dont la molette sert au zoom ;
 *   - la page s'arrête net quand une fenêtre est ouverte (html.modale-ouverte, §INTERFACE-VERROU).
 */
import Lenis from "lenis";
import "lenis/dist/lenis.css";

export function installerDefilementDoux() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lenis = new Lenis({
    autoRaf: true,
    lerp: 0.12,
    allowNestedScroll: true,
    prevent: (n) => n instanceof Element && Boolean(n.closest(".leaflet-container, [data-defilement-natif]")),
  });
  const racine = document.documentElement;
  const suivre = () => (racine.classList.contains("modale-ouverte") ? lenis.stop() : lenis.start());
  new MutationObserver(suivre).observe(racine, { attributes: true, attributeFilter: ["class"] });
}
