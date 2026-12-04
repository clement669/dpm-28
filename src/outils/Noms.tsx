/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-NOMS — Version 0.22.1 : une liste (une ligne par élément) mise au même format, triée
 * et dédoublonnée au besoin. Deux modes (0.22.2) : des noms de personnes (nom de famille reconnu,
 * §BOITE-NOMS), ou une autre liste (communes, écoles, adresses : §BOITE-LISTE). Les doublons sont
 * repérés sans tenir compte des accents, des majuscules ni des espaces en trop.
 */
import { useMemo, useState } from "react";
import { normaliser } from "../donnees/valeurs";
import { Casse, FormatNom, mettreEnForme, uniformiserNom } from "../lib/ecriture";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

const FORMATS: [FormatNom, string][] = [
  ["Prénom NOM", "Marie DUPONT"],
  ["NOM Prénom", "DUPONT Marie"],
  ["Prénom Nom", "Marie Dupont"],
  ["Nom Prénom", "Dupont Marie"],
];
const CASSES: [Casse, string][] = [
  ["mots", "Initiale à chaque mot (Saint-Georges-sur-Eure)"],
  ["majuscules", "Tout en capitales (SAINT-GEORGES-SUR-EURE)"],
  ["minuscules", "Tout en minuscules"],
  ["phrase", "Initiale à la ligne seulement (École des tilleuls)"],
  ["telle", "Sans changement (espaces en trop retirés)"],
];

export default function Noms(_: ProprietesOutil) {
  const [mode, setMode] = useState<"personnes" | "autre">("personnes");
  const [liste, setListe] = useState("");
  const [format, setFormat] = useState<FormatNom>("Prénom NOM");
  const [ordre, setOrdre] = useState<"nom-prenom" | "prenom-nom">("prenom-nom");
  const [casse, setCasse] = useState<Casse>("mots");
  const [trier, setTrier] = useState(false);
  const [dedoublonner, setDedoublonner] = useState(true);
  const { sortie, retires } = useMemo(() => {
    let l = liste
      .split(/\r?\n/)
      .map((x) => (mode === "personnes" ? uniformiserNom(x, format, ordre) : mettreEnForme(x, casse)))
      .filter(Boolean);
    const avant = l.length;
    if (dedoublonner) {
      const vus = new Set<string>();
      l = l.filter((x) => {
        const cle = normaliser(x);
        if (vus.has(cle)) return false;
        vus.add(cle);
        return true;
      });
    }
    if (trier) l = [...l].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
    return { sortie: l, retires: avant - l.length };
  }, [liste, mode, format, ordre, casse, trier, dedoublonner]);

  return (
    <>
      <fieldset className="fr-fieldset">
        <legend className="fr-fieldset__legend fr-text--regular">La liste contient</legend>
        {(
          [
            ["personnes", "Des noms de personnes"],
            ["autre", "Autre chose (communes, écoles, adresses…)"],
          ] as ["personnes" | "autre", string][]
        ).map(([id, l]) => (
          <div key={id} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`liste-${id}`} name="liste-mode" checked={mode === id} onChange={() => setMode(id)} />
              <label className="fr-label" htmlFor={`liste-${id}`}>{l}</label>
            </div>
          </div>
        ))}
      </fieldset>
      <div className="outil-colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-liste">Votre liste<span className="fr-hint-text">Une ligne par élément, collée d'Excel, d'un courriel…</span></label>
          <textarea id="noms-liste" className="fr-input" rows={12} value={liste} placeholder={mode === "personnes" ? "DUPONT Marie\njean-pierre martin\nMme Léa DURAND" : "SAINT-GEORGES-SUR-EURE\nlucé\nLuce\nchartres"} onChange={(e) => setListe(e.target.value)} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-sortie">
            Résultat
            <span className="fr-hint-text">
              {sortie.length} ligne{sortie.length > 1 ? "s" : ""}
              {retires > 0 ? ` · ${retires} doublon${retires > 1 ? "s" : ""} retiré${retires > 1 ? "s" : ""}` : ""}
            </span>
          </label>
          <textarea id="noms-sortie" className="fr-input" rows={12} readOnly value={sortie.join("\n")} />
        </div>
      </div>
      <div className="outil-reglages outil-reglages--colonnes fr-mt-2w">
        {mode === "personnes" ? (
          <>
            <div className="fr-select-group fr-mb-0">
              <label className="fr-label" htmlFor="noms-format">Format voulu</label>
              <select id="noms-format" className="fr-select" value={format} onChange={(e) => setFormat(e.target.value as FormatNom)}>
                {FORMATS.map(([f, ex]) => <option key={f} value={f}>{ex}</option>)}
              </select>
            </div>
            <div className="fr-select-group fr-mb-0">
              <label className="fr-label" htmlFor="noms-ordre">Sans capitales, la liste donne<span className="fr-hint-text">Un nom en capitales est toujours reconnu.</span></label>
              <select id="noms-ordre" className="fr-select" value={ordre} onChange={(e) => setOrdre(e.target.value as "nom-prenom" | "prenom-nom")}>
                <option value="prenom-nom">le prénom, puis le nom</option>
                <option value="nom-prenom">le nom, puis le prénom</option>
              </select>
            </div>
          </>
        ) : (
          <div className="fr-select-group fr-mb-0">
            <label className="fr-label" htmlFor="liste-casse">Écriture voulue</label>
            <select id="liste-casse" className="fr-select" value={casse} onChange={(e) => setCasse(e.target.value as Casse)}>
              {CASSES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
            </select>
          </div>
        )}
      </div>
      <div className="outil-actions">
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="noms-trier" checked={trier} onChange={(e) => setTrier(e.target.checked)} />
          <label className="fr-label" htmlFor="noms-trier">Trier</label>
        </div>
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="noms-doublons" checked={dedoublonner} onChange={(e) => setDedoublonner(e.target.checked)} />
          <label className="fr-label" htmlFor="noms-doublons">Retirer les doublons (accents et majuscules ignorés)</label>
        </div>
        <BoutonCopier texte={sortie.join("\n")} libelle="Copier la liste" secondaire={false} />
      </div>
    </>
  );
}
