/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-COMPTER — Version 0.22.1 : mots, caractères, phrases d'un texte, et ce qu'il reste
 * avant la limite d'un formulaire (« 1 500 caractères espaces compris »).
 */
import { useState } from "react";
import { compter } from "../lib/ecriture";
import type { ProprietesOutil } from "./commun";

const nb = (n: number) => n.toLocaleString("fr-FR");

export default function Compter(_: ProprietesOutil) {
  const [texte, setTexte] = useState("");
  const [limite, setLimite] = useState("");
  const [unite, setUnite] = useState<"caracteres" | "sansEspaces" | "mots">("caracteres");
  const c = compter(texte);
  const max = Number(limite.replace(/\s/g, "")) || 0;
  const reste = max ? max - c[unite] : 0;
  return (
    <>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="compter-texte">Votre texte</label>
        <textarea id="compter-texte" className="fr-input" rows={10} value={texte} onChange={(e) => setTexte(e.target.value)} />
      </div>
      <ul className="compteurs" role="status">
        <li><strong>{nb(c.mots)}</strong> mot{c.mots > 1 ? "s" : ""}</li>
        <li><strong>{nb(c.caracteres)}</strong> caractères, espaces compris</li>
        <li><strong>{nb(c.sansEspaces)}</strong> sans les espaces</li>
        <li><strong>{nb(c.phrases)}</strong> phrase{c.phrases > 1 ? "s" : ""}</li>
        <li><strong>{nb(c.paragraphes)}</strong> paragraphe{c.paragraphes > 1 ? "s" : ""}</li>
        <li><strong>{c.lecture}</strong> min de lecture</li>
      </ul>
      <div className="outil-reglages outil-reglages--colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="compter-limite">Limite à respecter (facultatif)</label>
          <input id="compter-limite" className="fr-input" inputMode="numeric" placeholder="1 500" value={limite} onChange={(e) => setLimite(e.target.value)} />
        </div>
        <div className="fr-select-group fr-mb-0">
          <label className="fr-label" htmlFor="compter-unite">En</label>
          <select id="compter-unite" className="fr-select" value={unite} onChange={(e) => setUnite(e.target.value as typeof unite)}>
            <option value="caracteres">caractères, espaces compris</option>
            <option value="sansEspaces">caractères, sans les espaces</option>
            <option value="mots">mots</option>
          </select>
        </div>
      </div>
      {max > 0 && (
        <p className={`fr-mt-2w ${reste < 0 ? "fr-error-text" : "fr-valid-text"}`} role="status">
          {reste >= 0 ? `Il reste ${nb(reste)} ${unite === "mots" ? "mots" : "caractères"}.` : `${nb(-reste)} ${unite === "mots" ? "mots" : "caractères"} de trop.`}
        </p>
      )}
    </>
  );
}
