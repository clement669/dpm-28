/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ERREURS-AFFICHAGE — L'affichage des erreurs : humain d'abord, détails techniques repliés pour l'administrateur.
 *
 * Principe 9 de la charte : un message clair et rassurant pour l'agent ; les détails techniques derrière
 * un bouton ; un clic pour me signaler le souci. Une saisie à corriger (ErreurSaisie) n'est pas une
 * panne : elle s'affiche comme une simple consigne, sans alerte ni journal. La LimiteErreur, enfin,
 * empêche qu'une page qui plante n'emporte tout l'outil avec elle.
 */
import { Component, ErrorInfo, ReactNode, useEffect, useState } from "react";
import { ErreurLectureSeule, MESSAGE_HORS_LIGNE } from "../donnees/magasin";
import { journaliser } from "../technique/journal";
import { ouvrirRetour } from "./Retour";

/** Saisie à corriger : affichée telle quelle, sans alerte technique ni journal d'erreurs. */
export class ErreurSaisie extends Error {}

/** Détails techniques d'une erreur, pour l'administrateur (copiables). */
export function detailsTechniques(erreur: unknown): string {
  const e = erreur instanceof Error ? erreur : new Error(String(erreur));
  return [
    `Erreur : ${e.message}`,
    `Version : ${__VERSION__} (${__COMMIT__})`,
    `Page : ${window.location.hash || "#/"}`,
    `Date : ${new Date().toLocaleString("fr-FR")}`,
    `Navigateur : ${navigator.userAgent}`,
    e.stack ? `\n${e.stack.split("\n").slice(0, 8).join("\n")}` : "",
  ].join("\n");
}

export function InfosTechniques({ erreur }: { erreur: unknown }) {
  const [copie, setCopie] = useState(false);
  const texte = detailsTechniques(erreur);
  return (
    <details className="infos-techniques">
      <summary>Infos techniques pour l'administrateur</summary>
      <pre>{texte}</pre>
      <button
        type="button"
        className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-clipboard-line"
        onClick={() => void navigator.clipboard?.writeText(texte).then(() => setCopie(true)).catch(() => undefined)}
      >
        {copie ? "Copié !" : "Copier pour l'envoyer"}
      </button>
    </details>
  );
}

/**
 * Message d'erreur humain : ce qui s'est passé, que les données sont en sécurité, quoi faire ;
 * les détails techniques restent repliés.
 */
export function MessageErreur({ erreur, onFermer, action = "L'enregistrement n'a pas abouti." }: { erreur: unknown; onFermer?: () => void; action?: string }) {
  const lectureSeule = erreur instanceof ErreurLectureSeule;
  const saisie = erreur instanceof ErreurSaisie;
  useEffect(() => {
    if (!lectureSeule && !saisie) void journaliser(erreur);
  }, [erreur, lectureSeule, saisie]);
  if (saisie) return <p className="fr-error-text fr-mb-2w" role="alert">{(erreur as Error).message}</p>;
  if (lectureSeule) {
    return (
      <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w" role="status">
        {/* Lot G (§POSTE-HORS-LIGNE) : la même garde sert à la consultation hors ligne, avec son propre message. */}
        <p>{(erreur as Error).message === MESSAGE_HORS_LIGNE ? MESSAGE_HORS_LIGNE : "Vous voyez l'outil « en tant que » une autre personne : rien n'est modifié. Revenez à votre compte (bandeau en haut) pour agir."}</p>
        {onFermer && <button className="fr-link--close fr-link" onClick={onFermer}>Masquer</button>}
      </div>
    );
  }
  return (
    <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w message-erreur" role="alert">
      <p>
        <strong>{action}</strong> Pas d'inquiétude : rien n'est perdu. Réessayez dans un instant ; si le souci persiste, l'administrateur de l'outil saura vous aider.
      </p>
      <InfosTechniques erreur={erreur} />
      <button type="button" className="fr-link fr-text--sm fr-mt-1w" onClick={() => ouvrirRetour({ type: "Souci", details: detailsTechniques(erreur) })}>
        Signaler ce souci à l'administrateur
      </button>
      {onFermer && <button className="fr-link--close fr-link" onClick={onFermer}>Masquer</button>}
    </div>
  );
}

/** Filet de sécurité : si une page plante, un écran rassurant remplace la page blanche. */
export class LimiteErreur extends Component<{ children: ReactNode; cle?: string }, { erreur: unknown }> {
  state = { erreur: null as unknown };
  static getDerivedStateFromError(erreur: unknown) {
    return { erreur };
  }
  componentDidCatch(erreur: unknown, info: ErrorInfo) {
    console.error("Erreur d'affichage :", erreur, info.componentStack);
    void journaliser(erreur);
  }
  componentDidUpdate(precedent: { cle?: string }) {
    if (precedent.cle !== this.props.cle && this.state.erreur) this.setState({ erreur: null });
  }
  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div className="carte-centrale">
        <span className="carte-centrale__icone fr-icon-error-warning-line" aria-hidden="true" />
        <h1 className="fr-h4">Cette page a rencontré un souci</h1>
        <p>Vos données sont en sécurité dans Grist. Vous pouvez revenir à l'accueil ou recharger l'outil.</p>
        <div className="boutons-recharge fr-mb-2w">
          <a className="fr-btn" href="#/">Retour à l'accueil</a>
          <button type="button" className="fr-btn fr-btn--secondary" onClick={() => window.location.reload()}>Recharger</button>
          <button type="button" className="fr-btn fr-btn--tertiary" onClick={() => ouvrirRetour({ type: "Souci", details: detailsTechniques(this.state.erreur) })}>Signaler ce souci</button>
        </div>
        <InfosTechniques erreur={this.state.erreur} />
      </div>
    );
  }
}
