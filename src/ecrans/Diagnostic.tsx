import { useEffect, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { EtatVerification, Verification } from "../components/Verification";
import { useMagasin } from "../donnees/magasin";
import { libelleRole, nomAgent } from "../lib/agents";
import { verifierIcones, verifierPolice, verifierRessources } from "../lib/navigateur";
import { texte } from "../lib/colonnes";
import { adresseApplication } from "../lib/application";
import { estPlusRecente, lireVersionEnLigne, rechargerPage, rechargerWidget, VersionEnLigne } from "../lib/miseAJour";
import { transport } from "../donnees/transport";

const ATTENTE: EtatVerification = { statut: "attente", message: "Vérification en cours…" };

/** Page technique (menu Paramètres) : utile en cas de souci, ou pour le service informatique. */
export function Diagnostic() {
  const m = useMagasin();
  const [police, setPolice] = useState(ATTENTE);
  const [icones, setIcones] = useState(ATTENTE);
  const [ressources, setRessources] = useState(ATTENTE);
  const [enLigne, setEnLigne] = useState<VersionEnLigne | null | undefined>(undefined);
  const [adresse, setAdresse] = useState<string | null>(null);
  const [recharge, setRecharge] = useState("");

  useEffect(() => {
    verifierPolice().then(setPolice);
    verifierIcones().then(setIcones);
    setRessources(verifierRessources());
    lireVersionEnLigne().then(setEnLigne);
    transport
      .lireTable("Configuration")
      .then((l) => setAdresse(adresseApplication(texte(l.find((x) => texte(x.Cle) === "AdresseApplication")?.Valeur))))
      .catch(() => setAdresse(null));
  }, []);

  const versionEtat: EtatVerification =
    enLigne === undefined
      ? ATTENTE
      : estPlusRecente(enLigne, __COMMIT__)
        ? { statut: "attention", message: `Version chargée : ${__VERSION__} (${__COMMIT__}). Une version plus récente est en ligne : ${enLigne!.version} (${enLigne!.commit}). Rechargez.` }
        : { statut: "ok", message: `Version ${__VERSION__} (${__COMMIT__}), construite le ${new Date(__DATE_CONSTRUCTION__).toLocaleString("fr-FR")}.${enLigne ? " C'est la dernière version en ligne." : ""}` };

  return (
    <>
      <h1 className="titre-page">Diagnostic technique <BoutonAide cible="problemes" /></h1>
      <p className="texte-intro">Ces vérifications aident à repérer un problème d'installation. En cas de carte orange ou rouge, faites une capture d'écran de cette page.</p>
      <section className="bloc fr-mt-0 fr-mb-3w">
        <h2 className="bloc__titre"><span className="fr-icon-refresh-line" aria-hidden="true" /> Recharger</h2>
        <p className="fr-text--sm">
          Si l'outil semble ne pas se mettre à jour (notamment l'application installée sur iPhone, qui reste en mémoire quand on la ferme),
          rechargez-le ici.
        </p>
        <div className="boutons-recharge">
          <button type="button" className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => void rechargerWidget()}>
            Recharger l'outil (dernière version)
          </button>
          <button
            type="button"
            className="fr-btn fr-btn--secondary"
            onClick={() => {
              const message = () =>
                setRecharge(
                  adresse
                    ? "Le navigateur refuse de recharger la page depuis l'outil. Fermez complètement l'application (sur iPhone : balayez-la vers le haut dans le sélecteur d'apps), puis rouvrez-la."
                    : "L'adresse de l'application n'est pas encore enregistrée (Paramètres → Installer l'application). En attendant, fermez complètement l'application puis rouvrez-la.",
                );
              // Si la page n'a pas changé au bout de 2 s, le navigateur a refusé sans le dire.
              if (rechargerPage(adresse)) window.setTimeout(message, 2000);
              else message();
            }}
          >
            Recharger toute la page Grist
          </button>
        </div>
        {recharge && <p className="fr-error-text">{recharge}</p>}
      </section>

      <div className="grille-verifs">
        <Verification titre="Version" etat={versionEtat} />
        <Verification titre="Liaison avec Grist" etat={{ statut: "ok", message: "Le widget communique avec le document, en accès complet." }} />
        <Verification titre="Identification" etat={{ statut: "ok", message: `${m.session.nom || "?"} <${m.session.email}>, session n° ${m.session.ligne}.` }} />
        <Verification
          titre="Fiche agent"
          etat={m.moi ? { statut: "ok", message: `${nomAgent(m.moi)} · ${libelleRole(m.moi)} · ${m.moi.bureaux.join(", ") || "aucun bureau"}.` } : { statut: "attention", message: "Aucune fiche à votre adresse dans la table « Agents »." }}
        />
        <Verification
          titre="Mise à jour en direct"
          etat={
            m.enDirect
              ? { statut: "ok", message: "Le widget est rattaché à la table « Signal » : les modifications des collègues apparaissent aussitôt." }
              : { statut: "attention", message: "Le widget n'est pas rattaché à la table « Signal » : l'affichage se met à jour toutes les 30 secondes seulement. Dans Grist, choisissez « Signal » comme données du widget (panneau de droite)." }
          }
        />
        <Verification titre="Police Marianne" etat={police} />
        <Verification titre="Icônes du DSFR" etat={icones} />
        <Verification titre="Aucune ressource extérieure" etat={ressources} />
        <Verification
          titre="Données chargées"
          etat={{ statut: "ok", message: `${m.agents.length} agent(s), ${m.dossiers.length} dossier(s), ${m.taches.length} tâche(s). Dernière lecture à ${new Date(m.derniereLecture).toLocaleTimeString("fr-FR")}.` }}
        />
      </div>
    </>
  );
}
