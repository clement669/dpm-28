/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-PANNEAU — Le panneau qui glisse depuis la droite (discussions, fiches de l'annuaire).
 */
import { ReactNode, useEffect } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";

/** Panneau qui glisse depuis la droite (discussion d'une tâche ou d'un jalon). Échap le ferme. */
export function PanneauLateral({ titre, sousTitre, onFermer, children, large = false, actions }: { titre: string; sousTitre?: string; onFermer: () => void; children: ReactNode; large?: boolean; actions?: ReactNode }) {
  useVerrouDefilement();
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [onFermer]);
  return (
    <div className="lateral-fond" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <aside className={`lateral${large ? " lateral--large" : ""}`} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="lateral__tete">
          <div>
            <h2 className="fr-h6 fr-mb-0">{titre}</h2>
            {sousTitre && <span className="texte-discret fr-text--sm">{sousTitre}</span>}
          </div>
          {actions && <div className="lateral__actions">{actions}</div>}
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={onFermer} />
        </div>
        {children}
      </aside>
    </div>
  );
}
