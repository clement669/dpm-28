/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-APP — L'application : son démarrage, ses états successifs, et le cadre de toutes les pages.
 *
 * Le démarrage suit une suite d'étapes que voici, dans l'ordre :
 *   1. se lier à Grist (le widget parle au document par l'API des widgets) ;
 *   2. lire la structure du document et, s'il manque des tables ou des colonnes, proposer la mise à
 *      jour (écran Installation) : l'outil ne touche jamais au document sans qu'on le lui demande ;
 *   3. ouvrir une session (une ligne dans la table Connexions, que Grist signe de l'adresse de la
 *      personne) ;
 *   4. charger toutes les données d'un coup dans le « magasin » ;
 *   5. si la personne n'a pas encore de fiche dans Agents, l'accueillir (écran Bienvenue) ;
 *   6. sinon, afficher l'outil.
 *
 * Note pour qui me succédera : la machine à états (type Phase ci-dessous) est le seul aiguillage
 * du démarrage. Si un jour il faut une étape de plus (une charte à accepter, par exemple), c'est
 * là qu'on l'ajoute, et nulle part ailleurs.
 */
import { EcranChargement } from "./components/EcranChargement";
import { BoiteAOutils } from "./components/BoiteAOutils";
import { Listes } from "./ecrans/Listes";
import { BlocNiveau, SuiviExperience } from "./components/Experience";
import { Outils } from "./ecrans/Outils";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { BandeauMiseAJour } from "./components/BandeauMiseAJour";
import { BarreHaute } from "./components/BarreHaute";
import { BoutonPause } from "./components/Pause";
import { Celebration } from "./components/Celebration";
import { InfosTechniques, LimiteErreur } from "./components/Erreur";
import { CentreNotifications, useNotifications, useRappels } from "./components/CentreNotifications";
import { chargerDonnees, Donnees, FournisseurMagasin, useMagasin } from "./donnees/magasin";
import { FournisseurCorrecteur } from "./components/Correcteur";
import { FournisseurMessagerie, useMessagerie } from "./hooks/useMessagerie";
import { Messagerie } from "./components/messagerie/Messagerie";
import { BoutonRecherche } from "./components/RecherchePartout";
import { MonStatut } from "./components/Statut";
import { ouvrirConsole } from "./components/Console";
import { actualiserCalendrierScolaire } from "./technique/calendrierScolaire";
import { etatDocument, installer, mettreAJourContenus } from "./donnees/installation";
import { transport } from "./donnees/transport";
import { Accueil } from "./ecrans/Accueil";
import { Bienvenue } from "./ecrans/Bienvenue";
import { EtatDivision } from "./ecrans/EtatDivision";
import { Aide } from "./ecrans/Aide";
import { Console } from "./components/Console";
import { BureauPoste } from "./poste/bureau";
import { HoteRetour } from "./components/Retour";
import { installerJournal } from "./technique/journal";
import { Apparence } from "./components/Apparence";
import { IndicateurReseau } from "./components/IndicateurReseau";
import { Annuaire } from "./ecrans/Annuaire";
import { AUTEUR, CONTACT_AUTEUR } from "./lib/auteur";
// §DEMARRAGE-PAGES-A-PART — Lot 16, puis 0.29.3 (lot 19) : les pages lourdes ou rares se chargent à
// part, à leur première visite (la carte et sa bibliothèque, l'éditeur des écrits, l'espace
// technicien…) : l'outil s'ouvre plus vite. Si l'outil est resté ouvert pendant une mise à jour,
// l'ancien fichier de la page n'existe plus en ligne : plutôt qu'une erreur, on propose de recharger
// (la nouvelle version s'ouvrira).
function aPart<T extends Record<string, unknown>, K extends keyof T>(charger: () => Promise<T>, nom: K) {
  return lazy(() =>
    charger()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((m) => ({ default: m[nom] as React.ComponentType<any> }))
      .catch(() => ({
        default: () => (
          <section className="bloc etat-vide-illustre">
            <span className="etat-vide-illustre__icone fr-icon-refresh-line" aria-hidden="true" />
            <p className="fr-mb-1w"><strong>Une nouvelle version de l'outil est en ligne.</strong></p>
            <p className="texte-discret fr-mb-2w">Rechargez la page pour ouvrir celle-ci ; ce que vous étiez en train d'écrire est gardé sur ce poste.</p>
            <button type="button" className="fr-btn" onClick={() => location.reload()}>Recharger</button>
          </section>
        ),
      })),
  ) as unknown as T[K];
}
const Courriers = aPart(() => import("./ecrans/Courriers"), "default");
const Carte = aPart(() => import("./ecrans/Carte"), "Carte");
const Classeurs = aPart(() => import("./ecrans/Classeurs"), "Classeurs");
const Procedures = aPart(() => import("./ecrans/Procedures"), "Procedures");
const Technicien = aPart(() => import("./ecrans/Technicien"), "Technicien");
const Impression = aPart(() => import("./ecrans/Technicien"), "Impression");
const Registre = aPart(() => import("./ecrans/Registre"), "Registre");
const Papillon = aPart(() => import("./ecrans/Registre"), "Papillon");
const Pilotage = aPart(() => import("./ecrans/Pilotage"), "Pilotage");
const PilotageAgent = aPart(() => import("./ecrans/Pilotage"), "PilotageAgent");
const Indicateurs = aPart(() => import("./ecrans/Indicateurs"), "Indicateurs");
const Conges = aPart(() => import("./ecrans/Conges"), "Conges");
const Calendrier = aPart(() => import("./ecrans/Calendrier"), "Calendrier");
const Modeles = aPart(() => import("./ecrans/Modeles"), "Modeles");
const Organigramme = aPart(() => import("./ecrans/Organigramme"), "Organigramme");
const Correcteur = aPart(() => import("./ecrans/Correcteur"), "Correcteur");
const Etiquettes = aPart(() => import("./ecrans/Etiquettes"), "Etiquettes");
const Profil = aPart(() => import("./ecrans/Profil"), "Profil");
const Installer = aPart(() => import("./ecrans/Installer"), "Installer");
const Diagnostic = aPart(() => import("./ecrans/Diagnostic"), "Diagnostic");
const Equipe = aPart(() => import("./ecrans/Equipe"), "Equipe");
const FeuilleDeRoute = aPart(() => import("./ecrans/FeuilleDeRoute"), "FeuilleDeRoute");
const BoiteMail = aPart(() => import("./poste/mail/BoiteMail"), "BoiteMail");
const FichierOuvert = aPart(() => import("./ecrans/FichierOuvert"), "FichierOuvert");
const CarteScolaire = aPart(() => import("./ecrans/CarteScolaire"), "CarteScolaire");
import { compter, demarrerUsage } from "./technique/usage";
import { Visite } from "./components/Visite";
import { VueBureau } from "./ecrans/VueBureau";
import { FicheDossier } from "./ecrans/FicheDossier";
import { Installation } from "./ecrans/Installation";
import { appliquerMarque, CLE_MARQUE, ecrireMarque, lireMarque, Marque, NOM_ORIGINE, nomOutil } from "./lib/marque";
import { Reglages } from "./ecrans/Reglages";
import { MesDossiers } from "./ecrans/MesDossiers";
import { elementsManquants, EtatDocument } from "./grist/schema";
import { entretenirSession, fermerSession, ouvrirSession, Session } from "./grist/session";
import { libelleRole, nomAgent, trouverAgent } from "./lib/agents";
import { peutGererEquipe } from "./lib/droits";
import { useRoute } from "./navigation";
import { largeurPage } from "./lib/largeurPage";
import { remettreLaVue } from "./lib/reprise";
import { useCarnetReprendre } from "./components/Reprendre";
import { useCopieInstalleur, useSignalLogiciel } from "./poste/SignalLogiciel";
import { DUREE_MAX_HORS_LIGNE_MS, lireCopie, oublierCopie } from "./donnees/copieLocale";
import { erreurReseau } from "./donnees/resilience";
import { BandeauHorsLigne, EVENEMENT_REESSAYER } from "./components/BandeauHorsLigne";

/** Le temps qu'une page chargée à part arrive (une fraction de seconde, une fois par visite). */
function ChargementPage() {
  return (
    <div className="chargement-page" role="status">
      <span className="chargement-page__roue" aria-hidden="true" />
      <span>Ouverture…</span>
    </div>
  );
}

/** §DEMARRAGE-PHASES — Les états possibles de l'application, du chargement à l'outil prêt. */
type Phase =
  | { nom: "connexion" }
  | { nom: "erreur"; message: string; reseau?: boolean; erreur?: unknown }
  | { nom: "installation"; etat: EtatDocument; occupe: boolean; erreur?: string }
  | { nom: "bienvenue"; session: Session }
  | { nom: "pret"; session: Session; donnees: Donnees; provisoire?: boolean; document?: string; horsLigne?: number }
  | { nom: "deconnecte" };

/** Un message lisible, quelle que soit la forme de l'erreur reçue. */
function messageErreur(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Enchaînement au démarrage : liaison avec Grist → structure du document (installation ou mise à
 * niveau si besoin) → session → données → fiche agent (première visite) → application.
 *
 * Les références (useRef) gardent ce qui doit survivre aux rendus sans en provoquer : la session,
 * la fonction qui arrête le signal de présence, et deux drapeaux qui évitent de se connecter ou de
 * démarrer deux fois (le mode strict de React appelle volontiers les effets en double).
 */
export function App() {
  const [phase, setPhase] = useState<Phase>({ nom: "connexion" });
  const session = useRef<Session | null>(null);
  const arreterSignal = useRef<(() => void) | null>(null);
  const connecte = useRef(false);
  const dejaDemarre = useRef(false);

  /**
   * §DEMARRAGE-SEQUENCE — Les étapes 1 à 6 décrites en tête de fichier. Rappelée après une installation,
   * une première visite ou une reconnexion : elle reprend là où il faut, sans refaire ce qui est fait.
   */
  const demarrer = useCallback(async (discret = false) => {
    // Lot G : au retour du réseau, l'outil hors ligne reste affiché jusqu'aux données fraîches (discret).
    if (!discret) setPhase({ nom: "connexion" });
    try {
      if (!connecte.current) {
        await transport.connecter();
        connecte.current = true;
      }
      // 0.29.12 (§DONNEES-COPIE-LOCALE) : la copie du poste s'affiche tout de suite, pendant qu'on relit Grist.
      const idDocument = await transport.adresseDocument().catch(() => "");
      if (idDocument && !session.current && !discret) {
        const copie = await lireCopie(idDocument);
        if (copie) setPhase({ nom: "pret", session: copie.session, donnees: copie.donnees, provisoire: true, document: idDocument });
      }
      const etat = await etatDocument();
      if (elementsManquants(etat).length > 0) {
        setPhase({ nom: "installation", etat, occupe: false });
        return;
      }
      if (!session.current) {
        session.current = await ouvrirSession();
        arreterSignal.current = entretenirSession(session.current);
      }
      const donnees = await chargerDonnees();
      appliquerMarque(lireMarque(donnees.configuration[CLE_MARQUE]));
      if (!trouverAgent(donnees.agents, session.current.email)) {
        setPhase({ nom: "bienvenue", session: session.current });
        return;
      }
      setPhase({ nom: "pret", session: session.current, donnees, document: idDocument });
      // Lot 13 : dates officielles des vacances (sans attendre : les dates connues servent en attendant).
      void actualiserCalendrierScolaire();
    } catch (e) {
      /*
       * §POSTE-HORS-LIGNE — Lot G : le logiciel pour Windows sans réseau (ou sans Grist). Plutôt qu'un
       * écran d'erreur, la copie gardée sur le poste (§DONNEES-COPIE-LOCALE), jusqu'à un mois, en
       * consultation : les écritures sont refusées avec un message clair (magasin.tsx). Un nouvel
       * essai part toutes les 30 secondes (et au bouton « Réessayer » du bandeau) ; dès que Grist
       * répond, les données fraîches remplacent la copie, sans quitter la page.
       */
      if (__POSTE__ && erreurReseau(e)) {
        if (discret) return; // toujours hors ligne : on garde la copie affichée
        const idDocument = await transport.adresseDocument().catch(() => "");
        const copie = idDocument ? await lireCopie(idDocument, Date.now(), DUREE_MAX_HORS_LIGNE_MS) : null;
        if (copie) {
          setPhase({ nom: "pret", session: copie.session, donnees: copie.donnees, document: idDocument, horsLigne: copie.quand });
          return;
        }
      }
      if (discret) return;
      setPhase({ nom: "erreur", message: messageErreur(e), reseau: erreurReseau(e), erreur: e });
    }
  }, []);

  // Lot G (§POSTE-HORS-LIGNE) : hors ligne, réessayer régulièrement, ou à la demande (événement du bandeau).
  const horsLigne = phase.nom === "pret" && Boolean(phase.horsLigne);
  useEffect(() => {
    if (!horsLigne) return;
    const essayer = () => void demarrer(true);
    const minuteur = window.setInterval(essayer, 30000);
    window.addEventListener("online", essayer);
    window.addEventListener(EVENEMENT_REESSAYER, essayer);
    return () => {
      window.clearInterval(minuteur);
      window.removeEventListener("online", essayer);
      window.removeEventListener(EVENEMENT_REESSAYER, essayer);
    };
  }, [horsLigne, demarrer]);

  /*
   * §DEMARRAGE-ERREUR-RESEAU — Passe qualité (0.82.0) : si le démarrage a échoué faute de réseau (sans copie du
   * poste à montrer), l'outil réessaie seul toutes les 30 secondes et au retour du réseau, en silence : la
   * personne n'a rien à faire, l'outil s'ouvre dès que Grist répond.
   */
  const echecReseau = phase.nom === "erreur" && Boolean(phase.reseau);
  useEffect(() => {
    if (!echecReseau) return;
    const essayer = () => void demarrer(true);
    const minuteur = window.setInterval(essayer, 30000);
    window.addEventListener("online", essayer);
    return () => {
      window.clearInterval(minuteur);
      window.removeEventListener("online", essayer);
    };
  }, [echecReseau, demarrer]);

  // 0.29.11 (§REPRISE-VUE) : l'outil prêt, le défilement et le champ en cours d'avant le redémarrage.
  const pret = phase.nom === "pret";
  useEffect(() => {
    if (pret) remettreLaVue();
  }, [pret]);

  useEffect(() => {
    if (dejaDemarre.current) return;
    dejaDemarre.current = true;
    void demarrer();
    // Fermeture de l'onglet : on tente de supprimer la connexion (sans garantie, d'où la purge).
    const quitter = () => {
      arreterSignal.current?.();
      if (session.current) void fermerSession(session.current).catch(() => undefined);
    };
    window.addEventListener("pagehide", quitter);
    return () => window.removeEventListener("pagehide", quitter);
  }, [demarrer]);

  /**
   * §DEMARRAGE-INSTALLATION — L'administrateur a accepté la mise à jour du document : on crée ce qui manque,
   * puis on redémarre. En cas d'échec, on reste sur l'écran d'installation avec le message.
   */
  async function lancerInstallation(etat: EtatDocument, choix?: Marque) {
    setPhase({ nom: "installation", etat, occupe: true });
    try {
      await installer(etat);
      // §MARQUE-INSTALLATION : le nom et l'icône choisis sur un document neuf.
      if (choix) {
        await transport.appliquer([["AddRecord", "Configuration", null, { Cle: CLE_MARQUE, Valeur: ecrireMarque(choix) }]]);
        appliquerMarque(lireMarque(ecrireMarque(choix)));
      }
      await demarrer();
    } catch (e) {
      setPhase({ nom: "installation", etat, occupe: false, erreur: `La mise à jour a échoué : ${messageErreur(e)}` });
    }
  }

  /** Déconnexion volontaire : on arrête le signal, on retire la ligne de Connexions, et on le dit. */
  async function seDeconnecter() {
    arreterSignal.current?.();
    arreterSignal.current = null;
    const s = session.current;
    session.current = null;
    setPhase({ nom: "deconnecte" });
    // 0.29.12 : se déconnecter efface aussi la copie des données gardée sur le poste.
    void transport.adresseDocument().then(oublierCopie, () => undefined);
    if (s) await fermerSession(s).catch(() => undefined);
  }

  switch (phase.nom) {
    case "connexion":
      return <EcranChargement />;
    case "erreur":
      return (
        <div className="page page--centree">
          {/* §DEMARRAGE-ERREUR — Passe qualité (0.82.0) : un message humain (principe 9 de la charte), le détail
              technique replié pour l'administrateur ; dans le logiciel, les réglages du poste à portée de clic. */}
          <div className="carte-centrale carte-centrale--large demarrage-erreur">
            <span className={`carte-centrale__icone ${phase.reseau ? "fr-icon-wifi-line" : "carte-centrale__icone--erreur fr-icon-error-warning-line"}`} aria-hidden="true" />
            <h1 className="fr-h4">{phase.reseau ? "Grist ne répond pas pour l'instant" : "L'outil n'a pas pu démarrer"}</h1>
            {phase.reseau ? (
              <p>
                Le réseau du poste ou le site de Grist est sans doute indisponible un moment. Rien n'est perdu : l'outil réessaie tout seul
                toutes les 30 secondes et s'ouvrira dès que Grist répondra.
              </p>
            ) : (
              <p>Un nouvel essai suffit souvent. Si le souci revient, copiez les infos techniques ci-dessous pour l'administrateur de l'outil.</p>
            )}
            <div className="demarrage-erreur__actions">
              <button className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => void demarrer()}>Réessayer maintenant</button>
              {__POSTE__ && <a className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-settings-5-line" href="#/reglages-poste">Réglages du poste</a>}
            </div>
            <InfosTechniques erreur={phase.erreur ?? new Error(phase.message)} />
          </div>
        </div>
      );
    case "installation":
      return <Installation etat={phase.etat} occupe={phase.occupe} erreur={phase.erreur} onInstaller={(choix) => void lancerInstallation(phase.etat, choix)} />;
    case "bienvenue":
      return <Bienvenue session={phase.session} onTermine={() => void demarrer()} />;
    case "deconnecte":
      return (
        <div className="page page--centree">
          <div className="carte-centrale">
            <span className="carte-centrale__icone fr-icon-logout-box-r-line" aria-hidden="true" />
            <h1 className="fr-h4">Vous êtes déconnecté</h1>
            <p>Votre session a été fermée et retirée de la table « Connexions ».</p>
            <button className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => void demarrer()}>Se reconnecter</button>
          </div>
        </div>
      );
    case "pret":
      return (
        <FournisseurMagasin session={phase.session} initiales={phase.donnees} provisoire={phase.provisoire} horsLigne={phase.horsLigne ?? null} document={phase.document}>
          <FournisseurCorrecteur>
            <FournisseurMessagerie>
              <Coquille onDeconnexion={() => void seDeconnecter()} />
            </FournisseurMessagerie>
          </FournisseurCorrecteur>
        </FournisseurMagasin>
      );
  }
}

/**
 * §DEMARRAGE-COQUILLE — Le cadre commun de toutes les pages : barre du haut, bandeaux, contenu et pied.
 *
 * Le contenu dépend de l'adresse (#/accueil, #/dossiers/12…) lue par useRoute ; la clé de <main>
 * est l'adresse elle-même, si bien que chaque changement de page remonte l'écran à neuf. C'est
 * voulu : un écran ne garde jamais l'état d'un autre. Contrepartie : un écran qui voudrait garder
 * quelque chose d'une visite à l'autre doit le ranger ailleurs (réglages, stockage du poste).
 */
function Coquille({ onDeconnexion }: { onDeconnexion: () => void }) {
  const m = useMagasin();
  const route = useRoute();
  const { nonLues } = useNotifications();
  // 0.28.4 : les messages non lus de la messagerie comptent aussi dans la cloche (rappel en tête de liste).
  const tchat = useMessagerie();
  useRappels();
  // Lot J (§REPRENDRE-CARNET) : la page et le dossier en cours, pour la zone « Reprendre » de l'accueil.
  useCarnetReprendre(m.session.email);
  // Lot H (§LOGICIEL-SIGNAL) : le logiciel note son passage, pour que le navigateur sache qu'il est là.
  if (__POSTE__) useSignalLogiciel(); // eslint-disable-line react-hooks/rules-of-hooks
  if (__POSTE__) useCopieInstalleur(); // eslint-disable-line react-hooks/rules-of-hooks
  // Lot 9 : journal des erreurs et statistiques d'usage, anonymes.
  useEffect(() => {
    installerJournal();
    demarrerUsage();
  }, []);
  // Pages consultées et temps passé sur chacune (anonyme).
  const entree = useRef({ page: route.page, depuis: Date.now() });
  useEffect(() => {
    const precedente = entree.current;
    if (precedente.page !== route.page) compter(`Temps ${precedente.page}`, Date.now() - precedente.depuis);
    compter(`Page ${route.page}`);
    entree.current = { page: route.page, depuis: Date.now() };
  }, [route.page]);
  // Nouveaux contenus (blagues…) livrés avec une version : ajoutés une fois, en silence.
  useEffect(() => {
    void mettreAJourContenus(m.configuration).then((fait) => {
        if (fait) return m.recharger();
      }).catch(() => undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="page">
      <Apparence />
      {/* 0.29.12 : la copie du poste est affichée ; les données fraîches arrivent (§DONNEES-COPIE-LOCALE). */}
      {m.provisoire && (
        <div className="maj-donnees" role="status">
          <span className="fr-sr-only">Mise à jour des données…</span>
        </div>
      )}
      <BarreHaute
        nom={nomAgent(m.moi)}
        email={m.session.email}
        role={libelleRole(m.moi)}
        bureaux={m.moi?.bureaux}
        enDirect={m.enDirect}
        administrateur={peutGererEquipe(m.moi)}
        onDeconnexion={onDeconnexion}
        nonLues={nonLues + (tchat?.nonLus ?? 0)}
        notifications={(fermer) => <CentreNotifications onFermer={fermer} />}
        avant={
          <>
            {/* 0.29.0 : Rechercher partout, pour tout le monde (Ctrl K). */}
            <BoutonRecherche onOuvrir={ouvrirConsole} />
            <BoutonPause />
          </>
        }
        profil={
          <>
            <MonStatut />
            <BlocNiveau />
          </>
        }
      />
      {/* Lot G (§POSTE-HORS-LIGNE) : la consultation de la copie du poste, sans réseau. */}
      <BandeauHorsLigne />
      <SuiviExperience />
      <BandeauMiseAJour />
      {m.enTantQue && (
        <div className="bandeau-en-tant-que" role="status">
          <span className="fr-icon-eye-line" aria-hidden="true" />
          <span>
            Vous voyez l'outil <strong>en tant que {nomAgent(m.enTantQue)}</strong> ({libelleRole(m.enTantQue)} · {m.enTantQue.bureaux.join(", ")}). Lecture seule ; ses données personnelles sont masquées.
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => m.voirEnTantQue(null)}>Revenir à mon compte</button>
        </div>
      )}
      {/* §LARGEUR-PAGE : les listes et tableaux s'élargissent sur grand écran, les pages de lecture non. */}
      <main className={largeurPage(route) === "large" ? "contenu contenu--large" : "contenu"} key={window.location.hash}>
        <LimiteErreur cle={window.location.hash}>
        {/* 0.29.3 : une page chargée à part s'annonce discrètement le temps d'arriver. */}
        <Suspense fallback={<ChargementPage />}>
        {route.page === "accueil" && <Accueil />}
        {route.page === "mes-dossiers" && <MesDossiers />}
        {route.page === "dossier" && <FicheDossier id={route.id} />}
        {route.page === "bureau" && <VueBureau bureau={route.bureau} />}
        {route.page === "division" && <EtatDivision />}
        {route.page === "indicateurs" && <Indicateurs />}
        {route.page === "aide" && <Aide id={route.article} ancre={route.ancre} />}
        {route.page === "technicien" && <Technicien onglet={route.onglet} />}
        {route.page === "impression" && <Impression annee={route.annee} />}
        {route.page === "pilotage" && <Pilotage />}
        {route.page === "pilotage-agent" && <PilotageAgent id={route.id} />}
        {route.page === "equipe" && <Equipe />}
        {route.page === "profil" && <Profil />}
        {route.page === "etiquettes" && <Etiquettes />}
        {route.page === "reglages" && <Reglages />}
        {route.page === "installer" && <Installer />}
        {route.page === "diagnostic" && <Diagnostic />}
        {route.page === "conges" && <Conges id={route.id} />}
        {route.page === "calendrier" && <Calendrier evenement={route.evenement} />}
        {route.page === "annuaire" && <Annuaire cle={route.cle} />}
        {route.page === "carte" && <Carte cible={route.cible} />}
        {route.page === "modeles" && <Modeles />}
        {route.page === "organigramme" && <Organigramme />}
        {route.page === "feuille-de-route" && <FeuilleDeRoute />}
        {route.page === "carte-scolaire" && <CarteScolaire />}
        {route.page === "correcteur" && <Correcteur />}
        {route.page === "procedures" && <Procedures key={route.id ?? 0} id={route.id} />}
        {route.page === "documents" && <Procedures key={`d${route.id ?? 0}`} id={route.id} nature="Document" />}
        {route.page === "classeurs" && <Classeurs key={route.id ?? 0} id={route.id} />}
        {route.page === "outils" && <Outils famille={route.famille} outil={route.outil} />}
        {/* §MAIL-PAGE : un navigateur ne sait pas parler à un serveur de courriel, la page n'existe que dans le logiciel. */}
        {route.page === "boite-mail" && (__POSTE__ ? <BoiteMail message={route.message} /> : <Accueil />)}
        {route.page === "ouvert" && (__POSTE__ ? <FichierOuvert jeton={route.jeton} /> : <Accueil />)}
        {route.page === "listes" && <Listes id={route.id} />}
        {route.page === "registre" && (route.papillon && route.id ? <Papillon id={route.id} /> : <Registre key={route.id ?? 0} id={route.id} />)}
        {route.page === "courriers" && <Courriers dossier={route.dossier} campagne={route.campagne} />}
        </Suspense>
        </LimiteErreur>
      </main>
      <BoiteAOutils />
      <Messagerie />
      <IndicateurReseau />
      <Celebration />
      <Visite />
      <HoteRetour />
      <Console />
      {/* §POSTE-BUREAU-COQUILLE — Dans le logiciel pour Windows : notifications de Windows et raccourcis clavier. */}
      {__POSTE__ && <BureauPoste />}
      <footer className="pied">
        {/* §AUTEUR-PIED — Mention d'auteur exigée par la licence (AGPL v3, article 7) : à laisser visible. */}
        <span className="pied__auteur">
          {/* §MARQUE-PIED — Un outil renommé garde la mention d'origine, après son propre nom. */}
          {nomOutil() !== NOM_ORIGINE && `${nomOutil()} · `}Pilotage DPM, conçu et développé par {AUTEUR} · <a href={`mailto:${CONTACT_AUTEUR}`}>{CONTACT_AUTEUR}</a>
        </span>
        {/* 0.29.6 : les liens sur leur ligne, dont « Installer comme application », toujours à portée. */}
        <span className="pied__liens">
          {/* §POSTE-PIED — Dans le logiciel pour Windows, rien à installer : ses réglages à la place. */}
          {__POSTE__ ? <a href="#/reglages-poste">Réglages du poste</a> : <a href="#/installer">Installer comme application</a>} ·{" "}
          <a href="#/organigramme">Organigramme</a> ·{" "}
          {/* 0.31.0 : la feuille de route, signalée tant qu'une version n'y a pas été vue. */}
          <a href="#/feuille-de-route">
            Feuille de route
            {m.parametres.versionVue !== __VERSION__ && !m.provisoire && <span className="pied__nouveau">nouveau</span>}
          </a>{" "}
          · <a href="#/aide/a-propos">À propos</a> · <a href="#/diagnostic">Diagnostic</a>
        </span>
        <span>
          Version {__VERSION__} · {__COMMIT__}
        </span>
      </footer>
    </div>
  );
}
