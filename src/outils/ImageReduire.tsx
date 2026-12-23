/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-IMAGE-REDUIRE — Version 0.24.0 : des photos trop lourdes pour un courriel ou pour
 * Grist, réduites, pivotées au besoin et converties (§BOITE-IMAGE-REDUIRE). Chaque image se pivote
 * à part ; le résultat se télécharge image par image, ou en une archive ZIP.
 * 0.101.0 (§IMAGE-RECADRER) : recadrer tout le lot aux mêmes proportions (carré, 4:3, 16:9…), au centre.
 */
import { useState } from "react";
import { tailleLisible } from "../lib/documents";
import { dejaCompresse, nomsUniques } from "../lib/listes";
import { FormatImage, formatDeFichier, nomImage } from "../lib/retouche";
import { telecharger } from "../technique/xlsx";
import { Avance, Depot, ProprietesOutil, useAdresseFichier, useTravail } from "./commun";

const COTES: [number, string][] = [
  [0, "Taille d'origine"],
  [2400, "Grande (2 400 pixels)"],
  [1600, "Moyenne (1 600 pixels) : courriel, document"],
  [1024, "Petite (1 024 pixels) : écran, message"],
  [480, "Vignette (480 pixels)"],
];
const FORMATS: [FormatImage | "meme", string][] = [
  ["meme", "Même format"],
  ["jpeg", "JPEG (photos)"],
  ["png", "PNG (captures, logos, transparence)"],
  ["webp", "WebP (plus léger, pour le web)"],
];
const CADRAGES: [number, string][] = [
  [0, "Image entière"],
  [1, "Carré (1:1) : avatar, vignette"],
  [4 / 3, "Paysage 4:3 : photo"],
  [16 / 9, "Paysage 16:9 : écran, diaporama"],
  [3 / 4, "Portrait 3:4"],
  [21 / 29.7, "Portrait A4"],
];
const TYPES: Record<FormatImage, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

interface Produite {
  nom: string;
  octets: Uint8Array;
  format: FormatImage;
  avant: number;
  l: number;
  h: number;
}

function Vignette({ fichier, quarts, ratio }: { fichier: File; quarts: number; ratio: number }) {
  const url = useAdresseFichier(fichier);
  if (!url) return <span className="image-liste__vignette" />;
  // Le cadrage choisi se voit déjà sur la vignette (l'image remplit le cadre, comme elle sera coupée).
  return <img src={url} alt="" className="image-liste__vignette" style={{ transform: `rotate(${quarts * 90}deg)`, ...(ratio ? { aspectRatio: String(quarts % 2 ? 1 / ratio : ratio), objectFit: "cover" as const, height: "auto" } : {}) }} />;
}

