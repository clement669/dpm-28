/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-RELIRE — Version 0.22.1 : relire un texte collé (un message, un paragraphe d'une
 * note) avec le correcteur de l'outil : orthographe, grammaire, et, selon le profil, la charte
 * rédactionnelle de l'État (§CORRECTEUR-ZONE). Un clic sur un mot souligné propose la correction.
 */
import { useState } from "react";
import { resumeRemarques, useCorrecteur, useRemarques, ZoneCorrigee } from "../components/Correcteur";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

type Profil = "courrier" | "document" | "message";
const PROFILS: [Profil, string, string][] = [
  ["message", "Un message", "La langue seulement : orthographe, grammaire, typographie."],
  ["document", "Une note, un document", "La langue et la charte rédactionnelle de l'État."],
  ["courrier", "Un courrier", "Tout, y compris les mentions d'un courrier (recours, signataire…)."],
];

export default function Relire(_: ProprietesOutil) {
  const [texte, setTexte] = useState("");
  const [profil, setProfil] = useState<Profil>("document");
  const c = useCorrecteur();
  const remarques = useRemarques(texte, c.reglages.actif ? { profil } : null);
  const r = resumeRemarques(remarques);
  return (
    <>
      <fieldset className="fr-fieldset">
        <legend className="fr-fieldset__legend fr-text--regular">Ce texte est</legend>
        {PROFILS.map(([id, l, aide]) => (
          <div key={id} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`relire-${id}`} name="relire-profil" checked={profil === id} onChange={() => setProfil(id)} />
              <label className="fr-label" htmlFor={`relire-${id}`} title={aide}>{l}</label>
            </div>
          </div>
        ))}
      </fieldset>
      {!c.reglages.actif && <p className="fr-text--sm">Le correcteur est désactivé dans vos réglages : réactivez-le dans <a href="#/reglages">Mes réglages</a> pour relire ici.</p>}
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="relire-texte">
          Votre texte
          <span className="fr-hint-text">Collez-le ou tapez-le ; un clic sur un mot souligné propose la correction.</span>
        </label>
        <ZoneCorrigee key={profil} profil={c.reglages.actif ? profil : null} id="relire-texte" className="fr-input" rows={12} valeur={texte} onValeur={setTexte} />
      </div>
      <div className="outil-actions">
        <span className="fr-text--sm fr-mb-0">
          {!texte.trim() ? "" : remarques.length ? `${r.faute} faute${r.faute > 1 ? "s" : ""} · ${r.typo} remarque${r.typo > 1 ? "s" : ""} de typographie · ${r.style} de rédaction` : "Rien à signaler."}
        </span>
        <BoutonCopier texte={texte} libelle="Copier le texte" />
      </div>
    </>
  );
}
