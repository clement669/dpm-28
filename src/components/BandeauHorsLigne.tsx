/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-HORS-LIGNE-BANDEAU — Lot G : le bandeau de la consultation hors ligne (logiciel pour Windows).
 *
 * Il dit ce que l'on regarde (la copie du poste, et de quand), ce qui manque (modifications, pièces
 * jointes), et propose « Réessayer » ; l'outil réessaie aussi seul toutes les 30 secondes (App.tsx,
 * §POSTE-HORS-LIGNE).
 */
import { useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";

/** L'événement que le bouton « Réessayer » envoie à la coquille de l'outil (App.tsx). */
export const EVENEMENT_REESSAYER = "dpm-reessayer-connexion";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « aujourd'hui à 15 h 02 », « hier à 9 h 30 », « le 3 décembre à 17 h 10 ». */
export function dateDeLaCopie(ms: number, maintenant = new Date()): string {
  const d = new Date(ms);
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(maintenant) - jour(d)) / 86400000);
  const quand = ecart === 0 ? "aujourd'hui" : ecart === 1 ? "hier" : `le ${d.getDate() === 1 ? "1er" : d.getDate()} ${MOIS[d.getMonth()]}${d.getFullYear() !== maintenant.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
  return `${quand} à ${heure}`;
}

export function BandeauHorsLigne() {
  const { horsLigne } = useMagasin();
  const [essai, setEssai] = useState(false);
  useEffect(() => {
    if (!essai) return;
    const t = window.setTimeout(() => setEssai(false), 4000);
    return () => window.clearTimeout(t);
  }, [essai]);
  if (!horsLigne) return null;
  return (
    <div className="bandeau-hors-ligne" role="status">
      <span className="bandeau-hors-ligne__icone fr-icon-wifi-line" aria-hidden="true" />
      <p className="bandeau-hors-ligne__texte">
        <strong>Hors ligne.</strong> Vous consultez la copie gardée sur ce poste, {dateDeLaCopie(horsLigne)}. Les modifications et les pièces jointes reviendront avec le réseau ; l'outil réessaie seul toutes les 30 secondes.
      </p>
      <button
        type="button"
        className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-refresh-line fr-btn--icon-left"
        disabled={essai}
        onClick={() => {
          setEssai(true);
          window.dispatchEvent(new Event(EVENEMENT_REESSAYER));
        }}
      >
        {essai ? "Nouvel essai…" : "Réessayer"}
      </button>
    </div>
  );
}
