import { useCallback, useEffect, useRef, useState } from "react";
import { BandeauMiseAJour } from "./components/BandeauMiseAJour";
import { BarreHaute } from "./components/BarreHaute";
import { BoutonPause } from "./components/Pause";
import { Celebration } from "./components/Celebration";
import { LimiteErreur } from "./components/Erreur";
import { CentreNotifications, useNotifications, useRappels } from "./components/CentreNotifications";
import { chargerDonnees, Donnees, FournisseurMagasin, useMagasin } from "./donnees/magasin";
import { actualiserCalendrierScolaire } from "./technique/calendrierScolaire";
import { etatDocument, installer, mettreAJourContenus } from "./donnees/installation";
import { transport } from "./donnees/transport";
import { Accueil } from "./ecrans/Accueil";
import { Bienvenue } from "./ecrans/Bienvenue";
import { Diagnostic } from "./ecrans/Diagnostic";
import { Equipe } from "./ecrans/Equipe";
import { EtatDivision } from "./ecrans/EtatDivision";
import { Indicateurs } from "./ecrans/Indicateurs";
import { Aide } from "./ecrans/Aide";
import { Impression, Technicien } from "./ecrans/Technicien";
import { Console } from "./components/Console";
import { HoteRetour } from "./components/Retour";
import { installerJournal } from "./technique/journal";
import { Apparence } from "./components/Apparence";
import { IndicateurReseau } from "./components/IndicateurReseau";
import { Conges } from "./ecrans/Conges";
import { Calendrier } from "./ecrans/Calendrier";
import { Annuaire } from "./ecrans/Annuaire";
import { Carte } from "./ecrans/Carte";
import { AUTEUR, CONTACT_AUTEUR } from "./lib/auteur";
import { Modeles } from "./ecrans/Modeles";
import { compter, demarrerUsage } from "./technique/usage";
import { Visite } from "./components/Visite";
import { Etiquettes } from "./ecrans/Etiquettes";
import { Pilotage, PilotageAgent } from "./ecrans/Pilotage";
import { Profil } from "./ecrans/Profil";
import { VueBureau } from "./ecrans/VueBureau";
import { FicheDossier } from "./ecrans/FicheDossier";
import { Installation } from "./ecrans/Installation";
import { Installer } from "./ecrans/Installer";
import { Reglages } from "./ecrans/Reglages";
import { MesDossiers } from "./ecrans/MesDossiers";
import { elementsManquants, EtatDocument } from "./grist/schema";
import { entretenirSession, fermerSession, ouvrirSession, Session } from "./grist/session";
import { libelleRole, nomAgent, trouverAgent } from "./lib/agents";
import { peutGererEquipe } from "./lib/droits";
import { useRoute } from "./navigation";

type Phase =
  | { nom: "connexion" }
  | { nom: "erreur"; message: string }
  | { nom: "installation"; etat: EtatDocument; occupe: boolean; erreur?: string }
  | { nom: "bienvenue"; session: Session }
  | { nom: "pret"; session: Session; donnees: Donnees }
  | { nom: "deconnecte" };

function messageErreur(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Enchaînement au démarrage : liaison avec Grist → structure du document (installation ou mise à
 * niveau si besoin) → session → données → fiche agent (première visite) → application.
 */
export function App() {
  const [phase, setPhase] = useState<Phase>({ nom: "connexion" });
  const session = useRef<Session | null>(null);
  const arreterSignal = useRef<(() => void) | null>(null);
  const connecte = useRef(false);
  const dejaDemarre = useRef(false);

  const demarrer = useCallback(async () => {
    setPhase({ nom: "connexion" });
    try {
      if (!connecte.current) {
        await transport.connecter();
        connecte.current = true;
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
      if (!trouverAgent(donnees.agents, session.current.email)) {
        setPhase({ nom: "bienvenue", session: session.current });
        return;
      }
      setPhase({ nom: "pret", session: session.current, donnees });
      // Lot 13 : dates officielles des vacances (sans attendre : les dates connues servent en attendant).
      void actualiserCalendrierScolaire();
    } catch (e) {
      setPhase({ nom: "erreur", message: messageErreur(e) });
    }
  }, []);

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

  async function lancerInstallation(etat: EtatDocument) {
    setPhase({ nom: "installation", etat, occupe: true });
    try {
      await installer(etat);
      await demarrer();
    } catch (e) {
      setPhase({ nom: "installation", etat, occupe: false, erreur: `La mise à jour a échoué : ${messageErreur(e)}` });
    }
  }

  async function seDeconnecter() {
    arreterSignal.current?.();
    arreterSignal.current = null;
    const s = session.current;
    session.current = null;
    setPhase({ nom: "deconnecte" });
    if (s) await fermerSession(s).catch(() => undefined);
  }

  switch (phase.nom) {
    case "connexion":
      return (
        <div className="page page--centree">
          <div className="chargement">
            <span className="barre__logo fr-icon-dashboard-3-line" aria-hidden="true" />
            <p>Ouverture de Pilotage DPM…</p>
          </div>
        </div>
      );
    case "erreur":
      return (
        <div className="page page--centree">
          <div className="carte-centrale carte-centrale--large">
            <span className="carte-centrale__icone carte-centrale__icone--erreur fr-icon-error-warning-line" aria-hidden="true" />
            <h1 className="fr-h4">L'outil n'a pas pu démarrer</h1>
            <p>{phase.message}</p>
            <button className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => void demarrer()}>Réessayer</button>
          </div>
        </div>
      );
    case "installation":
      return <Installation etat={phase.etat} occupe={phase.occupe} erreur={phase.erreur} onInstaller={() => void lancerInstallation(phase.etat)} />;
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
        <FournisseurMagasin session={phase.session} initiales={phase.donnees}>
          <Coquille onDeconnexion={() => void seDeconnecter()} />
        </FournisseurMagasin>
      );
  }
}

/** Cadre commun des pages : barre du haut, contenu selon l'adresse, pied de page. */
function Coquille({ onDeconnexion }: { onDeconnexion: () => void }) {
  const m = useMagasin();
  const route = useRoute();
  const { nonLues } = useNotifications();
  useRappels();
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
      <BarreHaute
        nom={nomAgent(m.moi)}
        email={m.session.email}
        role={libelleRole(m.moi)}
        bureaux={m.moi?.bureaux}
        enDirect={m.enDirect}
        administrateur={peutGererEquipe(m.moi)}
        onDeconnexion={onDeconnexion}
        nonLues={nonLues}
        notifications={(fermer) => <CentreNotifications onFermer={fermer} />}
        avant={<BoutonPause />}
      />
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
      <main className="contenu" key={window.location.hash}>
        <LimiteErreur cle={window.location.hash}>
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
        </LimiteErreur>
      </main>
      <IndicateurReseau />
      <Celebration />
      <Visite />
      <HoteRetour />
      <Console />
      <footer className="pied">
        {/* §AUTEUR-PIED — Mention d'auteur exigée par la licence (AGPL v3, article 7) : à laisser visible. */}
        <span className="pied__auteur">
          Pilotage DPM, conçu et développé par {AUTEUR} · <a href={`mailto:${CONTACT_AUTEUR}`}>{CONTACT_AUTEUR}</a>
        </span>
        <span>
          Version {__VERSION__} · {__COMMIT__} · <a href="#/aide/a-propos">À propos</a> · <a href="#/diagnostic">Diagnostic</a>
        </span>
      </footer>
    </div>
  );
}
