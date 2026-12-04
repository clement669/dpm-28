/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-AGE — Version 0.22.1 : l'âge à une date (au 31 décembre de l'année, pour la
 * scolarisation, par exemple) et le jour et la semaine d'une date.
 */
import { useState } from "react";
import { age, aujourdhui, dateLongue, semaineIso } from "../lib/delais";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 && !mot.endsWith("s") ? "s" : ""}`;

export default function AgeSemaine(_: ProprietesOutil) {
  const [naissance, setNaissance] = useState("");
  const [le, setLe] = useState(`${new Date().getFullYear()}-12-31`);
  const [jour, setJour] = useState(aujourdhui());
  const a = naissance && le && naissance <= le ? age(naissance, le) : null;
  const s = jour ? semaineIso(jour) : null;
  const texteAge = a ? `${pluriel(a.ans, "an")}${a.mois ? `, ${a.mois} mois` : ""}${a.jours ? ` et ${pluriel(a.jours, "jour")}` : ""}` : "";
  return (
    <>
      <h3 className="fr-h6 fr-mb-1w">Âge à une date</h3>
      <div className="outil-reglages outil-reglages--colonnes">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="age-naissance">Date de naissance</label>
          <input id="age-naissance" className="fr-input" type="date" value={naissance} onChange={(e) => setNaissance(e.target.value)} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label" htmlFor="age-le">Âge au<span className="fr-hint-text">Le 31 décembre, pour l'âge d'entrée à l'école.</span></label>
          <input id="age-le" className="fr-input" type="date" value={le} onChange={(e) => setLe(e.target.value)} />
        </div>
      </div>
      {a && (
        <div className="resultat-calcul" role="status">
          <p className="resultat-calcul__chiffre">{texteAge}</p>
          <p className="resultat-calcul__note">au {dateLongue(le)}</p>
          <BoutonCopier texte={texteAge} />
        </div>
      )}
      <h3 className="fr-h6 fr-mt-4w fr-mb-1w">Jour et semaine</h3>
      <div className="fr-input-group" style={{ maxWidth: "16rem" }}>
        <label className="fr-label" htmlFor="semaine-jour">Date</label>
        <input id="semaine-jour" className="fr-input" type="date" value={jour} onChange={(e) => setJour(e.target.value)} />
      </div>
      {s && (
        <div className="resultat-calcul" role="status">
          <p className="resultat-calcul__chiffre">
            Semaine {s.semaine} <span>{s.annee !== Number(jour.slice(0, 4)) ? `de ${s.annee}` : ""}</span>
          </p>
          <p className="resultat-calcul__note fr-mb-0">{dateLongue(jour).replace(/^./, (c) => c.toUpperCase())}</p>
        </div>
      )}
    </>
  );
}
