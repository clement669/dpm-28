/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-DEDOUBLONNER — Version 0.24.0 : les lignes en double d'un tableau, repérées sur les
 * colonnes choisies (toutes par défaut), aux accents et majuscules près (§BOITE-DEDOUBLONNER). Le
 * classeur produit garde les lignes uniques, et une seconde feuille liste les lignes retirées avec
 * la ligne gardée à leur place : rien ne disparaît sans trace.
 */
import { useMemo, useState } from "react";
import { dedoublonner, ressembleAEntete } from "../lib/listes";
import { sansExtension } from "../technique/tableurs";
import { classeur, lettre } from "../technique/xlsx";
import { Depot, FichierChoisi, ProprietesOutil, Resultat } from "./commun";
import { ApercuTableau, ChoixFeuille, useTableauFichier } from "./tableaux";

export default function Dedoublonner({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [feuille, setFeuille] = useState(0);
  const [entete, setEntete] = useState<boolean | null>(null);
  const [colonnes, setColonnes] = useState<Set<number>>(new Set());
  const { lu, erreur } = useTableauFichier(fichier);
  const lignes = lu?.feuilles[feuille]?.lignes ?? [];
  const avecEntete = entete ?? ressembleAEntete(lignes[0]);
  const largeur = Math.max(0, ...lignes.map((l) => l.length));
  const noms = Array.from({ length: largeur }, (_, i) => (avecEntete ? lignes[0]?.[i] || `Colonne ${lettre(i)}` : `Colonne ${lettre(i)}`));
  const r = useMemo(() => dedoublonner(lignes, [...colonnes].sort((x, y) => x - y), avecEntete), [lignes, colonnes, avecEntete]);

  const octets = useMemo(() => {
    if (!r.retirees.length) return null;
    const corps = r.gardees.slice(avecEntete ? 1 : 0);
    return classeur([
      { nom: "Sans doublons", colonnes: noms, lignes: corps },
      { nom: "Lignes retirées", colonnes: ["Ligne du fichier", "Doublon de la ligne", ...noms], lignes: r.retirees.map((x) => [x.numero, x.gardee, ...x.ligne]) },
    ]);
  }, [r]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fichier) return <Depot accepte={["tableau"]} onFichiers={(f) => { setFichier(f[0]); setFeuille(0); setColonnes(new Set()); setEntete(null); }} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {lu && (
        <>
          <ChoixFeuille lu={lu} feuille={feuille} onFeuille={(n) => { setFeuille(n); setColonnes(new Set()); setEntete(null); }} id="dedoublonner-feuille" />
          <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-2w">
            <input type="checkbox" id="dedoublonner-entete" checked={avecEntete} onChange={(e) => setEntete(e.target.checked)} />
            <label className="fr-label" htmlFor="dedoublonner-entete">La première ligne contient les titres des colonnes</label>
          </div>
          <ApercuTableau lignes={lignes} entete={avecEntete} max={4} />
          <fieldset className="fr-fieldset fr-mt-2w">
            <legend className="fr-fieldset__legend fr-text--regular">
              Deux lignes sont des doublons quand elles ont les mêmes…
              <span className="fr-hint-text">Rien de coché : toutes les colonnes. Par exemple, cochez seulement « UAI », ou « Nom » et « Prénom ».</span>
            </legend>
            <div className="dedoublonner-colonnes">
              {noms.map((n, i) => (
                <div key={i} className="fr-checkbox-group fr-checkbox-group--sm">
                  <input
                    type="checkbox"
                    id={`dedoublonner-col-${i}`}
                    checked={colonnes.has(i)}
                    onChange={(e) => {
                      const s = new Set(colonnes);
                      if (e.target.checked) s.add(i);
                      else s.delete(i);
                      setColonnes(s);
                    }}
                  />
                  <label className="fr-label" htmlFor={`dedoublonner-col-${i}`}>{n}</label>
                </div>
              ))}
            </div>
          </fieldset>
          {r.retirees.length ? (
            <>
              <p className="fr-text--sm fr-mb-1w">
                <strong>{r.retirees.length} ligne{r.retirees.length > 1 ? "s" : ""} en double</strong> sur {lignes.length - (avecEntete ? 1 : 0)} ; la première de chaque série est gardée.
              </p>
              <ApercuTableau titre="Exemples de lignes retirées" max={4} lignes={[["Doublon", ...noms], ...r.retirees.map((x) => [`ligne ${x.numero} = ligne ${x.gardee}`, ...x.ligne])]} />
              {octets && (
                <Resultat octets={octets} nom={`${sansExtension(fichier.name)} sans doublons.xlsx`} type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
                  <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Deux feuilles : le tableau sans doublons, et les lignes retirées avec la ligne gardée à leur place.</p>
                </Resultat>
              )}
            </>
          ) : (
            lignes.length > 0 && <div className="fr-alert fr-alert--success fr-alert--sm"><p>Aucun doublon{colonnes.size ? " sur ces colonnes" : ""} : chaque ligne est unique.</p></div>
          )}
        </>
      )}
    </>
  );
}
