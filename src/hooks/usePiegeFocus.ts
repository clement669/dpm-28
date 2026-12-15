/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PIEGE-FOCUS — Version 0.86.0 : la brique commune qui garde le clavier dans ce qui est ouvert
 * (fenêtres, panneaux latéraux, panneaux de la barre, messagerie).
 *
 * - Tab et Maj+Tab tournent dans l'élément : ils ne filent plus vers la page cachée derrière.
 * - À l'ouverture, le focus entre dans l'élément ; à la fermeture, il revient sur le bouton qui l'avait
 *   ouvert (sauf si la personne a cliqué ailleurs entre-temps : on ne lui reprend pas son focus).
 * - Plusieurs éléments ouverts l'un sur l'autre : une pile. Tab agit dans celui qui contient le focus ;
 *   si aucun ne le contient, le plus récent des éléments modaux le reprend. Échap ne ferme que celui-là
 *   (une fenêtre ouverte depuis un panneau ne ferme plus le panneau avec elle).
 * - Un élément non modal (la messagerie, qui peut rester ouverte dans un coin) ne reprend jamais le focus
 *   de lui-même ; F6 fait passer de lui à la page et inversement, comme dans les logiciels de Windows.
 */
import { RefObject, useEffect, useRef } from "react";

export interface OptionsPiege {
  /** Faux : le piège est posé mais inactif (élément refermé). */
  actif?: boolean;
  /** Ce qui reçoit le focus à l'ouverture : un champ, sinon un bouton ; un champ, sinon l'élément lui-même ; rien. */
  initial?: "champ-ou-bouton" | "champ-ou-conteneur" | "conteneur" | "aucun";
  /** Échap : appelé seulement si cet élément est celui « du dessus ». */
  onEchap?: () => void;
  /** Non modal : ne reprend pas le focus de lui-même ; F6 entre et sort. */
  nonModal?: boolean;
}

interface Piege {
  el: HTMLElement;
  nonModal: boolean;
  echap: RefObject<(() => void) | undefined>;
}

const pile: Piege[] = [];

/** Les éléments atteignables au clavier, dans l'ordre du document, visibles. */
export const SELECTEUR_PRENABLES =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

export function prenables(el: HTMLElement): HTMLElement[] {
  return [...el.querySelectorAll<HTMLElement>(SELECTEUR_PRENABLES)].filter(
    (x) => !x.closest("[inert], [aria-hidden='true']") && (x.offsetParent !== null || x === document.activeElement),
  );
}

/** Le piège qui doit répondre au clavier : celui qui contient le focus, sinon le plus récent des modaux. */
function piegeCourant(): Piege | undefined {
  const a = document.activeElement;
  for (let i = pile.length - 1; i >= 0; i--) if (a && pile[i].el.contains(a)) return pile[i];
  for (let i = pile.length - 1; i >= 0; i--) if (!pile[i].nonModal) return pile[i];
  return undefined;
}

let ecoute = false;
function surTouche(e: KeyboardEvent) {
  if (e.defaultPrevented) return;
  const p = piegeCourant();
  if (e.key === "F6") {
    // F6 : de la messagerie (non modale) vers la page, et retour. Seulement sans modale ouverte par-dessus.
    const libre = pile.filter((x) => x.nonModal);
    if (!libre.length || pile.some((x) => !x.nonModal)) return;
    const dedans = libre.find((x) => x.el.contains(document.activeElement));
    e.preventDefault();
    if (dedans) {
      const page = document.querySelector<HTMLElement>("main, #contenu, .contenu");
      (page && prenables(page)[0])?.focus();
    } else entrer(libre[libre.length - 1].el, "champ-ou-conteneur");
    return;
  }
  if (!p) return;
  if (e.key === "Escape" && p.echap.current) {
    e.preventDefault();
    p.echap.current();
    return;
  }
  if (e.key !== "Tab") return;
  const dedans = p.el.contains(document.activeElement);
  // Un non-modal n'agit que si le focus est chez lui.
  if (p.nonModal && !dedans) return;
  const liste = prenables(p.el);
  if (!liste.length) {
    e.preventDefault();
    p.el.focus();
    return;
  }
  const [premier, dernier] = [liste[0], liste[liste.length - 1]];
  const a = document.activeElement;
  if (e.shiftKey && (a === premier || a === p.el || !dedans)) {
    e.preventDefault();
    dernier.focus();
  } else if (!e.shiftKey && (a === dernier || !dedans)) {
    e.preventDefault();
    premier.focus();
  }
}

function entrer(el: HTMLElement, initial: OptionsPiege["initial"]) {
  if (initial === "aucun") return;
  const champ = initial === "conteneur" ? null : el.querySelector<HTMLElement>("[data-focus-initial], input:not([type='hidden']):not(:disabled), select, textarea, [contenteditable='true']");
  const bouton = initial === "champ-ou-bouton" ? el.querySelector<HTMLElement>("button:not(.fr-icon-close-line):not(:disabled)") : null;
  const cible = champ ?? bouton ?? el;
  if (cible === el && !el.hasAttribute("tabindex")) el.tabIndex = -1;
  cible.focus({ preventScroll: true });
}

/** Garde le clavier dans l'élément tant qu'il est ouvert (voir §PIEGE-FOCUS). */
export function usePiegeFocus(ref: RefObject<HTMLElement | null>, { actif = true, initial = "champ-ou-conteneur", onEchap, nonModal = false }: OptionsPiege = {}) {
  const echap = useRef(onEchap);
  echap.current = onEchap;
  useEffect(() => {
    const el = ref.current;
    if (!actif || !el) return;
    const avant = document.activeElement as HTMLElement | null;
    const piege: Piege = { el, nonModal, echap };
    pile.push(piege);
    if (!ecoute) {
      document.addEventListener("keydown", surTouche);
      ecoute = true;
    }
    entrer(el, initial);
    return () => {
      const i = pile.indexOf(piege);
      if (i >= 0) pile.splice(i, 1);
      if (!pile.length) {
        document.removeEventListener("keydown", surTouche);
        ecoute = false;
      }
      // Le focus revient au bouton d'ouverture, sauf si la personne l'a posé ailleurs entre-temps.
      const a = document.activeElement;
      const perdu = !a || a === document.body || !a.isConnected || el.contains(a);
      if (perdu && avant?.isConnected && avant !== document.body) avant.focus({ preventScroll: true });
    };
    // Une seule fois par ouverture : le focus ne saute pas à chaque saisie.
  }, [actif]); // eslint-disable-line react-hooks/exhaustive-deps
}
