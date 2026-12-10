/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PHOTOS — Version 0.22.0 : des photos de documents prises au téléphone, en un PDF propre
 * (§BOITE-PERSPECTIVE, §BOITE-PDF-PHOTOS). Pour chaque photo, l'outil propose les coins de la
 * feuille ; on les ajuste en les faisant glisser, l'aperçu suit. Rendu au choix : couleur, niveaux
 * de gris, ou noir et blanc (ombres effacées).
 *
 * 0.32.0 : couleur fidèle par défaut (papier blanchi, encre renforcée, §BOITE-PDF-AMELIORER),
 * finesse de la photo gardée, chaque page pivotable d'un quart de tour, « Toute la photo » quand
 * la feuille n'a pas été trouvée ; le PDF reçoit ensuite son texte (§BOITE-TEXTE-AUTO).
 *
 * 0.44.0 : l'outil prend aussi un PDF (un scan de travers, des photos déjà mises en PDF) : chaque
 * page y entre comme une photo (§BOITE-PDF-PAGES-PHOTOS), et se redresse de la même façon. Une
 * case « Netteté renforcée » durcit l'accentuation, pour une photo un peu floue (§BOITE-PDF-NETTETE).
 */
import { PointerEvent as EvenementPointeur, useEffect, useRef, useState } from "react";
import type { Point } from "../lib/perspective";
import { genreFichier } from "../lib/boiteOutils";
import type { Nettete, Rendu } from "../technique/pdfOutils";
import { Avance, Depot, ProprietesOutil, Resultat, useTravail } from "./commun";

interface Photo {
  id: number;
  fichier: File;
  /** 0.44.0 : pour une page de PDF, son numéro (à partir de 1) et les octets du PDF (partagés). */
  page?: number;
  octets?: Uint8Array;
  apercu: string;
  largeur: number;
  hauteur: number;
  /** Coins de la feuille, en fractions de la photo : haut gauche, haut droit, bas droit, bas gauche. */
  coins: Point[];
  /** 0.32.0 : quarts de tour donnés à la page (sens horaire). */
  quart: number;
}

