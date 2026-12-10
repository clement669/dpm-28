/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-CALCULS — Lot 15 : les calculs géographiques, purs et testés.
 *
 * Contours des communes simplifiés, distances, commune reconnue dans une adresse tapée,
 * établissements les plus proches, centre d'une commune pour y poser une étiquette, voisinage des
 * communes pour colorier la carte. Rien ici ne touche au réseau ni à l'écran.
 *
 * Les coordonnées suivent l'ordre du GeoJSON : [longitude, latitude]. Leaflet, lui, veut
 * [latitude, longitude] ; c'est la source d'erreur la plus classique en cartographie, et je l'ai
 * commise comme tout le monde. Méfiez-vous en à chaque passage de l'un à l'autre.
 */
import { Categorie, Fiche, normaliser } from "./annuaire";

export type Point = [number, number]; // [longitude, latitude], comme en GeoJSON

export interface Commune {
  code: string;
  nom: string;
  population: number | null;
  codesPostaux: string[];
  /** 0.45.0 : l'intercommunalité (EPCI) de la commune, quand geo.api.gouv.fr la donne. */
  epci?: { code: string; nom: string } | null;
  /** Polygones (anneaux de points [lon, lat]), simplifiés. */
  polygones: Point[][][];
}

/** Distance d'un point à un segment (en degrés, suffisant pour simplifier un tracé). */
function distanceSegment(p: Point, a: Point, b: Point): number {
  const [x, y] = p;
  const [x1, y1] = a;
  const [x2, y2] = b;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

/**
 * §CARTE-SIMPLIFIER — La simplification de Douglas-Peucker, sans récursion : un contour allégé de ses points superflus.
 *
 * Simplification de Douglas-Peucker (sans récursion profonde).
 */
export function simplifier(points: Point[], tolerance: number): Point[] {
  if (points.length <= 4) return points;
  const garder = new Uint8Array(points.length);
  garder[0] = 1;
  garder[points.length - 1] = 1;
  const pile: [number, number][] = [[0, points.length - 1]];
  while (pile.length) {
    const [debut, fin] = pile.pop()!;
    let max = 0;
    let indice = -1;
    for (let i = debut + 1; i < fin; i++) {
      const d = distanceSegment(points[i], points[debut], points[fin]);
      if (d > max) {
        max = d;
        indice = i;
      }
    }
    if (indice > 0 && max > tolerance) {
      garder[indice] = 1;
      pile.push([debut, indice], [indice, fin]);
    }
  }
  const r = points.filter((_, i) => garder[i]);
  return r.length >= 4 ? r : points;
}

const arrondi = (p: Point): Point => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];

interface EntiteGeo {
  properties?: { code?: string; nom?: string; population?: number; codesPostaux?: string[]; epci?: { code?: string; nom?: string } | null };
  geometry?: { type?: string; coordinates?: unknown };
}

/**
 * §CARTE-LIRE-COMMUNES — Le GeoJSON de geo.api.gouv.fr devient une liste de communes aux contours simplifiés (≈ 30 m).
 *
 * GeoJSON de geo.api.gouv.fr → communes aux contours simplifiés (≈ 30 m), bien plus légers.
 */
export function lireCommunes(geojson: { features?: EntiteGeo[] }, tolerance = 0.0003): Commune[] {
  return (geojson.features ?? [])
    .map((f) => {
      const g = f.geometry;
      const brut = (g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : []) as Point[][][];
      return {
        code: String(f.properties?.code ?? ""),
        nom: String(f.properties?.nom ?? ""),
        population: typeof f.properties?.population === "number" ? f.properties.population : null,
        codesPostaux: f.properties?.codesPostaux ?? [],
        epci: f.properties?.epci?.code && f.properties.epci.nom ? { code: String(f.properties.epci.code), nom: String(f.properties.epci.nom) } : null,
        polygones: brut.map((poly) => poly.map((anneau) => simplifier(anneau, tolerance).map(arrondi))),
      };
    })
    .filter((c) => c.code && c.polygones.length);
}

