/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BARRE-HAUTE — La barre du haut : le menu et le nom de l'outil, puis la pause, la cloche, les paramètres
 * et le profil.
 *
 * Chaque bouton ouvre un petit panneau ; un clic ailleurs ou la touche Échap le referme. Depuis le lot I
 * (0.61.0), le **menu** (à gauche) est le plan du site : toute nouvelle page doit y trouver sa place.
 * L'écrou ne garde que les **paramètres** : thème, couleur, réglages, diagnostic, administration.
 *
 * 0.86.0 : chaque panneau garde le clavier (§PIEGE-FOCUS) et repart en douceur (classe « panneau--sortie ») ;
 * celui des notifications se range aussi en le poussant vers la droite (§GLISSER-FERMER). Le menu se
 * parcourt aux flèches et à la première lettre, sous une pastille qui glisse (§MENU-CLAVIER).
 */
import { BoutonNouvelleFenetre, BoutonPleinEcran, CommandesFenetre, estPrincipale } from "../poste/CommandesFenetre";
import { BoutonMiseAJour } from "../poste/MiseAJour";
import { EnveloppeMail } from "../poste/mail/VeilleMail";
import { CleAlbertRapide } from "../poste/CleAlbertRapide";
import { KeyboardEvent as ToucheReact, ReactNode, useEffect, useRef, useState } from "react";
import { usePiegeFocus } from "../hooks/usePiegeFocus";
import { usePastilleGlissante } from "../hooks/usePastilleGlissante";
import { useGlisserPourFermer } from "../hooks/useGlisserPourFermer";
import { animationsReduites } from "../hooks/useSortie";
import { parSaisie, Sens, voisin } from "../lib/navigationMenu";
import { useMagasin } from "../donnees/magasin";
import { NOMS_TEINTES, Theme } from "../lib/personnalisation";
import { Avatar } from "./Avatar";
import { IconeMarque, useMarque } from "./Marque";
import { ouvrirConsole } from "./Console";
import { EntreeMenuLogiciel } from "./OuvrirDansLogiciel";
import { ProposerLogiciel } from "./ProposerLogiciel";
import { Nuancier } from "./Nuancier";
import { lancerVisite } from "./Visite";
import { ouvrirRetour } from "./Retour";

type Panneau = "menu" | "notifications" | "parametres" | "profil" | null;

interface Entree {
  libelle: string;
  icone: string;
  /** Le nom complet, en infobulle, quand le libellé est raccourci. */
  long?: string;
  adresse?: string;
  action?: () => void;
}

/**
 * §BARRE-PARAMETRES-GROUPES — Version 0.29.6 : le plan du site, rangé en familles.
 *
 * Vingt-deux liens les uns sous les autres dépassaient l'écran d'un téléphone. Ils sont groupés par
 * usage et présentés en vignettes, quatre par ligne (comme le lanceur d'applications d'un téléphone).
 * Les libellés sont courts pour tenir dans une vignette ; le nom complet s'affiche au survol.
 *
 * Lot I (0.61.0) : ces familles vivent désormais dans le **menu** (§BARRE-MENU), et non plus sous
 * l'écrou. Toute nouvelle page y trouve sa place, dans la famille qui lui ressemble. Les réglages,
 * eux, sont rangés à part dans les paramètres (§BARRE-PARAMETRES).
 */
