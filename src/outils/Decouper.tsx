/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-DECOUPER — Version 0.22.0 : extraire des pages, ou faire un fichier par page ou par lot
 * de pages. Plusieurs fichiers produits arrivent dans une archive ZIP.
 */
import { useEffect, useState } from "react";
import { ecrirePages, lirePages, nomDerive, parLots } from "../lib/pages";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

type Mode = "extraire" | "chaque" | "lots";

export default function Decouper({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [total, setTotal] = useState(0);
  const [mode, setMode] = useState<Mode>("extraire");
  const [plages, setPlages] = useState("");
  const [taille, setTaille] = useState(2);
  const [sortie, setSortie] = useState<{ octets: Uint8Array; nom: string; type: string } | null>(null);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setTotal(0);
    setSortie(null);
    void t.lancer(async () => {
      const { nombrePages } = await import("../technique/pdfOutils");
      setTotal(await nombrePages(new Uint8Array(await fichier.arrayBuffer())));
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  const lues = mode === "extraire" && total ? lirePages(plages, total) : null;
  const lots = mode === "chaque" ? parLots(total, 1) : mode === "lots" ? parLots(total, taille) : typeof lues === "object" && lues ? [lues] : [];
  const pret = total > 0 && lots.length > 0 && (mode !== "extraire" || Array.isArray(lues));

  const lancer = () => {
    if (!fichier || !pret) return;
    void t.lancer(async (surAvance) => {
      const p = await import("../technique/pdfOutils");
      const octets = new Uint8Array(await fichier.arrayBuffer());
      const produits: { nom: string; octets: Uint8Array }[] = [];
      for (let i = 0; i < lots.length; i++) {
        surAvance(`Fichier ${i + 1} sur ${lots.length}`, i / lots.length);
        produits.push({ nom: nomDerive(fichier.name, lots[i].length > 1 ? `pages ${ecrirePages(lots[i])}` : `page ${lots[i][0]}`), octets: await p.extraire(octets, lots[i]) });
      }
      setSortie(produits.length === 1 ? { ...produits[0], type: "application/pdf" } : { nom: nomDerive(fichier.name, `${produits.length} fichiers`, "zip"), octets: p.archive(produits), type: "application/zip" });
    });
  };

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={total ? `${total} page${total > 1 ? "s" : ""}` : undefined} />
      {total > 0 && (
        <>
          <fieldset className="fr-fieldset">
            <legend className="fr-fieldset__legend fr-text--regular">Que voulez-vous obtenir ?</legend>
            {(
              [
                ["extraire", "Les pages choisies, en un seul PDF"],
                ["chaque", `Un PDF par page (${total} fichiers, dans une archive ZIP)`],
                ["lots", "Un PDF toutes les N pages (dans une archive ZIP)"],
              ] as [Mode, string][]
            ).map(([id, libelle]) => (
              <div key={id} className="fr-fieldset__element">
                <div className="fr-radio-group fr-radio-group--sm">
                  <input type="radio" id={`decouper-${id}`} name="decouper-mode" checked={mode === id} onChange={() => { setMode(id); setSortie(null); }} />
                  <label className="fr-label" htmlFor={`decouper-${id}`}>{libelle}</label>
                </div>
              </div>
            ))}
          </fieldset>
          {mode === "extraire" && (
            <div className={`fr-input-group${typeof lues === "string" && plages ? " fr-input-group--error" : ""}`}>
              <label className="fr-label" htmlFor="decouper-plages">
                Pages
                <span className="fr-hint-text">Par exemple « 1-3, 5 » ou « 8- » (jusqu'à la fin). Dans l'ordre que vous écrivez.</span>
              </label>
              <input id="decouper-plages" className="fr-input" value={plages} placeholder="1-3, 5" onChange={(e) => { setPlages(e.target.value); setSortie(null); }} />
              {typeof lues === "string" && plages && <p className="fr-error-text">{lues}</p>}
            </div>
          )}
          {mode === "lots" && (
            <div className="fr-input-group" style={{ maxWidth: "14rem" }}>
              <label className="fr-label" htmlFor="decouper-taille">Pages par fichier</label>
              <input id="decouper-taille" className="fr-input" type="number" min={1} max={total} value={taille} onChange={(e) => { setTaille(Math.max(1, Number(e.target.value) || 1)); setSortie(null); }} />
              <p className="fr-hint-text fr-mt-1v">{lots.length} fichier{lots.length > 1 ? "s" : ""}</p>
            </div>
          )}
          <div className="outil-actions">
            <button type="button" className="fr-btn" disabled={t.occupe || !pret} onClick={lancer}>Découper</button>
          </div>
        </>
      )}
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie.octets} nom={sortie.nom} type={sortie.type} />}
    </>
  );
}
