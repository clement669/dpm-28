/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIER-VERS-ECRIT-BOUTON — Version 0.52.0 : « Ouvrir dans Rédiger », depuis « Courriers ».
 * Le courrier à l'écran (ou le modèle de l'équipe qu'on vient d'ouvrir) devient un document de
 * Rédiger (§COURRIER-VERS-ECRIT) ; Courriers garde son brouillon, rien n'y est effacé.
 */
import { avecMaPolice } from "../lib/maPolice";
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { CourrierAOuvrir, documentDepuisCourrier } from "../lib/courrierVersEcrit";
import { texteDuDocument } from "../lib/procedures";
import { lienVers } from "../navigation";

/** §COURRIERS-VERS-REDIGER — 0.57.0 : l'étape « Courrier » d'un courrier écrit (et non d'un modèle Word) ouvre Rédiger. */
export function BandeauVersRediger({ titre, courrier, nb, onOuvert }: { titre: string; courrier: CourrierAOuvrir; nb: number; onOuvert?: () => void }) {
  const m = useMagasin();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const ouvrir = async () => {
    setEnvoi(true);
    setErreur("");
    try {
      // 0.93.0 (§ECRITS-MA-POLICE) : dans ma police, si le courrier n'en fixe pas.
      const depart = JSON.stringify(avecMaPolice(documentDepuisCourrier(courrier), m.parametres.maPolice));
      const quand = Math.floor(Date.now() / 1000);
      const t = titre.trim() || "Courrier";
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: t, Resume: "", Bureau: "Division", Contenu: depart, Initial: depart, Texte: texteDuDocument(depart), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        t,
      );
      // 0.58.0 : le brouillon est devenu un document ; il quitte la liste des brouillons (§COURRIERS-BROUILLONS).
      onOuvert?.();
      window.location.hash = lienVers({ page: "documents", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEnvoi(false);
    }
  };
  return (
    <div className="vers-rediger">
      <span className="vers-rediger__icone fr-icon-edit-box-line" aria-hidden="true" />
      <div className="vers-rediger__corps">
        <h2 className="fr-h5 fr-mb-1w">Le courrier s'écrit dans Rédiger</h2>
        <p className="fr-mb-1w">
          {nb > 1 ? `Vos ${nb} destinataires sont repris` : nb === 1 ? "Votre destinataire est repris" : "Vos destinataires sont repris"}, avec {courrier.modele ? "le modèle choisi" : "votre brouillon"}. Dans Rédiger : les champs (bouton « Champs » ou « / »), le papier à en-tête, l'écriture à plusieurs, puis « Publiposter » pour l'aperçu lettre par lettre, le Word, les PDF, les courriels et le registre.
        </p>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <button type="button" className="fr-btn fr-icon-arrow-right-line fr-btn--icon-right" disabled={envoi} onClick={() => void ouvrir()}>
          {envoi ? "Ouverture…" : "Écrire dans Rédiger"}
        </button>
      </div>
    </div>
  );
}
