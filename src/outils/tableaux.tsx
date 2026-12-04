/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-TABLEAUX-COMMUN — Version 0.24.0 : les pièces communes aux outils qui partent d'un
 * tableau (Excel ou CSV) : lecture du fichier, choix de la feuille, aperçu des premières lignes.
 */
import { useEffect, useState } from "react";
import type { TableauLu } from "../technique/tableurs";
import { lettre } from "../technique/xlsx";
import { messageErreur } from "./commun";

/** Le fichier lu (§BOITE-TABLEURS), avec son erreur éventuelle, dite en clair. */
export function useTableauFichier(fichier: File | null) {
  const [lu, setLu] = useState<TableauLu | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    setLu(null);
    setErreur("");
    if (!fichier) return;
    let actif = true;
    void import("../technique/tableurs")
      .then(({ lireTableauFichier }) => lireTableauFichier(fichier))
      .then((t) => actif && setLu(t))
      .catch((e) => actif && setErreur(e instanceof Error && !/Le traitement/.test(e.message) ? e.message : messageErreur(e)));
    return () => {
      actif = false;
    };
  }, [fichier]);
  return { lu, erreur };
}

export function ChoixFeuille({ lu, feuille, onFeuille, id }: { lu: TableauLu; feuille: number; onFeuille: (n: number) => void; id: string }) {
  if (lu.feuilles.length < 2) return null;
  return (
    <div className="fr-select-group">
      <label className="fr-label" htmlFor={id}>Feuille</label>
      <select id={id} className="fr-select" value={feuille} onChange={(e) => onFeuille(Number(e.target.value))}>
        {lu.feuilles.map((f, i) => (
          <option key={i} value={i}>
            {f.nom} ({f.lignes.length} ligne{f.lignes.length > 1 ? "s" : ""})
          </option>
        ))}
      </select>
    </div>
  );
}

/** Les premières lignes d'un tableau, pour vérifier d'un coup d'œil qu'il est bien lu. */
export function ApercuTableau({ lignes, entete = true, max = 6, titre = "Aperçu" }: { lignes: string[][]; entete?: boolean; max?: number; titre?: string }) {
  const largeur = Math.min(12, Math.max(0, ...lignes.slice(0, max + 1).map((l) => l.length)));
  if (!lignes.length) return <p className="fr-text--sm">Ce tableau est vide.</p>;
  const tete = entete ? lignes[0] : Array.from({ length: largeur }, (_, i) => lettre(i));
  const corps = lignes.slice(entete ? 1 : 0, (entete ? 1 : 0) + max);
  const reste = lignes.length - (entete ? 1 : 0) - corps.length;
  return (
    <div className="apercu-tableau">
      <p className="fr-text--xs texte-discret fr-mb-1v">{titre}</p>
      <div className="apercu-tableau__defile" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {Array.from({ length: largeur }, (_, i) => (
                <th key={i} scope="col">{tete[i] ?? ""}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {corps.map((l, j) => (
              <tr key={j}>
                {Array.from({ length: largeur }, (_, i) => (
                  <td key={i}>{l[i] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {reste > 0 && <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0">… et {reste} ligne{reste > 1 ? "s" : ""} de plus.</p>}
    </div>
  );
}
