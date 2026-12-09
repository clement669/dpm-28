/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-FENETRE — La fenêtre de dialogue de l'outil : Échap ou un clic sur le fond la referment.
 */
import { ReactNode, useEffect, useRef } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";

/** Fenêtre de dialogue : se ferme avec Échap ou un clic sur le fond. */
export function Fenetre({ titre, onFermer, children, large = false }: { titre: string; onFermer: () => void; children: ReactNode; large?: boolean }) {
  const boite = useRef<HTMLDivElement>(null);
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useVerrouDefilement();
  // Une seule fois à l'ouverture : le focus ne saute pas à chaque saisie.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer.current();
    document.addEventListener("keydown", touche);
    const b = boite.current;
    (b?.querySelector<HTMLElement>("input, select, textarea") ?? b?.querySelector<HTMLElement>("button:not(.fr-icon-close-line)"))?.focus();
    return () => document.removeEventListener("keydown", touche);
  }, []);
  return (
    <div className="fenetre-fond" onMouseDown={(e) => e.target === e.currentTarget && fermer.current()}>
      <div className={`fenetre ${large ? "fenetre--large" : ""}`} role="dialog" aria-modal="true" aria-labelledby="fenetre-titre" ref={boite}>
        <div className="fenetre__tete">
          <h2 id="fenetre-titre" className="fr-h5 fr-mb-0">{titre}</h2>
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={onFermer} />
        </div>
        {children}
      </div>
    </div>
  );
}
