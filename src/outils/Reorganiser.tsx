/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-REORGANISER — Version 0.22.0 : les pages en vignettes, à déplacer (en les glissant, ou avec
 * les flèches), à pivoter d'un quart de tour, à retirer (§BOITE-PDF-REORGANISER).
 */
import { useEffect, useState } from "react";
import { nomDerive } from "../lib/pages";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

interface Page {
  page: number;
  rotation: number;
}

export default function Reorganiser({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [images, setImages] = useState<Map<number, string>>(new Map());
  const [origine, setOrigine] = useState<Page[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [tire, setTire] = useState<number | null>(null);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setImages(new Map());
    setPages([]);
    setSortie(null);
    void t.lancer(async (surAvance) => {
      const { vignettes } = await import("../technique/pdfOutils");
      await vignettes(new Uint8Array(await fichier.arrayBuffer()), 220, (n, url, total) => {
        surAvance(`Vignettes : ${n} sur ${total}`, n / total);
        setImages((m) => new Map(m).set(n, url));
        if (n === 1) {
          const toutes = Array.from({ length: total }, (_, i) => ({ page: i + 1, rotation: 0 }));
          setOrigine(toutes);
          setPages(toutes);
        }
      });
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  const changer = (p: Page[]) => {
    setPages(p);
    setSortie(null);
  };
  const deplacer = (de: number, vers: number) => {
    if (vers < 0 || vers >= pages.length || de === vers) return;
    const l = [...pages];
    const [x] = l.splice(de, 1);
    l.splice(vers, 0, x);
    changer(l);
  };
  const modifie = pages.length !== origine.length || pages.some((p, i) => p.page !== origine[i].page || p.rotation % 360 !== 0);

  const lancer = () =>
    fichier &&
    void t.lancer(async () => {
      const { reorganiser } = await import("../technique/pdfOutils");
      setSortie(await reorganiser(new Uint8Array(await fichier.arrayBuffer()), pages));
    });

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={origine.length ? `${origine.length} pages` : undefined} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {pages.length > 0 && (
        <>
          <div className="reorganiser-tete">
            <p className="fr-text--sm texte-discret fr-mb-0">Glissez une page pour la déplacer. Les boutons de chaque page la font pivoter ou la retirent.</p>
            {/* 0.32.0 : tout le PDF d'un coup, sans perte (rotation d'affichage). */}
            <span className="reorganiser-tete__tout">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-anticlockwise-line fr-btn--icon-left" onClick={() => changer(pages.map((x) => ({ ...x, rotation: x.rotation - 90 })))}>
                Tout pivoter à gauche
              </button>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-clockwise-line fr-btn--icon-left" onClick={() => changer(pages.map((x) => ({ ...x, rotation: x.rotation + 90 })))}>
                Tout pivoter à droite
              </button>
            </span>
          </div>
          <ol className="vignettes">
            {pages.map((p, i) => (
              <li
                key={`${p.page}`}
                draggable
                className={tire === i ? "vignettes--tire" : ""}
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
                <span className="vignettes__cadre">
                  {images.get(p.page) ? <img src={images.get(p.page)} alt={`Page ${p.page}`} style={{ transform: `rotate(${p.rotation}deg) scale(${Math.abs(p.rotation / 90) % 2 ? 0.7 : 1})` }} /> : <span className="texte-discret">…</span>}
                </span>
                <span className="vignettes__pied">
                  <span className="vignettes__numero">
                    {i + 1}
                    <span className="vignettes__origine">{p.page !== i + 1 ? `page ${p.page} à l'origine` : " "}</span>
                  </span>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-left-s-line" title="Avancer" aria-label={`Avancer la page ${p.page}`} disabled={i === 0} onClick={() => deplacer(i, i - 1)} />
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-right-s-line" title="Reculer" aria-label={`Reculer la page ${p.page}`} disabled={i === pages.length - 1} onClick={() => deplacer(i, i + 1)} />
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-anticlockwise-line" title="Pivoter à gauche" aria-label={`Pivoter la page ${p.page} à gauche`} onClick={() => changer(pages.map((x, k) => (k === i ? { ...x, rotation: x.rotation - 90 } : x)))} />
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clockwise-line" title="Pivoter à droite" aria-label={`Pivoter la page ${p.page} à droite`} onClick={() => changer(pages.map((x, k) => (k === i ? { ...x, rotation: x.rotation + 90 } : x)))} />
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-bin-line" title="Retirer" aria-label={`Retirer la page ${p.page}`} disabled={pages.length === 1} onClick={() => changer(pages.filter((_, k) => k !== i))} />
                </span>
              </li>
            ))}
          </ol>
          <div className="outil-actions">
            <button type="button" className="fr-btn" disabled={t.occupe || !modifie} onClick={lancer}>
              Enregistrer le nouveau PDF ({pages.length} page{pages.length > 1 ? "s" : ""})
            </button>
            {modifie && (
              <button type="button" className="fr-btn fr-btn--tertiary" onClick={() => changer(origine)}>
                Tout rétablir
              </button>
            )}
          </div>
        </>
      )}
      {sortie && fichier && <Resultat octets={sortie} nom={nomDerive(fichier.name, "réorganisé")} />}
    </>
  );
}
