import { useEffect, useState } from "react";
import { EtatVerification, Verification } from "../components/Verification";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { verifierIcones, verifierPolice, verifierRessources } from "../lib/navigateur";

const ATTENTE: EtatVerification = { statut: "attente", message: "Vérification en cours…" };

/** Page technique (menu Paramètres) : utile en cas de souci, ou pour le service informatique. */
export function Diagnostic() {
  const m = useMagasin();
  const [police, setPolice] = useState(ATTENTE);
  const [icones, setIcones] = useState(ATTENTE);
  const [ressources, setRessources] = useState(ATTENTE);

  useEffect(() => {
    verifierPolice().then(setPolice);
    verifierIcones().then(setIcones);
    setRessources(verifierRessources());
  }, []);

  return (
    <>
      <h1 className="titre-page">Diagnostic technique</h1>
      <p className="texte-intro">Ces vérifications aident à repérer un problème d'installation. En cas de carte orange ou rouge, faites une capture d'écran de cette page.</p>
      <div className="grille-verifs">
        <Verification titre="Liaison avec Grist" etat={{ statut: "ok", message: "Le widget communique avec le document, en accès complet." }} />
        <Verification titre="Identification" etat={{ statut: "ok", message: `${m.session.nom || "?"} <${m.session.email}>, session n° ${m.session.ligne}.` }} />
        <Verification
          titre="Fiche agent"
          etat={m.moi ? { statut: "ok", message: `${nomAgent(m.moi)} · ${m.moi.role || "rôle non renseigné"} · ${m.moi.bureaux.join(", ") || "aucun bureau"}.` } : { statut: "attention", message: "Aucune fiche à votre adresse dans la table « Agents »." }}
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
