/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-BADGES — Les petits badges des dossiers : échéance, bureau, avancement, barre de progression.
 */
import { dateCourte, echeanceRelative, statutEcheance } from "../lib/dates";

export function BadgeEcheance({ echeance, clos, jour, court = false }: { echeance: number | null; clos: boolean; jour: number; court?: boolean }) {
  const statut = statutEcheance(echeance, clos, jour);
  if (statut === "aucune" || echeance === null) return court ? null : <span className="badge badge--neutre">Sans échéance</span>;
  const classe = { retard: "badge--retard", proche: "badge--proche", ok: "badge--neutre", close: "badge--neutre", aucune: "" }[statut];
  const relatif = echeanceRelative(echeance, jour);
  const texte = statut === "retard" ? `En retard · ${dateCourte(echeance, jour)}` : `${dateCourte(echeance, jour)}${statut === "proche" ? ` · ${relatif}` : ""}`;
  return (
    <span className={`badge ${classe}`} title={`Échéance : ${relatif}`}>
      <span className="fr-icon-calendar-event-line fr-icon--xs" aria-hidden="true" /> {texte}
    </span>
  );
}

export function BadgeBureau({ bureau }: { bureau: string }) {
  if (!bureau) return null;
  const classe = bureau === "1D" ? "badge--1d" : bureau === "2D" ? "badge--2d" : "badge--division";
  return <span className={`badge ${classe}`}>{bureau === "Division" ? "Division" : `Bureau ${bureau}`}</span>;
}

const CLASSES_AVANCEMENT: Record<string, string> = {
  "À faire": "badge--neutre",
  "En cours": "badge--encours",
  Terminé: "badge--termine",
  Abandonné: "badge--abandonne",
};

export function BadgeAvancement({ avancement }: { avancement: string }) {
  return <span className={`badge ${CLASSES_AVANCEMENT[avancement] ?? "badge--neutre"}`}>{avancement}</span>;
}

export function BarreProgression({ faites, total }: { faites: number; total: number }) {
  if (total === 0) return null;
  const pourcent = Math.round((faites / total) * 100);
  return (
    <div className="progression" title={`${faites} tâche(s) terminée(s) sur ${total}`}>
      <div className="progression__piste" role="progressbar" aria-valuenow={pourcent} aria-valuemin={0} aria-valuemax={100} aria-label="Tâches terminées">
        <div className="progression__barre" style={{ width: `${pourcent}%` }} />
      </div>
      <span className="progression__texte">
        {faites}/{total}
      </span>
    </div>
  );
}