function groupesMenu(): { id: string; titre: string; entrees: Entree[] }[] {
  return [
    {
      id: "dossiers",
      titre: "Les dossiers",
      entrees: [
        { libelle: "Accueil", icone: "fr-icon-home-4-line", adresse: "#/" },
        { libelle: "Mes dossiers", icone: "fr-icon-folder-2-line", adresse: "#/mes-dossiers" },
        { libelle: "Division", long: "État de la division", icone: "fr-icon-dashboard-3-line", adresse: "#/division" },
        { libelle: "Indicateurs", icone: "fr-icon-line-chart-line", adresse: "#/indicateurs" },
      ],
    },
    {
      id: "division",
      titre: "La division",
      entrees: [
        { libelle: "Calendrier", long: "Calendrier de la division", icone: "fr-icon-calendar-2-line", adresse: "#/calendrier" },
        { libelle: "Congés", icone: "fr-icon-sun-line", adresse: "#/conges" },
        { libelle: "Annuaire", icone: "fr-icon-booklet-line", adresse: "#/annuaire" },
        { libelle: "Carte", icone: "fr-icon-road-map-line", adresse: "#/carte" },
        { libelle: "Carte scolaire", icone: "fr-icon-map-pin-2-line", adresse: "#/carte-scolaire" },
        { libelle: "Organigramme", icone: "fr-icon-community-line", adresse: "#/organigramme" },
      ],
    },
    {
      id: "ecrire",
      titre: "Écrire",
      entrees: [
        { libelle: "Rédiger", long: "Rédiger : les documents de la division", icone: "fr-icon-article-line", adresse: "#/documents" },
        { libelle: "Calculer", long: "Calculer : les classeurs de l'équipe", icone: "fr-icon-table-line", adresse: "#/classeurs" },
        ...(__POSTE__ ? [{ libelle: "Boîte mail", long: "Boîte mail : vos courriels dans l'outil", icone: "fr-icon-inbox-line", adresse: "#/boite-mail" }] : []),
        { libelle: "Courriers", long: "Courrier à plusieurs destinataires", icone: "fr-icon-mail-line", adresse: "#/courriers" },
        { libelle: "Registre", long: "Registre du courrier départ", icone: "fr-icon-draft-line", adresse: "#/registre" },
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
      id: "aide",
      titre: "Aide",
      entrees: [
        { libelle: "Aide", long: "Aide et documentation", icone: "fr-icon-book-2-line", adresse: "#/aide" },
        { libelle: "Visite guidée", icone: "fr-icon-compass-3-line", action: lancerVisite },
        { libelle: "Un avis ?", long: "Un avis, un souci ? Écrivez-moi", icone: "fr-icon-feedback-line", action: ouvrirRetour },
        { libelle: "Nouveautés", long: "Feuille de route : ce qui se prépare, ce que chaque version a apporté", icone: "fr-icon-git-branch-line", adresse: "#/feuille-de-route" },
      ],
    },
  ];
}

/**
 * §BARRE-PARAMETRES — Lot I (0.61.0) : sous l'écrou, les seuls paramètres. Les liens vers les pages
 * de réglage (les gestes instantanés, thème et couleur, sont dans le panneau lui-même).
 */
function liensParametres(administrateur?: boolean): Entree[] {
  const liens: Entree[] = [
    { libelle: "Mes réglages", icone: "fr-icon-equalizer-line", adresse: "#/reglages" },
    { libelle: "Mon profil", long: "Mon profil : avatar, statut, expérience", icone: "fr-icon-account-circle-line", adresse: "#/profil" },
    { libelle: "Correcteur", long: "Le correcteur : règles et dictionnaire", icone: "fr-icon-quill-pen-line", adresse: "#/correcteur" },
    // §POSTE-PARAMETRES — Dans le logiciel pour Windows, « Installer » n'a pas de sens : à sa place, les réglages
    // du poste (clés, plein écran fenêtré, mise à jour).
    __POSTE__
      ? { libelle: "Poste", long: "Réglages du poste : clés, plein écran fenêtré, mise à jour", icone: "fr-icon-computer-line", adresse: "#/reglages-poste" }
      : { libelle: "Installer", long: "Installer comme application", icone: "fr-icon-download-line", adresse: "#/installer" },
    { libelle: "Diagnostic", long: "Diagnostic technique", icone: "fr-icon-pulse-line", adresse: "#/diagnostic" },
  ];
  if (administrateur)
    liens.push(
      { libelle: "Équipe", long: "Gérer l'équipe", icone: "fr-icon-team-line", adresse: "#/equipe" },
      { libelle: "Technicien", long: "Espace technicien", icone: "fr-icon-terminal-box-line", adresse: "#/technicien" },
    );
  return liens;
}

const THEMES: { valeur: Theme; libelle: string; icone: string }[] = [
  { valeur: "clair", libelle: "Clair", icone: "fr-icon-sun-line" },
  { valeur: "sombre", libelle: "Sombre", icone: "fr-icon-moon-line" },
  { valeur: "systeme", libelle: "Auto", icone: "fr-icon-computer-line" },
];

/** La page affichée, pour la marquer dans le menu (« vous êtes ici »). */
function estIci(adresse: string, hash: string): boolean {
  const h = hash || "#/";
  if (adresse === "#/") return h === "#/" || h === "#";
  return h === adresse || h.startsWith(`${adresse}/`) || h.startsWith(`${adresse}?`);
}

/** Une grille de vignettes (le menu et les paramètres ont la même). */
function Grille({ entrees, fermer, hash }: { entrees: Entree[]; fermer: () => void; hash?: string }) {
  return (
    <ul className="lanceur__grille">
      {entrees.map((e) => (
        <li key={e.libelle}>
          {e.adresse ? (
            <a className="lanceur__entree" href={e.adresse} title={e.long} aria-current={hash !== undefined && estIci(e.adresse, hash) ? "page" : undefined} data-focus-initial={hash !== undefined && estIci(e.adresse, hash) ? "" : undefined} onClick={fermer}>
              <span className={`lanceur__icone ${e.icone}`} aria-hidden="true" />
              {e.libelle}
            </a>
          ) : (
            <button
              type="button"
              className="lanceur__entree"
              title={e.long}
              onClick={() => {
                fermer();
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
  );
}

/** Les entrées du menu, dans l'ordre de lecture (recherche, logiciel, puis les vignettes des familles). */
const ENTREES_MENU = ".menu__chercher, .lanceur__entree";

/**
 * §MENU-CLAVIER — 0.86.0 : dans le menu, les flèches vont d'une vignette à sa voisine (haut et bas d'une
 * ligne à l'autre, même d'une famille à la suivante), Début et Fin aux extrémités, et une lettre saute à
 * la prochaine entrée qui commence par elle (plusieurs lettres tapées vite : le début du nom). Tab garde
 * son rôle habituel. Calculs dans src/lib/navigationMenu.ts.
 */
function useClavierMenu() {
  const saisie = useRef({ texte: "", quand: 0 });
  return (e: ToucheReact<HTMLElement>) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const nav = e.currentTarget;
    const entrees = [...nav.querySelectorAll<HTMLElement>(ENTREES_MENU)].filter((x) => x.offsetParent !== null);
    const ici = entrees.indexOf(document.activeElement as HTMLElement);
    const sens: Record<string, Sens> = { ArrowLeft: "gauche", ArrowRight: "droite", ArrowUp: "haut", ArrowDown: "bas" };
    let cible = -1;
    if (sens[e.key]) {
      const boites = entrees.map((x) => {
        const r = x.getBoundingClientRect();
        return { x: r.left, y: r.top, l: r.width, h: r.height };
      });
      cible = ici < 0 ? 0 : voisin(boites, ici, sens[e.key]);
    } else if (e.key === "Home") cible = 0;
    else if (e.key === "End") cible = entrees.length - 1;
    else if (e.key.length === 1 && /\p{L}|\d/u.test(e.key)) {
      const maintenant = Date.now();
      const s = saisie.current;
      s.texte = maintenant - s.quand < 700 ? s.texte + e.key : e.key;
      s.quand = maintenant;
      cible = parSaisie(
        entrees.map((x) => x.textContent ?? ""),
        ici,
        s.texte,
      );
    } else return;
    e.preventDefault();
    if (cible >= 0) {
      entrees[cible].focus();
      entrees[cible].scrollIntoView({ block: "nearest" });
    }
  };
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
  const [ouvert, setOuvertBrut] = useState<Panneau>(null);
  // §BARRE-SORTIE — 0.86.0 : le panneau qu'on vient de fermer reste un instant, le temps de repartir.
  const [partant, setPartant] = useState<Panneau>(null);
  const ouvertRef = useRef<Panneau>(null);
  const minuteur = useRef(0);
  const setOuvert = (suivant: Panneau | ((actuel: Panneau) => Panneau)) => {
    const actuel = ouvertRef.current;
    const n = typeof suivant === "function" ? suivant(actuel) : suivant;
    if (n === actuel) return;
    ouvertRef.current = n;
    window.clearTimeout(minuteur.current);
    if (actuel && !animationsReduites()) {
      setPartant(actuel);
      minuteur.current = window.setTimeout(() => setPartant(null), 170);
    } else setPartant(null);
    setOuvertBrut(n);
  };
  const visible = (x: Exclude<Panneau, null>) => ouvert === x || (partant === x && ouvert !== x);
  const sortie = (x: Exclude<Panneau, null>) => (partant === x && ouvert !== x ? " panneau--sortie" : "");
  const refMenu = useRef<HTMLElement>(null);
  const refNotifications = useRef<HTMLDivElement>(null);
  const refParametres = useRef<HTMLDivElement>(null);
  const refProfil = useRef<HTMLDivElement>(null);
  usePiegeFocus(refMenu, { actif: ouvert === "menu", initial: "champ-ou-bouton" });
  usePiegeFocus(refNotifications, { actif: ouvert === "notifications", initial: "conteneur" });
  usePiegeFocus(refParametres, { actif: ouvert === "parametres", initial: "conteneur" });
  usePiegeFocus(refProfil, { actif: ouvert === "profil", initial: "conteneur" });
  usePastilleGlissante(refMenu, ENTREES_MENU, ouvert === "menu");
  usePastilleGlissante(refParametres, ".lanceur__entree", ouvert === "parametres");
  useGlisserPourFermer(refNotifications, () => setOuvert(null), ouvert === "notifications");
  const zone = useRef<HTMLDivElement>(null);
  const zoneMenu = useRef<HTMLDivElement>(null);
  const [hash, setHash] = useState(() => window.location.hash);
  const m = useMagasin();
  const marque = useMarque();
  const p = m.parametres;

  useEffect(() => {
    const suivre = () => setHash(window.location.hash);
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (zone.current?.contains(cible) || zoneMenu.current?.contains(cible)) return;
      setOuvert(null);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(null);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, [ouvert]);

  const basculer = (panneau: Panneau) => setOuvert((actuel) => (actuel === panneau ? null : panneau));
  const clavierMenu = useClavierMenu();
  const fermer = () => setOuvert(null);

  return (
    // §POSTE-BARRE — Dans le logiciel pour Windows, l'en-tête sert aussi à déplacer la fenêtre (double-clic :
    // agrandir), et porte les commandes de la fenêtre en plein écran fenêtré.
    <header className={`barre${ouvert ? " barre--ouverte" : ""}`} {...(__POSTE__ ? { "data-tauri-drag-region": "" } : {})}>
      {/* §BARRE-MENU — Lot I : le menu, à gauche. Le bouton à trois traits devient une croix quand le menu est
          ouvert (et inversement), d'un seul mouvement. */}
      <div className="barre__menu" ref={zoneMenu}>
        <button
          type="button"
          data-visite="menu"
          className={`burger${ouvert === "menu" ? " burger--ouvert" : ""}`}
          title={ouvert === "menu" ? "Fermer le menu" : "Menu : toutes les pages"}
          aria-label={ouvert === "menu" ? "Fermer le menu" : "Menu"}
          aria-expanded={ouvert === "menu"}
          aria-controls="panneau-menu"
          onClick={() => basculer("menu")}
        >
          <span className="burger__traits" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
        {visible("menu") && (
          <nav id="panneau-menu" ref={refMenu} className={`panneau panneau--menu${sortie("menu")}`} aria-label="Menu principal" onKeyDown={clavierMenu}>
            <button
              type="button"
              className="menu__chercher"
              onClick={() => {
                fermer();
                ouvrirConsole();
              }}
            >
              <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" />
              <span>Rechercher partout</span>
              <kbd className="touche">Ctrl K</kbd>
            </button>
            <EntreeMenuLogiciel fermer={fermer} />
            {groupesMenu().map((g) => (
              <section key={g.id} className="lanceur" aria-labelledby={`lanceur-${g.id}`}>
                <p className="lanceur__titre" id={`lanceur-${g.id}`}>{g.titre}</p>
                <Grille entrees={g.entrees} fermer={fermer} hash={hash} />
              </section>
            ))}
          </nav>
        )}
      </div>
      <a className="barre__marque" href="#/" title="Retour à l'accueil">
        <IconeMarque marque={marque} className="barre__logo" />
        <span>
          <span className="barre__titre">{marque.nom}</span>
          {marque.sousTitre && <span className="barre__sous-titre">{marque.sousTitre}</span>}
        </span>
      </a>

      <div className="barre__actions" ref={zone}>
        {avant}
        {/* Lot F (§POSTE-FENETRES) : les mises à jour se suivent dans la fenêtre principale seulement. */}
        {__POSTE__ && estPrincipale() && <BoutonMiseAJour />}
        {__POSTE__ && <BoutonNouvelleFenetre />}
        {__POSTE__ && <BoutonPleinEcran />}
        {/* Lot H (§LOGICIEL-PROPOSER-BARRE) : dans le navigateur d'un PC Windows, le logiciel proposé. */}
        {!__POSTE__ && <ProposerLogiciel />}
        {/* 0.103.0 (§MAIL-VEILLE) : la boîte mail, avec ses non lus. */}
        {__POSTE__ && <EnveloppeMail />}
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

        {visible("notifications") && (
          <div ref={refNotifications} className={`panneau panneau--notifications${sortie("notifications")}`} role="dialog" aria-label="Notifications">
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
        {visible("parametres") && (
          <div ref={refParametres} className={`panneau panneau--parametres${sortie("parametres")}`} role="dialog" aria-label="Paramètres">
            <div className="lanceur__entete">
              <p className="panneau__titre">Paramètres</p>
              <p className="panneau__etat" title={enDirect ? "Les changements des collègues s'affichent aussitôt" : "L'affichage se met à jour toutes les 30 secondes : voir le Diagnostic"}>
                <span className={`pastille ${enDirect ? "pastille--ok" : "pastille--attente"}`} aria-hidden="true" />
                {enDirect ? "Mise à jour en direct" : "Mise à jour : 30 s"}
              </p>
            </div>
            <section className="lanceur" aria-labelledby="parametres-theme">
              <p className="lanceur__titre" id="parametres-theme">Affichage</p>
              <div className="segments" role="radiogroup" aria-labelledby="parametres-theme">
                {THEMES.map((t) => (
                  <button
                    key={t.valeur}
                    type="button"
                    role="radio"
                    aria-checked={p.theme === t.valeur}
                    className="segments__option"
                    title={t.valeur === "systeme" ? "Comme mon appareil" : undefined}
                    onClick={() => void m.enregistrerParametres({ ...p, theme: t.valeur })}
                  >
                    <span className={`${t.icone} fr-icon--sm`} aria-hidden="true" />
                    {t.libelle}
                  </button>
                ))}
              </div>
              <p className="parametres__accent">
                Couleur d'accent : <strong>{NOMS_TEINTES[p.accent]}</strong>
              </p>
              <Nuancier libelle="Couleur d'accent" valeur={p.accent} onChoisir={(accent) => void m.enregistrerParametres({ ...p, accent })} />
            </section>
            {__POSTE__ && (
              <CleAlbertRapide
                onAide={() => {
                  fermer();
                  window.location.hash = "#/aide/installer/albert";
                }}
              />
            )}
            <section className="lanceur" aria-labelledby="parametres-liens">
              <p className="lanceur__titre" id="parametres-liens">Réglages et outils</p>
              <Grille entrees={liensParametres(administrateur)} fermer={fermer} />
            </section>
          </div>
        )}
        {visible("profil") && (
          <div ref={refProfil} className={`panneau${sortie("profil")}`} role="dialog" aria-label="Mon profil">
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
