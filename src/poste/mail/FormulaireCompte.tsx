/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-COMPTE — Version 0.103.0 : ajouter ou corriger une boîte. Les serveurs de l'académie sont déjà remplis,
 * et l'identifiant d'une boîte nominative est proposé (« prenom.nom ») : il ne reste que le mot de passe, qui va
 * dans le coffre de Windows. La connexion est essayée aussitôt, une seule fois.
 */
import { FormEvent, useState } from "react";
import { Piste } from "../../components/Matiere";
import { Compte, SERVEURS, NOMS_TEINTES, TEINTES } from "../../lib/mail";
import { EssaiMail, etapesEssai } from "../../lib/mailEssai";
import { mailEnregistrer, mailEssayer } from "../pont";
import { ChampCle, LigneVerification } from "../ReglagesPoste";
import { compteChange } from "./magasin";

export interface Suggestion {
  identifiant: string;
  adresse: string;
}

export function FormulaireCompte({ compte, comptes, suggestion, onFini, onAnnuler }: { compte: Compte | null; comptes: Compte[]; suggestion?: Suggestion; onFini: (c: Compte, essai: EssaiMail) => void; onAnnuler?: () => void }) {
  // La boîte nominative d'abord ; une fois qu'elle existe, la suivante est sans doute fonctionnelle.
  const propre = Boolean(suggestion?.identifiant) && !comptes.some((c) => c.identifiant === suggestion!.identifiant);
  const [genre, setGenre] = useState<"nominative" | "fonctionnelle">(propre || !comptes.length ? "nominative" : "fonctionnelle");
  const depart = (g: typeof genre): Compte => ({
    id: "",
    nom: g === "nominative" ? "Ma boîte" : "",
    adresse: g === "nominative" ? (suggestion?.adresse ?? "") : "",
    couleur: TEINTES.find((t) => !comptes.some((c) => c.couleur === t)) ?? TEINTES[0],
    identifiant: g === "nominative" ? (suggestion?.identifiant ?? "") : "",
    mot_de_passe: false,
    ...SERVEURS,
  });
  const [c, setC] = useState<Compte>(() => compte ?? depart(genre));
  const [ports, setPorts] = useState({ port: String(c.port), envoi_port: String(c.envoi_port) });
  const [motDePasse, setMotDePasse] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [essai, setEssai] = useState<EssaiMail | null>(null);
  const champ = (cle: "nom" | "adresse" | "identifiant" | "hote" | "envoi_hote") => ({ value: c[cle], onChange: (e: { target: { value: string } }) => setC({ ...c, [cle]: e.target.value }) });
  // Le mot de passe du coffre ne vaut que pour le serveur et l'identifiant avec lesquels il a été donné.
  const garde = Boolean(c.mot_de_passe && compte && c.hote.trim().toLowerCase() === compte.hote && ports.port === String(compte.port) && c.identifiant.trim() === compte.identifiant);
  const portBon = (p: string) => /^\d+$/.test(p.trim()) && Number(p) > 0 && Number(p) < 65536;
  const adresseBonne = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.adresse.trim());
  const pret = Boolean(c.nom.trim() && c.identifiant.trim() && c.hote.trim() && (motDePasse || garde)) && adresseBonne && portBon(ports.port) && portBon(ports.envoi_port);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!pret || occupe) return;
    setOccupe(true);
    setErreur("");
    setEssai(null);
    try {
      const n = await mailEnregistrer({ ...c, port: Number(ports.port), envoi_port: Number(ports.envoi_port) }, motDePasse);
      setC(n);
      setMotDePasse("");
      const r = await mailEssayer(n.id);
      await compteChange(n.id);
      if (r.lecture) onFini(n, r);
      else {
        setEssai(r);
        if (r.refuse) setC({ ...n, mot_de_passe: false });
      }
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="mail-formulaire" onSubmit={(e) => void envoyer(e)}>
      {!compte && !c.id && (
        <Piste role="group" aria-label="Quelle boîte ?" className="mail-formulaire__genre">
          {(["nominative", "fonctionnelle"] as const).map((g) => (
            <button key={g} type="button" aria-pressed={genre === g} onClick={() => { setGenre(g); setC(depart(g)); }}>{g === "nominative" ? "Ma boîte" : "Boîte fonctionnelle"}</button>
          ))}
        </Piste>
      )}
      {(genre === "fonctionnelle" || compte) && (
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="mail-nom">Nom de la boîte<span className="fr-hint-text">Pour la reconnaître dans la colonne de gauche.</span></label>
          <input id="mail-nom" className="fr-input" maxLength={40} {...champ("nom")} />
        </div>
      )}
      <div className="mail-formulaire__deux">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="mail-adresse">Adresse</label>
          <input id="mail-adresse" className="fr-input" type="email" spellCheck={false} autoComplete="off" {...champ("adresse")} />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="mail-identifiant">Identifiant</label>
          <input id="mail-identifiant" className="fr-input" spellCheck={false} autoComplete="off" {...champ("identifiant")} />
        </div>
      </div>
      <ChampCle id="mail-mot-de-passe" libelle="Mot de passe" brut autoFocus={Boolean(c.identifiant && c.adresse)} aide={garde ? "Déjà dans le coffre de Windows : laissez vide pour le garder." : "Celui de Thunderbird. Rangé dans le coffre de Windows, il ne part que vers ce serveur."} valeur={motDePasse} onChange={setMotDePasse} />
      <fieldset className="mail-formulaire__teintes">
        <legend className="fr-label">Couleur</legend>
        {TEINTES.map((t) => (
          <button key={t} type="button" aria-pressed={c.couleur === t} aria-label={NOMS_TEINTES[t]} title={NOMS_TEINTES[t]} style={{ background: `var(--background-contrast-${t})`, color: `var(--text-label-${t})` }} onClick={() => setC({ ...c, couleur: t })}>
            {c.couleur === t && <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" />}
          </button>
        ))}
      </fieldset>
      <details className="mail-formulaire__serveurs">
        <summary>Serveurs ({c.hote || "à remplir"})</summary>
        <div className="poste-mail__ligne">
          <div className="fr-input-group"><label className="fr-label" htmlFor="mail-hote">Réception (IMAPS)</label><input id="mail-hote" className="fr-input" spellCheck={false} autoComplete="off" {...champ("hote")} /></div>
          <div className="fr-input-group"><label className="fr-label" htmlFor="mail-port">Port</label><input id="mail-port" className="fr-input" inputMode="numeric" value={ports.port} onChange={(e) => setPorts({ ...ports, port: e.target.value })} /></div>
        </div>
        <div className="poste-mail__ligne">
          <div className="fr-input-group"><label className="fr-label" htmlFor="mail-envoi-hote">Envoi (SMTPS)</label><input id="mail-envoi-hote" className="fr-input" spellCheck={false} autoComplete="off" {...champ("envoi_hote")} /></div>
          <div className="fr-input-group"><label className="fr-label" htmlFor="mail-envoi-port">Port</label><input id="mail-envoi-port" className="fr-input" inputMode="numeric" value={ports.envoi_port} onChange={(e) => setPorts({ ...ports, envoi_port: e.target.value })} /></div>
        </div>
      </details>
      <div aria-live="polite">
        {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w"><p>{erreur}</p></div>}
        {occupe && <p className="texte-discret">Je cherche le chemin vers le serveur : jusqu'à une minute la première fois.</p>}
        {essai && <ul className="poste-verifs">{etapesEssai(essai).map((x) => <LigneVerification key={x.titre} titre={x.titre} etat={x.lecture} />)}</ul>}
      </div>
      <div className="mail-formulaire__actions">
        {onAnnuler && !occupe && <button type="button" className="fr-btn fr-btn--tertiary-no-outline" onClick={onAnnuler}>Annuler</button>}
        <button type="submit" className="fr-btn" disabled={!pret || occupe}>{occupe ? "Connexion…" : "Se connecter"}</button>
      </div>
    </form>
  );
}
