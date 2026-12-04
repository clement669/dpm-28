/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-CONVERTIR — Version 0.24.0 : un CSV en classeur Excel, ou une feuille d'un classeur
 * en CSV. Le piège habituel est l'encodage : un CSV « UTF-8 » ouvert d'un double-clic dans un vieil
 * Excel montre « Ã© » au lieu de « é ». L'outil reconnaît l'encodage à la lecture et propose les
 * deux à l'écriture (UTF-8 avec marque, que tous les Excel récents comprennent, ou ANSI).
 */
import { useState } from "react";
import { encoderAnsi, enCsv, ressembleAEntete } from "../lib/listes";
import { NOMS_SEPARATEURS, sansExtension } from "../technique/tableurs";
import { classeur } from "../technique/xlsx";
import { Depot, FichierChoisi, ProprietesOutil, Resultat } from "./commun";
import { ApercuTableau, ChoixFeuille, useTableauFichier } from "./tableaux";

export default function ConvertirTableau({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [feuille, setFeuille] = useState(0);
  const [separateur, setSeparateur] = useState(";");
  const [encodage, setEncodage] = useState<"utf8" | "ansi">("utf8");
  const [sortie, setSortie] = useState<{ octets: Uint8Array; nom: string; type: string; perdus: number } | null>(null);
  const { lu, erreur } = useTableauFichier(fichier);

  if (!fichier) return <Depot accepte={["tableau"]} onFichiers={(f) => { setFichier(f[0]); setFeuille(0); setSortie(null); }} />;
  const versExcel = Boolean(lu?.csv);
  const lignes = lu?.feuilles[feuille]?.lignes ?? [];

  const convertir = () => {
    if (!lu) return;
    if (versExcel) {
      const entete = ressembleAEntete(lignes[0]);
      const largeur = Math.max(0, ...lignes.map((l) => l.length));
      const colonnes = entete ? Array.from({ length: largeur }, (_, i) => lignes[0][i] || `Colonne ${i + 1}`) : Array.from({ length: largeur }, (_, i) => `Colonne ${i + 1}`);
      // Les nombres restent du texte : un code postal (« 01000 ») ou un UAI garderait sinon ses zéros perdus.
      const octets = classeur([{ nom: sansExtension(fichier.name), colonnes, lignes: entete ? lignes.slice(1) : lignes }]);
      setSortie({ octets, nom: `${sansExtension(fichier.name)}.xlsx`, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", perdus: 0 });
    } else {
      const texte = enCsv(lignes, separateur);
      const nom = `${sansExtension(fichier.name)}${lu.feuilles.length > 1 ? ` - ${lu.feuilles[feuille].nom}` : ""}.csv`;
      if (encodage === "ansi") {
        const { octets, perdus } = encoderAnsi(texte);
        setSortie({ octets, nom, type: "text/csv", perdus });
      } else setSortie({ octets: new TextEncoder().encode(`﻿${texte}`), nom, type: "text/csv", perdus: 0 });
    }
  };

  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => { setFichier(null); setSortie(null); }} details={lu?.csv ? `CSV ${lu.csv.encodage}, séparateur ${NOMS_SEPARATEURS[lu.csv.separateur] ?? lu.csv.separateur}` : undefined} />
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {lu && (
        <>
          <ChoixFeuille lu={lu} feuille={feuille} onFeuille={(n) => { setFeuille(n); setSortie(null); }} id="convertir-feuille" />
          <ApercuTableau lignes={lignes} entete={ressembleAEntete(lignes[0])} />
          {!versExcel && (
            <div className="outil-reglages">
              <div className="fr-select-group">
                <label className="fr-label" htmlFor="convertir-separateur">Séparateur</label>
                <select id="convertir-separateur" className="fr-select" value={separateur} onChange={(e) => { setSeparateur(e.target.value); setSortie(null); }}>
                  <option value=";">Point-virgule (Excel en français)</option>
                  <option value=",">Virgule (logiciels anglophones)</option>
                  <option value={"\t"}>Tabulation</option>
                </select>
              </div>
              <div className="fr-select-group">
                <label className="fr-label" htmlFor="convertir-encodage">Encodage</label>
                <select id="convertir-encodage" className="fr-select" value={encodage} onChange={(e) => { setEncodage(e.target.value as "utf8" | "ansi"); setSortie(null); }}>
                  <option value="utf8">UTF-8 (recommandé)</option>
                  <option value="ansi">ANSI (anciens logiciels, macros)</option>
                </select>
              </div>
            </div>
          )}
          <div className="outil-actions">
            <button type="button" className="fr-btn" onClick={convertir}>
              {versExcel ? "Convertir en Excel" : "Convertir en CSV"}
            </button>
          </div>
          {sortie && (
            <Resultat octets={sortie.octets} nom={sortie.nom} type={sortie.type}>
              {sortie.perdus > 0 && <p className="fr-text--xs fr-mb-0 fr-mt-1v">{sortie.perdus} caractère{sortie.perdus > 1 ? "s" : ""} sans équivalent en ANSI (émoji, lettre d'un autre alphabet) remplacé{sortie.perdus > 1 ? "s" : ""} par « ? » : préférez l'UTF-8.</p>}
              {versExcel && <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Les valeurs restent du texte, pour garder les zéros en tête des codes postaux et des UAI.</p>}
            </Resultat>
          )}
        </>
      )}
    </>
  );
}