const TOUTE_LA_PHOTO: Point[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

let suivant = 0;
const RENDUS: [Rendu, string][] = [
  ["couleur", "Couleur fidèle (papier blanchi, texte renforcé)"],
  ["gris", "Niveaux de gris"],
  ["noir-et-blanc", "Noir et blanc (le plus léger)"],
];

export default function Photos({ fichiers }: ProprietesOutil) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [choisie, setChoisie] = useState(0);
  const [rendu, setRendu] = useState<Rendu>("couleur");
  const [nettete, setNettete] = useState<Nettete>("normale");
  const [resultat, setResultat] = useState<string>("");
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const [nom, setNom] = useState("Document photographié");
  const tire = useRef<number | null>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const t = useTravail();

  const ajouter = (liste: File[]) =>
    void t.lancer(async (surAvance) => {
      const p = await import("../technique/pdfOutils");
      const nouvelles: Photo[] = [];
      const fiche = (fichier: File, toile: HTMLCanvasElement, page?: number, octets?: Uint8Array): Photo => ({ id: ++suivant, fichier, page, octets, apercu: toile.toDataURL("image/jpeg", 0.85), largeur: toile.width, hauteur: toile.height, coins: p.coinsDeLaFeuille(toile), quart: 0 });
      for (let i = 0; i < liste.length; i++) {
        surAvance(`Préparation des pages : fichier ${i + 1} sur ${liste.length}`, i / liste.length);
        if (genreFichier(liste[i]) === "pdf") {
          const octets = await p.lireOctets(liste[i]);
          await p.pagesEnToiles(octets, 1100, (n, toile, total) => {
            surAvance(`Préparation de ${liste[i].name} : page ${n} sur ${total}`, (i + n / total) / liste.length);
            nouvelles.push(fiche(liste[i], toile, n, octets));
          });
        } else {
          const { toile } = await p.apercuImage(liste[i], 1100);
          nouvelles.push(fiche(liste[i], toile));
        }
      }
      setPhotos((avant) => [...avant, ...nouvelles]);
      setSortie(null);
    });
  useEffect(() => {
    if (fichiers.length) ajouter(fichiers);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const photo = photos[choisie];
  // L'aperçu de la feuille redressée suit les coins et le rendu (calculé sur l'image réduite).
  useEffect(() => {
    if (!photo) return;
    let vivant = true;
    const delai = window.setTimeout(() => {
      void (async () => {
        const p = await import("../technique/pdfOutils");
        const img = new Image();
        img.src = photo.apercu;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = photo.largeur;
        c.height = photo.hauteur;
        c.getContext("2d")!.drawImage(img, 0, 0);
        const r = p.tournerFeuille(p.redresserPhoto(c, photo.coins.map((k) => ({ x: k.x * c.width, y: k.y * c.height })), rendu, 900, nettete), photo.quart);
        if (vivant) setResultat(r.toDataURL("image/jpeg", 0.88));
      })();
    }, 250);
    return () => {
      vivant = false;
      window.clearTimeout(delai);
    };
  }, [photo, rendu, nettete]);

  /** Modifie la photo affichée (sa rotation, ses coins). */
  const changerPhoto = (m: Partial<Photo>) => {
    setPhotos(photos.map((p, i) => (i === choisie ? { ...p, ...m, quart: (((m.quart ?? p.quart) % 4) + 4) % 4 } : p)));
    setSortie(null);
  };

  const bouger = (e: EvenementPointeur) => {
    if (tire.current === null || !cadre.current) return;
    const r = cadre.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setPhotos(photos.map((p, i) => (i === choisie ? { ...p, coins: p.coins.map((k, j) => (j === tire.current ? { x, y } : k)) } : p)));
    setSortie(null);
  };

  const lancer = () =>
    void t.lancer(async (surAvance) => {
      const p = await import("../technique/pdfOutils");
      const feuilles: HTMLCanvasElement[] = [];
      for (let i = 0; i < photos.length; i++) {
        surAvance(`Redressement : page ${i + 1} sur ${photos.length}`, i / photos.length);
        const ph = photos[i];
        let pleine: HTMLCanvasElement | null = null;
        if (ph.page && ph.octets) await p.pagesEnToiles(ph.octets, p.COTE_PAGE_PDF, (_, toile) => void (pleine = toile), [ph.page]);
        else pleine = (await p.apercuImage(ph.fichier, 1)).pleine;
        const c = pleine!;
        feuilles.push(p.tournerFeuille(p.redresserPhoto(c, ph.coins.map((k) => ({ x: k.x * c.width, y: k.y * c.height })), rendu, undefined, nettete), ph.quart));
        // Laisser respirer l'affichage entre deux photos (la barre d'avancement avance vraiment).
        await new Promise((ok) => window.setTimeout(ok, 0));
      }
      setSortie(await p.feuillesEnPdf(feuilles, surAvance, rendu));
    });

  if (!photos.length) return (
    <>
      <Depot accepte={["image", "pdf"]} plusieurs onFichiers={ajouter} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
    </>
  );
  return (
    <>
      <ol className="photos-bandeau" aria-label="Photos, dans l'ordre des pages">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button type="button" className={`photos-bandeau__vignette${i === choisie ? " photos-bandeau__vignette--choisie" : ""}`} aria-pressed={i === choisie} aria-label={`Page ${i + 1} : ${p.fichier.name}${p.page ? `, page ${p.page}` : ""}`} onClick={() => setChoisie(i)}>
              <img src={p.apercu} alt="" style={p.quart ? { transform: `rotate(${p.quart * 90}deg)` } : undefined} />
              <span>{i + 1}</span>
              {p.page && <span className="photos-bandeau__page" aria-hidden="true">PDF p. {p.page}</span>}
            </button>
          </li>
        ))}
      </ol>
      <Depot accepte={["image", "pdf"]} plusieurs compact onFichiers={ajouter} />
      {photo && (
        <div className="photos-edition">
          <figure className="photos-edition__source">
            <div ref={cadre} className="photos-cadre" style={{ aspectRatio: `${photo.largeur} / ${photo.hauteur}` }} onPointerMove={bouger} onPointerUp={() => (tire.current = null)} onPointerLeave={() => (tire.current = null)}>
              <img src={photo.apercu} alt={`Photo ${choisie + 1}`} draggable={false} />
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polygon points={photo.coins.map((k) => `${k.x * 100},${k.y * 100}`).join(" ")} />
              </svg>
              {photo.coins.map((k, j) => (
                <button
                  key={j}
                  type="button"
                  className="photos-coin"
                  style={{ left: `${k.x * 100}%`, top: `${k.y * 100}%` }}
                  aria-label={["Coin haut gauche", "Coin haut droit", "Coin bas droit", "Coin bas gauche"][j]}
                  onPointerDown={(e) => {
                    e.currentTarget.parentElement!.setPointerCapture(e.pointerId);
                    tire.current = j;
                  }}
                  onKeyDown={(e) => {
                    const pas = e.shiftKey ? 0.02 : 0.004;
                    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
                    if (!d) return;
                    e.preventDefault();
                    setPhotos(photos.map((p, i) => (i === choisie ? { ...p, coins: p.coins.map((c, m) => (m === j ? { x: Math.min(1, Math.max(0, c.x + d[0])), y: Math.min(1, Math.max(0, c.y + d[1])) } : c)) } : p)));
                    setSortie(null);
                  }}
                />
              ))}
            </div>
            <figcaption className="fr-text--xs texte-discret">Faites glisser les coins sur ceux de la feuille (ou flèches du clavier).</figcaption>
          </figure>
          <figure className="photos-edition__resultat">
            {resultat ? <img src={resultat} alt="Aperçu de la page redressée" /> : <span className="texte-discret">…</span>}
            <figcaption className="fr-text--xs texte-discret">Aperçu de la page</figcaption>
          </figure>
        </div>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-anticlockwise-line fr-btn--icon-left" onClick={() => changerPhoto({ quart: (photo?.quart ?? 0) + 3 })}>
          Pivoter à gauche
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-clockwise-line fr-btn--icon-left" onClick={() => changerPhoto({ quart: (photo?.quart ?? 0) + 1 })}>
          Pivoter à droite
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-fullscreen-line fr-btn--icon-left" title="Garder la photo entière, sans recadrage" onClick={() => changerPhoto({ coins: TOUTE_LA_PHOTO })}>
          Toute la photo
        </button>
        <button
          type="button"
          className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-delete-bin-line fr-btn--icon-left"
          onClick={() => {
            setPhotos(photos.filter((_, i) => i !== choisie));
            setChoisie(Math.max(0, choisie - 1));
            setSortie(null);
          }}
        >
          {photo?.page ? "Retirer cette page" : "Retirer cette photo"}
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-line fr-btn--icon-left" disabled={choisie === 0} onClick={() => { const l = [...photos]; [l[choisie - 1], l[choisie]] = [l[choisie], l[choisie - 1]]; setPhotos(l); setChoisie(choisie - 1); setSortie(null); }}>
          Avancer
        </button>
      </div>
      <fieldset className="fr-fieldset">
        <legend className="fr-fieldset__legend fr-text--regular">Rendu</legend>
        {RENDUS.map(([id, libelle]) => (
          <div key={id} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`photos-${id}`} name="photos-rendu" checked={rendu === id} onChange={() => { setRendu(id); setSortie(null); }} />
              <label className="fr-label" htmlFor={`photos-${id}`}>{libelle}</label>
            </div>
          </div>
        ))}
      </fieldset>
      <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-3w">
        <input type="checkbox" id="photos-nettete" checked={nettete === "forte" && rendu !== "noir-et-blanc"} disabled={rendu === "noir-et-blanc"} onChange={(e) => { setNettete(e.target.checked ? "forte" : "normale"); setSortie(null); }} aria-describedby="photos-nettete-aide" />
        <label className="fr-label" htmlFor="photos-nettete">
          Netteté renforcée
          <span className="fr-hint-text" id="photos-nettete-aide">
            {rendu === "noir-et-blanc" ? "Sans effet en noir et blanc, déjà tranché." : "Pour une photo un peu floue ou un scan baveux : le contour des lettres redevient franc (un texte illisible le reste)."}
          </span>
        </label>
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="photos-nom">Nom du PDF</label>
        <input id="photos-nom" className="fr-input" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe} onClick={lancer}>
          Faire le PDF ({photos.length} page{photos.length > 1 ? "s" : ""})
        </button>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={`${nom.trim() || "Document photographié"}.pdf`} />}
    </>
  );
}
