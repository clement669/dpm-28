/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-CARTE — La carte d'un dossier, commune à « Mes dossiers », aux vues Bureau et au Pilotage.
 */
import { useMagasin } from "../donnees/magasin";
import { Dossier, Tache } from "../donnees/modele";
import { Agent, nomAgent, trouverAgent } from "../lib/agents";
import { nonLusDuDossier } from "../lib/discussions";
import { etiquettesAffichees } from "../lib/etiquettes";
import { PuceEtiquette } from "./Etiquette";
import { dossierClos, Implication, origineEcheance, progression } from "../lib/dossiers";
import { PastilleMeteo } from "./Meteo";
import { Avatar } from "./Avatar";
import { BadgeAvancement, BadgeBureau, BadgeEcheance, BarreProgression } from "./Badges";
import { avancementDuDossier, resumeAvancement } from "../lib/campagnes";

const LIBELLES_IMPLICATION: Record<string, string> = { contributeur: "En appui", taches: "Tâche confiée" };

export function classeBureau(bureau: string): string {
  return bureau === "1D" ? "1d" : bureau === "2D" ? "2d" : "division";
}

interface Props {
  dossier: Dossier;
  taches: Tache[];
  echeance: number | null;
  jour: number;
  implication?: Implication;
  /** Affiche le responsable (vues Bureau et Pilotage). */
  responsable?: Agent;
  /** Résumé seulement : titre, état, échéance (dossier d'un autre agent). */
  resume?: boolean;
}

/** Carte d'un dossier, commune à « Mes dossiers », aux vues Bureau et à Pilotage. */
export function CarteDossier({ dossier: d, taches, echeance, jour, implication, responsable, resume = false }: Props) {
  const m = useMagasin();
  const clos = dossierClos(d);
  const etiquettes = etiquettesAffichees(d, m.etiquettes, m.moi, !resume);
  const nouveaux = nonLusDuDossier(d, m.moi, m.agents, m.taches, m.jalons, m.messages, m.lectures);
  const appui = implication ? LIBELLES_IMPLICATION[implication] : "";
  // 0.91.0 (§CAMPAGNES-DOSSIER) : l'avancement des campagnes ouvertes du dossier (« 38 / 50 réponses »).
  const campagne = clos || resume ? null : avancementDuDossier(d.id, m.campagnes ?? [], m.reponsesCampagnes ?? []);
  return (
    <a className={`carte-dossier carte-dossier--${classeBureau(d.bureauPilote)} ${clos ? "carte-dossier--clos" : ""}`} href={`#/dossiers/${d.id}`}>
      <div className="carte-dossier__haut">
        <span className="carte-dossier__titre">{d.titre}</span>
        <span className="carte-dossier__etat">
          {nouveaux > 0 && (
            <span className="badge badge--message" title={`${nouveaux} message(s) non lu(s)`}>
              <span className="fr-icon-chat-3-line fr-icon--xs" aria-hidden="true" /> {nouveaux}
            </span>
          )}
          {!clos && <PastilleMeteo meteo={d.meteo} />}
          <BadgeAvancement avancement={d.avancement} />
        </span>
      </div>
      <div className="carte-dossier__badges">
        <BadgeBureau bureau={d.bureauPilote} />
        {d.type !== "Ponctuel" && <span className="badge badge--neutre">{d.type}</span>}
        {appui && <span className="badge badge--appui">{appui}</span>}
        <BadgeEcheance echeance={echeance} clos={clos} jour={jour} court tache={origineEcheance(d, m.taches, echeance)?.titre} />
        {campagne && campagne.total > 0 && (
          <span className={`badge ${campagne.recues === campagne.total ? "badge--succes" : "badge--neutre"} badge-campagne`} title={campagne.campagnes > 1 ? `${campagne.campagnes} campagnes en cours` : "Campagne en cours"}>
            <span className="fr-icon-send-plane-line fr-icon--xs" aria-hidden="true" /> {resumeAvancement(campagne)}
          </span>
        )}
      </div>
      {etiquettes.length > 0 && (
        <div className="carte-dossier__badges">
          {etiquettes.map((e) => (
            <PuceEtiquette key={e.id} etiquette={e} auteur={nomAgent(trouverAgent(m.agents, e.auteur))} />
          ))}
        </div>
      )}
      {!resume && <BarreProgression {...progression(d.id, taches)} />}
      {responsable && (
        <span className="carte-dossier__responsable">
          <Avatar nom={nomAgent(responsable)} email={responsable.email} taille="sm" /> {nomAgent(responsable)}
        </span>
      )}
    </a>
  );
}