/** Distance à vol d'oiseau, en kilomètres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** « 1,2 km », « 350 m ». */
export function texteDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${(Math.round(km * 10) / 10).toLocaleString("fr-FR")} km`;
}

/**
 * §CARTE-COMMUNE-CITEE — La commune d'Eure-et-Loir citée dans une adresse tapée, pour limiter la recherche de la BAN.
 *
 * Commune d'Eure-et-Loir citée dans une adresse tapée (« 12 rue de la gare luce » → Lucé),
 * pour limiter la recherche de la Base Adresse Nationale à cette commune. La commune écrite le
 * plus à la fin l'emporte (« rue de Chartres, Lucé » → Lucé) ; à égalité, le nom le plus long.
 */
export function communeCitee(requete: string, communes: Pick<Commune, "code" | "nom">[]): { code: string; nom: string; reste: string } | null {
  const q = ` ${normaliser(requete)} `;
  let meilleure: { code: string; nom: string; reste: string; fin: number; taille: number } | null = null;
  for (const c of communes) {
    const n = normaliser(c.nom);
    if (n.length < 3) continue;
    const i = q.lastIndexOf(` ${n} `);
    if (i < 0) continue;
    const fin = i + n.length;
    if (!meilleure || fin > meilleure.fin || (fin === meilleure.fin && n.length > meilleure.taille)) {
      meilleure = { code: c.code, nom: c.nom, reste: `${q.slice(0, i)} ${q.slice(fin + 1)}`.replace(/\s+/g, " ").trim(), fin, taille: n.length };
    }
  }
  return meilleure ? { code: meilleure.code, nom: meilleure.nom, reste: meilleure.reste } : null;
}

/**
 * §CARTE-PLUS-PROCHES — Les établissements les plus proches d'un point, à vol d'oiseau.
 *
 * Les établissements les plus proches d'un point (écoles, collèges… selon les catégories).
 */
export function plusProches(fiches: Fiche[], lat: number, lon: number, categories: Categorie[], n = 5): { fiche: Fiche; km: number }[] {
  return fiches
    .filter((f) => f.lat !== null && f.lon !== null && categories.includes(f.categorie))
    .map((f) => ({ fiche: f, km: distanceKm(lat, lon, f.lat!, f.lon!) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

export interface ResultatAdresse {
  libelle: string;
  lat: number;
  lon: number;
  type: string;
  codeCommune: string;
}

/** Réponse de la Base Adresse Nationale → adresses d'Eure-et-Loir. */
export function lireAdresses(reponse: { features?: { geometry?: { coordinates?: number[] }; properties?: Record<string, unknown> }[] }): ResultatAdresse[] {
  return (reponse.features ?? [])
    .map((f) => ({
      libelle: String(f.properties?.label ?? ""),
      lon: Number(f.geometry?.coordinates?.[0]),
      lat: Number(f.geometry?.coordinates?.[1]),
      type: String(f.properties?.type ?? ""),
      codeCommune: String(f.properties?.citycode ?? ""),
    }))
    .filter((a) => a.libelle && Number.isFinite(a.lat) && Number.isFinite(a.lon) && a.codeCommune.startsWith("28"));
}

/** Centre d'une commune : barycentre de son plus grand polygone (assez juste pour poser une étiquette). */
export function centreCommune(c: Pick<Commune, "polygones">): { lat: number; lon: number } | null {
  let meilleur: { aire: number; lat: number; lon: number } | null = null;
  for (const poly of c.polygones) {
    const anneau = poly[0];
    if (!anneau || anneau.length < 3) continue;
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
      const f = anneau[j][0] * anneau[i][1] - anneau[i][0] * anneau[j][1];
      a += f;
      cx += (anneau[j][0] + anneau[i][0]) * f;
      cy += (anneau[j][1] + anneau[i][1]) * f;
    }
    if (!a) continue;
    const aire = Math.abs(a / 2);
    if (!meilleur || aire > meilleur.aire) meilleur = { aire, lon: cx / (3 * a), lat: cy / (3 * a) };
  }
  return meilleur ? { lat: meilleur.lat, lon: meilleur.lon } : null;
}

/**
 * §CARTE-VOISINAGES — Les communes voisines, à 150 m près, pour que deux zones contiguës n'aient pas la même couleur.
 *
 * Communes voisines : celles dont les contours passent à moins de ~150 m l'un de l'autre (les
 * contours simplifiés de deux voisines ne gardent pas toujours les mêmes points). Quelques fausses
 * voisines par un coin ne gênent pas : il s'agit seulement de ne pas colorer pareil deux zones qui
 * se touchent. Calcul fait une fois par carte, en quelques millisecondes.
 */
export function voisinages(communes: Pick<Commune, "code" | "polygones">[]): Map<string, Set<string>> {
  const pas = 0.0015;
  const cellules = new Map<string, Set<string>>();
  const noter = (x: number, y: number, code: string) => {
    const k = `${Math.floor(x / pas)}:${Math.floor(y / pas)}`;
    const s = cellules.get(k) ?? new Set<string>();
    s.add(code);
    cellules.set(k, s);
  };
  // Les contours sont parcourus par pas d'un demi-carreau : une longue frontière droite, dont la
  // simplification n'a gardé que les extrémités, est ainsi bien vue des deux côtés.
  for (const c of communes)
    for (const poly of c.polygones)
      for (const anneau of poly)
        for (let i = 1; i < anneau.length; i++) {
          const [x1, y1] = anneau[i - 1];
          const [x2, y2] = anneau[i];
          const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (pas / 2)));
          for (let t = 0; t <= n; t++) noter(x1 + ((x2 - x1) * t) / n, y1 + ((y2 - y1) * t) / n, c.code);
        }
  const r = new Map<string, Set<string>>(communes.map((c) => [c.code, new Set<string>()]));
  for (const [k, s] of cellules) {
    const [i, j] = k.split(":").map(Number);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const autre = cellules.get(`${i + di}:${j + dj}`);
        if (!autre) continue;
        for (const a of s) for (const b of autre) if (a !== b) r.get(a)!.add(b);
      }
  }
  return r;
}
