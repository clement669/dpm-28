/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-MAIL-ESSAI — Version 0.102.0 : la section « Boîte mail (essai) » des réglages du poste.
 *
 * L'agent donne son serveur, son identifiant et son mot de passe (gardé dans le coffre de Windows), puis
 * « Essayer » : chaque étape dit ce qui s'est passé, et les 20 derniers messages s'affichent. L'essai ne
 * modifie rien et n'envoie rien (§POSTE-BOITE-MAIL). Les messages ne sont gardés nulle part : ils disparaissent
 * quand on quitte la page.
 */
import { FormEvent, useEffect, useState } from "react";
import { cheminDossier, CompteMail, EssaiMail, etapesEssai, messagesEssai, rapportEssai, SERVEUR_ENTRANT } from "../lib/mailEssai";
import { mailCompte, mailEnregistrer, mailEssayer, mailOublier } from "./pont";
import { ChampCle, LigneVerification } from "./ReglagesPoste";

const quand = (d: Date | null) => d?.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) ?? "";

export function SectionBoiteMail() {
  const [compte, setCompte] = useState<CompteMail | null>(null);
  const [saisie, setSaisie] = useState({ hote: SERVEUR_ENTRANT, port: "993", identifiant: "", envoi_hote: "", envoi_port: "465" });
  const [motDePasse, setMotDePasse] = useState("");
  const [essai, setEssai] = useState<EssaiMail | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [copie, setCopie] = useState<"" | "oui" | "non">("");

  const recevoir = (c: CompteMail) => {
    setCompte(c);
    setSaisie({ hote: c.hote || SERVEUR_ENTRANT, port: String(c.port), identifiant: c.identifiant, envoi_hote: c.envoi_hote, envoi_port: String(c.envoi_port) });
  };
  useEffect(() => {
    mailCompte().then(recevoir, (x) => setErreur((x as Error).message));
  }, []);

  const changer = (cle: keyof typeof saisie) => (e: { target: { value: string } }) => setSaisie({ ...saisie, [cle]: e.target.value });
  // Le mot de passe du coffre ne vaut que pour le serveur et l'identifiant avec lesquels il a été donné.
  const memeCompte = Boolean(compte?.mot_de_passe) && compte!.hote === saisie.hote.trim().toLowerCase() && String(compte!.port) === saisie.port.trim() && compte!.identifiant === saisie.identifiant.trim();
  const portsBons = [saisie.port, saisie.envoi_port].every((p) => /^\d+$/.test(p.trim()) && Number(p) > 0 && Number(p) < 65536);
  const pret = Boolean(saisie.hote.trim() && saisie.identifiant.trim() && (motDePasse || memeCompte)) && portsBons;

  async function essayer(e: FormEvent) {
    e.preventDefault();
    if (!pret || occupe) return;
    setOccupe(true);
    setErreur("");
    setEssai(null);
    setCopie("");
    try {
      recevoir(await mailEnregistrer({ hote: saisie.hote, port: Number(saisie.port), identifiant: saisie.identifiant, mot_de_passe: motDePasse, envoi_hote: saisie.envoi_hote, envoi_port: Number(saisie.envoi_port) }));
      setMotDePasse("");
      setEssai(await mailEssayer());
      recevoir(await mailCompte());
    } catch (x) {
      setErreur((x as Error).message);
    } finally {
      setOccupe(false);
    }
  }

  async function effacer() {
    setErreur("");
    try {
      recevoir(await mailOublier());
      setMotDePasse("");
      setEssai(null);
    } catch (x) {
      setErreur((x as Error).message);
    }
  }

  const copier = () => {
    if (!essai || !compte) return;
    navigator.clipboard.writeText(rapportEssai(essai, compte, __VERSION__)).then(() => setCopie("oui"), () => setCopie("non"));
  };
  const messages = essai ? messagesEssai(essai) : [];

  return (
    <section className="bloc" id="boite-mail">
      <h2 className="bloc__titre"><span className="fr-icon-mail-line" aria-hidden="true" /> Boîte mail (essai)</h2>
      <p>
        Un premier pas vers votre boîte mail dans l'outil : vérifier que le logiciel atteint votre serveur de courriel.
        L'essai affiche vos 20 derniers messages, <strong>ne modifie rien et n'envoie rien</strong>. Thunderbird continue de fonctionner comme avant.
      </p>
      <form onSubmit={(e) => void essayer(e)}>
        <div className="poste-mail__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="mail-hote">Serveur entrant (IMAPS)</label>
            <input id="mail-hote" className="fr-input" spellCheck={false} autoComplete="off" value={saisie.hote} onChange={changer("hote")} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="mail-port">Port</label>
            <input id="mail-port" className="fr-input" inputMode="numeric" value={saisie.port} onChange={changer("port")} />
          </div>
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="mail-identifiant">
            Identifiant
            <span className="fr-hint-text">Le même que dans Thunderbird : Paramètres des comptes › Paramètres serveur › Nom d'utilisateur.</span>
          </label>
          <input id="mail-identifiant" className="fr-input" spellCheck={false} autoComplete="off" value={saisie.identifiant} onChange={changer("identifiant")} />
        </div>
        <ChampCle
          id="mail-mot-de-passe"
          libelle="Mot de passe"
          aide={memeCompte ? "Déjà dans le coffre de Windows : laissez vide pour le garder." : "Rangé dans le coffre de Windows. L'outil ne pourra plus l'afficher, et il ne part que vers ce serveur."}
          valeur={motDePasse}
          onChange={setMotDePasse}
          brut
        />
        <details className="poste-mail__envoi" open={Boolean(compte?.envoi_hote) || undefined}>
          <summary>Vérifier aussi le serveur d'envoi (facultatif)</summary>
          <div className="poste-mail__ligne fr-mt-2w">
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="mail-envoi-hote">
                Serveur sortant (SMTPS)
                <span className="fr-hint-text">Dans Thunderbird : Paramètres des comptes › Serveur sortant (SMTP).</span>
              </label>
              <input id="mail-envoi-hote" className="fr-input" spellCheck={false} autoComplete="off" value={saisie.envoi_hote} onChange={changer("envoi_hote")} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="mail-envoi-port">Port</label>
              <input id="mail-envoi-port" className="fr-input" inputMode="numeric" value={saisie.envoi_port} onChange={changer("envoi_port")} />
            </div>
          </div>
        </details>
        <div className="poste-actions fr-mt-2w">
          <button type="submit" className="fr-btn fr-btn--icon-left fr-icon-mail-line" disabled={!pret || occupe}>{occupe ? "Essai en cours…" : "Essayer"}</button>
          {compte && (compte.hote || compte.mot_de_passe) && !occupe && (
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline" onClick={() => void effacer()}>Effacer ce compte du poste</button>
          )}
        </div>
      </form>

      <div aria-live="polite">
        {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mt-2w"><p>{erreur}</p></div>}
        {occupe && <p className="texte-discret fr-mt-2w fr-mb-0">Je cherche le chemin vers le serveur. Cela peut prendre jusqu'à une minute la première fois.</p>}
        {essai && (
          <ul className="poste-verifs fr-mt-3w">
            {etapesEssai(essai).map((x) => <LigneVerification key={x.titre} titre={x.titre} etat={x.lecture} />)}
          </ul>
        )}
      </div>

      {essai && (
        <>
          <div className="poste-actions">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-clipboard-line" onClick={copier}>{copie === "oui" ? "Rapport copié" : "Copier le rapport"}</button>
          </div>
          <p className="fr-hint-text fr-mt-1w">
            {copie === "non" ? "La copie n'a pas abouti : recommencez." : "Sans mot de passe, ni identifiant, ni adresse de courriel, ni objet de message."}
          </p>
        </>
      )}

      {messages.length > 0 && (
        <>
          <h3 className="fr-h6 fr-mt-3w fr-mb-1w">Vos derniers messages</h3>
          <ul className="poste-mail__messages">
            {messages.map((m) => (
              <li key={m.uid} className={m.lu ? "" : "poste-mail__non-lu"}>
                <span className="poste-mail__de">{!m.lu && <span className="fr-sr-only">Non lu : </span>}{m.de}</span>
                <span className="poste-mail__date">{quand(m.date)}</span>
                <span className="poste-mail__objet">{m.objet}</span>
              </li>
            ))}
          </ul>
          <details className="poste-verif__detail">
            <summary>Vos dossiers ({essai!.lecture!.dossiers.length})</summary>
            <ul>{essai!.lecture!.dossiers.map((d) => <li key={d.nom}>{cheminDossier(d)}</li>)}</ul>
          </details>
        </>
      )}
    </section>
  );
}
