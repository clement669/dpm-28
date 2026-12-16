/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-VUE-BUREAU — Les vues Bureau 1D et 2D : tous les dossiers pilotés par un bureau, ceux des autres en résumé.
 */
import { VueDossiers } from "../components/VueDossiers";
import { BoutonAide } from "../components/Aide";
import { useMagasin } from "../donnees/magasin";
import { implication } from "../lib/dossiers";
import { dossiersDuBureau } from "../lib/pilotage";

/** Tous les dossiers pilotés par un bureau. Ceux des autres s'affichent en résumé. */
export function VueBureau({ bureau }: { bureau: string }) {
  const m = useMagasin();
  const elements = dossiersDuBureau(bureau, m.dossiers, m.taches)
    .filter((x) => !x.dossier.archive)
    .map((x) => ({ ...x, implication: implication(x.dossier, m.taches, m.moi!.id) }));

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{bureau === "Division" ? "Dossiers de la division" : `Bureau ${bureau}`} <BoutonAide cible="dossiers#resume" /></h1>
          <p className="texte-discret fr-mb-0">
            {/* §DOSSIERS-VUE-DIVISION — 0.87.0 : la troisième carte de l'État de la division mène aussi quelque part. */}
            {bureau === "Division" ? "Les dossiers pilotés directement par la division." : `Les dossiers pilotés par le bureau du ${bureau === "1D" ? "premier" : "second"} degré.`} Ceux dont vous n'êtes pas chargé s'affichent en résumé.
          </p>
        </div>
      </div>
      <VueDossiers page={`bureau-${bureau}`} elements={elements} avecResponsable vide={{ ouverts: "Aucun dossier en cours ici.", clos: "Aucun dossier terminé ici." }} />
    </>
  );
}
