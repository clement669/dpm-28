/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PLANCHE — Version 0.101.0 : « Planche d'images » (§IMAGE-PLANCHE). On dépose (ou colle) des
 * images, on choisit combien par page ; l'aperçu montre la première page telle qu'elle sortira. Les
 * légendes, prises des noms de fichiers, se corrigent sur place ; l'ordre se change d'une flèche.
 */
import { useEffect, useState } from "react";
import { ajuster, Case as CaseGeo, cases, legendeDe, MARGE, Orientation, ParPage, TITRE } from "../lib/planche";
import { Avance, Depot, ProprietesOutil, Resultat, useAdresseFichier, useCollerImages, useTravail } from "./commun";

const PAR_PAGE: ParPage[] = [1, 2, 4, 6, 9];

/** Une image de l'aperçu, placée comme dans le PDF (§IMAGE-PLANCHE) : l'aperçu ne ment pas. */
function Case({ fichier, legende, c, hauteurImage, H }: { fichier: File; legende: string | null; c: CaseGeo; hauteurImage: number; H: number }) {
  const url = useAdresseFichier(fichier);
  const [dim, setDim] = useState<[number, number] | null>(null);
  useEffect(() => {
    if (!url) return;
    const i = new Image();
    i.onload = () => setDim([i.naturalWidth, i.naturalHeight]);
    i.src = url;
  }, [url]);
  if (!dim) return null;
  const r = ajuster(c, hauteurImage, dim[0], dim[1]);
  // En SVG, y descend : on retourne les coordonnées du PDF (y monte).
  return (
    <g>
      <image href={url} x={r.x} y={H - r.y - r.h} width={r.l} height={r.h} preserveAspectRatio="none" />
      <rect x={r.x} y={H - r.y - r.h} width={r.l} height={r.h} fill="none" stroke="#ddd" strokeWidth={0.5} />
      {legende && (
        <text x={c.x + c.l / 2} y={H - r.legende} textAnchor="middle" fontSize={9} fill="#3a3a3a" fontFamily="Marianne, Arial, sans-serif">
          {legende.length > 60 ? legende.slice(0, 59) + "…" : legende}
        </text>
      )}
    </g>
  );
}
function Vignette({ fichier }: { fichier: File }) {
  const url = useAdresseFichier(fichier);
  return url ? <img src={url} alt="" className="image-liste__vignette" /> : <span className="image-liste__vignette" />;
}

