/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-METEO — La météo d'un dossier (☀️ ⛅ 🌧️) : un ressenti de l'équipe, jamais une note.
 */
import { defMeteo, METEOS } from "../lib/personnalisation";

/** Petite météo d'un dossier (☀️ ⛅ 🌧️), lisible aussi par les lecteurs d'écran. */
export function PastilleMeteo({ meteo }: { meteo: string }) {
  const m = defMeteo(meteo);
  if (!m) return null;
  return (
    <span className={`pastille-meteo pastille-meteo--${m.valeur === "Orageux" ? "orage" : m.valeur === "Nuageux" ? "nuage" : "soleil"}`} title={`Météo : ${m.libelle.toLowerCase()}`} role="img" aria-label={`Météo : ${m.libelle.toLowerCase()}`}>
      {m.emoji}
    </span>
  );
}

/**
 * Météo d'un dossier, donnée par l'équipe qui le suit : un ressenti, pas une note.
 * Un second clic sur la météo choisie l'efface.
 */
export function SelecteurMeteo({ valeur, modifiable, onChoisir }: { valeur: string; modifiable: boolean; onChoisir: (v: string) => void }) {
  const actuelle = defMeteo(valeur);
  if (!modifiable) {
    return actuelle ? (
      <p className="meteo fr-mb-0">
        <span className="meteo__libelle">Météo du dossier :</span> <span aria-hidden="true">{actuelle.emoji}</span> {actuelle.libelle.toLowerCase()}
      </p>
    ) : null;
  }
  return (
    <div className="meteo">
      <span className="meteo__libelle" id="meteo-libelle">Météo du dossier</span>
      <div className="meteo__choix" role="radiogroup" aria-labelledby="meteo-libelle">
        {METEOS.map((x) => (
          <button
            key={x.valeur}
            type="button"
            role="radio"
            aria-checked={valeur === x.valeur}
            className="meteo__option"
            title={valeur === x.valeur ? `${x.libelle} (cliquer pour effacer)` : x.libelle}
            onClick={() => onChoisir(valeur === x.valeur ? "" : x.valeur)}
          >
            <span className="meteo__emoji" aria-hidden="true">{x.emoji}</span>
            <span className="meteo__texte">{x.libelle}</span>
          </button>
        ))}
      </div>
      {valeur === "Orageux" && (
        <p className="meteo__note fr-text--sm fr-mb-0">
          Merci de le signaler : c'est ce qui permet à l'équipe de s'organiser. Besoin d'un coup de main ? Ajoutez une situation « Demande à un collègue » ci-dessous.
        </p>
      )}
    </div>
  );
}
