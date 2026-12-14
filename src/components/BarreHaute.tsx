/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BARRE-HAUTE — La barre du haut : le nom de l'outil, puis la pause, la cloche, les paramètres et le profil.
 *
 * Chaque bouton rond ouvre un petit panneau ; un clic ailleurs ou la touche Échap le referme. Le menu
 * des paramètres est aussi le plan du site : toute nouvelle page doit y trouver sa place.
 */
import { BoutonNouvelleFenetre, BoutonPleinEcran, CommandesFenetre, estPrincipale } from "../poste/CommandesFenetre";
import { BoutonMiseAJour } from "../poste/MiseAJour";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { lancerVisite } from "./Visite";
import { ouvrirRetour } from "./Retour";

type Panneau = "notifications" | "parametres" | "profil" | null;

interface Entree {
  libelle: string;
  icone: string;
  /** Le nom complet, en infobulle, quand le libellé est raccourci. */
  long?: string;
  adresse?: string;
  action?: () => void;
}

/**
 * §BARRE-PARAMETRES-GROUPES — Version 0.29.6 : le menu des paramètres, rangé en familles.
 *
 * Vingt-deux liens les uns sous les autres dépassaient l'écran d'un téléphone. Ils sont désormais
 * groupés par usage et présentés en vignettes, quatre par ligne (comme le lanceur d'applications
 * d'un téléphone) : le menu tient sur un écran. Les libellés sont courts pour tenir dans une
 * vignette ; le nom complet s'affiche au survol. Ce menu reste le plan du site : toute nouvelle
 * page y trouve sa place, dans la famille qui lui ressemble (quatre entrées par famille, si possible,
 * pour garder des lignes pleines).
 */
