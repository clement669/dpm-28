/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-VUE — La vue commune à « Mes dossiers » et aux vues Bureau : filtres, affichage, et les dossiers.
 */
import { CSSProperties, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier } from "../donnees/modele";
import { useAffichage } from "../hooks/useAffichage";
import { elementsAgenda } from "../lib/agenda";
import { aujourdhui } from "../lib/dates";
import { dossierClos, Implication } from "../lib/dossiers";
import { peutVoirDetail } from "../lib/droits";
import { etiquettesAffichees } from "../lib/etiquettes";
import { etiquettesDuFiltre, filtrerParEtiquettes } from "../lib/filtres";
import { VueCalendrier, VueFrise } from "./Agenda";
import { CarteDossier } from "./CarteDossier";
import { FiltreEtiquettes } from "./FiltreEtiquettes";
import { SelecteurAffichage } from "./SelecteurAffichage";

export type Filtre = "ouverts" | "clos" | "tous";

export interface ElementListe {
  dossier: Dossier;
  echeance: number | null;
  implication?: Implication;
}

/** Sélecteur En cours / Terminés / Tous. */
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

interface Props {
  /** Clé de la page, pour mémoriser le dernier affichage (« mes-dossiers », « bureau-1D »). */
  page: string;
  elements: ElementListe[];
  /** Afficher le responsable sur les cartes (vues Bureau). */
  avecResponsable?: boolean;
  vide: { ouverts: string; clos: string };
}

/**
 * Liste de dossiers en trois affichages (liste, calendrier, frise), avec les filtres
 * En cours / Terminés / Tous et par étiquette. Le passage d'un affichage à l'autre est animé.
 */
export function VueDossiers({ page, elements, avecResponsable = false, vide }: Props) {
  const m = useMagasin();
  const jour = aujourdhui();
  const [affichage, setAffichage] = useAffichage(page);
  const [filtre, setFiltre] = useState<Filtre>("ouverts");
  const [etiquettes, setEtiquettes] = useState<number[]>([]);
  const detail = (d: Dossier) => peutVoirDetail(m.moi, d, m.taches);

  const ouverts = elements.filter((x) => !dossierClos(x.dossier));
  const clos = elements.filter((x) => dossierClos(x.dossier));
  const parAvancement = filtre === "ouverts" ? ouverts : filtre === "clos" ? clos : elements;
  const proposees = etiquettesDuFiltre(parAvancement.map((x) => x.dossier), (d) => etiquettesAffichees(d, m.etiquettes, m.moi, detail(d)));
  const choisies = etiquettes.filter((id) => proposees.some((e) => e.id === id));
  const affiches = filtrerParEtiquettes(parAvancement, choisies);
  const agenda = elementsAgenda(affiches.map((x) => x.dossier), m.taches, m.jalons, detail, jour);

  return (
    <>
      <div className="barre-outils">
        <Filtres filtre={filtre} onChanger={setFiltre} ouverts={ouverts.length} clos={clos.length} />
        <SelecteurAffichage valeur={affichage} onChanger={setAffichage} />
      </div>
      <FiltreEtiquettes etiquettes={proposees} choisies={choisies} onChanger={setEtiquettes} />

      <div className="vue" key={affichage}>
        {affichage === "liste" &&
          (affiches.length === 0 ? (
            <div className="etat-vide etat-vide--grand">
              <span className="fr-icon-folder-2-line" aria-hidden="true" />
              <p>{choisies.length ? "Aucun dossier ne porte ces étiquettes." : filtre === "clos" ? vide.clos : vide.ouverts}</p>
            </div>
          ) : (
            <ul className="cartes-dossiers">
              {affiches.map(({ dossier, implication, echeance }, i) => (
                <li key={dossier.id} style={{ "--i": Math.min(i, 20) } as CSSProperties}>
                  <CarteDossier
                    dossier={dossier}
                    taches={m.taches}
                    echeance={echeance}
                    jour={jour}
                    implication={implication}
                    responsable={avecResponsable ? m.agents.find((a) => a.id === dossier.responsable) : undefined}
                    resume={!detail(dossier)}
                  />
                </li>
              ))}
            </ul>
          ))}
        {affichage === "calendrier" && <VueCalendrier elements={agenda} jour={jour} />}
        {affichage === "frise" && <VueFrise elements={agenda} jour={jour} />}
      </div>
    </>
  );
}
