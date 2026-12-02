import { useState } from "react";
import { CarteDossier } from "../components/CarteDossier";
import { useMagasin } from "../donnees/magasin";
import { aujourdhui } from "../lib/dates";
import { dossierClos, implication } from "../lib/dossiers";
import { peutVoirDetail } from "../lib/droits";
import { dossiersDuBureau } from "../lib/pilotage";
import { Filtre, Filtres } from "./MesDossiers";

/** Tous les dossiers pilotés par un bureau. Ceux des autres s'affichent en résumé. */
export function VueBureau({ bureau }: { bureau: string }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const [filtre, setFiltre] = useState<Filtre>("ouverts");
  const tous = dossiersDuBureau(bureau, m.dossiers, m.taches).filter((x) => !x.dossier.archive);
  const ouverts = tous.filter((x) => !dossierClos(x.dossier));
  const clos = tous.filter((x) => dossierClos(x.dossier));
  const affiches = filtre === "ouverts" ? ouverts : filtre === "clos" ? clos : tous;

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Bureau {bureau}</h1>
          <p className="texte-discret fr-mb-0">
            Les dossiers pilotés par le bureau du {bureau === "1D" ? "premier" : "second"} degré. Ceux dont vous n'êtes pas chargé s'affichent en résumé.
          </p>
        </div>
      </div>
      <Filtres filtre={filtre} onChanger={setFiltre} ouverts={ouverts.length} clos={clos.length} />
      {affiches.length === 0 ? (
        <p className="etat-vide etat-vide--grand">Aucun dossier ici pour l'instant.</p>
      ) : (
        <ul className="cartes-dossiers">
          {affiches.map(({ dossier, echeance }) => (
            <li key={dossier.id}>
              <CarteDossier
                dossier={dossier}
                taches={m.taches}
                echeance={echeance}
                jour={jour}
                implication={implication(dossier, m.taches, m.moi!.id)}
                responsable={m.agents.find((a) => a.id === dossier.responsable)}
                resume={!peutVoirDetail(m.moi, dossier, m.taches)}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
