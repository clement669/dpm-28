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
let enAttente: File[] = [];

export function Outils({ famille, outil }: { famille?: string; outil?: string }) {
  const [fichiers, setFichiers] = useState<File[]>(() => {
    const f = enAttente;
    enAttente = [];
    return f;
  });
  const vue: VueBoite = { famille: famille as FamilleId | undefined, outil, fichiers };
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
          enAttente = v.fichiers;
          aller(v.outil ? { page: "outils", outil: v.outil } : v.famille ? { page: "outils", famille: v.famille } : { page: "outils" });
        }}
      />
    </div>
  );
}
