/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-FLUIDITE — Lot A du logiciel pour Windows : des mouvements plus doux, sans rien changer au widget.
 *
 * Trois touches, toutes coupées si Windows demande moins d'animations (prefers-reduced-motion) :
 *   - les pages se succèdent en fondu, avec un léger glissement (API View Transitions de WebView2) ;
 *   - fenêtres, panneaux et menus ne disparaissent plus d'un coup : un « fantôme » de l'élément refermé
 *     s'efface en douceur à sa place (copie inerte, invisible des lecteurs d'écran, retirée aussitôt après) ;
 *   - les listes (dossiers, tâches, jalons, demandes, notifications, tuiles) glissent quand un élément
 *     arrive, part ou change de place, au lieu de sauter (auto-animate, bibliothèque légère, licence MIT).
 * Les styles vont avec : §STYLE-POSTE-FLUIDITE dans app.css.
 */
import { flushSync } from "react-dom";
import autoAnimate from "@formkit/auto-animate";
import { envelopperNavigation } from "../navigation";

/** Ce qui s'efface en douceur quand on le referme. */
const SORTIES = ".fenetre-fond, .panneau, .poste-bandeau, .champ-etiquettes__menu, .menu-ligne__liste, .choix-couleur__palette";
/** Les listes qui glissent. */
const LISTES = "ul.cartes-dossiers, ul.taches, ul.jalons, ul.demandes, ul.notifications, ol.listes__elements, .tuiles, ul.widgets-reglages__liste";
const DUREE_SORTIE_MS = 180;
const DEJA_SORTIS = ".fenetre-fond--sortie, .lateral-fond--sortie, .panneau--sortie";

let enCours: ViewTransition | null = null;

const sobre = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function installerFluidite() {
  const racine = document.documentElement;

  // 1. Entre les pages. La classe pose le nom de transition sur le contenu pendant la transition
  // seulement : en temps normal, il créerait un contexte d'empilement gênant pour les fenêtres.
  envelopperNavigation((changer) => {
    if (sobre() || !document.startViewTransition) return changer();
    racine.classList.add("transition-page");
    // Deux changements rapprochés (une page qui en redirige une autre) : la seconde transition remplace la
    // première, que le navigateur abandonne sans gravité ; seule la dernière retire la classe.
    const t = document.startViewTransition(() => flushSync(changer));
    enCours = t;
    t.ready.catch(() => undefined);
    void t.finished.catch(() => undefined).finally(() => enCours === t && racine.classList.remove("transition-page"));
  });

  const animees = new WeakSet<Element>();
  const animer = (el: Element) => {
    if (animees.has(el) || !(el instanceof HTMLElement)) return;
    animees.add(el);
    autoAnimate(el, { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  };
  document.querySelectorAll(LISTES).forEach(animer);

  new MutationObserver((changements) => {
    if (sobre()) return;
    for (const c of changements) {
      // 2. Les sorties : l'élément refermé revient un instant, en copie inerte, le temps de s'effacer.
      c.removedNodes.forEach((n) => {
        if (!(n instanceof HTMLElement) || !n.matches(SORTIES) || n.classList.contains("fantome-sortie")) return;
        // 0.86.0 : un élément qui a déjà joué sa propre sortie (§SORTIE-ANIMEE) ne revient pas en fantôme.
        if (n.matches(DEJA_SORTIS)) return;
        if (!c.target.isConnected) return;
        const fantome = n.cloneNode(true) as HTMLElement;
        fantome.classList.add("fantome-sortie");
        fantome.setAttribute("aria-hidden", "true");
        fantome.inert = true;
        const suivant = c.nextSibling && c.nextSibling.parentNode === c.target ? c.nextSibling : null;
        c.target.insertBefore(fantome, suivant);
        window.setTimeout(() => fantome.remove(), DUREE_SORTIE_MS);
      });
      // 3. Les listes qui apparaissent (nouvelle page, nouvel onglet…).
      c.addedNodes.forEach((n) => {
        if (!(n instanceof Element)) return;
        if (n.matches(LISTES)) animer(n);
        n.querySelectorAll(LISTES).forEach(animer);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
}
