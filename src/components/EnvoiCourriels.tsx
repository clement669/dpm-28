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
import { useDeferredValue, useMemo, useState } from "react";
import { lienMailto, LONGUEUR_MAX_MAILTO } from "../lib/courriel";
import { zipSync } from "fflate";
import { fichierEml, nomDeFichier, PieceJointe } from "../lib/eml";
import { Destinataire } from "../lib/publipostage";
import { EnvoiParBoite } from "../poste/mail/EnvoiParBoite";

/** Télécharger un fichier fabriqué dans le navigateur. */
export function telechargerFichier(octets: Uint8Array, nom: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(octets)], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface MessagePrepare {
  objet: string;
  corps: string;
}

/**
 * 0.53.0 (§COURRIEL-PIECE) : avec « piece », chaque message emporte la lettre du destinataire en
 * PDF. Le bouton principal prépare un brouillon .eml, lettre jointe (§COURRIEL-EML) ; la messagerie
 * peut aussi s'ouvrir par un lien, la lettre étant alors téléchargée à côté, à joindre à la main.
 *
 * 0.106.0 : dans le logiciel, la boîte mail envoie elle-même (§MAIL-SERIE-ECRAN) ; les brouillons restent à côté.
 */
export function EnvoiCourriels(p: Props) {
  return __POSTE__ ? <EnvoiLogiciel {...p} /> : <UnParUn {...p} />;
}

interface Props {
  titre: string;
  destinataires: Destinataire[];
  preparer: (d: Destinataire) => MessagePrepare;
  ouverts: string[];
  onOuvert: (...cles: string[]) => void;
  piece?: (d: Destinataire) => Promise<PieceJointe>;
}

