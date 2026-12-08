/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ASSEMBLER — Version 0.22.0 : plusieurs PDF ou images en un seul PDF (§BOITE-PDF-ASSEMBLER).
 * L'ordre se règle en glissant les fichiers, ou avec les flèches (au clavier aussi).
 * 0.32.0 : une vignette pour chaque image, et un bouton pour faire pivoter un fichier (toutes ses
 * pages) d'un quart de tour, sans perte (rotation d'affichage).
 */
import { useState } from "react";
import { tailleLisible } from "../lib/documents";
import { genreFichier } from "../lib/boiteOutils";
import { Avance, Depot, ProprietesOutil, Resultat, useAdresseFichier, useTravail } from "./commun";

let suivant = 0;
const avecId = (f: File[]) => f.map((fichier) => ({ id: ++suivant, fichier, quart: 0 }));

/** La vignette d'une image (ou l'icône d'un PDF), tournée comme elle le sera. */
function Vignette({ fichier, quart }: { fichier: File; quart: number }) {
  const image = genreFichier(fichier) === "image";
  const url = useAdresseFichier(image ? fichier : null);
  const style = quart ? { transform: `rotate(${quart * 90}deg)` } : undefined;
  return (
    <span className="liste-assemblage__vignette" aria-hidden="true">
      {image && url ? <img src={url} alt="" style={style} /> : <span className={image ? "fr-icon-image-line" : "fr-icon-file-pdf-line"} style={style} />}
    </span>
  );
}

export default function Assembler({ fichiers }: ProprietesOutil) {
  const [liste, setListe] = useState(() => avecId(fichiers));
  const [nom, setNom] = useState("Assemblage");
  const [tire, setTire] = useState<number | null>(null);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const t = useTravail();

  const deplacer = (de: number, vers: number) => {
    if (vers < 0 || vers >= liste.length || de === vers) return;
    const l = [...liste];
    const [x] = l.splice(de, 1);
    l.splice(vers, 0, x);
    setListe(l);
    setSortie(null);
  };
  const lancer = () =>
    void t.lancer(async (surAvance) => {
      const { assembler } = await import("../technique/pdfOutils");
      setSortie(await assembler(liste.map((x) => x.fichier), surAvance, liste.map((x) => x.quart)));
    });

  return (
    <>
      {liste.length > 0 && (
        <ol className="liste-assemblage">
          {liste.map((x, i) => (
            <li
              key={x.id}
              draggable
              className={tire === i ? "liste-assemblage--tire" : ""}
              onDragStart={(e) => {
                setTire(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (tire === null) return;
                e.preventDefault();
                if (tire !== i) {
                  deplacer(tire, i);
                  setTire(i);
                }
              }}
              onDragEnd={() => setTire(null)}
            >
              <span className="fr-icon-drag-move-2-line liste-assemblage__poignee" aria-hidden="true" />
              <Vignette fichier={x.fichier} quart={x.quart} />
              <span className="liste-assemblage__nom">
                {x.fichier.name}
                <span className="fr-hint-text">
                  {tailleLisible(x.fichier.size)}
                  {x.quart ? ` · pivoté de ${x.quart * 90}°` : ""}
                </span>
              </span>
              <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clockwise-line"
                title="Pivoter d'un quart de tour"
                aria-label={`Pivoter « ${x.fichier.name} » d'un quart de tour`}
                onClick={() => {
                  setListe(liste.map((y) => (y.id === x.id ? { ...y, quart: (y.quart + 1) % 4 } : y)));
                  setSortie(null);
                }}
              />
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-up-line" title="Monter" aria-label={`Monter « ${x.fichier.name} »`} disabled={i === 0} onClick={() => deplacer(i, i - 1)} />
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-down-line" title="Descendre" aria-label={`Descendre « ${x.fichier.name} »`} disabled={i === liste.length - 1} onClick={() => deplacer(i, i + 1)} />
              <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line"
                title="Retirer"
                aria-label={`Retirer « ${x.fichier.name} »`}
                onClick={() => {
                  setListe(liste.filter((y) => y.id !== x.id));
                  setSortie(null);
                }}
              />
            </li>
          ))}
        </ol>
      )}
      <Depot
        accepte={["pdf", "image"]}
        plusieurs
        compact={liste.length > 0}
        onFichiers={(f) => {
          setListe([...liste, ...avecId(f)]);
          setSortie(null);
        }}
      />
      {liste.length > 0 && (
        <>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="assembler-nom">
              Nom du PDF produit
            </label>
            <input id="assembler-nom" className="fr-input" value={nom} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div className="outil-actions">
            <button type="button" className="fr-btn" disabled={t.occupe || liste.length < 1} onClick={lancer}>
              Assembler {liste.length} fichier{liste.length > 1 ? "s" : ""}
            </button>
            {liste.length === 1 && <span className="fr-hint-text">Ajoutez au moins un autre fichier, ou assemblez une image seule en PDF.</span>}
          </div>
        </>
      )}
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={`${nom.trim() || "Assemblage"}.pdf`} />}
    </>
  );
}
