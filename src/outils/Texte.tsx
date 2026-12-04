/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-TEXTE — Version 0.22.0 : le texte d'un scan, d'une photo ou d'un PDF, à copier ou à
 * télécharger. Un PDF numérique donne son texte tel quel ; une image ou un scan est lu (§NUMERISATION-TEXTE).
 */
import { useEffect, useState } from "react";
import { nomDerive } from "../lib/pages";
import { telecharger } from "../technique/xlsx";
import { chargerFichier } from "./Tableau";
import { Avance, Depot, FichierChoisi, ProprietesOutil, useTravail } from "./commun";

/** Le texte d'un fichier : utile à plusieurs outils de la famille Extraction. */
export async function texteDuFichier(f: File, surAvance: (m: string, p?: number) => void): Promise<string> {
  const n = await import("../technique/numerisation");
  return n.texteDocument(await chargerFichier(f), surAvance);
}

export default function Texte({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [texte, setTexte] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setTexte(null);
    void t.lancer(async (surAvance) => setTexte((await texteDuFichier(fichier, surAvance)).trim()));
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {texte !== null &&
        (texte ? (
          <>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="texte-extrait">
                Texte du document
                <span className="fr-hint-text">Vous pouvez le retoucher avant de le copier. Sur un scan, relisez les chiffres.</span>
              </label>
              <textarea id="texte-extrait" className="fr-input texte-extrait" rows={14} value={texte} onChange={(e) => setTexte(e.target.value)} />
            </div>
            <div className="outil-actions">
              <button
                type="button"
                className="fr-btn fr-icon-clipboard-line fr-btn--icon-left"
                onClick={() =>
                  void navigator.clipboard.writeText(texte).then(() => {
                    setCopie(true);
                    window.setTimeout(() => setCopie(false), 2500);
                  })
                }
              >
                {copie ? "Copié" : "Copier le texte"}
              </button>
              <button type="button" className="fr-btn fr-btn--secondary fr-icon-download-line fr-btn--icon-left" onClick={() => telecharger(new TextEncoder().encode(`﻿${texte.replace(/\r?\n/g, "\r\n")}`), nomDerive(fichier.name, "", "txt"), "text/plain;charset=utf-8")}>
                Télécharger (.txt)
              </button>
              <span className="fr-hint-text">{texte.split(/\s+/).filter(Boolean).length} mots</span>
            </div>
          </>
        ) : (
          <p>Aucun texte n'a été trouvé dans ce document.</p>
        ))}
    </>
  );
}
