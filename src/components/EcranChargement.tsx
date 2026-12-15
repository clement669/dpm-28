/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRAN-CHARGEMENT — Lot H : l'écran d'ouverture de l'outil (navigateur et logiciel).
 *
 * Le logo dans un anneau qui se dessine, un léger halo, et une phrase qui change si l'attente dure : je ne
 * prétends pas savoir où en est le chargement, je dis seulement, avec le temps, que tout suit son cours.
 * Les animations se calment quand Windows demande moins de mouvement (§STYLE-ECRAN-CHARGEMENT).
 */
import { useEffect, useState } from "react";
import { marque } from "../lib/marque";
import { IconeMarque } from "./Marque";

const PHRASES: [number, string][] = [
  [0, "Ouverture…"],
  [2500, "Lecture du document…"],
  [7000, "Encore un instant : le réseau prend son temps."],
];

export function EcranChargement() {
  const [phrase, setPhrase] = useState(0);
  useEffect(() => {
    const minuteurs = PHRASES.slice(1).map(([apres], i) => window.setTimeout(() => setPhrase(i + 1), apres));
    return () => minuteurs.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <div className="page page--centree">
      <div className="ecran-chargement" role="status">
        <div className="ecran-chargement__logo" aria-hidden="true">
          <svg className="ecran-chargement__anneau" viewBox="0 0 100 100">
            <circle className="ecran-chargement__piste" cx="50" cy="50" r="44" />
            <circle className="ecran-chargement__trait" cx="50" cy="50" r="44" />
          </svg>
          <IconeMarque marque={marque()} className="ecran-chargement__icone" />
        </div>
        <p className="ecran-chargement__marque">{marque().nom}</p>
        <p key={phrase} className="ecran-chargement__phrase">{phrase === 0 ? `Ouverture de ${marque().nom}…` : PHRASES[phrase][1]}</p>
      </div>
    </div>
  );
}
