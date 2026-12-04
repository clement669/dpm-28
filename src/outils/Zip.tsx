/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-ZIP — Version 0.24.0 : plusieurs fichiers en une seule archive ZIP (une pièce jointe
 * au lieu de douze), ou le contenu d'un ZIP reçu, fichier par fichier. Les formats déjà compressés
 * (photos, PDF, Office) sont rangés tels quels : les recompresser ne gagnerait rien.
 */
import { useEffect, useState } from "react";
import { tailleLisible } from "../lib/documents";
import { dejaCompresse, nomsUniques } from "../lib/listes";
import { telecharger } from "../technique/xlsx";
import { Avance, Depot, ProprietesOutil, Resultat, useTravail } from "./commun";

const estZip = (f: File) => /\.zip$/i.test(f.name) || /zip/i.test(f.type);

export default function Zip({ fichiers }: ProprietesOutil) {
  const [liste, setListe] = useState<File[]>(fichiers);
  const [nom, setNom] = useState("documents");
  const [archive, setArchive] = useState<Uint8Array | null>(null);
  const [contenu, setContenu] = useState<{ nom: string; octets: Uint8Array }[] | null>(null);
  const t = useTravail();
  const ouvrir = liste.length === 1 && estZip(liste[0]);

  useEffect(() => {
    setArchive(null);
    setContenu(null);
    if (!ouvrir) return;
    void t.lancer(async () => {
      const { unzipSync } = await import("fflate");
      const fichiersZip = unzipSync(new Uint8Array(await liste[0].arrayBuffer()));
      // Dossiers, fichiers cachés de macOS et fichiers vides écartés.
      setContenu(Object.entries(fichiersZip).filter(([n, o]) => !n.endsWith("/") && !/(^|\/)(__MACOSX|\.DS_Store)/.test(n) && o.length).map(([n, o]) => ({ nom: n, octets: o })));
    });
  }, [liste]); // eslint-disable-line react-hooks/exhaustive-deps

  const creer = () =>
    void t.lancer(async (surAvance) => {
      const { zipSync } = await import("fflate");
      const noms = nomsUniques(liste.map((f) => f.name));
      const entrees: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
      for (const [i, f] of liste.entries()) {
        surAvance(`Ajout de ${f.name}…`, i / liste.length);
        entrees[noms[i]] = [new Uint8Array(await f.arrayBuffer()), { level: dejaCompresse(f.name) ? 0 : 6 }];
      }
      setArchive(zipSync(entrees));
    });

  if (!liste.length) return <Depot accepte={["pdf", "image", "tableau", "autre"]} plusieurs onFichiers={setListe} />;
  const total = liste.reduce((s, f) => s + f.size, 0);
  return (
    <>
      <ul className="image-liste">
        {liste.map((f, i) => (
          <li key={`${f.name}-${i}`}>
            <span className={`${estZip(f) ? "fr-icon-archive-line" : "fr-icon-file-line"} image-liste__icone`} aria-hidden="true" />
            <span className="image-liste__nom">
              {f.name}
              <span className="fr-hint-text">{tailleLisible(f.size)}</span>
            </span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Retirer" aria-label={`Retirer ${f.name}`} onClick={() => setListe(liste.filter((_, k) => k !== i))} />
          </li>
        ))}
      </ul>
      <Depot accepte={["pdf", "image", "tableau", "autre"]} plusieurs compact onFichiers={(f) => setListe([...liste, ...f])} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{/zip|invalid/i.test(t.erreur) ? "Cette archive ne s'ouvre pas : elle est peut-être abîmée, ou protégée par un mot de passe." : t.erreur}</p>}
      {ouvrir && contenu && (
        <div className="resultat-outil resultat-outil--liste" role="status">
          <span className="fr-icon-archive-line resultat-outil__icone" aria-hidden="true" />
          <div className="resultat-outil__texte">
            <p className="fr-mb-1w"><strong>{contenu.length} fichier{contenu.length > 1 ? "s" : ""} dans l'archive</strong></p>
            <ul className="resultat-fichiers">
              {contenu.map((c) => (
                <li key={c.nom}>
                  <button type="button" className="fr-link fr-icon-download-line fr-link--icon-left" onClick={() => telecharger(c.octets, c.nom.split("/").pop() || c.nom, "application/octet-stream")}>{c.nom}</button>
                  <span className="fr-hint-text">{tailleLisible(c.octets.length)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {!ouvrir && (
        <>
          <div className="fr-input-group fr-mt-2w">
            <label className="fr-label" htmlFor="zip-nom">Nom de l'archive</label>
            <input id="zip-nom" className="fr-input" value={nom} onChange={(e) => { setNom(e.target.value); setArchive(null); }} />
          </div>
          <div className="outil-actions">
            <button type="button" className="fr-btn" disabled={t.occupe} onClick={creer}>
              Créer l'archive ({liste.length} fichier{liste.length > 1 ? "s" : ""}, {tailleLisible(total)})
            </button>
          </div>
          {archive && <Resultat octets={archive} nom={`${nom.trim().replace(/\.zip$/i, "") || "documents"}.zip`} type="application/zip" avant={total} />}
        </>
      )}
    </>
  );
}
