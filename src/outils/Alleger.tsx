/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ALLEGER — Version 0.22.0 : un PDF trop lourd pour un courriel (§BOITE-PDF-ALLEGER).
 */
import { useEffect, useState } from "react";
import { nomDerive } from "../lib/pages";
import { Avance, Depot, Ensuite, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

const NIVEAUX = [
  { id: "standard", libelle: "Standard", aide: "150 points par pouce : net à l'écran comme à l'impression.", dpi: 150, qualite: 0.72 },
  { id: "fort", libelle: "Très léger", aide: "100 points par pouce : pour un courriel, lisible à l'écran.", dpi: 100, qualite: 0.6 },
];

export default function Alleger({ fichiers, automatique }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [niveau, setNiveau] = useState("standard");
  const [sortie, setSortie] = useState<{ octets: Uint8Array; methode: string } | null>(null);
  const t = useTravail();

  const lancer = () => {
    if (!fichier) return;
    const n = NIVEAUX.find((x) => x.id === niveau)!;
    setSortie(null);
    void t.lancer(async (surAvance) => {
      const { alleger } = await import("../technique/pdfOutils");
      setSortie(await alleger(new Uint8Array(await fichier.arrayBuffer()), n.dpi, n.qualite, surAvance));
    });
  };

  // 0.95.0 (§BOITE-RECETTES) : étape d'une recette, le fichier en main : on allège tout de suite (Standard).
  useEffect(() => {
    if (automatique && fichier) lancer();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  const pasMieux = sortie && sortie.octets.length >= fichier.size * 0.97;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => { setFichier(null); setSortie(null); }} />
      <fieldset className="fr-fieldset">
        <legend className="fr-fieldset__legend fr-text--regular">Si le PDF est numérisé, ses pages sont refaites à cette résolution</legend>
        {NIVEAUX.map((n) => (
          <div key={n.id} className="fr-fieldset__element">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`alleger-${n.id}`} name="alleger-niveau" checked={niveau === n.id} onChange={() => setNiveau(n.id)} />
              <label className="fr-label" htmlFor={`alleger-${n.id}`}>
                {n.libelle}
                <span className="fr-hint-text">{n.aide}</span>
              </label>
            </div>
          </div>
        ))}
      </fieldset>
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe} onClick={lancer}>Alléger</button>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie &&
        (pasMieux ? (
          <div className="fr-alert fr-alert--info fr-alert--sm">
            <p>Ce PDF est déjà aussi léger que possible{sortie.methode === "sans-perte" ? " sans en abîmer le texte" : " à cette résolution"} : gardez l'original{sortie.methode === "images" && niveau === "standard" ? ", ou essayez « Très léger »" : ""}.</p>
            <Ensuite fichier={fichier} />
          </div>
        ) : (
          <Resultat octets={sortie.octets} nom={nomDerive(fichier.name, "allégé")} avant={fichier.size}>
            <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">
              {sortie.methode === "sans-perte" ? "Sans perte : le texte reste du texte." : "Pages refaites en images : pour retrouver un texte cherchable, passez ensuite le fichier dans « Rendre un PDF cherchable »."}
            </p>
          </Resultat>
        ))}
    </>
  );
}
