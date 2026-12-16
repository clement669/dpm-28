/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-ECHEANCE — Version 0.22.1 : une échéance (« deux mois à compter de la
 * notification », « au plus tard 15 jours avant la commission »), reportée au besoin au jour ouvré
 * (§BOITE-ECHEANCE), à copier ou à mettre dans son agenda.
 */
import { useState } from "react";
import { aujourdhui, calculerEcheance, dateLongue, Unite } from "../lib/delais";
import { calendrierIcs } from "../lib/ics";
import { telecharger } from "../technique/xlsx";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";
import { SaisieDate } from "../components/SaisieDate";

const UNITES: [Unite, string][] = [
  ["jours", "jours"],
  ["jours-ouvres", "jours ouvrés"],
  ["semaines", "semaines"],
  ["mois", "mois"],
];
const jourGrist = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 1000;

export default function Echeance(_: ProprietesOutil) {
  const [depart, setDepart] = useState(aujourdhui());
  const [nombre, setNombre] = useState(2);
  const [unite, setUnite] = useState<Unite>("mois");
  const [sens, setSens] = useState<"apres" | "avant">("apres");
  const [reporter, setReporter] = useState(true);
  const [titre, setTitre] = useState("Échéance");
  const e = depart && nombre >= 0 ? calculerEcheance(depart, nombre, unite, sens, reporter && unite !== "jours-ouvres") : null;
  const libelle = `${nombre} ${UNITES.find((u) => u[0] === unite)![1]} ${sens === "apres" ? "après" : "avant"} le ${dateLongue(depart)}`;
  return (
    <>
      <div className="outil-reglages outil-reglages--colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="echeance-depart">Date de départ<span className="fr-hint-text">Notification, réception, commission…</span></label>
          <SaisieDate id="echeance-depart" remarques={false} valeur={depart} onChange={setDepart} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="echeance-nombre">Délai</label>
          <input id="echeance-nombre" className="fr-input" type="number" min={0} max={9999} value={nombre} onChange={(x) => setNombre(Math.max(0, Number(x.target.value) || 0))} />
        </div>
        <div className="fr-select-group fr-mb-0">
          <label className="fr-label" htmlFor="echeance-unite">En</label>
          <select id="echeance-unite" className="fr-select" value={unite} onChange={(x) => setUnite(x.target.value as Unite)}>
            {UNITES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
          </select>
        </div>
      </div>
      <fieldset className="fr-fieldset fr-mt-2w">
        <legend className="fr-fieldset__legend fr-text--regular">Sens</legend>
        {(
          [
            ["apres", "Après la date de départ (un délai qui court)"],
            ["avant", "Avant la date de départ (« au plus tard … avant »)"],
          ] as ["apres" | "avant", string][]
        ).map(([id, l]) => (
          <div key={id} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`echeance-${id}`} name="echeance-sens" checked={sens === id} onChange={() => setSens(id)} />
              <label className="fr-label" htmlFor={`echeance-${id}`}>{l}</label>
            </div>
          </div>
        ))}
      </fieldset>
      {unite !== "jours-ouvres" && (
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="echeance-report" checked={reporter} onChange={(x) => setReporter(x.target.checked)} />
          <label className="fr-label" htmlFor="echeance-report">
            Si l'échéance tombe un samedi, un dimanche ou un jour férié, la {sens === "apres" ? "reporter au jour ouvré suivant" : "ramener au jour ouvré précédent"}
          </label>
        </div>
      )}
      {e && (
        <div className="resultat-calcul" role="status">
          <p className="resultat-calcul__chiffre">{dateLongue(e.date)}</p>
          <p className="resultat-calcul__note">
            {libelle}
            {unite === "jours" || unite === "semaines" ? " (les jours se comptent à partir du lendemain)" : unite === "mois" ? " (de date à date)" : ""}.
            {e.avantReport && ` Le ${dateLongue(e.avantReport)} tombe un ${e.raison === "samedi" || e.raison === "dimanche" ? e.raison : `jour férié (${e.raison})`} : ${sens === "apres" ? "reportée au jour ouvré suivant" : "ramenée au jour ouvré précédent"}.`}
          </p>
          <div className="outil-actions fr-my-0">
            <BoutonCopier texte={dateLongue(e.date)} libelle="Copier la date" />
            <input className="fr-input fr-input--sm outil-titre-agenda" aria-label="Titre dans l'agenda" value={titre} onChange={(x) => setTitre(x.target.value)} />
            <button
              type="button"
              className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-calendar-event-line fr-btn--icon-left"
              onClick={() => telecharger(new TextEncoder().encode(calendrierIcs([{ uid: `echeance-${Date.now()}@pilotage-dpm`, titre: titre.trim() || "Échéance", jour: jourGrist(e.date), description: `${libelle}.` }], titre.trim() || "Échéance")), "Échéance.ics", "text/calendar;charset=utf-8")}
            >
              Mettre dans mon agenda
            </button>
          </div>
        </div>
      )}
      <p className="fr-text--xs texte-discret">Un calcul d'usage, pour s'organiser : pour un délai de recours ou de procédure, le texte qui le fixe fait foi.</p>
    </>
  );
}
