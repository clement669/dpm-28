/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-PREMIER-LANCEMENT — Lot H : le tout premier lancement du logiciel, en trois temps.
 *
 *   1. Bienvenue : ce que fait le logiciel, et ce qu'il ne fait pas (rien n'est collecté, rien ne sort du
 *      poste ni de Grist) ;
 *   2. les réglages (§POSTE-ECRAN-REGLAGES), avec l'étape affichée en haut ;
 *   3. « C'est prêt » : épingler le logiciel à la barre des tâches (Windows ne laisse pas un logiciel le faire
 *      lui-même : je montre le geste), l'ouvrir avec Windows si l'on veut, puis ouvrir l'outil.
 *
 * Une fois l'outil ouvert, ce parcours ne revient plus sur ce poste.
 */
import { useEffect, useState } from "react";
import { demarrageAuto, reglerDemarrageAuto } from "./pont";

const CLE = "pilotage-dpm:poste:premier-lancement";

export function premierLancementFait(): boolean {
  try {
    return localStorage.getItem(CLE) === "fait";
  } catch {
    return false;
  }
}

export function retenirPremierLancement(): void {
  try {
    localStorage.setItem(CLE, "fait");
  } catch {
    /* sans stockage, l'accueil reviendra : ce n'est pas grave */
  }
}

const ETAPES = ["Bienvenue", "Vos réglages", "C'est prêt"];

/** Les trois temps, à la manière de l'indicateur d'étapes du DSFR. */
export function EtapesPremierLancement({ etape }: { etape: 1 | 2 | 3 }) {
  return (
    <div className="fr-stepper premier-lancement__etapes">
      <h2 className="fr-stepper__title">
        {ETAPES[etape - 1]}
        <span className="fr-stepper__state">Étape {etape} sur 3</span>
      </h2>
      <div className="fr-stepper__steps" data-fr-current-step={etape} data-fr-steps="3" />
      {etape < 3 && (
        <p className="fr-stepper__details">
          <span className="fr-text--bold">Étape suivante :</span> {ETAPES[etape]}
        </p>
      )}
    </div>
  );
}

/** 1. Bienvenue. */
export function BienvenuePoste({ onCommencer }: { onCommencer: () => void }) {
  return (
    <main className="poste-page fr-container premier-lancement">
      <EtapesPremierLancement etape={1} />
      <div className="premier-lancement__logo" aria-hidden="true">
        <span className="fr-icon-dashboard-3-line" />
      </div>
      <h1 className="titre-page fr-mb-1w">Bienvenue dans Pilotage DPM pour Windows</h1>
      <p className="texte-intro">
        Le même outil que dans votre navigateur, dans sa propre fenêtre : notifications de Windows, plusieurs fenêtres, documents ouverts
        dans Word, consultation hors ligne.
      </p>
      <ul className="premier-lancement__promesses">
        <li>
          <span className="fr-icon-lock-line" aria-hidden="true" />
          <span>
            <strong>Rien n'est collecté.</strong> Le logiciel parle seulement à votre document Grist et, si vous le voulez, à Albert, l'IA de
            l'État. Aucune autre adresse, aucune statistique.
          </span>
        </li>
        <li>
          <span className="fr-icon-computer-line" aria-hidden="true" />
          <span>
            <strong>Tout reste chez vous.</strong> Vos clés sont rangées dans le coffre de Windows, protégé par votre session ; vos données
            restent dans Grist et, pour la consultation hors ligne, sur ce poste.
          </span>
        </li>
        <li>
          <span className="fr-icon-links-line" aria-hidden="true" />
          <span>
            <strong>Deux minutes de réglages.</strong> L'adresse de votre document Grist, puis votre clé API Grist. Le pas-à-pas de l'aide
            vous montre où les trouver.
          </span>
        </li>
      </ul>
      <div className="poste-actions fr-mt-3w">
        <button type="button" className="fr-btn fr-btn--lg fr-btn--icon-right fr-icon-arrow-right-line" onClick={onCommencer} autoFocus>
          Commencer
        </button>
      </div>
    </main>
  );
}

/** 3. C'est prêt : épingler, ouvrir avec Windows, puis ouvrir l'outil. */
export function FinPremierLancement({ onOuvrir }: { onOuvrir: () => void }) {
  const [auDemarrage, setAuDemarrage] = useState<boolean | null>(null);
  useEffect(() => {
    demarrageAuto().then(setAuDemarrage, () => setAuDemarrage(null));
  }, []);
  const regler = (oui: boolean) => {
    setAuDemarrage(oui);
    reglerDemarrageAuto(oui).then(setAuDemarrage, () => setAuDemarrage(null));
  };
  return (
    <section className="bloc premier-lancement__fin" aria-live="polite">
      <h2 className="bloc__titre">
        <span className="fr-icon-check-line" aria-hidden="true" /> C'est prêt
      </h2>
      <p>La clé Grist et le document sont vérifiés. Deux derniers gestes, si vous le voulez :</p>

      <div className="premier-lancement__epingle">
        <div className="premier-lancement__barre" aria-hidden="true">
          <span className="premier-lancement__case" />
          <span className="premier-lancement__case premier-lancement__case--nous">
            <span className="fr-icon-dashboard-3-line" />
          </span>
          <span className="premier-lancement__case" />
          <span className="premier-lancement__menu">
            <span className="fr-icon-map-pin-2-line" /> Épingler à la barre des tâches
          </span>
        </div>
        <div>
          <h3 className="fr-h6 fr-mb-1v">Épingler à la barre des tâches</h3>
          <p className="fr-text--sm fr-mb-0">
            En bas de l'écran, faites un <strong>clic droit</strong> sur l'icône de Pilotage DPM, puis <strong>Épingler à la barre des
            tâches</strong>. Il restera là, à un clic, même fermé. Windows réserve ce geste à l'utilisateur : le logiciel ne peut pas le faire à
            votre place.
          </p>
        </div>
      </div>

      {auDemarrage !== null && (
        <div className="fr-toggle fr-toggle--label-left fr-mt-2w">
          <input type="checkbox" className="fr-toggle__input" id="premier-demarrage" checked={auDemarrage} onChange={(e) => regler(e.target.checked)} />
          <label className="fr-toggle__label" htmlFor="premier-demarrage">
            Ouvrir Pilotage DPM avec Windows
          </label>
          <p className="fr-hint-text">Il démarre rangé près de l'horloge et vous prévient des nouveautés. Modifiable à tout moment dans les réglages.</p>
        </div>
      )}

      <div className="poste-actions fr-mt-3w">
        <button type="button" className="fr-btn fr-btn--lg fr-btn--icon-right fr-icon-arrow-right-line" onClick={onOuvrir} autoFocus>
          Ouvrir Pilotage DPM
        </button>
      </div>
    </section>
  );
}
