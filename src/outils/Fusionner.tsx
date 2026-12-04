/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-FUSIONNER — Version 0.24.0 : plusieurs fichiers de même nature (les réponses de
 * chaque circonscription, les extractions de chaque école) en un seul tableau, colonnes alignées
 * sur leurs en-têtes (§BOITE-FUSIONNER). Pour un classeur à plusieurs feuilles, toutes ses feuilles
 * sont prises, ou la seule qu'on choisit.
 */
import { useEffect, useMemo, useState } from "react";
import { fusionnerTableaux } from "../lib/listes";
import type { FeuilleLue } from "../technique/tableurs";
import { classeur } from "../technique/xlsx";
import { Avance, Depot, ProprietesOutil, Resultat, useTravail } from "./commun";
import { ApercuTableau } from "./tableaux";
import { tailleLisible } from "../lib/documents";

interface Source {
  fichier: File;
  feuilles: FeuilleLue[];
}

export default function Fusionner({ fichiers }: ProprietesOutil) {
  const [liste, setListe] = useState<File[]>(fichiers);
  const [sources, setSources] = useState<Source[]>([]);
  const [toutesFeuilles, setToutesFeuilles] = useState(false);
  const [origine, setOrigine] = useState(true);
  const t = useTravail();

  useEffect(() => {
    void t.lancer(async (surAvance) => {
      const { lireTableauFichier } = await import("../technique/tableurs");
      const r: Source[] = [];
      for (const [i, f] of liste.entries()) {
        surAvance(`Lecture de ${f.name}…`, i / Math.max(1, liste.length));
        r.push({ fichier: f, feuilles: (await lireTableauFichier(f)).feuilles });
      }
      setSources(r);
    });
  }, [liste]); // eslint-disable-line react-hooks/exhaustive-deps

  const plusieursFeuilles = sources.some((s) => s.feuilles.length > 1);
  const fusion = useMemo(() => {
    const tableaux = sources.flatMap((s) =>
      (toutesFeuilles ? s.feuilles : s.feuilles.slice(0, 1)).map((f) => ({ nom: s.feuilles.length > 1 && toutesFeuilles ? `${s.fichier.name} › ${f.nom}` : s.fichier.name, lignes: f.lignes })),
    );
    return tableaux.length > 1 || (tableaux.length === 1 && toutesFeuilles) ? fusionnerTableaux(tableaux, origine) : null;
  }, [sources, toutesFeuilles, origine]);
  const octets = useMemo(() => (fusion ? classeur([{ nom: "Fusion", colonnes: fusion.colonnes, lignes: fusion.lignes }]) : null), [fusion]);

  if (!liste.length) return <Depot accepte={["tableau"]} plusieurs onFichiers={setListe} />;
  return (
    <>
      <ul className="image-liste">
        {liste.map((f, i) => {
          const s = sources.find((x) => x.fichier === f);
          return (
            <li key={`${f.name}-${i}`}>
              <span className="fr-icon-table-line image-liste__icone" aria-hidden="true" />
              <span className="image-liste__nom">
                {f.name}
                <span className="fr-hint-text">
                  {tailleLisible(f.size)}
                  {s ? ` · ${s.feuilles.length > 1 ? `${s.feuilles.length} feuilles, ` : ""}${Math.max(0, (s.feuilles[0]?.lignes.length ?? 1) - 1)} lignes` : ""}
                </span>
              </span>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Retirer" aria-label={`Retirer ${f.name}`} onClick={() => setListe(liste.filter((_, k) => k !== i))} />
            </li>
          );
        })}
      </ul>
      <Depot accepte={["tableau"]} plusieurs compact onFichiers={(f) => setListe([...liste, ...f])} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      <div className="fr-mt-2w">
        {plusieursFeuilles && (
          <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-1w">
            <input type="checkbox" id="fusion-feuilles" checked={toutesFeuilles} onChange={(e) => setToutesFeuilles(e.target.checked)} />
            <label className="fr-label" htmlFor="fusion-feuilles">Prendre toutes les feuilles des classeurs (sinon, la première de chacun)</label>
          </div>
        )}
        <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-2w">
          <input type="checkbox" id="fusion-origine" checked={origine} onChange={(e) => setOrigine(e.target.checked)} />
          <label className="fr-label" htmlFor="fusion-origine">Ajouter une colonne « Fichier d'origine »</label>
        </div>
      </div>
      {!fusion && sources.length === 1 && !t.occupe && <p className="fr-text--sm">Ajoutez au moins un second fichier à fusionner.</p>}
      {fusion && (
        <>
          <ApercuTableau lignes={[fusion.colonnes, ...fusion.lignes]} titre={`${fusion.lignes.length} lignes, ${fusion.colonnes.length} colonnes`} />
          {fusion.propres.some((p) => p.colonnes.length) && (
            <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w">
              <p>Des colonnes n'existent que dans un fichier : vérifiez qu'il ne s'agit pas de la même sous un autre nom.</p>
              <ul className="fr-text--sm">
                {fusion.propres.filter((p) => p.colonnes.length).map((p) => <li key={p.nom}><strong>{p.nom}</strong> : {p.colonnes.join(", ")}</li>)}
              </ul>
            </div>
          )}
          {octets && <Resultat octets={octets} nom="tableaux fusionnés.xlsx" type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />}
        </>
      )}
    </>
  );
}
