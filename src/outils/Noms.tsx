/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-NOMS — Version 0.22.1 : une liste de noms (une personne par ligne) mise au même
 * format, triée et dédoublonnée au besoin (§BOITE-NOMS).
 */
import { useMemo, useState } from "react";
import { normaliser } from "../donnees/valeurs";
import { FormatNom, uniformiserNom } from "../lib/ecriture";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

const FORMATS: FormatNom[] = ["NOM Prénom", "Prénom NOM", "Nom Prénom", "Prénom Nom"];

export default function Noms(_: ProprietesOutil) {
  const [liste, setListe] = useState("");
  const [format, setFormat] = useState<FormatNom>("Prénom NOM");
  const [ordre, setOrdre] = useState<"nom-prenom" | "prenom-nom">("prenom-nom");
  const [trier, setTrier] = useState(false);
  const [dedoublonner, setDedoublonner] = useState(true);
  const sortie = useMemo(() => {
    let l = liste.split(/\r?\n/).map((x) => uniformiserNom(x, format, ordre)).filter(Boolean);
    if (dedoublonner) {
      const vus = new Set<string>();
      l = l.filter((x) => (vus.has(normaliser(x)) ? false : (vus.add(normaliser(x)), true)));
    }
    if (trier) l = [...l].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
    return l;
  }, [liste, format, ordre, trier, dedoublonner]);
  return (
    <>
      <div className="outil-colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-liste">Votre liste<span className="fr-hint-text">Une personne par ligne, collée d'Excel, d'un courriel…</span></label>
          <textarea id="noms-liste" className="fr-input" rows={12} value={liste} placeholder={"DUPONT Marie\njean-pierre martin\nMme Léa DURAND"} onChange={(e) => setListe(e.target.value)} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-sortie">Résultat<span className="fr-hint-text">{sortie.length} nom{sortie.length > 1 ? "s" : ""}</span></label>
          <textarea id="noms-sortie" className="fr-input" rows={12} readOnly value={sortie.join("\n")} />
        </div>
      </div>
      <div className="outil-reglages outil-reglages--colonnes fr-mt-2w">
        <div className="fr-select-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-format">Format voulu</label>
          <select id="noms-format" className="fr-select" value={format} onChange={(e) => setFormat(e.target.value as FormatNom)}>
            {FORMATS.map((f) => <option key={f} value={f}>{f === "NOM Prénom" ? "DUPONT Marie" : f === "Prénom NOM" ? "Marie DUPONT" : f === "Nom Prénom" ? "Dupont Marie" : "Marie Dupont"}</option>)}
          </select>
        </div>
        <div className="fr-select-group fr-mb-0">
          <label className="fr-label" htmlFor="noms-ordre">Sans capitales, la liste donne<span className="fr-hint-text">Un nom en capitales est toujours reconnu.</span></label>
          <select id="noms-ordre" className="fr-select" value={ordre} onChange={(e) => setOrdre(e.target.value as "nom-prenom" | "prenom-nom")}>
            <option value="prenom-nom">le prénom, puis le nom</option>
            <option value="nom-prenom">le nom, puis le prénom</option>
          </select>
        </div>
      </div>
      <div className="outil-actions">
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="noms-trier" checked={trier} onChange={(e) => setTrier(e.target.checked)} />
          <label className="fr-label" htmlFor="noms-trier">Trier</label>
        </div>
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="noms-doublons" checked={dedoublonner} onChange={(e) => setDedoublonner(e.target.checked)} />
          <label className="fr-label" htmlFor="noms-doublons">Retirer les doublons</label>
        </div>
        <BoutonCopier texte={sortie.join("\n")} libelle="Copier la liste" secondaire={false} />
      </div>
    </>
  );
}
