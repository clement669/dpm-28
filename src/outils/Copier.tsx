/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-COPIER — Version 0.22.1 : un bouton « Copier » qui dit « Copié » deux secondes.
 */
import { useState } from "react";

export function BoutonCopier({ texte, libelle = "Copier", secondaire = true, petit = true }: { texte: string; libelle?: string; secondaire?: boolean; petit?: boolean }) {
  const [copie, setCopie] = useState(false);
  return (
    <button
      type="button"
      className={`fr-btn${petit ? " fr-btn--sm" : ""}${secondaire ? " fr-btn--secondary" : ""} fr-icon-clipboard-line fr-btn--icon-left`}
      disabled={!texte}
      onClick={() =>
        void navigator.clipboard.writeText(texte).then(() => {
          setCopie(true);
          window.setTimeout(() => setCopie(false), 2000);
        })
      }
    >
      {copie ? "Copié" : libelle}
    </button>
  );
}
