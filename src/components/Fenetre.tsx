import { ReactNode, useEffect, useRef } from "react";

/** Fenêtre de dialogue : se ferme avec Échap ou un clic sur le fond. */
export function Fenetre({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", touche);
    boite.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    return () => document.removeEventListener("keydown", touche);
  }, [onFermer]);
  return (
    <div className="fenetre-fond" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="fenetre" role="dialog" aria-modal="true" aria-labelledby="fenetre-titre" ref={boite}>
        <div className="fenetre__tete">
          <h2 id="fenetre-titre" className="fr-h5 fr-mb-0">{titre}</h2>
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={onFermer} />
        </div>
        {children}
      </div>
    </div>
  );
}
