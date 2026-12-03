/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-PETIT-PLAN — Le petit plan de situation des fiches de l'annuaire, sans bibliothèque.
 *
 * Quelques tuiles de 256 pixels du Plan IGN, placées autour du point par un calcul de projection
 * (Web Mercator), et un repère. Léger, et suffisant pour situer une école. Pour une vraie carte, on
 * passe à l'outil Carte (bouton d'agrandissement).
 */
import { useState } from "react";

/**
 * Lot 14 : petite carte centrée sur une adresse, fond « Plan IGN » de la Géoplateforme (données
 * publiques de l'IGN, sans clé). Pas de bibliothèque : quelques tuiles de 256 pixels placées
 * autour du point, un repère au centre, et un zoom.
 */
const TAILLE = 256;
const ZOOM_MIN = 11;
const ZOOM_MAX = 18;

export function tuileIGN(z: number, x: number, y: number): string {
  return `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/png`;
}

/** Position du point en pixels « monde » (projection Web Mercator) au zoom z. */
export function pixelsMonde(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = TAILLE * 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

export function lienGeoportail(lat: number, lon: number): string {
  return `https://www.geoportail.gouv.fr/carte?c=${lon.toFixed(5)},${lat.toFixed(5)}&z=17&l0=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2::GEOPORTAIL:OGC:WMTS(1)&permalink=yes`;
}

/** Petit plan de situation ; « Agrandir » ouvre l'outil Carte centré sur le point (lot 15 bis). */
export function CarteIGN({ lat, lon, libelle, onAgrandir }: { lat: number; lon: number; libelle: string; onAgrandir?: () => void }) {
  const [z, setZ] = useState(16);
  const p = pixelsMonde(lat, lon, z);
  const tx = Math.floor(p.x / TAILLE);
  const ty = Math.floor(p.y / TAILLE);
  // 5 × 3 tuiles autour du point : de quoi remplir le cadre, quelle que soit sa largeur.
  const tuiles: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) tuiles.push({ x: tx + dx, y: ty + dy });
  const decalageX = p.x - (tx - 2) * TAILLE;
  const decalageY = p.y - (ty - 1) * TAILLE;
  return (
    <figure className="carte-ign" aria-label={`Plan de situation : ${libelle}`}>
      <div className="carte-ign__cadre">
        <div className="carte-ign__tuiles" style={{ left: `calc(50% - ${decalageX}px)`, top: `calc(50% - ${decalageY}px)` }}>
          {tuiles.map((t, i) => (
            <img key={`${z}-${t.x}-${t.y}`} src={tuileIGN(z, t.x, t.y)} alt="" width={TAILLE} height={TAILLE} loading="lazy" decoding="async" draggable={false} style={{ left: (i % 5) * TAILLE, top: Math.floor(i / 5) * TAILLE }} />
          ))}
        </div>
        <span className="carte-ign__repere fr-icon-map-pin-2-fill" aria-hidden="true" />
        <div className="carte-ign__zoom">
          <button type="button" className="fr-icon-add-line" aria-label="Rapprocher" title="Rapprocher" disabled={z >= ZOOM_MAX} onClick={() => setZ(z + 1)} />
          <button type="button" className="fr-icon-subtract-line" aria-label="Éloigner" title="Éloigner" disabled={z <= ZOOM_MIN} onClick={() => setZ(z - 1)} />
          {onAgrandir && <button type="button" className="fr-icon-fullscreen-line" aria-label="Agrandir : ouvrir la carte" title="Agrandir : ouvrir la carte" onClick={onAgrandir} />}
        </div>
      </div>
      <figcaption className="carte-ign__legende">
        <span>© IGN – Plan IGN</span>
        <a href={lienGeoportail(lat, lon)} target="_blank" rel="noopener noreferrer" title="Ouvrir sur Géoportail (nouvelle fenêtre)">Ouvrir sur Géoportail</a>
      </figcaption>
    </figure>
  );
}
