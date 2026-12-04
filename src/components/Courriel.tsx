/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIEL-FENETRE — La fenêtre « Envoyer par courriel » : destinataires, objet et texte, puis la messagerie de l'agent.
 */
import { useState } from "react";
import { Agent, nomAgent } from "../lib/agents";
import { Courriel, lienMailto, lireAdresses, LONGUEUR_MAX_MAILTO } from "../lib/courriel";
import { Avatar } from "./Avatar";
import { Fenetre } from "./Fenetre";
import { ZoneCorrigee } from "./Correcteur";

/**
 * Lot 13 : prépare un courriel (destinataires, objet, texte modifiables) puis ouvre la messagerie
 * de l'agent. Rien n'est envoyé par l'outil : on relit et on envoie depuis sa messagerie.
 */
export function FenetreCourriel({
  courriel,
  proposes,
  preselection,
  adresses: adressesConnues = [],
  variante,
  onFermer,
}: {
  courriel: Courriel;
  /** Personnes de l'équipe proposées comme destinataires (sans soi-même). */
  proposes: Agent[];
  preselection: number[];
  /** Lot 14 : adresses extérieures déjà connues (établissement, mairie). */
  adresses?: string[];
  /**
   * Lot 14 : formule à basculer d'un geste partout dans l'objet et le texte (« Madame la Maire »
   * ↔ « Madame le Maire »), sans retoucher chaque occurrence à la main.
   */
  variante?: { de: string; vers: string; libelle: string };
  onFermer: () => void;
}) {
  const [choisis, setChoisis] = useState<number[]>(preselection);
  const [autres, setAutres] = useState(adressesConnues.join(", "));
  const [objet, setObjet] = useState(courriel.objet);
  const [corps, setCorps] = useState(courriel.corps);
  const [bascule, setBascule] = useState(false);
  const basculer2 = (actif: boolean) => {
    if (!variante) return;
    const [de, vers] = actif ? [variante.de, variante.vers] : [variante.vers, variante.de];
    setObjet((o) => o.split(de).join(vers));
    setCorps((c) => c.split(de).join(vers));
    setBascule(actif);
  };
  const [ouvert, setOuvert] = useState(false);
  const [copie, setCopie] = useState("");
  const extra = lireAdresses(autres);
  const adresses = [...proposes.filter((a) => choisis.includes(a.id)).map((a) => a.email), ...extra.valides];
  const lien = lienMailto(adresses, { objet, corps });
  const tropLong = lien.length > LONGUEUR_MAX_MAILTO;
  const basculer = (id: number) => setChoisis(choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id]);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(`${objet}\n\n${corps}`);
      setCopie("Objet et message copiés : collez-les dans un nouveau courriel (Ctrl V).");
    } catch {
      setCopie("La copie n'a pas été autorisée par le navigateur : sélectionnez le message ci-dessus puis Ctrl C.");
    }
  };

  return (
    <Fenetre titre="Envoyer par courriel" onFermer={onFermer} large>
      {proposes.length > 0 && (
        <fieldset className="fr-fieldset fr-mb-1w">
          <legend className="fr-fieldset__legend fr-text--regular">À qui ?</legend>
          <div className="fr-fieldset__element">
            <div className="choix-personnes">
              {proposes.map((a) => (
                <button key={a.id} type="button" className="choix-personnes__personne" aria-pressed={choisis.includes(a.id)} onClick={() => basculer(a.id)}>
                  <Avatar nom={nomAgent(a)} email={a.email} taille="sm" /> {nomAgent(a)}
                </button>
              ))}
            </div>
          </div>
        </fieldset>
      )}
      <div className={`fr-input-group ${extra.invalides.length ? "fr-input-group--error" : ""}`}>
        <label className="fr-label" htmlFor="courriel-autres">
          {proposes.length ? "Autres destinataires" : "Destinataires"} <span className="fr-hint-text">Facultatif : adresses séparées par une virgule. Vous pourrez aussi les ajouter dans votre messagerie.</span>
        </label>
        <input id="courriel-autres" className="fr-input" type="text" inputMode="email" autoComplete="off" value={autres} placeholder="prenom.nom@ac-orleans-tours.fr" onChange={(e) => setAutres(e.target.value)} />
        {extra.invalides.length > 0 && <p className="fr-error-text">Adresse non reconnue : {extra.invalides.join(", ")}. Elle ne sera pas reprise.</p>}
      </div>
      {variante && (
        <div className="fr-toggle fr-toggle--label-left courriel__variante">
          <input type="checkbox" className="fr-toggle__input" id="courriel-variante" checked={bascule} onChange={(e) => basculer2(e.target.checked)} />
          <label className="fr-toggle__label" htmlFor="courriel-variante">{variante.libelle}</label>
        </div>
      )}
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="courriel-objet">Objet</label>
        <ZoneCorrigee multiligne={false} profil="document" id="courriel-objet" className="fr-input" valeur={objet} onValeur={setObjet} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="courriel-corps">Message <span className="fr-hint-text">Modifiable ici ou dans votre messagerie.</span></label>
        <ZoneCorrigee profil="document" id="courriel-corps" className="fr-input courriel__corps" rows={12} valeur={corps} onValeur={setCorps} />
      </div>
      {tropLong && (
        <p className="fr-text--sm courriel__alerte">
          <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> Le message est long : certaines messageries risquent de le couper. Si c'est le cas, copiez-le et collez-le dans votre courriel.
        </p>
      )}
      {ouvert && (
        <p className="fr-text--sm texte-succes" role="status">
          <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Votre messagerie s'ouvre avec le message prêt : relisez-le, puis envoyez-le. Si rien ne s'ouvre, copiez le message.
        </p>
      )}
      {copie && <p className="fr-text--sm" role="status">{copie}</p>}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{ouvert ? "Fermer" : "Annuler"}</button></li>
        {(tropLong || ouvert) && (
          <li><button type="button" className="fr-btn fr-btn--secondary fr-icon-clipboard-line fr-btn--icon-left" onClick={() => void copier()}>Copier le message</button></li>
        )}
        <li>
          <a className="fr-btn fr-icon-mail-line fr-btn--icon-left" href={lien} onClick={() => setOuvert(true)}>
            Ouvrir ma messagerie
          </a>
        </li>
      </ul>
    </Fenetre>
  );
}
