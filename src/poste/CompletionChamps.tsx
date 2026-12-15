/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COMPLETION-CHAMPS — La suite proposée par Albert dans les zones de texte de tout l'outil (descriptions,
 * notes, messages…), hors éditeurs (§COMPLETION-EDITEUR). Une zone de texte ne sait pas afficher de texte
 * fantôme : la suite paraît dans une petite étiquette, juste sous la zone, « Tab » pour la prendre.
 *
 * Les champs d'une ligne (recherche, noms, dates) ne sont pas concernés ; une zone peut s'en exclure avec
 * l'attribut data-sans-completion. Seulement quand le curseur est au bout du texte.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { premierMot } from "../lib/albertCompletion";
import { completionActive, demanderSuite, suiteAcceptee, suiteRefusee } from "./completionAlbert";

/** Écrire dans une zone tenue par React : par le « setter » natif, puis l'événement que React écoute. */
function ecrire(zone: HTMLTextAreaElement, valeur: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(zone, valeur);
  zone.dispatchEvent(new Event("input", { bubbles: true }));
  zone.selectionStart = zone.selectionEnd = valeur.length;
}

export function CompletionChamps() {
  const [etat, setEtat] = useState<{ zone: HTMLTextAreaElement; suite: string; valeur: string } | null>(null);
  const etatRef = useRef(etat);
  etatRef.current = etat;

  useEffect(() => {
    let minuteur = 0;
    const concernee = (c: EventTarget | null): c is HTMLTextAreaElement =>
      c instanceof HTMLTextAreaElement && !c.readOnly && !c.disabled && !c.closest("[data-sans-completion]");
    const saisie = (e: Event) => {
      const zone = e.target;
      if (!concernee(zone)) return;
      window.clearTimeout(minuteur);
      const avant = etatRef.current;
      if (avant) {
        if (avant.zone === zone && zone.value !== avant.valeur + avant.suite) suiteRefusee();
        setEtat(null);
      }
      if (!completionActive()) return;
      minuteur = window.setTimeout(() => {
        const valeur = zone.value;
        if (document.activeElement !== zone || zone.selectionStart !== valeur.length) return;
        void demanderSuite(valeur).then((suite) => {
          if (suite && document.activeElement === zone && zone.value === valeur && zone.selectionEnd === valeur.length) setEtat({ zone, suite, valeur });
        });
      }, 900);
    };
    const touche = (e: KeyboardEvent) => {
      const v = etatRef.current;
      if (!v || e.target !== v.zone) return;
      if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        suiteAcceptee();
        setEtat(null);
        ecrire(v.zone, v.valeur + v.suite);
      } else if (e.key === "ArrowRight" && (e.ctrlKey || e.metaKey) && v.zone.selectionStart === v.zone.value.length) {
        e.preventDefault();
        suiteAcceptee();
        const mot = premierMot(v.suite);
        const reste = v.suite.slice(mot.length);
        ecrire(v.zone, v.valeur + mot);
        setEtat(reste.trim() ? { zone: v.zone, suite: reste, valeur: v.valeur + mot } : null);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        suiteRefusee();
        setEtat(null);
      }
    };
    const sortie = (e: FocusEvent) => {
      if (etatRef.current && e.target === etatRef.current.zone) setEtat(null);
    };
    document.addEventListener("input", saisie, true);
    document.addEventListener("keydown", touche, true);
    document.addEventListener("focusout", sortie, true);
    return () => {
      window.clearTimeout(minuteur);
      document.removeEventListener("input", saisie, true);
      document.removeEventListener("keydown", touche, true);
      document.removeEventListener("focusout", sortie, true);
    };
  }, []);

  if (!etat) return null;
  const r = etat.zone.getBoundingClientRect();
  const haut = Math.min(r.bottom + 4, window.innerHeight - 40);
  return createPortal(
    <div className="completion-etiquette" style={{ left: Math.max(8, r.left), top: haut, maxWidth: Math.max(220, r.width) }} aria-live="polite">
      <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" />
      <span className="completion-etiquette__suite">…{etat.suite}</span>
      <kbd>Tab</kbd>
    </div>,
    document.body,
  );
}
