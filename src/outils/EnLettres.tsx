/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-LETTRES — Version 0.22.1 : un nombre, un montant ou une date en toutes lettres,
 * pour un arrêté ou une convention (§BOITE-LETTRES). Les deux orthographes admises : traditionnelle
 * ou rectifiée de 1990.
 */
import { useState } from "react";
import { dateEnLettres, montantEnLettres, nombreEnLettres } from "../lib/ecriture";
import { aujourdhui } from "../lib/delais";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";
import { SaisieDate } from "../components/SaisieDate";

type Mode = "nombre" | "montant" | "date";

export default function EnLettres(_: ProprietesOutil) {
  const [mode, setMode] = useState<Mode>("montant");
  const [valeur, setValeur] = useState("1 250,50");
  const [date, setDate] = useState(aujourdhui());
  const [rectifiee, setRectifiee] = useState(false);
  let resultat = "";
  let erreur = "";
  try {
    const n = Number(valeur.replace(/[\s  €]/g, "").replace(",", "."));
    if (mode === "date") resultat = date ? dateEnLettres(date, rectifiee) : "";
    else if (valeur.trim() === "" || Number.isNaN(n)) erreur = valeur.trim() ? "Ce n'est pas un nombre : écrivez par exemple « 1 250,50 »." : "";
    else resultat = mode === "montant" ? montantEnLettres(n, rectifiee) : nombreEnLettres(Math.trunc(n), rectifiee);
  } catch (e) {
    erreur = e instanceof Error ? e.message : String(e);
  }
  return (
    <>
      <fieldset className="fr-fieldset">
        <legend className="fr-fieldset__legend fr-text--regular">Écrire en toutes lettres</legend>
        {(
          [
            ["montant", "Un montant en euros"],
            ["nombre", "Un nombre"],
            ["date", "Une date"],
          ] as [Mode, string][]
        ).map(([id, l]) => (
          <div key={id} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`lettres-${id}`} name="lettres-mode" checked={mode === id} onChange={() => setMode(id)} />
              <label className="fr-label" htmlFor={`lettres-${id}`}>{l}</label>
            </div>
          </div>
        ))}
      </fieldset>
      {mode === "date" ? (
        <div className="fr-input-group" style={{ maxWidth: "16rem" }}>
          <label className="fr-label" htmlFor="lettres-date">Date</label>
          <SaisieDate id="lettres-date" remarques={false} valeur={date} onChange={setDate} />
        </div>
      ) : (
        <div className={`fr-input-group${erreur ? " fr-input-group--error" : ""}`} style={{ maxWidth: "20rem" }}>
          <label className="fr-label" htmlFor="lettres-valeur">{mode === "montant" ? "Montant (en euros)" : "Nombre entier"}</label>
          <input id="lettres-valeur" className="fr-input" inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value)} />
          {erreur && <p className="fr-error-text">{erreur}</p>}
        </div>
      )}
      <div className="fr-toggle fr-mb-2w">
        <input type="checkbox" className="fr-toggle__input" id="lettres-rectifiee" checked={rectifiee} onChange={(e) => setRectifiee(e.target.checked)} />
        <label className="fr-toggle__label" htmlFor="lettres-rectifiee">Orthographe rectifiée de 1990 (traits d'union partout : « vingt-et-un »)</label>
      </div>
      {resultat && (
        <div className="resultat-calcul" role="status">
          <p className="resultat-lettres">{resultat}</p>
          <BoutonCopier texte={resultat} />
        </div>
      )}
    </>
  );
}
