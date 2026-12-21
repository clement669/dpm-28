/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-CHERCHABLE — Version 0.22.0 : rendre un PDF (ou une image) cherchable, hors de tout dossier.
 * La lecture est celle des documents joints aux dossiers (§NUMERISATION-CHERCHABLE) : page remise à
 * l'endroit, texte posé sous l'image, poids réduit.
 */
import { useEffect, useState } from "react";
import { nomDerive } from "../lib/pages";
import { genreFichier } from "../lib/boiteOutils";
import { Avance, Depot, Ensuite, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

export default function Cherchable({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [sortie, setSortie] = useState<{ octets: Uint8Array; texte: string; pages: number } | null>(null);
  const [dejaTexte, setDejaTexte] = useState(false);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setSortie(null);
    setDejaTexte(false);
    void t.lancer(async (surAvance) => {
      const n = await import("../technique/numerisation");
      const octets = new Uint8Array(await fichier.arrayBuffer());
      if (genreFichier(fichier) === "pdf") {
        surAvance("Analyse du PDF");
        const a = await n.analyserPdf(octets);
        if (a.numerique) {
          setDejaTexte(true);
          return;
        }
      }
      const r = await n.rendreCherchable(genreFichier(fichier) === "pdf" ? octets : fichier, fichier.name.replace(/\.[^.]+$/, ""), surAvance);
      setSortie(r);
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {dejaTexte && (
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>Ce PDF a déjà son texte (il a été produit par un logiciel, pas numérisé) : il se cherche déjà. S'il est trop lourd, l'outil « Alléger un PDF » le réduit sans perte.</p>
          <Ensuite fichier={fichier} />
        </div>
      )}
      {sortie && (
        <Resultat octets={sortie.octets} nom={nomDerive(fichier.name, "cherchable")} avant={fichier.size} onRecommencer={() => setFichier(null)}>
          <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">
            {sortie.pages} page{sortie.pages > 1 ? "s" : ""} · {sortie.texte ? `${sortie.texte.split(/\s+/).filter(Boolean).length} mots reconnus` : "aucun texte reconnu"}
          </p>
        </Resultat>
      )}
    </>
  );
}
