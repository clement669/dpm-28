/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-ECRAN-INSTALLATION — L'écran affiché quand le document ne contient pas encore tout ce qu'attend cette version.
 */
import { elementsManquants, EtatDocument } from "../grist/schema";

interface Props {
  etat: EtatDocument;
  occupe: boolean;
  erreur?: string;
  onInstaller: () => void;
}

/** Écran affiché quand le document ne contient pas encore tout ce qu'attend cette version. */
export function Installation({ etat, occupe, erreur, onInstaller }: Props) {
  const miseANiveau = Boolean(etat.Agents);
  const manquants = elementsManquants(etat);
  return (
    <div className="page page--centree">
      <div className="carte-centrale carte-centrale--large">
        <span className="carte-centrale__icone fr-icon-settings-5-line" aria-hidden="true" />
        <h1 className="fr-h4">{miseANiveau ? "Une nouvelle version est arrivée" : "Préparer le document"}</h1>
        <p>
          {miseANiveau
            ? "Elle a besoin de quelques éléments supplémentaires dans le document. Rien de ce qui existe n'est modifié ni supprimé."
            : "Le widget va créer les tables dont il a besoin. Rien de ce qui existe n'est modifié."}
        </p>
        <details className="fr-mb-3w details">
          <summary>Voir le détail ({manquants.length} élément(s))</summary>
          <ul>
            {manquants.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </details>
        {erreur && (
          <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-3w">
            <p>{erreur}</p>
          </div>
        )}
        <button className="fr-btn fr-btn--icon-left fr-icon-check-line" disabled={occupe} onClick={onInstaller}>
          {occupe ? "Mise à jour en cours…" : miseANiveau ? "Mettre à jour le document" : "Créer les tables"}
        </button>
      </div>
    </div>
  );
}