function EnvoiLogiciel(p: Props) {
  // Un message par personne se recalcule après la frappe, sans la ralentir.
  const preparer = useDeferredValue(p.preparer);
  const { destinataires, piece } = p;
  const messages = useMemo(() => destinataires.filter((d) => d.fiche.courriel).map((d) => {
    const m = preparer(d);
    return { cle: d.cle, nom: d.fiche.nom, adresse: d.fiche.courriel.trim(), objet: m.objet, texte: m.corps, pieces: piece && (async () => [await piece(d)].map((x) => ({ nom: x.nom, type: x.type ?? "application/pdf", octets: x.octets }))) };
  }), [destinataires, preparer, Boolean(piece)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {messages.length > 0 && (
        <section className="bloc envoi-courriels" aria-labelledby="envoi-boite">
          <h3 id="envoi-boite" className="fr-h6 fr-mb-1w">Envoyer par votre boîte mail</h3>
          <p className="fr-text--sm texte-discret">{piece ? "Un message à chacun, sa lettre en PDF jointe." : "Un message à chacun, à son nom."}</p>
          <EnvoiParBoite titre={p.titre} messages={messages} faits={p.ouverts} onRetrouves={(cles) => p.onOuvert(...cles)} />
        </section>
      )}
      <details className="envoi-courriels__autrement" open={!messages.length}>
        <summary>Passer plutôt par Thunderbird</summary>
        <UnParUn {...p} />
      </details>
    </>
  );
}

function UnParUn({ destinataires, preparer, ouverts, onOuvert, piece }: Props) {
  const avec = destinataires.filter((d) => d.fiche.courriel);
  const sans = destinataires.filter((d) => !d.fiche.courriel);
  const suivant = avec.find((d) => !ouverts.includes(d.cle));
  const [copie, setCopie] = useState("");
  const [enCours, setEnCours] = useState("");
  const faits = avec.filter((d) => ouverts.includes(d.cle)).length;

  /** Le brouillon .eml du destinataire, sa lettre jointe. */
  const brouillon = async (d: Destinataire) => {
    if (!piece) return;
    setEnCours(d.cle);
    setCopie("");
    try {
      const m = preparer(d);
      const p = await piece(d);
      telechargerFichier(fichierEml({ a: [d.fiche.courriel], objet: m.objet, corps: m.corps, pieces: [p] }), `${nomDeFichier(`Courriel - ${d.fiche.nom}`)}.eml`, "message/rfc822");
      setCopie(`Le brouillon pour ${d.fiche.nom} est téléchargé : ouvrez-le dans Thunderbird, puis « Modifier en tant que nouveau message » : adresse, objet, message et lettre jointe sont prêts ; relisez, envoyez.`);
      onOuvert(d.cle);
    } catch (x) {
      setCopie(`La lettre n'a pas pu être préparée : ${x instanceof Error ? x.message : String(x)}`);
    } finally {
      setEnCours("");
    }
  };

  /** Tous les brouillons d'un coup, chacun avec sa lettre jointe, dans un zip. */
  const tous = async () => {
    if (!piece) return;
    setCopie("");
    try {
      const fichiers: Record<string, Uint8Array> = {};
      for (let i = 0; i < avec.length; i++) {
        const d = avec[i];
        setEnCours(`${i + 1} sur ${avec.length}`);
        const m = preparer(d);
        const nom = `${nomDeFichier(`Courriel - ${d.fiche.nom}`)}.eml`;
        fichiers[fichiers[nom] ? nom.replace(/\.eml$/, ` (${i + 1}).eml`) : nom] = fichierEml({ a: [d.fiche.courriel], objet: m.objet, corps: m.corps, pieces: [await piece(d)] });
      }
      telechargerFichier(zipSync(fichiers, { level: 0 }), `Courriels - ${avec.length} brouillons.zip`, "application/zip");
      for (const d of avec) onOuvert(d.cle);
      setCopie(`${avec.length} brouillons prêts dans le zip : décompressez-le, puis ouvrez chaque fichier dans Thunderbird et faites « Modifier en tant que nouveau message » (Outlook l'ouvre directement prêt à envoyer).`);
    } catch (x) {
      setCopie(`Les brouillons n'ont pas pu être préparés : ${x instanceof Error ? x.message : String(x)}`);
    } finally {
      setEnCours("");
    }
  };

  const ouvrir = async (d: Destinataire) => {
    const m = preparer(d);
    if (piece) {
      // La lettre se télécharge à côté : la messagerie ne sait pas la joindre d'elle-même.
      try {
        const p = await piece(d);
        telechargerFichier(p.octets, p.nom, p.type ?? "application/pdf");
      } catch {
        /* le message s'ouvre quand même */
      }
    }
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
        {piece
          ? "Chaque clic prépare le courriel du destinataire, sa lettre en PDF déjà jointe. Dans Thunderbird : ouvrez le fichier, puis « Modifier en tant que nouveau message » (menu Message, ou clic droit) ; relisez, envoyez, puis revenez ici pour le suivant."
          : "Chaque clic ouvre votre messagerie avec le message personnalisé : relisez-le, envoyez-le, puis revenez ici pour le suivant."}
      </p>
      <div className="fr-mb-2w" aria-live="polite">
        <div className="barre-progression" role="progressbar" aria-valuemin={0} aria-valuemax={avec.length} aria-valuenow={faits} aria-label="Messages ouverts">
          <span style={{ width: `${avec.length ? (100 * faits) / avec.length : 0}%` }} />
        </div>
        <p className="fr-text--sm fr-mt-1v fr-mb-0">{faits} sur {avec.length} message{avec.length > 1 ? "s" : ""} ouvert{faits > 1 ? "s" : ""}</p>
      </div>
      {suivant && piece ? (
        <div className="envoi-courriels__actions">
          <button type="button" className="fr-btn fr-icon-attachment-line fr-btn--icon-left" disabled={Boolean(enCours)} onClick={() => void brouillon(suivant)}>
            {enCours && !enCours.includes("sur") ? "Préparation de la lettre…" : `Message pour ${suivant.fiche.nom}, lettre jointe (.eml)`}
          </button>
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" disabled={Boolean(enCours)} onClick={() => void ouvrir(suivant)}>
            ou ouvrir la messagerie (la lettre se télécharge, à joindre)
          </button>
        </div>
      ) : null}
      {piece && avec.length > 1 ? (
        <button type="button" className="fr-btn fr-btn--secondary fr-icon-download-line fr-btn--icon-left fr-mt-2w" disabled={Boolean(enCours)} onClick={() => void tous()}>
          {enCours.includes("sur") ? `Brouillon ${enCours}…` : `Tous les brouillons, lettres jointes (zip de ${avec.length})`}
        </button>
      ) : null}
      {suivant && piece ? null : suivant ? (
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
                <button type="button" className="fr-link fr-text--sm" onClick={() => void (piece ? brouillon(d) : ouvrir(d))}>{d.fiche.nom}</button>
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
