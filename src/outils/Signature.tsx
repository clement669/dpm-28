/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-SIGNATURE — Version 0.24.0 : une signature ou un tampon scanné (ou photographié),
 * sur fond transparent et rogné au plus près (§BOITE-SIGNATURE). L'aperçu se refait à chaque
 * réglage, sur un damier : ce qui est transparent se voit tout de suite.
 */
import { useEffect, useState } from "react";
import { nomImage } from "../lib/retouche";
import type { Encre } from "../technique/retouche";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

const ENCRES: [Encre, string][] = [
  ["origine", "Couleur d'origine"],
  ["bleu", "Encre bleue"],
  ["noir", "Encre noire"],
];

export default function Signature({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [reglage, setReglage] = useState(0);
  const [encre, setEncre] = useState<Encre>("origine");
  const [sortie, setSortie] = useState<{ octets: Uint8Array; url: string; l: number; h: number } | null>(null);
  const [vide, setVide] = useState(false);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    const minuteur = window.setTimeout(
      () =>
        void t.lancer(async () => {
          const { detourer, apercuToile } = await import("../technique/retouche");
          const r = await detourer(fichier, reglage, encre);
          setVide(!r);
          setSortie((avant) => {
            if (avant) URL.revokeObjectURL(avant.url);
            return null;
          });
          if (r) setSortie({ octets: r.octets, url: await apercuToile(r.toile), l: r.toile.width, h: r.toile.height });
        }),
      250,
    );
    return () => window.clearTimeout(minuteur);
  }, [fichier, reglage, encre]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fichier) return <Depot accepte={["image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => { setFichier(null); setSortie(null); }} />
      <p className="fr-text--sm texte-discret">
        Signez au feutre sur une feuille blanche, puis photographiez-la ou numérisez-la, bien à plat et sans ombre. Le papier devient transparent ; la signature est rognée au plus près.
      </p>
      <div className="outil-reglages">
        <div className="fr-range-group outil-curseur">
          <label className="fr-label" htmlFor="signature-reglage">
            Traits gardés
            <span className="fr-hint-text">Vers la gauche si des taches du papier restent ; vers la droite si des traits fins disparaissent.</span>
          </label>
          <input id="signature-reglage" type="range" min={-60} max={60} step={5} value={reglage} onChange={(e) => setReglage(Number(e.target.value))} />
        </div>
        <fieldset className="fr-fieldset fr-mb-0">
          <legend className="fr-fieldset__legend fr-text--regular fr-pb-1v">Couleur des traits</legend>
          {ENCRES.map(([v, l]) => (
            <div key={v} className="fr-fieldset__element fr-fieldset__element--inline">
              <div className="fr-radio-group fr-radio-group--sm">
                <input type="radio" id={`signature-${v}`} name="signature-encre" checked={encre === v} onChange={() => setEncre(v)} />
                <label className="fr-label" htmlFor={`signature-${v}`}>{l}</label>
              </div>
            </div>
          ))}
        </fieldset>
      </div>
      {t.avance && !sortie && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {vide && <p className="fr-error-text">Plus rien ne reste de l'image à ce réglage : déplacez le curseur vers la droite.</p>}
      {sortie && (
        <>
          <div className="signature-apercu">
            <img src={sortie.url} alt="Aperçu de la signature détourée" />
          </div>
          <Resultat octets={sortie.octets} nom={nomImage(fichier.name, "détourée", "png")} type="image/png">
            <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">
              PNG transparent de {sortie.l} × {sortie.h} pixels. Dans un document de l'outil ou dans Word, insérez-le comme une image et placez-le « devant le texte ».
            </p>
          </Resultat>
        </>
      )}
    </>
  );
}
