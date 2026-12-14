/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGICIEL-OUVRIR — Lot H : « Ouvrir dans le logiciel », depuis le navigateur (§LOGICIEL-LIEN). Le navigateur
 * demande la première fois s'il peut ouvrir Pilotage DPM : on peut cocher « Toujours autoriser ».
 */
import { ReactNode } from "react";
import { transport } from "../donnees/transport";
import { appareilConcerne, etatLogiciel, lienLogiciel, lireAppareil } from "../lib/logiciel";
import { useMagasin } from "../donnees/magasin";

export async function ouvrirDansLogiciel(page = location.hash || "#/") {
  const document = await transport.adresseDocument().catch(() => "");
  const a = window.document.createElement("a");
  a.href = lienLogiciel(page, document);
  a.rel = "noopener";
  a.click();
}

export function BoutonOuvrirDansLogiciel({ classe = "fr-btn fr-btn--secondary", page, children }: { classe?: string; page?: string; children?: ReactNode }) {
  return (
    <button type="button" className={`${classe} fr-btn--icon-left fr-icon-computer-line`} onClick={() => void ouvrirDansLogiciel(page)}>
      {children ?? "Ouvrir dans le logiciel"}
    </button>
  );
}

/** Dans le menu, sur un PC où le logiciel est là (relié à ce navigateur) : ouvrir la page en cours dans le logiciel. */
export function EntreeMenuLogiciel({ fermer }: { fermer: () => void }) {
  const m = useMagasin();
  if (__POSTE__ || !appareilConcerne(navigator.userAgent, navigator.maxTouchPoints)) return null;
  if (etatLogiciel(lireAppareil(), m.parametres.logiciels, Date.now()) !== "present") return null;
  return (
    <button
      type="button"
      className="menu__chercher menu__logiciel"
      onClick={() => {
        fermer();
        void ouvrirDansLogiciel();
      }}
    >
      <span className="fr-icon-computer-line fr-icon--sm" aria-hidden="true" />
      <span>Ouvrir cette page dans le logiciel</span>
    </button>
  );
}
