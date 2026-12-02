import { Dossier, Tache } from "../donnees/modele";
import { Agent, nomAgent } from "../lib/agents";
import { dossierClos, Implication, progression } from "../lib/dossiers";
import { Avatar } from "./Avatar";
import { BadgeAvancement, BadgeBureau, BadgeEcheance, BarreProgression } from "./Badges";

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
  const clos = dossierClos(d);
  const appui = implication ? LIBELLES_IMPLICATION[implication] : "";
  return (
    <a className={`carte-dossier carte-dossier--${classeBureau(d.bureauPilote)} ${clos ? "carte-dossier--clos" : ""}`} href={`#/dossiers/${d.id}`}>
      <div className="carte-dossier__haut">
        <span className="carte-dossier__titre">{d.titre}</span>
        <BadgeAvancement avancement={d.avancement} />
      </div>
      <div className="carte-dossier__badges">
        <BadgeBureau bureau={d.bureauPilote} />
        {d.type !== "Ponctuel" && <span className="badge badge--neutre">{d.type}</span>}
        {appui && <span className="badge badge--appui">{appui}</span>}
        <BadgeEcheance echeance={echeance} clos={clos} jour={jour} court />
      </div>
      {!resume && <BarreProgression {...progression(d.id, taches)} />}
      {responsable && (
        <span className="carte-dossier__responsable">
          <Avatar nom={nomAgent(responsable)} email={responsable.email} taille="sm" /> {nomAgent(responsable)}
        </span>
      )}
    </a>
  );
}
