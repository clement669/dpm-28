/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-FENETRE — La fenêtre de dialogue de l'outil : Échap ou un clic sur le fond la referment.
 *
 * 0.82.0 (§MATIERE) : une plaque de verre qui se pose sur la page floutée, et qui repart en douceur (0,2 s)
 * quand on la ferme par Échap, la croix ou le fond. Le titre a un identifiant propre à chaque fenêtre (deux
 * fenêtres ouvertes l'une sur l'autre ne se disputent plus le même).
 */
import { ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";

/** Fenêtre de dialogue : se ferme avec Échap ou un clic sur le fond. */
export function Fenetre({ titre, onFermer, children, large = false }: { titre: string; onFermer: () => void; children: ReactNode; large?: boolean }) {
  const boite = useRef<HTMLDivElement>(null);
  const titreId = useId();
  const [sortie, setSortie] = useState(false);
  const surFermer = useRef(onFermer);
  surFermer.current = onFermer;
  // La sortie animée, puis la vraie fermeture ; tout de suite si le poste demande moins d'animations.
  const enCours = useRef(false);
  const partir = useCallback(() => {
    if (enCours.current) return;
    enCours.current = true;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return surFermer.current();
    setSortie(true);
    window.setTimeout(() => surFermer.current(), 190);
  }, []);
  const fermer = useRef(partir);
  useVerrouDefilement();
  // Une seule fois à l'ouverture : le focus ne saute pas à chaque saisie.
  useEffect(() => {
    // 0.82.0 : Tab et Maj+Tab tournent dans la fenêtre (ils pouvaient filer dans la page derrière), et le
    // focus revient, à la fermeture, sur le bouton qui l'avait ouverte.
    const avant = document.activeElement as HTMLElement | null;
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") return fermer.current();
      const b = boite.current;
      if (e.key !== "Tab" || !b) return;
      const prenables = [...b.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex]:not([tabindex="-1"])')].filter(
        (x) => x.offsetParent !== null || x === document.activeElement,
      );
      if (!prenables.length) return;
      const [premier, dernier] = [prenables[0], prenables[prenables.length - 1]];
      const dedans = b.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === premier || !dedans)) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && (document.activeElement === dernier || !dedans)) {
        e.preventDefault();
        premier.focus();
      }
    };
    document.addEventListener("keydown", touche);
    const b = boite.current;
    (b?.querySelector<HTMLElement>("input, select, textarea") ?? b?.querySelector<HTMLElement>("button:not(.fr-icon-close-line)"))?.focus();
    return () => {
      document.removeEventListener("keydown", touche);
      if (avant?.isConnected) avant.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className={`fenetre-fond${sortie ? " fenetre-fond--sortie" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && fermer.current()}>
      <div className={`fenetre ${large ? "fenetre--large" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titreId} ref={boite}>
        <div className="fenetre__tete">
          <h2 id={titreId} className="fr-h5 fr-mb-0">{titre}</h2>
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={partir} />
        </div>
        {children}
      </div>
    </div>
  );
}
