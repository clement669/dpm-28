import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { BarreHaute } from "./components/BarreHaute";
import { EtatVerification, Verification } from "./components/Verification";
import { appliquer, connecter, etatDocument, lireTable } from "./grist/client";
import { actionsInstallation, EtatDocument, elementsManquants, TABLE_AGENTS } from "./grist/schema";
import { entretenirSession, fermerSession, ouvrirSession, Session } from "./grist/session";
import { Agent, BUREAUX, decouperNom, ROLES, trouverAgent, versAgent } from "./lib/agents";
import { ressourcesExternes } from "./lib/diagnostic";

type Phase = "connexion" | "installation" | "pret" | "deconnecte" | "erreur";

const ATTENTE: EtatVerification = { statut: "attente", message: "Vérification en cours…" };
const BLOQUE: EtatVerification = { statut: "bloque", message: "Non vérifié : l'étape précédente n'a pas abouti." };

function messageErreur(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function App() {
  const [phase, setPhase] = useState<Phase>("connexion");
  const [liaison, setLiaison] = useState<EtatVerification>(ATTENTE);
  const [tables, setTables] = useState<EtatVerification>(ATTENTE);
  const [identite, setIdentite] = useState<EtatVerification>(ATTENTE);
  const [fiche, setFiche] = useState<EtatVerification>(ATTENTE);
  const [police, setPolice] = useState<EtatVerification>(ATTENTE);
  const [icones, setIcones] = useState<EtatVerification>(ATTENTE);
  const [externes, setExternes] = useState<EtatVerification>(ATTENTE);

  const [etat, setEtat] = useState<EtatDocument>({});
  const [session, setSession] = useState<Session | null>(null);
  const [agent, setAgent] = useState<Agent | undefined>();
  const [occupe, setOccupe] = useState(false);

  const arreterSignal = useRef<(() => void) | null>(null);
  const sessionCourante = useRef<Session | null>(null);
  const dejaDemarre = useRef(false);

  const chargerAgent = useCallback(async (s: Session) => {
    const agents = (await lireTable(TABLE_AGENTS.id)).map(versAgent);
    const trouve = trouverAgent(agents, s.email);
    setAgent(trouve);
    setFiche(
      trouve
        ? { statut: "ok", message: `Fiche trouvée : ${trouve.role || "rôle non renseigné"}, bureau ${trouve.bureau || "non renseigné"}.` }
        : { statut: "attention", message: "Votre adresse n'est pas encore dans la table « Agents ». Vous pouvez vous y ajouter ci-dessous." },
    );
  }, []);

  /** Enchaînement complet : liaison avec Grist, tables, identification, fiche agent. */
  const demarrer = useCallback(async () => {
    setPhase("connexion");
    setLiaison(ATTENTE);
    setTables(ATTENTE);
    setIdentite(ATTENTE);
    setFiche(ATTENTE);
    try {
      await connecter();
      setLiaison({ statut: "ok", message: "Le widget communique avec le document, en accès complet." });
    } catch (e) {
      setLiaison({ statut: "erreur", message: messageErreur(e) });
      setTables(BLOQUE);
      setIdentite(BLOQUE);
      setFiche(BLOQUE);
      setPhase("erreur");
      return;
    }

    try {
      const e = await etatDocument();
      setEtat(e);
      const manquants = elementsManquants(e);
      if (manquants.length > 0) {
        setTables({ statut: "attention", message: `À créer : ${manquants.join(", ")}.` });
        setIdentite(BLOQUE);
        setFiche(BLOQUE);
        setPhase("installation");
        return;
      }
      setTables({ statut: "ok", message: "Les tables « Connexions » et « Agents » sont en place." });
    } catch (e) {
      setTables({ statut: "erreur", message: messageErreur(e) });
      setIdentite(BLOQUE);
      setFiche(BLOQUE);
      setPhase("erreur");
      return;
    }

    try {
      const s = await ouvrirSession();
      sessionCourante.current = s;
      setSession(s);
      arreterSignal.current = entretenirSession(s);
      const nettoyage = s.purgees > 0 ? ` (${s.purgees} connexion(s) abandonnée(s) nettoyée(s))` : "";
      setIdentite({ statut: "ok", message: `Connecté en tant que ${s.nom || "?"} <${s.email}>, session n° ${s.ligne}${nettoyage}.` });
      await chargerAgent(s);
      setPhase("pret");
    } catch (e) {
      setIdentite({ statut: "erreur", message: messageErreur(e) });
      setFiche((f) => (f.statut === "attente" ? BLOQUE : f));
      setPhase("erreur");
    }
  }, [chargerAgent]);

  // Démarrage (une seule fois, même en mode développement de React qui rejoue les effets).
  useEffect(() => {
    if (dejaDemarre.current) return;
    dejaDemarre.current = true;
    void demarrer();
    verifierPolice().then(setPolice);
    verifierIcones().then(setIcones);
    // Laisse le temps aux polices et icônes de se charger avant de compter les ressources.
    window.setTimeout(() => setExternes(verifierRessources()), 3000);

    // Fermeture de l'onglet : on tente de supprimer la connexion (sans garantie, d'où la purge).
    const quitter = () => {
      arreterSignal.current?.();
      if (sessionCourante.current) void fermerSession(sessionCourante.current).catch(() => undefined);
    };
    window.addEventListener("pagehide", quitter);
    return () => window.removeEventListener("pagehide", quitter);
  }, [demarrer]);

  async function installer() {
    setOccupe(true);
    try {
      await appliquer(actionsInstallation(etat));
      await demarrer();
    } catch (e) {
      setTables({ statut: "erreur", message: `L'installation a échoué : ${messageErreur(e)}` });
    } finally {
      setOccupe(false);
    }
  }

  async function seDeconnecter() {
    arreterSignal.current?.();
    arreterSignal.current = null;
    const s = sessionCourante.current;
    sessionCourante.current = null;
    setSession(null);
    setAgent(undefined);
    setPhase("deconnecte");
    if (s) await fermerSession(s).catch(() => undefined);
  }

  async function ajouterAgent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!session) return;
    const f = new FormData(e.currentTarget);
    setOccupe(true);
    try {
      await appliquer([
        [
          "AddRecord",
          TABLE_AGENTS.id,
          null,
          {
            Email: session.email,
            Prenom: String(f.get("prenom") ?? "").trim(),
            Nom: String(f.get("nom") ?? "").trim(),
            Role: String(f.get("role") ?? ""),
            Bureau: String(f.get("bureau") ?? ""),
            Actif: true,
          },
        ],
      ]);
      await chargerAgent(session);
    } catch (err) {
      setFiche({ statut: "erreur", message: `L'ajout a échoué : ${messageErreur(err)}` });
    } finally {
      setOccupe(false);
    }
  }

  if (phase === "deconnecte") {
    return (
      <div className="page page--centree">
        <div className="carte-centrale">
          <span className="carte-centrale__icone fr-icon-logout-box-r-line" aria-hidden="true" />
          <h1 className="fr-h4">Vous êtes déconnecté</h1>
          <p>Votre session a été fermée et retirée de la table « Connexions ».</p>
          <button className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => void demarrer()}>
            Se reconnecter
          </button>
        </div>
      </div>
    );
  }

  const nomAffiche = agent ? `${agent.prenom} ${agent.nom}`.trim() : session?.nom ?? "";
  const prenom = agent?.prenom || decouperNom(session?.nom ?? "").prenom;
  const proposition = decouperNom(session?.nom ?? "");

  return (
    <div className="page">
      <BarreHaute
        nom={nomAffiche}
        email={session?.email ?? ""}
        role={agent?.role}
        bureau={agent?.bureau}
        onDeconnexion={session ? () => void seDeconnecter() : undefined}
      />

      <main className="contenu">
        <section className="accueil">
          <h1 className="accueil__titre">{prenom ? `Bonjour ${prenom} !` : "Bonjour !"}</h1>
          <p className="accueil__texte">
            Cette première version vérifie que tout fonctionne dans Grist : liaison avec le document, identification,
            police et icônes du DSFR, absence de ressources extérieures. Si toutes les cartes sont vertes, on peut construire la suite.
          </p>
        </section>

        {phase === "installation" && (
          <div className="fr-callout fr-icon-information-line fr-mb-4w">
            <h2 className="fr-callout__title">Préparer le document</h2>
            <p className="fr-callout__text">
              Le widget a besoin de deux tables. Il peut les créer lui-même, sans toucher aux données existantes :
            </p>
            <ul className="fr-mb-2w">
              {elementsManquants(etat).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <button className="fr-btn fr-btn--icon-left fr-icon-add-line" disabled={occupe} onClick={() => void installer()}>
              {occupe ? "Création en cours…" : "Créer les tables"}
            </button>
          </div>
        )}

        <h2 className="fr-h5">Vérifications du lot 0</h2>
        <div className="grille-verifs">
          <Verification titre="Liaison avec Grist" etat={liaison} />
          <Verification titre="Tables du widget" etat={tables} />
          <Verification titre="Identification" etat={identite} />
          <Verification titre="Fiche agent" etat={fiche}>
            {phase === "pret" && !agent && session && (
              <form className="formulaire" onSubmit={(e) => void ajouterAgent(e)}>
                <div className="formulaire__ligne">
                  <div className="fr-input-group">
                    <label className="fr-label" htmlFor="prenom">Prénom</label>
                    <input className="fr-input" id="prenom" name="prenom" defaultValue={proposition.prenom} required />
                  </div>
                  <div className="fr-input-group">
                    <label className="fr-label" htmlFor="nom">Nom</label>
                    <input className="fr-input" id="nom" name="nom" defaultValue={proposition.nom} required />
                  </div>
                </div>
                <div className="formulaire__ligne">
                  <div className="fr-select-group">
                    <label className="fr-label" htmlFor="role">Rôle</label>
                    <select className="fr-select" id="role" name="role" required defaultValue="">
                      <option value="" disabled>Choisir…</option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fr-select-group">
                    <label className="fr-label" htmlFor="bureau">Bureau</label>
                    <select className="fr-select" id="bureau" name="bureau" required defaultValue="">
                      <option value="" disabled>Choisir…</option>
                      {BUREAUX.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <button className="fr-btn fr-btn--sm" type="submit" disabled={occupe}>
                  M'ajouter à la table Agents
                </button>
              </form>
            )}
          </Verification>
          <Verification titre="Police Marianne" etat={police} />
          <Verification titre="Icônes du DSFR" etat={icones}>
            <p className="apercu-icones" aria-hidden="true">
              {["team-line", "calendar-line", "file-text-line", "notification-3-line", "settings-5-line", "user-line"].map((i) => (
                <span key={i} className={`fr-icon-${i}`} />
              ))}
            </p>
          </Verification>
          <Verification titre="Aucune ressource extérieure" etat={externes} />
        </div>

        {phase === "erreur" && (
          <p className="fr-mt-3w">
            <button className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line" onClick={() => void demarrer()}>
              Réessayer
            </button>
          </p>
        )}
      </main>

      <footer className="pied">
        Version {__VERSION__} · {__COMMIT__} · construite le {new Date(__DATE_CONSTRUCTION__).toLocaleString("fr-FR")}
      </footer>
    </div>
  );
}

async function verifierPolice(): Promise<EtatVerification> {
  try {
    await document.fonts.load("400 1rem Marianne");
    await document.fonts.load("700 1rem Marianne");
    return document.fonts.check("400 1rem Marianne") && document.fonts.check("700 1rem Marianne")
      ? { statut: "ok", message: "La police Marianne est chargée depuis le widget lui-même." }
      : { statut: "erreur", message: "La police Marianne n'a pas pu être chargée : le texte s'affiche avec une police de secours." };
  } catch (e) {
    return { statut: "erreur", message: messageErreur(e) };
  }
}

async function verifierIcones(): Promise<EtatVerification> {
  const essai = document.createElement("span");
  essai.className = "fr-icon-team-line";
  essai.style.position = "absolute";
  essai.style.visibility = "hidden";
  document.body.appendChild(essai);
  try {
    const style = getComputedStyle(essai, "::before");
    const masque = style.getPropertyValue("mask-image") || style.getPropertyValue("-webkit-mask-image");
    const adresse = /url\(["']?([^"')]+)["']?\)/.exec(masque)?.[1];
    if (!adresse) return { statut: "erreur", message: "Les styles des icônes ne sont pas chargés." };
    const reponse = await fetch(adresse);
    return reponse.ok
      ? { statut: "ok", message: "Les icônes sont servies avec le widget (aperçu ci-dessous)." }
      : { statut: "erreur", message: `Le fichier d'icône est introuvable (code ${reponse.status}).` };
  } catch (e) {
    return { statut: "erreur", message: messageErreur(e) };
  } finally {
    essai.remove();
  }
}

function verifierRessources(): EtatVerification {
  const adresses = performance.getEntriesByType("resource").map((r) => r.name);
  const externes = ressourcesExternes(adresses, location.origin);
  return externes.length === 0
    ? { statut: "ok", message: `${adresses.length} ressource(s) chargée(s), toutes depuis l'adresse du widget.` }
    : { statut: "attention", message: `Ressource(s) extérieure(s) : ${externes.join(", ")}` };
}
