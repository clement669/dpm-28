/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-COMPARER — Version 0.24.0 : deux listes collées (une colonne d'Excel, une liste de
 * réponses, les destinataires d'un courriel…), comparées sans tenir compte des accents ni des
 * majuscules (§BOITE-COMPARER). Exemple : les écoles qui n'ont pas encore répondu.
 */
import { useMemo, useState } from "react";
import { comparerListes, elementsDe } from "../lib/listes";
import { classeur, telecharger } from "../technique/xlsx";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

export default function Comparer(_: ProprietesOutil) {
  const [nomA, setNomA] = useState("Liste A");
  const [nomB, setNomB] = useState("Liste B");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const la = useMemo(() => elementsDe(a), [a]);
  const lb = useMemo(() => elementsDe(b), [b]);
  const r = useMemo(() => comparerListes(la, lb), [la, lb]);
  const pret = la.length > 0 && lb.length > 0;

  const colonnes: [string, string[], string][] = [
    [`Seulement dans « ${nomA} »`, r.seulementA, "fr-icon-arrow-left-line"],
    ["Dans les deux", r.communs, "fr-icon-check-line"],
    [`Seulement dans « ${nomB} »`, r.seulementB, "fr-icon-arrow-right-line"],
  ];
  const exporter = () => {
    const max = Math.max(...colonnes.map((c) => c[1].length));
    telecharger(classeur([{ nom: "Comparaison", colonnes: colonnes.map((c) => c[0]), lignes: Array.from({ length: max }, (_, i) => colonnes.map((c) => c[1][i] ?? "")) }]), "comparaison.xlsx");
  };

  return (
    <>
      <p className="fr-text--sm texte-discret">Collez un élément par ligne (une colonne copiée depuis Excel convient). Accents, majuscules et espaces en trop ne comptent pas.</p>
      <div className="comparer-listes">
        {(
          [
            [nomA, setNomA, a, setA, la.length, "a"],
            [nomB, setNomB, b, setB, lb.length, "b"],
          ] as const
        ).map(([nom, setNom, valeur, setValeur, n, id]) => (
          <div key={id} className="fr-input-group">
            <input className="comparer-listes__nom" aria-label="Nom de la liste" value={nom} onChange={(e) => setNom(e.target.value)} />
            <textarea className="fr-input" rows={8} aria-label={`Éléments de « ${nom} »`} value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder={id === "a" ? "Toutes les écoles…" : "Les écoles qui ont répondu…"} />
            <p className="fr-hint-text fr-mt-1v">{n} élément{n > 1 ? "s" : ""}</p>
          </div>
        ))}
      </div>
      {pret && (
        <>
          <div className="comparer-resultats">
            {colonnes.map(([titre, liste, icone]) => (
              <section key={titre} className="comparer-resultats__colonne">
                <h3 className="fr-text--md fr-mb-1w">
                  <span className={`${icone} fr-icon--sm`} aria-hidden="true" /> {titre} <span className="fr-badge fr-badge--sm fr-badge--no-icon">{liste.length}</span>
                </h3>
                {liste.length ? (
                  <>
                    <ul className="comparer-resultats__liste">
                      {liste.slice(0, 200).map((x) => <li key={x}>{x}</li>)}
                    </ul>
                    {liste.length > 200 && <p className="fr-hint-text">… et {liste.length - 200} de plus (dans la copie et l'export).</p>}
                    <BoutonCopier texte={liste.join("\n")} />
                  </>
                ) : (
                  <p className="fr-text--sm texte-discret">Aucun.</p>
                )}
              </section>
            ))}
          </div>
          {(r.repetesA > 0 || r.repetesB > 0) && (
            <p className="fr-text--sm texte-discret">
              Doublons ignorés : {r.repetesA} dans « {nomA} », {r.repetesB} dans « {nomB} ».
            </p>
          )}
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-download-line fr-btn--icon-left" onClick={exporter}>Télécharger en Excel</button>
        </>
      )}
    </>
  );
}
