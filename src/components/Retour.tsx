/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-RETOURS — La fenêtre « Un avis, un souci ? » : idée, souci, question ou merci, adressés à l'administrateur.
 *
 * Le contexte technique n'est joint que si la personne le laisse coché, et il lui est montré avant
 * l'envoi : on ne transmet rien à son insu.
 */
import { FormEvent, useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { estAdministrateur, normaliserEmail } from "../lib/agents";
import { texte } from "../lib/colonnes";
import { horodatage } from "../lib/dates";
import { THEMES_FONCTION } from "../lib/feuilleDeRoute";
import { TYPES_RETOUR } from "../lib/referentiels";
import { erreursRecentes, pageGenerique } from "../technique/journal";
import { Fenetre } from "./Fenetre";
import { ZoneCorrigee } from "./Correcteur";
import { PAGES } from "./RecherchePartout";

const EVENEMENT = "dpm:retour";

export interface RetourPrerempli {
  type?: (typeof TYPES_RETOUR)[number];
  texte?: string;
  details?: string;
  /** 0.31.0 : ouverte depuis la feuille de route (« Suggérer une fonctionnalité »). */
  suggestion?: boolean;
}

/** §TECHNICIEN-RETOURS-PAGES — 0.31.0 : les pages qu'une idée peut concerner. */
export const TOUTES_PAGES = "L'outil en général";
export const NOUVELLE_PAGE = "Une nouvelle page";
const AUTRE = "Autre";

/** La page où l'on se trouve, si elle est dans la liste (sinon rien). */
function pageCourante(): string {
  const h = window.location.hash || "#/";
  const trouvee = [...PAGES].sort((a, b) => b[0].length - a[0].length).find(([adresse]) => adresse === "#/" ? h === "#/" || h === "#" : h.startsWith(adresse));
  return trouvee?.[1] ?? "";
}

/** Ouvre la fenêtre « Un avis, un souci ? » (éventuellement préremplie, depuis une erreur). */
export function ouvrirRetour(p: RetourPrerempli = {}) {
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: p }));
}

const AIDES: Record<string, string> = {
  Idée: "Une amélioration, une fonction qui vous manque…",
  Souci: "Quelque chose ne marche pas comme prévu.",
  Question: "Vous ne trouvez pas comment faire quelque chose.",
  Merci: "Un mot pour dire ce qui vous plaît.",
};

/** Contexte technique joint au retour (montré à la personne avant l'envoi). */
export function contexteTechnique(details = ""): string {
  const erreurs = erreursRecentes();
  return [
    `Page : ${pageGenerique(window.location.hash)}`,
    `Version : ${__VERSION__} (${__COMMIT__})`,
    `Écran : ${window.innerWidth} × ${window.innerHeight}`,
    `Navigateur : ${navigator.userAgent}`,
    erreurs.length ? `Dernières erreurs :\n${erreurs.map((e) => `- ${e.quand} ${e.page} : ${e.message}`).join("\n")}` : "",
    details ? `Détails :\n${details}` : "",
  ].filter(Boolean).join("\n");
}

interface RetourEnvoye {
  id: number;
  type: string;
  texte: string;
  statut: string;
  reponse: string;
  quand: number;
}

