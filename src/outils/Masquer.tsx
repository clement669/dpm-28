/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-MASQUER — Version 0.22.0 : effacer pour de bon des données avant un envoi
 * (§BOITE-PDF-MASQUER). On trace des rectangles sur la page, à la souris ou au doigt ; chaque
 * rectangle se retire d'un clic. Les pages masquées deviennent des images : le texte dessous
 * disparaît vraiment.
 */
import { PointerEvent as EvenementPointeur, useEffect, useRef, useState } from "react";
import { nomDerive } from "../lib/pages";
import type { Zone } from "../technique/pdfOutils";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

export default function Masquer({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [octets, setOctets] = useState<Uint8Array | null>(null);
  const [page, setPage] = useState(1);
  const [image, setImage] = useState<{ url: string; total: number; ratio: number } | null>(null);
  const [zones, setZones] = useState<Map<number, Zone[]>>(new Map());
  const [trace, setTrace] = useState<Zone | null>(null);
  const depart = useRef<{ x: number; y: number } | null>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setZones(new Map());
    setPage(1);
    setSortie(null);
    void fichier.arrayBuffer().then((b) => setOctets(new Uint8Array(b)));
  }, [fichier]);

  useEffect(() => {
    if (!octets) return;
    setImage(null);
    void t.lancer(async () => {
      const { imagePage } = await import("../technique/pdfOutils");
      setImage(await imagePage(octets, page, 1400));
    });
  }, [octets, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const position = (e: EvenementPointeur) => {
    const r = cadre.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const ajouter = (z: Zone) => {
    setZones(new Map(zones).set(page, [...(zones.get(page) ?? []), z]));
    setSortie(null);
  };
  const ici = zones.get(page) ?? [];
  const nb = [...zones.values()].reduce((s, l) => s + l.length, 0);
  const pagesMasquees = [...zones.entries()].filter(([, l]) => l.length).map(([p]) => p).sort((a, b) => a - b);

  const lancer = () =>
    octets &&
    void t.lancer(async (surAvance) => {
      const { masquer } = await import("../technique/pdfOutils");
      setSortie(await masquer(octets, zones, surAvance));
    });

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={image ? `${image.total} page${image.total > 1 ? "s" : ""}` : undefined} />
      <p className="fr-text--sm texte-discret">
        Tracez un rectangle sur chaque donnée à effacer (nom, adresse, numéro…). Un clic sur un rectangle le retire. Les pages masquées sont refaites en image : le texte dessous disparaît pour de bon.
      </p>
      {image && image.total > 1 && (
        <div className="masquer-pages">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line" aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span>
            Page {page} sur {image.total}
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line" aria-label="Page suivante" disabled={page === image.total} onClick={() => setPage(page + 1)} />
        </div>
      )}
      {t.avance && !image && <Avance {...t.avance} />}
      {image && (
        <div
          ref={cadre}
          className="masquer-page"
          style={{ aspectRatio: String(image.ratio) }}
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
            if (trace && trace.l > 0.005 && trace.h > 0.003) ajouter(trace);
            depart.current = null;
            setTrace(null);
          }}
        >
          <img src={image.url} alt={`Page ${page}`} draggable={false} />
          {ici.map((z, i) => (
            <button
              key={i}
              type="button"
              className="masquer-zone"
              style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.l * 100}%`, height: `${z.h * 100}%` }}
              title="Retirer ce masque"
              aria-label={`Retirer le masque ${i + 1} de la page ${page}`}
              onClick={() => {
                setZones(new Map(zones).set(page, ici.filter((_, k) => k !== i)));
                setSortie(null);
              }}
            />
          ))}
          {trace && <span className="masquer-zone masquer-zone--trace" style={{ left: `${trace.x * 100}%`, top: `${trace.y * 100}%`, width: `${trace.l * 100}%`, height: `${trace.h * 100}%` }} />}
        </div>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe || !nb} onClick={lancer}>
          {nb ? `Effacer ${nb} zone${nb > 1 ? "s" : ""} (page${pagesMasquees.length > 1 ? "s" : ""} ${pagesMasquees.join(", ")})` : "Tracez d'abord une zone"}
        </button>
      </div>
      {t.avance && image && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={nomDerive(fichier.name, "masqué")}><p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Relisez le PDF produit avant de l'envoyer : ce qui n'a pas été masqué reste lisible.</p></Resultat>}
    </>
  );
}
