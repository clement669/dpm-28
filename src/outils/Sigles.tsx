/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-SIGLES — Version 0.22.1 : les sigles de l'Éducation nationale, dans les deux sens
 * (le sigle ou les mots), d'après le lexique du correcteur (§REDACTION-SIGLES). La charte
 * rédactionnelle de l'État demande de développer un sigle à sa première apparition : le bouton
 * copie « signification (SIGLE) ».
 */
import { useState } from "react";
import { normaliser } from "../donnees/valeurs";
import { LEXIQUE_SIGLES } from "../lib/redaction";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

export default function Sigles(_: ProprietesOutil) {
  const [requete, setRequete] = useState("");
  const q = normaliser(requete);
  const liste = Object.entries(LEXIQUE_SIGLES)
    .filter(([s, sens]) => !q || normaliser(s).includes(q) || normaliser(sens).includes(q))
    .sort(([a], [b]) => (normaliser(a).startsWith(q) ? 0 : 1) - (normaliser(b).startsWith(q) ? 0 : 1) || a.localeCompare(b, "fr"));
  return (
    <>
      <div className="fr-search-bar fr-mb-2w" role="search">
        <label className="fr-label" htmlFor="sigles-recherche">Rechercher un sigle ou des mots</label>
        <input id="sigles-recherche" className="fr-input" type="search" placeholder="DASEN, conseiller pédagogique…" value={requete} onChange={(e) => setRequete(e.target.value)} />
      </div>
      <p className="fr-text--xs texte-discret">{liste.length} sigle{liste.length > 1 ? "s" : ""} · la charte rédactionnelle de l'État demande de développer un sigle à sa première apparition.</p>
      <ul className="releve__liste sigles-liste">
        {liste.map(([s, sens]) => (
          <li key={s}>
            <span className="releve__valeur">{s}</span>
            <span className="sigles-liste__sens">
              {sens}
              <BoutonCopier texte={`${sens} (${s})`} libelle="Copier" />
            </span>
          </li>
        ))}
      </ul>
      {!liste.length && <p className="fr-text--sm">Ce sigle n'est pas dans le lexique de l'outil.</p>}
    </>
  );
}
