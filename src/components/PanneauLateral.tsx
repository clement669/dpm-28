/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-PANNEAU — Le panneau qui glisse depuis la droite (discussions, fiches de l'annuaire).
 *
 * 0.86.0 : le clavier reste dans le panneau (§PIEGE-FOCUS) et revient, à la fermeture, sur le bouton qui
 * l'avait ouvert ; le panneau repart vers la droite au lieu de disparaître (§SORTIE-ANIMEE), et se range
 * en le poussant vers la droite, deux doigts sur le pavé tactile ou le doigt sur un téléphone
 * (§GLISSER-FERMER).
 */
import { ReactNode, useId, useRef } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";
import { usePiegeFocus } from "../hooks/usePiegeFocus";
import { useSortie } from "../hooks/useSortie";
import { useGlisserPourFermer } from "../hooks/useGlisserPourFermer";

/** Panneau qui glisse depuis la droite (discussion d'une tâche ou d'un jalon). Échap le ferme. */
export function PanneauLateral({ titre, sousTitre, onFermer, children, large = false, actions }: { titre: string; sousTitre?: string; onFermer: () => void; children: ReactNode; large?: boolean; actions?: ReactNode }) {
  const panneau = useRef<HTMLElement>(null);
  const titreId = useId();
  const [sortie, partir] = useSortie(onFermer);
  useVerrouDefilement();
  usePiegeFocus(panneau, { initial: "conteneur", onEchap: partir });
  useGlisserPourFermer(panneau, partir);
  return (
    <div className={`lateral-fond${sortie ? " lateral-fond--sortie" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && partir()}>
      <aside ref={panneau} className={`lateral${large ? " lateral--large" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titreId}>
        <div className="lateral__tete">
          <div>
            <h2 id={titreId} className="fr-h6 fr-mb-0">{titre}</h2>
            {sousTitre && <span className="texte-discret fr-text--sm">{sousTitre}</span>}
          </div>
          {actions && <div className="lateral__actions">{actions}</div>}
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={partir} />
        </div>
        {children}
      </aside>
    </div>
  );
}
