/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-ECRAN-INSTALLATION — L'écran affiché quand le document ne contient pas encore tout ce qu'attend cette version.
 *
 * Deux visages (§PROTECTION-DOCUMENT) : une base de l'outil restée en arrière se met à jour d'un clic ;
 * un document inconnu (vierge, ou d'une autre structure) demande d'abord le mot de passe de l'auteur.
 */
import { FormEvent, useState } from "react";
import { elementsManquants, EtatDocument, TABLES } from "../grist/schema";
import { natureDocument, verifierMotDePasse } from "../grist/protection";
import { ChoixMarque } from "../components/Marque";
import { Marque, NOM_ORIGINE } from "../lib/marque";

interface Props {
  etat: EtatDocument;
  occupe: boolean;
  erreur?: string;
  /** Sur un document neuf, la marque choisie (nom, sous-titre, icône) part avec l'installation. */
  onInstaller: (marque?: Marque) => void;
}

/** Écran affiché quand le document ne contient pas encore tout ce qu'attend cette version. */
export function Installation({ etat, occupe, erreur, onInstaller }: Props) {
  const manquants = elementsManquants(etat);
  if (natureDocument(etat) === "inconnu") return <InstallationProtegee etat={etat} occupe={occupe} erreur={erreur} onInstaller={onInstaller} />;
  return (
    <div className="page page--centree">
      <div className="carte-centrale carte-centrale--large">
        <span className="carte-centrale__icone fr-icon-settings-5-line" aria-hidden="true" />
        <h1 className="fr-h4">Une nouvelle version est arrivée</h1>
        <p>Elle a besoin de quelques éléments supplémentaires dans le document. Rien de ce qui existe n'est modifié ni supprimé.</p>
        <Detail manquants={manquants} />
        {erreur && <Erreur texte={erreur} />}
        <button className="fr-btn fr-btn--icon-left fr-icon-check-line" disabled={occupe} onClick={() => onInstaller()}>
          {occupe ? "Mise à jour en cours…" : "Mettre à jour le document"}
        </button>
      </div>
    </div>
  );
}

/**
 * §PROTECTION-ECRAN — Document inconnu : on explique, puis on demande le mot de passe avant de créer
 * quoi que ce soit. Un mauvais mot de passe coûte une seconde d'attente (le calcul est lent exprès).
 */
function InstallationProtegee({ etat, occupe, erreur, onInstaller }: Props) {
  const [motDePasse, setMotDePasse] = useState("");
  const [voir, setVoir] = useState(false);
  const [verification, setVerification] = useState(false);
  const [refus, setRefus] = useState("");
  // §MARQUE-INSTALLATION — 0.84.0 : le mot de passe accepté, on choisit le nom et l'icône avant de tout créer.
  const [accepte, setAccepte] = useState(false);
  const [choix, setChoix] = useState<Marque>({ nom: NOM_ORIGINE, sousTitre: "", icone: null });
  const vierge = TABLES.every((t) => etat[t.id] === undefined);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setVerification(true);
    setRefus("");
    const [bon] = await Promise.all([verifierMotDePasse(motDePasse), new Promise((r) => setTimeout(r, 800))]);
    setVerification(false);
    if (bon) setAccepte(true);
    else setRefus("Ce mot de passe n'est pas le bon. Vérifiez les majuscules, puis réessayez.");
  }

  const enCours = occupe || verification;
  if (accepte || occupe)
    return (
      <div className="page page--centree">
        <form className="carte-centrale carte-centrale--large" onSubmit={(e) => { e.preventDefault(); onInstaller(choix); }}>
          <span className="carte-centrale__icone fr-icon-palette-line" aria-hidden="true" />
          <h1 className="fr-h4">Le nom et l'icône de votre outil</h1>
          <p>Gardez « {NOM_ORIGINE} » ou donnez-lui le nom de votre service. Vous pourrez le changer plus tard, dans « Gérer l'équipe ».</p>
          <ChoixMarque valeur={choix} onChange={setChoix} idPrefixe="installation-marque" />
          {erreur && <Erreur texte={erreur} />}
          <button type="submit" className="fr-btn fr-btn--icon-left fr-icon-check-line" disabled={occupe || !choix.nom.trim()}>
            {occupe ? "Installation en cours…" : "Installer l'outil"}
          </button>
        </form>
      </div>
    );
  return (
    <div className="page page--centree">
      <form className="carte-centrale carte-centrale--large" onSubmit={(e) => void valider(e)}>
        <span className="carte-centrale__icone fr-icon-lock-line" aria-hidden="true" />
        <h1 className="fr-h4">Installer Pilotage DPM dans ce document</h1>
        <p>
          {vierge
            ? "Ce document ne contient pas encore l'outil. Pour l'y installer, il faut l'accord de son auteur : saisissez le mot de passe d'installation."
            : "Ce document ne ressemble pas à une base de Pilotage DPM, même ancienne. Pour y installer l'outil, il faut l'accord de son auteur : saisissez le mot de passe d'installation."}
        </p>
        <p className="fr-text--sm texte-discret">
          L'outil ajoutera ses tables, sans rien modifier ni supprimer de ce qui existe. Pour obtenir le mot de passe, adressez-vous à
          Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
        </p>
        <div className={`fr-input-group${refus ? " fr-input-group--error" : ""}`} style={{ textAlign: "left" }}>
          <label className="fr-label" htmlFor="mdp-installation">Mot de passe d'installation</label>
          <input
            className={`fr-input${refus ? " fr-input--error" : ""}`}
            id="mdp-installation"
            type={voir ? "text" : "password"}
            autoComplete="off"
            autoFocus
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            aria-describedby={refus ? "mdp-installation-refus" : undefined}
          />
          {refus && <p className="fr-error-text" id="mdp-installation-refus">{refus}</p>}
        </div>
        <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-3w" style={{ textAlign: "left" }}>
          <input type="checkbox" id="mdp-installation-voir" checked={voir} onChange={(e) => setVoir(e.target.checked)} />
          <label className="fr-label" htmlFor="mdp-installation-voir">Afficher le mot de passe</label>
        </div>
        <Detail manquants={elementsManquants(etat)} />
        {erreur && <Erreur texte={erreur} />}
        <button type="submit" className="fr-btn fr-btn--icon-left fr-icon-check-line" disabled={enCours || !motDePasse}>
          {verification ? "Vérification…" : "Continuer"}
        </button>
      </form>
    </div>
  );
}

function Detail({ manquants }: { manquants: string[] }) {
  return (
    <details className="fr-mb-3w details">
      <summary>Voir le détail ({manquants.length} élément(s))</summary>
      <ul style={{ textAlign: "left" }}>
        {manquants.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </details>
  );
}

function Erreur({ texte }: { texte: string }) {
  return (
    <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-3w">
      <p>{texte}</p>
    </div>
  );
}
