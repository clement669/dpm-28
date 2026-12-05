/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BARRE-HAUTE — La barre du haut : le nom de l'outil, puis la pause, la cloche, les paramètres et le profil.
 *
 * Chaque bouton rond ouvre un petit panneau ; un clic ailleurs ou la touche Échap le referme. Le menu
 * des paramètres est aussi le plan du site : toute nouvelle page doit y trouver sa place.
 */
import { ReactNode, useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { lancerVisite } from "./Visite";
import { ouvrirRetour } from "./Retour";

type Panneau = "notifications" | "parametres" | "profil" | null;

interface Props {
  nom: string;
  email: string;
  role?: string;
  bureaux?: string[];
  enDirect?: boolean;
  administrateur?: boolean;
  onDeconnexion?: () => void;
  /** Nombre de notifications non lues (pastille sur la cloche). */
  nonLues?: number;
  /** Contenu du panneau de notifications (reçoit de quoi le fermer). */
  notifications?: (fermer: () => void) => ReactNode;
  /** Bouton placé avant la cloche (« Une pause ? »). */
  avant?: ReactNode;
  /** 0.25.0 : ce qui s'ajoute au panneau du profil (le niveau d'expérience). */
  profil?: ReactNode;
}

/**
 * Barre du haut : nom de l'outil (retour à l'accueil) ; à droite, centre de notifications,
 * paramètres et profil. Chaque bouton ouvre un petit panneau ; un clic ailleurs ou Échap le ferme.
 */
export function BarreHaute({ nom, email, role, bureaux = [], enDirect, administrateur, onDeconnexion, nonLues = 0, notifications, avant, profil }: Props) {
  const [ouvert, setOuvert] = useState<Panneau>(null);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(null);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(null);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, [ouvert]);

  const basculer = (p: Panneau) => setOuvert((actuel) => (actuel === p ? null : p));

  return (
    <header className="barre">
      <a className="barre__marque" href="#/" title="Retour à l'accueil">
        <span className="barre__logo fr-icon-dashboard-3-line" aria-hidden="true" />
        <span>
          <span className="barre__titre">Pilotage DPM</span>
          <span className="barre__sous-titre">DSDEN d'Eure-et-Loir · Division de la prospective et des moyens</span>
        </span>
      </a>

      <div className="barre__actions" ref={zone}>
        {avant}
        <button
          className={`rond ${nonLues ? "fr-icon-notification-3-fill rond--alerte" : "fr-icon-notification-3-line"}`}
          data-visite="cloche"
          title={nonLues ? `${nonLues} notification${nonLues > 1 ? "s" : ""} non lue${nonLues > 1 ? "s" : ""}` : "Notifications"}
          aria-label={nonLues ? `Notifications : ${nonLues} non lue${nonLues > 1 ? "s" : ""}` : "Notifications"}
          aria-expanded={ouvert === "notifications"}
          onClick={() => basculer("notifications")}
        >
          {nonLues > 0 && (
            <span key={nonLues} className="rond__pastille" aria-hidden="true">
              {nonLues > 99 ? "99+" : nonLues}
            </span>
          )}
        </button>
        <button
          data-visite="parametres"
          className="rond fr-icon-settings-5-line"
          title="Paramètres"
          aria-label="Paramètres"
          aria-expanded={ouvert === "parametres"}
          onClick={() => basculer("parametres")}
        />
        <button
          data-visite="profil"
          className="rond rond--avatar"
          title="Mon profil"
          aria-label="Mon profil"
          aria-expanded={ouvert === "profil"}
          onClick={() => basculer("profil")}
        >
          <Avatar nom={nom} email={email} statut />
        </button>

        {ouvert === "notifications" && (
          <div className="panneau panneau--notifications" role="dialog" aria-label="Notifications">
            {notifications ? (
              notifications(() => setOuvert(null))
            ) : (
              <>
                <p className="panneau__titre">Notifications</p>
                <p className="panneau__vide">Aucune notification.</p>
              </>
            )}
          </div>
        )}
        {ouvert === "parametres" && (
          <div className="panneau" role="dialog" aria-label="Paramètres">
            <p className="panneau__titre">Paramètres</p>
            <ul className="panneau__liens">
              <li>
                <a className="fr-link fr-icon-equalizer-line fr-link--icon-left" href="#/reglages" onClick={() => setOuvert(null)}>
                  Mes réglages
                </a>
              </li>
              {administrateur && (
                <li>
                  <a className="fr-link fr-icon-team-line fr-link--icon-left" href="#/equipe" onClick={() => setOuvert(null)}>
                    Gérer l'équipe
                  </a>
                </li>
              )}
              <li>
                <a className="fr-link fr-icon-community-line fr-link--icon-left" href="#/organigramme" onClick={() => setOuvert(null)}>
                  Organigramme
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-quill-pen-line fr-link--icon-left" href="#/correcteur" onClick={() => setOuvert(null)}>
                  Le correcteur
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-calendar-2-line fr-link--icon-left" href="#/calendrier" onClick={() => setOuvert(null)}>
                  Calendrier de la division
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-sun-line fr-link--icon-left" href="#/conges" onClick={() => setOuvert(null)}>
                  Congés
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-booklet-line fr-link--icon-left" href="#/annuaire" onClick={() => setOuvert(null)}>
                  Annuaire
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-road-map-line fr-link--icon-left" href="#/carte" onClick={() => setOuvert(null)}>
                  Carte
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-mail-line fr-link--icon-left" href="#/courriers" onClick={() => setOuvert(null)}>
                  Courriers
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-draft-line fr-link--icon-left" href="#/registre" onClick={() => setOuvert(null)}>
                  Registre du courrier départ
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-article-line fr-link--icon-left" href="#/documents" onClick={() => setOuvert(null)}>
                  Documents
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-survey-line fr-link--icon-left" href="#/procedures" onClick={() => setOuvert(null)}>
                  Procédures
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-star-line fr-link--icon-left" href="#/listes" onClick={() => setOuvert(null)}>
                  Mes listes
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-tools-line fr-link--icon-left" href="#/outils" onClick={() => setOuvert(null)}>
                  Boîte à outils
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-stack-line fr-link--icon-left" href="#/modeles" onClick={() => setOuvert(null)}>
                  Modèles de dossiers
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-flag-line fr-link--icon-left" href="#/etiquettes" onClick={() => setOuvert(null)}>
                  Étiquettes
                </a>
              </li>
              <li>
                <a className="fr-link fr-icon-download-line fr-link--icon-left" href="#/installer" onClick={() => setOuvert(null)}>
                  Installer l'application
                </a>
              </li>
              {administrateur && (
                <li>
                  <a className="fr-link fr-icon-terminal-box-line fr-link--icon-left" href="#/technicien" onClick={() => setOuvert(null)}>
                    Espace technicien
                  </a>
                </li>
              )}
              <li>
                <button
                  type="button"
                  className="fr-link fr-icon-feedback-line fr-link--icon-left"
                  onClick={() => {
                    setOuvert(null);
                    ouvrirRetour();
                  }}
                >
                  Un avis, un souci ?
                </button>
              </li>
              <li>
                <a className="fr-link fr-icon-book-2-line fr-link--icon-left" href="#/aide" onClick={() => setOuvert(null)}>
                  Aide et documentation
                </a>
              </li>
              <li>
                <button
                  type="button"
                  className="fr-link fr-icon-compass-3-line fr-link--icon-left"
                  onClick={() => {
                    setOuvert(null);
                    lancerVisite();
                  }}
                >
                  Visite guidée
                </button>
              </li>
              <li>
                <a className="fr-link fr-icon-settings-5-line fr-link--icon-left" href="#/diagnostic" onClick={() => setOuvert(null)}>
                  Diagnostic technique
                </a>
              </li>
            </ul>
            <p className="panneau__etat">
              <span className={`pastille ${enDirect ? "pastille--ok" : "pastille--attente"}`} aria-hidden="true" />
              {enDirect ? "Mise à jour en direct" : "Mise à jour toutes les 30 s"}
            </p>
          </div>
        )}
        {ouvert === "profil" && (
          <div className="panneau" role="dialog" aria-label="Mon profil">
            <div className="profil">
              <Avatar nom={nom} email={email} taille="lg" />
              <div>
                <p className="profil__nom">{nom || email}</p>
                <p className="profil__detail">{email}</p>
                {role && (
                  <p className="profil__detail">
                    {role}
                    {bureaux.length ? ` · ${bureaux.join(", ")}` : ""}
                  </p>
                )}
              </div>
            </div>
            {profil}
            <div className="panneau__boutons">
              <a className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-user-line" href="#/profil" onClick={() => setOuvert(null)}>
                Mon profil
              </a>
              {onDeconnexion && (
                <button className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-logout-box-r-line" onClick={onDeconnexion}>
                  Se déconnecter
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
