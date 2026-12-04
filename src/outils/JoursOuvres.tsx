/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-OUVRES — Version 0.22.1 : les jours ouvrés entre deux dates, bornes comprises,
 * jours fériés et vacances scolaires de la zone B pris en compte (§BOITE-JOURS-OUVRES).
 */
import { useState } from "react";
import { ajouterJours, aujourdhui, compterJours, dateLongue } from "../lib/delais";
import { useVacances } from "../technique/calendrierScolaire";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

export default function JoursOuvres(_: ProprietesOutil) {
  const [debut, setDebut] = useState(aujourdhui());
  const [fin, setFin] = useState(ajouterJours(aujourdhui(), 30));
  const vacances = useVacances();
  const r = debut && fin ? compterJours(debut, fin, vacances) : null;
  const phrase = r ? `Du ${dateLongue(debut <= fin ? debut : fin)} au ${dateLongue(debut <= fin ? fin : debut)} : ${r.ouvres} jour${r.ouvres > 1 ? "s" : ""} ouvré${r.ouvres > 1 ? "s" : ""} (${r.calendaires} jours calendaires).` : "";
  return (
    <>
      <div className="outil-reglages outil-reglages--colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="ouvres-debut">Du (compris)</label>
          <input id="ouvres-debut" className="fr-input" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="ouvres-fin">Au (compris)</label>
          <input id="ouvres-fin" className="fr-input" type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
        </div>
      </div>
      {r && (
        <div className="resultat-calcul" role="status">
          <p className="resultat-calcul__chiffre">
            {r.ouvres} <span>jour{r.ouvres > 1 ? "s" : ""} ouvré{r.ouvres > 1 ? "s" : ""}</span>
          </p>
          <ul className="resultat-calcul__details">
            <li>{r.calendaires} jours calendaires, dont {r.weekEnds} jours de week-end</li>
            <li>
              {r.feries.length
                ? `${r.feries.length} jour${r.feries.length > 1 ? "s" : ""} férié${r.feries.length > 1 ? "s" : ""} en semaine : ${r.feries.map((f) => `${f.nom} (${new Date(`${f.date}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })})`).join(", ")}`
                : "Aucun jour férié en semaine"}
            </li>
            <li>
              {r.ouvresEnVacances
                ? `${r.ouvresEnVacances} jour${r.ouvresEnVacances > 1 ? "s" : ""} ouvré${r.ouvresEnVacances > 1 ? "s" : ""} pendant les vacances scolaires (zone B) : ${r.ouvres - r.ouvresEnVacances} hors vacances`
                : "Aucun jour pendant les vacances scolaires (zone B)"}
            </li>
          </ul>
          <BoutonCopier texte={phrase} libelle="Copier le résultat" />
        </div>
      )}
    </>
  );
}
