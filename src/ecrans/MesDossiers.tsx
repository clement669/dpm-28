import { useState } from "react";
import { CarteDossier } from "../components/CarteDossier";
import { NouveauDossier } from "../components/NouveauDossier";
import { useMagasin } from "../donnees/magasin";
import { aujourdhui } from "../lib/dates";
import { dossierClos, mesDossiers } from "../lib/dossiers";

export type Filtre = "ouverts" | "clos" | "tous";

/** Sélecteur En cours / Terminés / Tous, partagé par les listes de dossiers. */
export function Filtres({ filtre, onChanger, ouverts, clos }: { filtre: Filtre; onChanger: (f: Filtre) => void; ouverts: number; clos: number }) {
  const options: [Filtre, string][] = [["ouverts", `En cours (${ouverts})`], ["clos", `Terminés (${clos})`], ["tous", `Tous (${ouverts + clos})`]];
  return (
    <div className="filtres" role="tablist" aria-label="Filtrer les dossiers">
      {options.map(([f, libelle]) => (
        <button key={f} role="tab" aria-selected={filtre === f} className="filtres__option" onClick={() => onChanger(f)}>
          {libelle}
        </button>
      ))}
    </div>
  );
}

export function MesDossiers() {
  const m = useMagasin();
  const jour = aujourdhui();
  const [filtre, setFiltre] = useState<Filtre>("ouverts");
  const [creation, setCreation] = useState(false);
  const tous = mesDossiers(m.dossiers, m.taches, m.moi!.id);
  const ouverts = tous.filter((x) => !dossierClos(x.dossier));
  const clos = tous.filter((x) => dossierClos(x.dossier));
  const affiches = filtre === "ouverts" ? ouverts : filtre === "clos" ? clos : tous;

  return (
    <>
      <div className="entete-page">
        <h1 className="titre-page">Mes dossiers</h1>
        <button className="fr-btn fr-btn--icon-left fr-icon-add-line" onClick={() => setCreation(true)}>
          Nouveau dossier
        </button>
      </div>

      <Filtres filtre={filtre} onChanger={setFiltre} ouverts={ouverts.length} clos={clos.length} />

      {affiches.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className="fr-icon-folder-2-line" aria-hidden="true" />
          <p>{filtre === "clos" ? "Aucun dossier terminé pour l'instant." : "Aucun dossier en cours. Créez le premier avec le bouton « Nouveau dossier »."}</p>
        </div>
      ) : (
        <ul className="cartes-dossiers">
          {affiches.map(({ dossier, implication, echeance }) => (
            <li key={dossier.id}>
              <CarteDossier dossier={dossier} taches={m.taches} echeance={echeance} jour={jour} implication={implication} />
            </li>
          ))}
        </ul>
      )}

      {creation && <NouveauDossier onFermer={() => setCreation(false)} />}
    </>
  );
}