export default function Planche({ fichiers }: ProprietesOutil) {
  const [images, setImages] = useState<File[]>(fichiers);
  const [legendes, setLegendes] = useState<string[]>(fichiers.map((f) => legendeDe(f.name)));
  const [parPage, setParPage] = useState<ParPage>(fichiers.length >= 6 ? 6 : fichiers.length >= 3 ? 4 : 2);
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [titre, setTitre] = useState("");
  const [avecLegendes, setAvecLegendes] = useState(true);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const t = useTravail();

  const ajouter = (f: File[]) => {
    setImages((l) => [...l, ...f]);
    setLegendes((l) => [...l, ...f.map((x) => legendeDe(x.name))]);
    setSortie(null);
  };
  useCollerImages(ajouter);
  const deplacer = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const echange = <T,>(l: T[]) => {
      const c = [...l];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    };
    setImages(echange);
    setLegendes(echange);
    setSortie(null);
  };
  const retirer = (i: number) => {
    setImages(images.filter((_, k) => k !== i));
    setLegendes(legendes.filter((_, k) => k !== i));
    setSortie(null);
  };

  const lancer = () =>
    void t.lancer(async (surAvance) => {
      const { planchePdf } = await import("../technique/planche");
      setSortie(await planchePdf(images, { parPage, orientation, titre, legendes: avecLegendes ? legendes : null }, surAvance));
    });

  if (!images.length)
    return (
      <>
        <Depot accepte={["image"]} plusieurs onFichiers={ajouter} />
        <p className="fr-hint-text">Vous pouvez aussi coller une capture d'écran (Ctrl + V).</p>
      </>
    );
  const g = cases(parPage, orientation, Boolean(titre.trim()), avecLegendes);
  const pages = Math.ceil(images.length / parPage);
  const change = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setSortie(null);
  };
  return (
    <>
      <div className="planche-atelier">
        <div>
          <div className="outil-reglages planche-reglages">
            <fieldset className="fr-fieldset fr-mb-0">
              <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Images par page</legend>
              <div className="planche-choix">
                {PAR_PAGE.map((n) => (
                  <button key={n} type="button" className={`formulaire-genre${n === parPage ? " formulaire-genre--choisi" : ""}`} aria-pressed={n === parPage} onClick={() => change(setParPage)(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="fr-fieldset fr-mb-0">
              <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Page</legend>
              <div className="planche-choix">
                {(["portrait", "paysage"] as Orientation[]).map((o) => (
                  <button key={o} type="button" className={`formulaire-genre${o === orientation ? " formulaire-genre--choisi" : ""}`} aria-pressed={o === orientation} onClick={() => change(setOrientation)(o)}>
                    <span className={`fr-icon-file-line fr-icon--sm${o === "paysage" ? " planche-paysage" : ""}`} aria-hidden="true" /> {o === "portrait" ? "Portrait" : "Paysage"}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="fr-input-group fr-mb-1w">
            <label className="fr-label" htmlFor="planche-titre">
              Titre de la planche <span className="fr-hint-text">Facultatif, en haut de chaque page (« Visite de l'école Jules-Ferry, 12 janvier »).</span>
            </label>
            <input id="planche-titre" className="fr-input" value={titre} onChange={(e) => change(setTitre)(e.target.value)} />
          </div>
          <div className="fr-checkbox-group fr-mb-2w">
            <input type="checkbox" id="planche-legendes" checked={avecLegendes} onChange={(e) => change(setAvecLegendes)(e.target.checked)} />
            <label className="fr-label" htmlFor="planche-legendes">
              Une légende sous chaque image
            </label>
          </div>
          <ul className="image-liste planche-liste">
            {images.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                <Vignette fichier={f} />
                <span className="image-liste__nom">
                  {avecLegendes ? (
                    <input className="fr-input planche-legende" aria-label={`Légende de l'image ${i + 1}`} value={legendes[i]} onChange={(e) => change(setLegendes)(legendes.map((x, k) => (k === i ? e.target.value : x)))} />
                  ) : (
                    f.name
                  )}
                </span>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-up-line" aria-label={`Monter l'image ${i + 1}`} disabled={i === 0} onClick={() => deplacer(i, -1)} />
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-down-line" aria-label={`Descendre l'image ${i + 1}`} disabled={i === images.length - 1} onClick={() => deplacer(i, 1)} />
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" aria-label={`Retirer l'image ${i + 1}`} onClick={() => retirer(i)} />
              </li>
            ))}
          </ul>
          <Depot accepte={["image"]} plusieurs compact onFichiers={ajouter} />
          <p className="fr-hint-text">Ou collez une capture d'écran (Ctrl + V).</p>
        </div>
        <aside aria-label="Aperçu de la première page">
          <svg className="planche-apercu" viewBox={`0 0 ${g.page.l} ${g.page.h}`} role="img" aria-label={`Aperçu de la page 1 : ${Math.min(parPage, images.length)} image${images.length > 1 ? "s" : ""}`}>
            <rect width={g.page.l} height={g.page.h} fill="#fff" />
            {titre.trim() && (
              <text x={MARGE} y={MARGE + TITRE - 12} fontSize={15} fontWeight={700} fill="#000091" fontFamily="Marianne, Arial, sans-serif">
                {titre.length > 70 ? titre.slice(0, 69) + "…" : titre}
              </text>
            )}
            {images.slice(0, parPage).map((f, i) => (
              <Case key={`${f.name}-${i}`} fichier={f} legende={avecLegendes ? legendes[i] : null} c={g.cases[i]} hauteurImage={g.image} H={g.page.h} />
            ))}
          </svg>
          <p className="fr-hint-text fr-mt-1w">
            {pages > 1 ? `Page 1 sur ${pages} (A4 ${orientation}).` : `Une page A4 ${orientation}.`}
          </p>
        </aside>
      </div>
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-layout-grid-line fr-btn--icon-left" disabled={t.occupe} onClick={lancer}>
          Créer la planche (PDF)
        </button>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={`${(titre.trim() || "Planche d'images").replace(/[\\/:*?"<>|]/g, "-")}.pdf`} texteAuto={false} />}
    </>
  );
}
