/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIER-VERS-ECRIT-BOUTON — Version 0.52.0 : « Ouvrir dans Rédiger », depuis « Courriers ».
 * Le courrier à l'écran (ou le modèle de l'équipe qu'on vient d'ouvrir) devient un document de
 * Rédiger (§COURRIER-VERS-ECRIT) ; Courriers garde son brouillon, rien n'y est effacé.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { CourrierAOuvrir, documentDepuisCourrier } from "../lib/courrierVersEcrit";
import { texteDuDocument } from "../lib/procedures";
import { lienVers } from "../navigation";

export function BandeauVersRediger({ titre, courrier }: { titre: string; courrier: CourrierAOuvrir }) {
  const m = useMagasin();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const ouvrir = async () => {
    setEnvoi(true);
    setErreur("");
    try {
      const depart = JSON.stringify(documentDepuisCourrier(courrier));
      const quand = Math.floor(Date.now() / 1000);
      const t = titre.trim() || "Courrier";
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: t, Resume: "", Bureau: "Division", Contenu: depart, Initial: depart, Texte: texteDuDocument(depart), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        t,
      );
      window.location.hash = lienVers({ page: "documents", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEnvoi(false);
    }
  };
  return (
    <div className="bandeau-vers-rediger">
      <span className="fr-icon-edit-box-line" aria-hidden="true" />
      <p className="fr-text--sm fr-mb-0">
        <strong>Courriers rejoint Rédiger.</strong> Ce courrier peut s'y ouvrir comme document : mêmes champs, mêmes destinataires, et en plus l'écriture à plusieurs, la mise en forme, le PDF et les tableurs.
        {erreur && <span className="fr-error-text fr-mt-1v">{erreur}</span>}
      </p>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-arrow-right-line fr-btn--icon-right" disabled={envoi} onClick={() => void ouvrir()}>
        {envoi ? "Ouverture…" : "Ouvrir dans Rédiger"}
      </button>
    </div>
  );
}
