/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PAGE — Version 0.22.0 : la boîte à outils en page (#/outils), pour les écrans étroits, le
 * menu et la tuile de l'accueil. Même contenu que le panneau de la barre (§BOITE-CONTENU) ; chaque
 * outil a son adresse (#/outils/assembler), pour y revenir avec le bouton Précédent.
 */
import { useState } from "react";
import { ContenuBoite, VueBoite } from "../components/BoiteAOutils";
import { BoutonAide } from "../components/Aide";
import { FamilleId } from "../lib/boiteOutils";
import { aller } from "../navigation";

// La page est reconstruite à chaque changement d'adresse : les fichiers déposés, eux, doivent
// passer de la liste à l'outil choisi. Ils attendent ici, le temps de la navigation.
// 0.95.0 (§BOITE-ENSUITE) : avec eux, le fil des étapes et la recette en cours.
let enAttente: Omit<VueBoite, "famille" | "outil"> = { fichiers: [] };

export function Outils({ famille, outil }: { famille?: string; outil?: string }) {
  const [suite] = useState(() => {
    const f = enAttente;
    enAttente = { fichiers: [] };
    return f;
  });
  const [fichiers, setFichiers] = useState<File[]>(suite.fichiers);
  // 0.96.0 (§BOITE-EN-SERIE) : un lot se traite sur cette page même (son adresse ne change pas).
  const [lot, setLot] = useState<VueBoite["lot"]>(undefined);
  const vue: VueBoite = { ...suite, famille: famille as FamilleId | undefined, outil, fichiers, lot: outil ? undefined : lot };
  return (
    <div
      className="page-outils"
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes("Files") && !outil) e.preventDefault();
      }}
      onDrop={(e) => {
        if (outil) return;
        e.preventDefault();
        setFichiers([...e.dataTransfer.files]);
        setLot(undefined);
      }}
    >
      <h1 className="fr-h3">
        <span className="fr-icon-tools-line fr-mr-1w" aria-hidden="true" />
        Boîte à outils <BoutonAide cible="boite-a-outils" />
      </h1>
      {!outil && <p className="texte-discret">Des outils pour vos fichiers de tous les jours. Tout se fait sur votre poste : rien n'est envoyé. Glissez un fichier n'importe où sur cette page pour voir les outils qui lui conviennent.</p>}
      <ContenuBoite
        vue={vue}
        onVue={(v) => {
          setLot(v.lot);
          if (v.lot || (!v.outil && !v.famille && !outil && !famille)) setFichiers(v.fichiers);
          if (v.lot) return;
          enAttente = { fichiers: v.fichiers, chaine: v.chaine, recette: v.recette, rang: v.rang };
          aller(v.outil ? { page: "outils", outil: v.outil } : v.famille ? { page: "outils", famille: v.famille } : { page: "outils" });
        }}
      />
    </div>
  );
}
