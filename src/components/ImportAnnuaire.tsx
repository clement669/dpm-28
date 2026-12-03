/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-IMPORT-FENETRE — La fenêtre d'import des civilités des directions : lecture sur le poste, aperçu, puis écriture.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { actionsImport, Fiche, LigneImport, lireImport } from "../lib/annuaire";
import { lireClasseurBrut } from "../technique/importConges";
import { Fenetre } from "./Fenetre";

/**
 * Lot 14 : import des civilités (et des noms) des directions depuis un classeur Excel : une
 * colonne UAI (ou RNE), une colonne de civilité, éventuellement une colonne de noms. Le fichier
 * est lu sur le poste ; seules les données retenues vont dans le document Grist.
 */
export function ImportAnnuaire({ fiches, onFermer }: { fiches: Fiche[]; onFermer: () => void }) {
  const m = useMagasin();
  const [lu, setLu] = useState<{ nomFichier: string; feuille: string; colonnes: { uai: string; civilite: string; nom: string }; lignes: LigneImport[] } | null>(null);
  const [erreur, setErreur] = useState("");
  const [remplacer, setRemplacer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState("");

  const choisir = async (fichier: File | undefined) => {
    setErreur("");
    setLu(null);
    setFait("");
    if (!fichier) return;
    try {
      const feuilles = lireClasseurBrut(new Uint8Array(await fichier.arrayBuffer()));
      for (const f of feuilles) {
        const r = lireImport(f.lignes);
        if (r && r.lignes.length) return setLu({ nomFichier: fichier.name, feuille: f.nom, ...r });
      }
      setErreur("Aucune feuille de ce fichier n'a à la fois une colonne UAI (ou RNE) et une colonne de civilité de la direction.");
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Il faut un classeur Excel (.xlsx ou .xlsm).");
    }
  };

  const bilan = lu ? actionsImport(lu.lignes, fiches, m.annuaire, Math.floor(Date.now() / 1000), m.session.email, remplacer) : null;

  const importer = async () => {
    if (!bilan?.actions.length) return;
    setEnvoi(true);
    try {
      // Par paquets, pour ne pas envoyer d'un coup des centaines de lignes.
      for (let i = 0; i < bilan.actions.length; i += 150) await m.ecrireAvecSignal(bilan.actions.slice(i, i + 150) as never);
      setFait(`${bilan.actions.length} information${bilan.actions.length > 1 ? "s" : ""} enregistrée${bilan.actions.length > 1 ? "s" : ""} dans l'annuaire, pour toute l'équipe.`);
      setLu(null);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'import n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre="Importer les civilités des directions" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez un classeur Excel avec une colonne <strong>UAI</strong> (ou RNE) et une colonne de <strong>civilité</strong> (« Madame la Directrice », « Monsieur le Principal »…),
        et éventuellement une colonne avec le <strong>nom</strong>. Le fichier est lu sur votre poste ; rien n'est enregistré avant votre confirmation.
      </p>
      <div className="fr-upload-group fr-mb-2w">
        <label className="fr-label" htmlFor="import-annuaire">Fichier Excel<span className="fr-hint-text">.xlsx ou .xlsm</span></label>
        <input className="fr-upload" type="file" id="import-annuaire" accept=".xlsx,.xlsm" onChange={(e) => void choisir(e.target.files?.[0])} />
      </div>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      {fait && <p className="fr-text--sm texte-succes" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {fait}</p>}
      {lu && bilan && (
        <div className="import-annuaire__bilan">
          <p className="fr-mb-1w">
            <strong>{lu.lignes.length} établissement{lu.lignes.length > 1 ? "s" : ""}</strong> lus dans la feuille « {lu.feuille} » (colonnes « {lu.colonnes.uai} », « {lu.colonnes.civilite} »
            {lu.colonnes.nom ? `, « ${lu.colonnes.nom} »` : ", sans colonne de noms"}).
          </p>
          <ul className="fr-text--sm">
            <li><strong>{bilan.nouvelles}</strong> information{bilan.nouvelles > 1 ? "s" : ""} nouvelle{bilan.nouvelles > 1 ? "s" : ""} (civilité ou nom jusque-là vide)</li>
            {bilan.modifiees > 0 && <li><strong>{bilan.modifiees}</strong> remplacée{bilan.modifiees > 1 ? "s" : ""}</li>}
            {bilan.conservees > 0 && <li>{bilan.conservees} déjà connue{bilan.conservees > 1 ? "s" : ""} et différente{bilan.conservees > 1 ? "s" : ""} : conservée{bilan.conservees > 1 ? "s" : ""}</li>}
            {bilan.sansCivilite > 0 && <li>{bilan.sansCivilite} sans civilité reconnue (« Non renseigné »…) : l'équipe pourra les compléter</li>}
            {bilan.inconnus.length > 0 && <li>{bilan.inconnus.length} UAI absent{bilan.inconnus.length > 1 ? "s" : ""} de l'annuaire officiel, ignoré{bilan.inconnus.length > 1 ? "s" : ""} ({bilan.inconnus.slice(0, 5).join(", ")}{bilan.inconnus.length > 5 ? "…" : ""})</li>}
          </ul>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="import-remplacer" checked={remplacer} onChange={(e) => setRemplacer(e.target.checked)} />
            <label className="fr-label" htmlFor="import-remplacer">Remplacer aussi les informations déjà connues quand le fichier dit autre chose</label>
          </div>
        </div>
      )}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{fait ? "Fermer" : "Annuler"}</button></li>
        {lu && bilan && (
          <li>
            <button type="button" className="fr-btn" disabled={envoi || !bilan.actions.length} onClick={() => void importer()}>
              {bilan.actions.length ? `Importer ${bilan.actions.length} information${bilan.actions.length > 1 ? "s" : ""}` : "Rien de nouveau à importer"}
            </button>
          </li>
        )}
      </ul>
    </Fenetre>
  );
}