/** Fenêtre d'envoi d'un retour, et les retours déjà envoyés avec leurs réponses. */
export function HoteRetour() {
  const m = useMagasin();
  const [ouvert, setOuvert] = useState<RetourPrerempli | null>(null);
  const [type, setType] = useState<string>("Idée");
  const [message, setMessage] = useState("");
  const [joindre, setJoindre] = useState(true);
  const [page, setPage] = useState("");
  const [theme, setTheme] = useState("");
  const [precision, setPrecision] = useState("");
  const [etat, setEtat] = useState<"saisie" | "envoi" | "merci" | "erreur">("saisie");
  const [miens, setMiens] = useState<RetourEnvoye[]>([]);

  useEffect(() => {
    const ecouter = (e: Event) => {
      const p = ((e as CustomEvent).detail ?? {}) as RetourPrerempli;
      setOuvert(p);
      setType(p.type ?? "Idée");
      setMessage(p.texte ?? "");
      setJoindre(!p.suggestion);
      setPage(p.suggestion ? "" : pageCourante());
      setTheme("");
      setPrecision("");
      setEtat("saisie");
    };
    window.addEventListener(EVENEMENT, ecouter);
    return () => window.removeEventListener(EVENEMENT, ecouter);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const moi = normaliserEmail(m.session.email);
    transport
      .lireTable("Retours")
      .then((l) =>
        setMiens(
          l
            .filter((x) => normaliserEmail(texte(x.Auteur)) === moi)
            .map((x) => ({ id: x.id, type: texte(x.Type), texte: texte(x.Texte), statut: texte(x.Statut) || "Nouveau", reponse: texte(x.Reponse), quand: Number(x.CreeLe) || 0 }))
            .sort((a, b) => b.quand - a.quand)
            .slice(0, 5),
        ),
      )
      .catch(() => setMiens([]));
  }, [ouvert, m.session.email]);

  if (!ouvert) return null;
  const contexte = contexteTechnique(ouvert.details);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setEtat("envoi");
    try {
      const quand = Math.floor(Date.now() / 1000);
      // 0.31.0 : la page et le thème ne valent que pour une idée.
      const idee = type === "Idée";
      const themeEcrit = theme === AUTRE ? (precision.trim() ? `Autre : ${precision.trim()}` : "Autre") : theme;
      await m.ecrire([["AddRecord", "Retours", null, { Type: type, Texte: message.trim(), Page: pageGenerique(window.location.hash), Contexte: joindre ? contexte : "", CreeLe: quand, Statut: "Nouveau", PageConcernee: idee ? page : "", Theme: idee ? themeEcrit : "" }]]);
      // Les administrateurs de l'outil sont prévenus.
      const admins = m.agents.filter((a) => a.actif && estAdministrateur(a)).map((a) => a.id);
      await m.notifier([{ destinataires: admins, type: "retour", titre: `Nouveau retour : ${type}`, texte: `${m.moi ? `${m.moi.prenom} ${m.moi.nom}` : "Un agent"} : « ${message.trim().slice(0, 140)} »`, dossier: 0, lien: "#/technicien/retours" }]);
      setEtat("merci");
    } catch {
      setEtat("erreur");
    }
  }

  return (
    <Fenetre titre={ouvert.suggestion ? "Suggérer une fonctionnalité" : "Un avis, un souci ?"} onFermer={() => setOuvert(null)}>
      {etat === "merci" ? (
        <div className="retour-merci">
          <p className="retour-merci__emoji" aria-hidden="true">💌</p>
          <p><strong>Merci, c'est bien reçu !</strong> L'administrateur de l'outil le lira et vous répondra ici et dans vos notifications.</p>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn" onClick={() => setOuvert(null)}>Fermer</button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void envoyer(e)}>
          <p className="fr-text--sm texte-discret">Tout retour aide à améliorer l'outil, même une phrase. Il va directement à l'administrateur de l'outil.</p>
          <div className="choix-retour" role="radiogroup" aria-label="Type de retour">
            {TYPES_RETOUR.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={type === t} className="carte-choix carte-choix--compacte" onClick={() => setType(t)}>
                <span className="carte-choix__titre">{t}</span>
                <span className="carte-choix__texte">{AIDES[t]}</span>
              </button>
            ))}
          </div>
          {type === "Idée" && (
            <div className="retour-idee fr-mt-2w">
              <div className="fr-select-group">
                <label className="fr-label" htmlFor="retour-page">Page concernée <span className="fr-hint-text">Facultatif</span></label>
                <select className="fr-select" id="retour-page" value={page} onChange={(e) => setPage(e.target.value)}>
                  <option value="">Je ne sais pas</option>
                  <option value={TOUTES_PAGES}>{TOUTES_PAGES}</option>
                  <option value={NOUVELLE_PAGE}>{NOUVELLE_PAGE}</option>
                  <optgroup label="Les pages de l'outil">
                    {PAGES.map(([adresse, libelle]) => <option key={adresse} value={libelle}>{libelle}</option>)}
                  </optgroup>
                </select>
              </div>
              <div className="fr-select-group">
                <label className="fr-label" htmlFor="retour-theme">Thème <span className="fr-hint-text">Facultatif</span></label>
                <select className="fr-select" id="retour-theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
                  <option value="">Je ne sais pas</option>
                  {THEMES_FONCTION.map((t) => <option key={t} value={t}>{t}</option>)}
                  <option value={AUTRE}>Autre…</option>
                </select>
              </div>
              {theme === AUTRE && (
                <div className="fr-input-group retour-idee__autre">
                  <label className="fr-label" htmlFor="retour-precision">Autre thème</label>
                  <input className="fr-input" id="retour-precision" value={precision} onChange={(e) => setPrecision(e.target.value)} placeholder="Par exemple : la carte scolaire" />
                </div>
              )}
            </div>
          )}
          <div className="fr-input-group fr-mt-2w">
            <label className="fr-label" htmlFor="retour-texte">{type === "Idée" ? "Votre idée" : "Votre message"}</label>
            <ZoneCorrigee profil="message" id="retour-texte" className="fr-input" rows={4} valeur={message} onValeur={setMessage} />
          </div>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="retour-joindre" checked={joindre} onChange={(e) => setJoindre(e.target.checked)} />
            <label className="fr-label" htmlFor="retour-joindre">Joindre les informations techniques (page, version, navigateur, dernières erreurs)</label>
          </div>
          {joindre && (
            <details className="infos-techniques">
              <summary>Voir ce qui sera joint</summary>
              <pre>{contexte}</pre>
            </details>
          )}
          {etat === "erreur" && <p className="fr-error-text">L'envoi n'a pas abouti. Réessayez dans un instant.</p>}
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setOuvert(null)}>Annuler</button>
            <button type="submit" className="fr-btn fr-btn--icon-left fr-icon-send-plane-line" disabled={!message.trim() || etat === "envoi"}>Envoyer</button>
          </div>
        </form>
      )}
      {miens.length > 0 && etat !== "merci" && (
        <details className="retours-precedents">
          <summary>Vos retours précédents ({miens.length})</summary>
          <ul>
            {miens.map((r) => (
              <li key={r.id}>
                <span className={`badge ${r.statut === "Traité" ? "badge--termine" : "badge--neutre"}`}>{r.statut}</span> <strong>{r.type}</strong> · {r.quand ? horodatage(r.quand) : ""}
                <p className="fr-text--sm fr-mb-0">{r.texte}</p>
                {r.reponse && <p className="fr-text--sm retours-precedents__reponse">Réponse : {r.reponse}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Fenetre>
  );
}
