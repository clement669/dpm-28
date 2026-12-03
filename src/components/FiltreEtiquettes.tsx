/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FILTRES-PUCES — Les puces de filtre par étiquette, au-dessus des listes de dossiers.
 */
import { Etiquette } from "../donnees/modele";
import { styleCouleur } from "./Etiquette";

/** Filtre par étiquette : un clic sélectionne ou désélectionne ; « au moins une » des étiquettes choisies. */
export function FiltreEtiquettes({ etiquettes, choisies, onChanger }: { etiquettes: Etiquette[]; choisies: number[]; onChanger: (ids: number[]) => void }) {
  if (etiquettes.length === 0) return null;
  const basculer = (id: number) => onChanger(choisies.includes(id) ? choisies.filter((x) => x !== id) : [...choisies, id]);
  return (
    <div className="filtre-etiquettes" role="group" aria-label="Filtrer par étiquette">
      <span className="texte-discret fr-text--sm">
        <span className="fr-icon-filter-line fr-icon--sm" aria-hidden="true" /> Étiquettes :
      </span>
      {etiquettes.map((e) => (
        <button
          key={e.id}
          type="button"
          aria-pressed={choisies.includes(e.id)}
          className={`etiquette etiquette--filtre etiquette--${e.type === "Officielle" ? "officielle" : e.type === "Personnelle" ? "perso" : "equipe"}`}
          style={styleCouleur(e.couleur)}
          onClick={() => basculer(e.id)}
        >
          {e.nom}
        </button>
      ))}
      {choisies.length > 0 && (
        <button type="button" className="fr-link fr-text--sm" onClick={() => onChanger([])}>
          Tout afficher
        </button>
      )}
    </div>
  );
}
