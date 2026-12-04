/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-IMAGE-MASQUER — Version 0.24.0 : recouvrir pour de bon une zone d'une image (un nom
 * sur une capture d'écran, un visage, une plaque d'immatriculation) avant de l'envoyer
 * (§BOITE-IMAGE-MASQUER). Les rectangles se tracent comme dans « Masquer des données » (PDF).
 */
import { PointerEvent as EvenementPointeur, useEffect, useRef, useState } from "react";
import { formatDeFichier, nomImage } from "../lib/retouche";
import type { ZoneImage } from "../technique/retouche";
import { Depot, FichierChoisi, ProprietesOutil, Resultat, useAdresseFichier, useTravail } from "./commun";

export default function ImageMasquer({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [ratio, setRatio] = useState(1);
  const [zones, setZones] = useState<ZoneImage[]>([]);
  const [trace, setTrace] = useState<ZoneImage | null>(null);
  const [mode, setMode] = useState<"noir" | "pixels">("noir");
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const depart = useRef<{ x: number; y: number } | null>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const t = useTravail();
  const url = useAdresseFichier(fichier);
  useEffect(() => {
    setZones([]);
    setSortie(null);
  }, [fichier]);

  const position = (e: EvenementPointeur) => {
    const r = cadre.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const format = fichier ? formatDeFichier(fichier.type, fichier.name) : "png";
  const lancer = () =>
    fichier &&
    void t.lancer(async () => {
      const { masquerImage } = await import("../technique/retouche");
      setSortie((await masquerImage(fichier, zones, mode, format)).octets);
    });

  if (!fichier) return <Depot accepte={["image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      <p className="fr-text--sm texte-discret">Tracez un rectangle sur chaque zone à cacher. Un clic sur un rectangle le retire.</p>
      <div
        ref={cadre}
        className="masquer-page masquer-page--image"
        style={{ aspectRatio: String(ratio) }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest(".masquer-zone")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          depart.current = position(e);
          setTrace({ ...depart.current, l: 0, h: 0 });
        }}
        onPointerMove={(e) => {
          if (!depart.current) return;
          const p = position(e);
          const d = depart.current;
          setTrace({ x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), l: Math.abs(p.x - d.x), h: Math.abs(p.y - d.y) });
        }}
        onPointerUp={() => {
          if (trace && trace.l > 0.005 && trace.h > 0.005) {
            setZones([...zones, trace]);
            setSortie(null);
          }
          depart.current = null;
          setTrace(null);
        }}
      >
        {url && <img src={url} alt="Image à masquer" draggable={false} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))} />}
        {zones.map((z, i) => (
          <button
            key={i}
            type="button"
            className={`masquer-zone${mode === "pixels" ? " masquer-zone--pixels" : ""}`}
            style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.l * 100}%`, height: `${z.h * 100}%` }}
            title="Retirer ce masque"
            aria-label={`Retirer le masque ${i + 1}`}
            onClick={() => {
              setZones(zones.filter((_, k) => k !== i));
              setSortie(null);
            }}
          />
        ))}
        {trace && <span className="masquer-zone masquer-zone--trace" style={{ left: `${trace.x * 100}%`, top: `${trace.y * 100}%`, width: `${trace.l * 100}%`, height: `${trace.h * 100}%` }} />}
      </div>
      <fieldset className="fr-fieldset fr-mt-2w fr-mb-0">
        <legend className="fr-fieldset__legend fr-text--regular fr-pb-1v">Recouvrir</legend>
        {(
          [
            ["noir", "D'un aplat noir"],
            ["pixels", "De gros pixels (plus discret, tout aussi illisible)"],
          ] as const
        ).map(([v, l]) => (
          <div key={v} className="fr-fieldset__element fr-fieldset__element--inline">
            <div className="fr-radio-group fr-radio-group--sm">
              <input type="radio" id={`masquer-image-${v}`} name="masquer-image-mode" checked={mode === v} onChange={() => { setMode(v); setSortie(null); }} />
              <label className="fr-label" htmlFor={`masquer-image-${v}`}>{l}</label>
            </div>
          </div>
        ))}
      </fieldset>
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe || !zones.length} onClick={lancer}>
          {zones.length ? `Masquer ${zones.length} zone${zones.length > 1 ? "s" : ""}` : "Tracez d'abord une zone"}
        </button>
      </div>
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && (
        <Resultat octets={sortie} nom={nomImage(fichier.name, "masquée", format)} type={`image/${format}`} avant={fichier.size}>
          <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Les métadonnées de la photo (lieu, appareil) ne sont pas recopiées. Regardez l'image produite avant de l'envoyer.</p>
        </Resultat>
      )}
    </>
  );
}