function groupesParametres(administrateur?: boolean): { id: string; titre: string; entrees: Entree[] }[] {
  const groupes: { id: string; titre: string; entrees: Entree[] }[] = [
    {
      id: "division",
      titre: "La division",
      entrees: [
        { libelle: "Calendrier", long: "Calendrier de la division", icone: "fr-icon-calendar-2-line", adresse: "#/calendrier" },
        { libelle: "Congés", icone: "fr-icon-sun-line", adresse: "#/conges" },
        { libelle: "Annuaire", icone: "fr-icon-booklet-line", adresse: "#/annuaire" },
        { libelle: "Carte", icone: "fr-icon-road-map-line", adresse: "#/carte" },
      ],
    },
    {
      id: "ecrire",
      titre: "Écrire",
      entrees: [
        { libelle: "Courriers", icone: "fr-icon-mail-line", adresse: "#/courriers" },
        { libelle: "Registre", long: "Registre du courrier départ", icone: "fr-icon-draft-line", adresse: "#/registre" },
        { libelle: "Documents", icone: "fr-icon-article-line", adresse: "#/documents" },
        { libelle: "Procédures", icone: "fr-icon-survey-line", adresse: "#/procedures" },
      ],
    },
    {
      id: "ranger",
      titre: "Ranger et outiller",
      entrees: [
        { libelle: "Mes listes", icone: "fr-icon-star-line", adresse: "#/listes" },
        { libelle: "Boîte à outils", icone: "fr-icon-tools-line", adresse: "#/outils" },
        { libelle: "Modèles", long: "Modèles de dossiers", icone: "fr-icon-stack-line", adresse: "#/modeles" },
        { libelle: "Étiquettes", icone: "fr-icon-flag-line", adresse: "#/etiquettes" },
      ],
    },
    {
      id: "reglages",
      titre: "Réglages",
      entrees: [
        { libelle: "Mes réglages", icone: "fr-icon-equalizer-line", adresse: "#/reglages" },
        { libelle: "Correcteur", long: "Le correcteur : règles et dictionnaire", icone: "fr-icon-quill-pen-line", adresse: "#/correcteur" },
        { libelle: "Organigramme", icone: "fr-icon-community-line", adresse: "#/organigramme" },
        // §POSTE-PARAMETRES — Dans le logiciel pour Windows, « Installer » n'a pas de sens : à sa place, les réglages
        // du poste (clés, plein écran fenêtré, mise à jour).
        __POSTE__
          ? { libelle: "Poste", long: "Réglages du poste : clés, plein écran fenêtré, mise à jour", icone: "fr-icon-computer-line", adresse: "#/reglages-poste" }
          : { libelle: "Installer", long: "Installer comme application", icone: "fr-icon-download-line", adresse: "#/installer" },
      ],
    },
  ];
  if (administrateur)
    groupes.push({
      id: "administration",
      titre: "Administration",
      entrees: [
        { libelle: "Équipe", long: "Gérer l'équipe", icone: "fr-icon-team-line", adresse: "#/equipe" },
        { libelle: "Technicien", long: "Espace technicien", icone: "fr-icon-terminal-box-line", adresse: "#/technicien" },
      ],
    });
  groupes.push({
    id: "aide",
    titre: "Aide",
    entrees: [
      { libelle: "Aide", long: "Aide et documentation", icone: "fr-icon-book-2-line", adresse: "#/aide" },
      { libelle: "Visite guidée", icone: "fr-icon-compass-3-line", action: lancerVisite },
      { libelle: "Un avis ?", long: "Un avis, un souci ? Écrivez-moi", icone: "fr-icon-feedback-line", action: ouvrirRetour },
      { libelle: "Diagnostic", long: "Diagnostic technique", icone: "fr-icon-pulse-line", adresse: "#/diagnostic" },
    ],
  });
  return groupes;
}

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
    // §POSTE-BARRE — Dans le logiciel pour Windows, l'en-tête sert aussi à déplacer la fenêtre (double-clic :
    // agrandir), et porte les commandes de la fenêtre en plein écran fenêtré.
    <header className={`barre${ouvert ? " barre--ouverte" : ""}`} {...(__POSTE__ ? { "data-tauri-drag-region": "" } : {})}>
      <a className="barre__marque" href="#/" title="Retour à l'accueil">
        <span className="barre__logo fr-icon-dashboard-3-line" aria-hidden="true" />
        <span>
          <span className="barre__titre">Pilotage DPM</span>
          <span className="barre__sous-titre">DSDEN d'Eure-et-Loir · Division de la prospective et des moyens</span>
        </span>
      </a>

      <div className="barre__actions" ref={zone}>
        {avant}
        {/* Lot F (§POSTE-FENETRES) : les mises à jour se suivent dans la fenêtre principale seulement. */}
        {__POSTE__ && estPrincipale() && <BoutonMiseAJour />}
        {__POSTE__ && <BoutonNouvelleFenetre />}
        {__POSTE__ && <BoutonPleinEcran />}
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
          <div className="panneau panneau--parametres" role="dialog" aria-label="Paramètres">
            <div className="lanceur__entete">
              <p className="panneau__titre">Paramètres</p>
              <p className="panneau__etat" title={enDirect ? "Les changements des collègues s'affichent aussitôt" : "L'affichage se met à jour toutes les 30 secondes : voir le Diagnostic"}>
                <span className={`pastille ${enDirect ? "pastille--ok" : "pastille--attente"}`} aria-hidden="true" />
                {enDirect ? "Mise à jour en direct" : "Mise à jour : 30 s"}
              </p>
            </div>
            {groupesParametres(administrateur).map((g) => (
              <section key={g.titre} className="lanceur" aria-labelledby={`lanceur-${g.id}`}>
                <p className="lanceur__titre" id={`lanceur-${g.id}`}>{g.titre}</p>
                <ul className="lanceur__grille">
                  {g.entrees.map((e) => (
                    <li key={e.libelle}>
                      {e.adresse ? (
                        <a className="lanceur__entree" href={e.adresse} title={e.long} onClick={() => setOuvert(null)}>
                          <span className={`lanceur__icone ${e.icone}`} aria-hidden="true" />
                          {e.libelle}
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="lanceur__entree"
                          title={e.long}
                          onClick={() => {
                            setOuvert(null);
                            e.action?.();
                          }}
                        >
                          <span className={`lanceur__icone ${e.icone}`} aria-hidden="true" />
                          {e.libelle}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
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
      {__POSTE__ && <CommandesFenetre />}
    </header>
  );
}
