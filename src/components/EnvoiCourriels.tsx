/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-COURRIELS — L'envoi par courriel, un destinataire après l'autre.
 *
 * Sans serveur, l'outil ne peut qu'ouvrir la messagerie de l'agent, message prêt, et c'est très
 * bien ainsi (§COURRIEL-PREPARER) : chacun relit et envoie lui-même. Le bouton ouvre le message du
 * destinataire en cours, le coche, et passe au suivant ; on voit où l'on en est, et l'on peut
 * reprendre plus tard (les messages ouverts sont gardés sur le poste avec le brouillon).
 *
 * Un message trop long pour un lien mailto: (§COURRIEL-PREPARER, ≈ 1 900 caractères) est d'abord
 * copié : la messagerie s'ouvre avec l'objet et l'adresse, et l'on colle le texte.
 */
import { useState } from "react";
import { lienMailto, LONGUEUR_MAX_MAILTO } from "../lib/courriel";
import { Destinataire } from "../lib/publipostage";

export interface MessagePrepare {
  objet: string;
  corps: string;
}

export function EnvoiCourriels({ destinataires, preparer, ouverts, onOuvert }: { destinataires: Destinataire[]; preparer: (d: Destinataire) => MessagePrepare; ouverts: string[]; onOuvert: (cle: string) => void }) {
  const avec = destinataires.filter((d) => d.fiche.courriel);
  const sans = destinataires.filter((d) => !d.fiche.courriel);
  const suivant = avec.find((d) => !ouverts.includes(d.cle));
  const [copie, setCopie] = useState("");
  const faits = avec.filter((d) => ouverts.includes(d.cle)).length;

  const ouvrir = async (d: Destinataire) => {
    const m = preparer(d);
    const lien = lienMailto([d.fiche.courriel], m);
    setCopie("");
    if (lien.length > LONGUEUR_MAX_MAILTO) {
      try {
        await navigator.clipboard.writeText(m.corps);
        setCopie(`Le message de ${d.fiche.nom} est long : il est copié. Collez-le (Ctrl V) dans le courriel qui s'ouvre.`);
      } catch {
        setCopie("Le message est long et la copie n'a pas été autorisée : copiez-le depuis l'aperçu.");
      }
      window.location.href = lienMailto([d.fiche.courriel], { objet: m.objet, corps: "" });
    } else window.location.href = lien;
    onOuvert(d.cle);
  };

  return (
    <section className="bloc envoi-courriels" aria-labelledby="envoi-titre">
      <h3 id="envoi-titre" className="fr-h6 fr-mb-1w">Envoi par courriel, un par un</h3>
      <p className="fr-text--sm texte-discret">
        Chaque clic ouvre votre messagerie avec le message personnalisé : relisez-le, envoyez-le, puis revenez ici pour le suivant.
      </p>
      <div className="fr-mb-2w" aria-live="polite">
        <div className="barre-progression" role="progressbar" aria-valuemin={0} aria-valuemax={avec.length} aria-valuenow={faits} aria-label="Messages ouverts">
          <span style={{ width: `${avec.length ? (100 * faits) / avec.length : 0}%` }} />
        </div>
        <p className="fr-text--sm fr-mt-1v fr-mb-0">{faits} sur {avec.length} message{avec.length > 1 ? "s" : ""} ouvert{faits > 1 ? "s" : ""}</p>
      </div>
      {suivant ? (
        <button type="button" className="fr-btn fr-icon-mail-line fr-btn--icon-left" onClick={() => void ouvrir(suivant)}>
          Ouvrir le message pour {suivant.fiche.nom}
        </button>
      ) : avec.length ? (
        <p className="texte-succes fr-text--sm"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Tous les messages ont été ouverts. Vérifiez dans vos éléments envoyés qu'ils sont bien partis.</p>
      ) : null}
      {copie && <p className="fr-text--sm fr-mt-1w" role="status">{copie}</p>}

      {avec.length > 0 && (
        <details className="fr-mt-2w">
          <summary className="fr-text--sm">Voir la liste ({avec.length})</summary>
          <ul className="envoi-courriels__liste">
            {avec.map((d) => (
              <li key={d.cle}>
                {ouverts.includes(d.cle) ? <span className="fr-icon-check-line fr-icon--sm texte-succes" aria-label="ouvert" /> : <span className="fr-icon-mail-line fr-icon--sm texte-discret" aria-hidden="true" />}{" "}
                <button type="button" className="fr-link fr-text--sm" onClick={() => void ouvrir(d)}>{d.fiche.nom}</button>
                <span className="texte-discret fr-text--xs"> — {d.fiche.courriel}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {sans.length > 0 && (
        <p className="fr-text--sm fr-mt-2w">
          <span className="fr-icon-info-line fr-icon--sm" aria-hidden="true" /> {sans.length} destinataire{sans.length > 1 ? "s n'ont" : " n'a"} pas d'adresse dans l'annuaire : {sans.slice(0, 4).map((d) => d.fiche.nom).join(", ")}
          {sans.length > 4 ? "…" : ""}. Le courrier Word reste la voie pour {sans.length > 1 ? "eux" : "lui"}.
        </p>
      )}
    </section>
  );
}
