/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INTERFACE-FENETRE — La fenêtre de dialogue de l'outil : Échap ou un clic sur le fond la referment.
 *
 * 0.82.0 (§MATIERE) : une plaque de verre qui se pose sur la page floutée, et qui repart en douceur (0,2 s)
 * quand on la ferme par Échap, la croix ou le fond. Le titre a un identifiant propre à chaque fenêtre (deux
 * fenêtres ouvertes l'une sur l'autre ne se disputent plus le même).
 * 0.86.0 : piège du focus et sortie animée viennent des briques communes (§PIEGE-FOCUS, §SORTIE-ANIMEE).
 */
import { ReactNode, useId, useRef } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";
import { usePiegeFocus } from "../hooks/usePiegeFocus";
import { useSortie } from "../hooks/useSortie";

/** Fenêtre de dialogue : se ferme avec Échap ou un clic sur le fond. */
export function Fenetre({ titre, onFermer, children, large = false }: { titre: string; onFermer: () => void; children: ReactNode; large?: boolean }) {
  const boite = useRef<HTMLDivElement>(null);
  const titreId = useId();
  // La sortie animée, puis la vraie fermeture ; tout de suite si le poste demande moins d'animations.
  const [sortie, partir] = useSortie(onFermer);
  useVerrouDefilement();
  // 0.82.0 : Tab et Maj+Tab tournent dans la fenêtre, et le focus revient, à la fermeture, sur le bouton
  // qui l'avait ouverte. 0.86.0 : la même brique sert aux panneaux (§PIEGE-FOCUS) ; Échap ne ferme plus
  // que la fenêtre du dessus.
  usePiegeFocus(boite, { initial: "champ-ou-bouton", onEchap: partir });
  return (
    <div className={`fenetre-fond${sortie ? " fenetre-fond--sortie" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && partir()}>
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
