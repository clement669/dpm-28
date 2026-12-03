/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-MES-DOSSIERS — « Mes dossiers » : ceux dont je suis responsable, ceux où j'aide, ceux où une tâche m'est confiée.
 */
import { useState } from "react";
import { BoutonAide } from "../components/Aide";
import { NouveauDossier } from "../components/NouveauDossier";
import { VueDossiers } from "../components/VueDossiers";
import { useMagasin } from "../donnees/magasin";
import { mesDossiers } from "../lib/dossiers";

export { Filtres } from "../components/VueDossiers";
export type { Filtre } from "../components/VueDossiers";

export function MesDossiers() {
  const m = useMagasin();
  const [creation, setCreation] = useState(false);

  return (
    <>
      <div className="entete-page">
        <h1 className="titre-page">Mes dossiers <BoutonAide cible="dossiers" /></h1>
        <button className="fr-btn fr-btn--icon-left fr-icon-add-line" onClick={() => setCreation(true)}>
          Nouveau dossier
        </button>
      </div>
      <VueDossiers
        page="mes-dossiers"
        elements={mesDossiers(m.dossiers, m.taches, m.moi!.id)}
        vide={{ ouverts: "Aucun dossier en cours. Créez le premier avec le bouton « Nouveau dossier ».", clos: "Aucun dossier terminé pour l'instant." }}
      />
      {creation && <NouveauDossier onFermer={() => setCreation(false)} />}
    </>
  );
}
