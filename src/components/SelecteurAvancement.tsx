/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AVANCEMENT-SELECTEUR — Le choix de l'avancement, et le cercle qui se vide pendant les 3 secondes d'annulation.
 */
import { CSSProperties } from "react";
import { Attente, DELAI_ANNULATION_MS } from "../lib/differe";
import { AVANCEMENTS } from "../lib/referentiels";

const ICONES: Record<string, string> = {
  "À faire": "fr-icon-circle-line",
  "En cours": "fr-icon-play-circle-line",
  Terminé: "fr-icon-checkbox-circle-fill",
  Abandonné: "fr-icon-close-circle-line",
};

/**
 * Cercle qui se vide pendant le délai d'annulation ; un clic annule le changement.
 * L'animation part du temps déjà écoulé (si l'écran est redessiné en cours de route).
 */
export function CercleAnnulation({ attente, onAnnuler, libelle }: { attente: Attente<string>; onAnnuler: () => void; libelle?: string }) {
  const ecoule = Math.min(DELAI_ANNULATION_MS, Date.now() - attente.depuis);
  const style = { "--duree": `${DELAI_ANNULATION_MS}ms`, "--retard": `-${ecoule}ms` } as CSSProperties;
  return (
    <button
      key={attente.depuis}
      type="button"
      className="cercle-annulation"
      style={style}
      onClick={onAnnuler}
      title="Annuler ce changement"
      aria-label={libelle ?? `Annuler le passage à « ${attente.cible} »`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle className="cercle-annulation__fond" cx="12" cy="12" r="10" />
        <circle className="cercle-annulation__reste" cx="12" cy="12" r="10" />
      </svg>
      <span className="cercle-annulation__croix" aria-hidden="true">×</span>
    </button>
  );
}

interface Props {
  valeur: string;
  attente?: Attente<string>;
  onChoisir: (v: string) => void;
  onAnnuler: () => void;
  compact?: boolean;
  desactive?: boolean;
  libelle: string;
}

/** Choix de l'avancement : quatre boutons, la valeur affichée est celle demandée. */
export function SelecteurAvancement({ valeur, attente, onChoisir, onAnnuler, compact = false, desactive = false, libelle }: Props) {
  const affichee = attente?.cible ?? valeur;
  return (
    <div className={`avancement ${compact ? "avancement--compact" : ""}`}>
      <div className="avancement__choix" role="radiogroup" aria-label={libelle}>
        {AVANCEMENTS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={affichee === a}
            disabled={desactive}
            className={`avancement__option avancement__option--${a === "À faire" ? "afaire" : a === "En cours" ? "encours" : a === "Terminé" ? "termine" : "abandonne"}`}
            onClick={() => onChoisir(a)}
            title={a}
          >
            <span className={`${ICONES[a]} fr-icon--sm`} aria-hidden="true" />
            {compact ? <span className="fr-sr-only">{a}</span> : <span>{a}</span>}
          </button>
        ))}
      </div>
      <span className="avancement__annulation">{attente && <CercleAnnulation attente={attente} onAnnuler={onAnnuler} />}</span>
    </div>
  );
}
