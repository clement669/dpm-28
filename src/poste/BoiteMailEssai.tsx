/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-MAIL-ESSAI — La section « Boîte mail » des réglages du poste (0.102.0 : un essai de connexion ;
 * 0.103.0 : plusieurs boîtes). On y ajoute, corrige ou oublie une boîte, et l'on vérifie sa connexion étape par
 * étape. La vérification ne modifie rien et n'envoie rien (§POSTE-BOITE-MAIL) ; son rapport, sans donnée
 * personnelle, se copie pour l'administrateur de l'outil.
 */
import { useEffect, useState } from "react";
import { useMagasinFacultatif } from "../donnees/magasin";
import { Compte, identifiantPropose } from "../lib/mail";
import { EssaiMail, etapesEssai, rapportEssai } from "../lib/mailEssai";
import { FormulaireCompte } from "./mail/FormulaireCompte";
import { compteChange, lireComptes, useMail } from "./mail/magasin";
import { mailEssayer, mailOublier } from "./pont";
import { LigneVerification } from "./ReglagesPoste";

export function SectionBoiteMail() {
  const { comptes } = useMail();
  const moi = useMagasinFacultatif()?.moi ?? null;
  const [formulaire, setFormulaire] = useState<{ compte: Compte | null } | null>(null);
  const [essai, setEssai] = useState<{ compte: Compte; resultat: EssaiMail | null } | null>(null);
  const [aOublier, setAOublier] = useState("");
  const [erreur, setErreur] = useState("");
  const [copie, setCopie] = useState<"" | "oui" | "non">("");
  useEffect(() => {
    lireComptes().catch((x) => setErreur((x as Error).message));
  }, []);

  const verifier = async (compte: Compte) => {
    setEssai({ compte, resultat: null });
    setErreur("");
    setCopie("");
    try {
      setEssai({ compte, resultat: await mailEssayer(compte.id) });
      await lireComptes();
    } catch (x) {
      setErreur((x as Error).message);
      setEssai(null);
    }
  };
  const oublier = async (c: Compte) => {
    try {
      await mailOublier(c.id);
      await compteChange(c.id);
      setAOublier("");
      if (essai?.compte.id === c.id) setEssai(null);
    } catch (x) {
      setErreur((x as Error).message);
    }
  };
  const copier = () => {
    if (!essai?.resultat) return;
    navigator.clipboard.writeText(rapportEssai(essai.resultat, essai.compte, __VERSION__)).then(() => setCopie("oui"), () => setCopie("non"));
  };

  return (
    <section className="bloc" id="boite-mail">
      <h2 className="bloc__titre"><span className="fr-icon-mail-line" aria-hidden="true" /> Boîte mail</h2>
      <p>
        Vos courriels, lus dans l'outil : votre boîte et les boîtes fonctionnelles que vous relevez. Les mots de passe sont dans le coffre de Windows ; Thunderbird continue de fonctionner à côté.
        {moi && Boolean(comptes?.length) && <> <a href="#/boite-mail">Ouvrir la boîte mail</a></>}
      </p>
      {comptes && comptes.length > 0 && (
        <ul className="mail-reglages">
          {comptes.map((c) => (
            <li key={c.id}>
              <span className="mail-compte__pastille" aria-hidden="true" style={{ background: `var(--background-contrast-${c.couleur || "blue-ecume"})`, color: `var(--text-label-${c.couleur || "blue-ecume"})` }}>{(c.nom || "?")[0].toUpperCase()}</span>
              <div>
                <strong>{c.nom}</strong>
                <span>{c.mot_de_passe ? c.adresse || c.identifiant : "Mot de passe à retaper"}</span>
              </div>
              {aOublier === c.id ? (
                <span className="mail-reglages__gestes" role="alert">
                  Oublier cette boîte sur ce poste ?
                  <button type="button" className="fr-btn fr-btn--sm" onClick={() => void oublier(c)}>Oublier</button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setAOublier("")}>Garder</button>
                </span>
              ) : (
                <span className="mail-reglages__gestes">
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={!c.mot_de_passe || (essai !== null && !essai.resultat)} onClick={() => void verifier(c)}>Vérifier la connexion</button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { setEssai(null); setFormulaire({ compte: c }); }}>Modifier</button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setAOublier(c.id)}>Oublier</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w"><p>{erreur}</p></div>}
      {essai && (
        <div aria-live="polite" className="mail-reglages__essai">
          <h3 className="fr-h6 fr-mb-1w">Connexion de « {essai.compte.nom} »</h3>
          {essai.resultat ? (
            <>
              <ul className="poste-verifs">{etapesEssai(essai.resultat).map((x) => <LigneVerification key={x.titre} titre={x.titre} etat={x.lecture} />)}</ul>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-clipboard-line" onClick={copier}>{copie === "oui" ? "Rapport copié" : "Copier le rapport"}</button>
              <p className="fr-hint-text fr-mt-1w">{copie === "non" ? "La copie n'a pas abouti : recommencez." : "Sans mot de passe, ni identifiant, ni adresse de courriel, ni objet de message."}</p>
            </>
          ) : (
            <p className="texte-discret">Je cherche le chemin vers le serveur : jusqu'à une minute la première fois.</p>
          )}
        </div>
      )}
      {formulaire ? (
        <FormulaireCompte
          key={formulaire.compte?.id ?? "nouveau"}
          compte={formulaire.compte}
          comptes={comptes ?? []}
          suggestion={moi ? { identifiant: identifiantPropose(moi.email, moi.prenom, moi.nom), adresse: moi.email } : undefined}
          onAnnuler={() => setFormulaire(null)}
          onFini={(c, r) => {
            setFormulaire(null);
            setEssai({ compte: c, resultat: r });
          }}
        />
      ) : (
        comptes && <button type="button" className={`fr-btn ${comptes.length ? "fr-btn--secondary" : ""} fr-btn--icon-left fr-icon-add-line`} onClick={() => setFormulaire({ compte: null })}>Ajouter une boîte</button>
      )}
    </section>
  );
}