export default function ImageReduire({ fichiers }: ProprietesOutil) {
  const [images, setImages] = useState<File[]>(fichiers);
  const [quarts, setQuarts] = useState<number[]>(fichiers.map(() => 0));
  const [cote, setCote] = useState(1600);
  const [format, setFormat] = useState<FormatImage | "meme">("meme");
  const [qualite, setQualite] = useState(80);
  const [ratio, setRatio] = useState(0);
  const [sorties, setSorties] = useState<Produite[]>([]);
  const t = useTravail();

  const ajouter = (f: File[]) => {
    setImages([...images, ...f]);
    setQuarts([...quarts, ...f.map(() => 0)]);
    setSorties([]);
  };
  const tourner = (i: number, d: number) => {
    setQuarts(quarts.map((q, k) => (k === i ? (q + d + 4) % 4 : q)));
    setSorties([]);
  };
  const retirer = (i: number) => {
    setImages(images.filter((_, k) => k !== i));
    setQuarts(quarts.filter((_, k) => k !== i));
    setSorties([]);
  };
  const avecQualite = format !== "png" && !(format === "meme" && images.every((f) => formatDeFichier(f.type, f.name) === "png"));

  const lancer = () =>
    void t.lancer(async (surAvance) => {
      const { reduireImage } = await import("../technique/retouche");
      const r: Produite[] = [];
      for (const [i, f] of images.entries()) {
        surAvance(`Image ${i + 1} sur ${images.length}…`, i / images.length);
        const fmt = format === "meme" ? formatDeFichier(f.type, f.name) : format;
        const p = await reduireImage(f, { cote, format: fmt, qualite: qualite / 100, quarts: quarts[i], ratio });
        r.push({ nom: nomImage(f.name, "", fmt), octets: p.octets, format: fmt, avant: f.size, l: p.l, h: p.h });
      }
      const noms = nomsUniques(r.map((x) => x.nom));
      setSorties(r.map((x, i) => ({ ...x, nom: noms[i] })));
    });

  const archive = async () => {
    const { zipSync } = await import("fflate");
    const contenu: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
    for (const s of sorties) contenu[s.nom] = [s.octets, { level: dejaCompresse(s.nom) ? 0 : 6 }];
    telecharger(zipSync(contenu), "images réduites.zip", "application/zip");
  };

  if (!images.length) return <Depot accepte={["image"]} plusieurs onFichiers={ajouter} />;
  const total = sorties.reduce((s, x) => s + x.octets.length, 0);
  const avant = images.reduce((s, f) => s + f.size, 0);
  return (
    <>
      <ul className="image-liste">
        {images.map((f, i) => (
          <li key={`${f.name}-${i}`}>
            <Vignette fichier={f} quarts={quarts[i]} ratio={ratio} />
            <span className="image-liste__nom">
              {f.name}
              <span className="fr-hint-text">{tailleLisible(f.size)}</span>
            </span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-anticlockwise-line" title="Pivoter vers la gauche" aria-label={`Pivoter ${f.name} vers la gauche`} onClick={() => tourner(i, -1)} />
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clockwise-line" title="Pivoter vers la droite" aria-label={`Pivoter ${f.name} vers la droite`} onClick={() => tourner(i, 1)} />
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Retirer" aria-label={`Retirer ${f.name}`} onClick={() => retirer(i)} />
          </li>
        ))}
      </ul>
      <Depot accepte={["image"]} plusieurs compact onFichiers={ajouter} />
      <div className="outil-reglages">
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="reduire-cote">Taille (grand côté)</label>
          <select id="reduire-cote" className="fr-select" value={cote} onChange={(e) => { setCote(Number(e.target.value)); setSorties([]); }}>
            {COTES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="reduire-cadrage">
            Cadrage<span className="fr-hint-text">Au centre, le même pour toutes les images.</span>
          </label>
          <select id="reduire-cadrage" className="fr-select" value={ratio} onChange={(e) => { setRatio(Number(e.target.value)); setSorties([]); }}>
            {CADRAGES.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="reduire-format">Format</label>
          <select id="reduire-format" className="fr-select" value={format} onChange={(e) => { setFormat(e.target.value as FormatImage | "meme"); setSorties([]); }}>
            {FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        {avecQualite && (
          <div className="fr-range-group outil-curseur">
            <label className="fr-label" htmlFor="reduire-qualite">
              Qualité : {qualite} %<span className="fr-hint-text">80 % : aucune différence visible, pour un poids bien moindre.</span>
            </label>
            <input id="reduire-qualite" type="range" min={40} max={95} step={5} value={qualite} onChange={(e) => { setQualite(Number(e.target.value)); setSorties([]); }} />
          </div>
        )}
      </div>
      <p className="fr-hint-text">Les métadonnées des photos (lieu de la prise de vue, appareil) ne sont pas recopiées.</p>
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe} onClick={lancer}>
          {images.length > 1 ? `Réduire les ${images.length} images` : "Réduire l'image"}
        </button>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sorties.length > 0 && (
        <div className="resultat-outil resultat-outil--liste" role="status">
          <span className="fr-icon-checkbox-circle-line resultat-outil__icone" aria-hidden="true" />
          <div className="resultat-outil__texte">
            <p className="fr-mb-1w">
              <strong>{sorties.length > 1 ? `${sorties.length} images` : sorties[0].nom}</strong>
              <span className="fr-text--sm texte-discret"> · {tailleLisible(total)} au lieu de {tailleLisible(avant)}{total < avant ? ` (${Math.round((1 - total / avant) * 100)} % plus léger)` : ""}</span>
            </p>
            <ul className="resultat-fichiers">
              {sorties.map((s) => (
                <li key={s.nom}>
                  <button type="button" className="fr-link fr-icon-download-line fr-link--icon-left" onClick={() => telecharger(s.octets, s.nom, TYPES[s.format])}>
                    {s.nom}
                  </button>
                  <span className="fr-hint-text">{s.l} × {s.h} pixels · {tailleLisible(s.octets.length)}{s.octets.length > s.avant ? " · plus lourde que l'originale : gardez celle-ci seulement pour le format" : ""}</span>
                </li>
              ))}
            </ul>
          </div>
          {sorties.length > 1 && (
            <button type="button" className="fr-btn fr-btn--sm fr-icon-download-line fr-btn--icon-left" onClick={() => void archive()}>
              Tout télécharger (ZIP)
            </button>
          )}
        </div>
      )}
    </>
  );
}
