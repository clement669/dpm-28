/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACADEMIE-LECTURES — Version 0.45.0 : les données ouvertes de la DRANE Centre-Val de Loire (data.gouv.fr),
 * lues sans réseau ici (la lecture vit dans src/technique/academie.ts, §ACADEMIE-SOURCES).
 *
 * Deux fichiers GeoJSON de la région, dont on ne garde que l'Eure-et-Loir :
 *   - les contours officiels des circonscriptions du 1er degré : ils tracent les limites sur la carte et
 *     rattachent les communes sans école publique, que l'annuaire ne permet pas de situer ;
 *   - les communes des territoires éducatifs ruraux (TER), avec le nom de leur TER.
 * Les noms des propriétés sont des libellés français (« Code commune (INSEE) ») : je les retrouve sans
 * tenir compte des accents, des majuscules ni de la ponctuation, au cas où la DRANE les retouche.
 */
import type { Fiche } from "./annuaire";
import { simplifier, type Commune } from "./geo";
import type { ZoneCommune } from "./secteurs";

type Point = [number, number];
type Proprietes = Record<string, unknown>;
interface Entite {
  properties?: Proprietes | null;
  geometry?: { type?: string; coordinates?: unknown } | null;
}

const cleSimple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** La valeur d'une propriété, d'après l'un de ses libellés possibles. */
export function propriete(p: Proprietes | null | undefined, ...libelles: string[]): string {
  if (!p) return "";
  const voulues = libelles.map(cleSimple);
  for (const [k, v] of Object.entries(p)) if (voulues.includes(cleSimple(k)) && v !== null && v !== undefined) return String(v).trim();
  return "";
}

const enEureEtLoir = (p: Proprietes | null | undefined) => {
  const dep = propriete(p, "Code département", "code_departement", "code_dep");
  if (dep) return dep.replace(/^0+/, "") === "28";
  const commune = propriete(p, "Code commune (INSEE)", "code_commune", "code_insee");
  if (commune) return commune.startsWith("28");
  const nom = propriete(p, "Département", "departement", "libelle_departement");
  if (nom) return cleSimple(nom) === "eureetloir";
  return propriete(p, "UAI").startsWith("028");
};

/** Les polygones d'une géométrie (Polygon ou MultiPolygon), en anneaux de points [lon, lat]. */
function polygonesDe(g: Entite["geometry"]): Point[][][] {
  if (!g || !Array.isArray(g.coordinates)) return [];
  if (g.type === "Polygon") return [g.coordinates as Point[][]];
  if (g.type === "MultiPolygon") return g.coordinates as Point[][][];
  return [];
}

export interface ContourCirconscription {
  /** Nom officiel (« Chartres 1 », par exemple). */
  nom: string;
  uai: string;
  polygones: Point[][][];
}

/** Les contours des circonscriptions de l'Eure-et-Loir. */
export function lireContoursCirconscriptions(geojson: { features?: Entite[] }): ContourCirconscription[] {
  return (geojson.features ?? [])
    .filter((f) => enEureEtLoir(f.properties))
    .map((f) => ({
      nom: propriete(f.properties, "Nom", "nom_circonscription", "Circonscription"),
      uai: propriete(f.properties, "UAI").toUpperCase(),
      // Simplifiés comme les communes : le tracé reste fidèle à l'œil, et la copie sur le poste reste légère.
      polygones: polygonesDe(f.geometry).map((poly) => poly.map((anneau) => simplifier(anneau, 0.0003).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5] as Point))),
    }))
    .filter((c) => c.nom && c.polygones.length);
}

/** Les territoires éducatifs ruraux : code de la commune → nom du TER (Eure-et-Loir). */
export function lireTer(geojson: { features?: Entite[] }): [string, string][] {
  const r: [string, string][] = [];
  for (const f of geojson.features ?? []) {
    if (!enEureEtLoir(f.properties)) continue;
    const code = propriete(f.properties, "Code commune (INSEE)", "code_commune", "code_insee");
    const nom = propriete(f.properties, "Nom du TER", "nom_du_ter", "TER");
    if (/^\d[\dAB]\d{3}$/.test(code) && nom) r.push([code, nom]);
  }
  return r;
}

/** Le point est-il dans l'un des polygones (règle pair-impair, trous compris) ? */
export function pointDans(p: Point, polygones: Point[][][]): boolean {
  const [x, y] = p;
  for (const poly of polygones) {
    let dedans = false;
    for (const anneau of poly) {
      for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
        const [xi, yi] = anneau[i];
        const [xj, yj] = anneau[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
      }
    }
    if (dedans) return true;
  }
  return false;
}

/** Un point représentatif de la commune : le centre de son plus grand anneau extérieur. */
export function centreDe(c: Pick<Commune, "polygones">): Point | null {
  let meilleur: Point[] | null = null;
  for (const poly of c.polygones) if (poly[0] && (!meilleur || poly[0].length > meilleur.length)) meilleur = poly[0];
  if (!meilleur?.length) return null;
  const n = meilleur.length;
  return [meilleur.reduce((s, q) => s + q[0], 0) / n, meilleur.reduce((s, q) => s + q[1], 0) / n];
}

/**
 * §ACADEMIE-CIRCONSCRIPTIONS — Les circonscriptions de chaque commune : celles de ses écoles publiques
 * (l'annuaire, qui sait aussi partager une ville entre deux circonscriptions), puis, pour les communes
 * sans école publique, le contour officiel qui contient leur centre.
 *
 * Le contour officiel prend le nom employé par l'annuaire : celui de la majorité des écoles publiques
 * situées à l'intérieur (les deux sources n'écrivent pas forcément les noms de la même façon).
 */
export function circonscriptionsDesCommunes(deduites: Map<string, ZoneCommune[]>, contours: ContourCirconscription[], communes: Pick<Commune, "code" | "polygones">[], fiches: Fiche[]): Map<string, ZoneCommune[]> {
  if (!contours.length) return deduites;
  const nomAnnuaire = contours.map((c) => {
    const comptes = new Map<string, number>();
    for (const f of fiches) {
      if (f.categorie !== "ecole" || f.statut === "Privé" || !f.circonscription || f.lat === null || f.lon === null) continue;
      if (pointDans([f.lon, f.lat], c.polygones)) comptes.set(f.circonscription, (comptes.get(f.circonscription) ?? 0) + 1);
    }
    return [...comptes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? c.nom;
  });
  const r = new Map(deduites);
  for (const x of communes) {
    if (r.get(x.code)?.length) continue;
    const p = centreDe(x);
    const i = p ? contours.findIndex((c) => pointDans(p, c.polygones)) : -1;
    if (i >= 0) r.set(x.code, [{ cle: nomAnnuaire[i], libelle: nomAnnuaire[i], court: nomAnnuaire[i] }]);
  }
  return r;
}

/** §ACADEMIE-TER — Les zones « territoire éducatif rural » : une par TER, sur ses communes. */
export function zonesTer(ter: [string, string][]): Map<string, ZoneCommune[]> {
  const r = new Map<string, ZoneCommune[]>();
  for (const [code, nom] of ter) r.set(code, [{ cle: nom, libelle: `TER ${nom}`, court: nom }]);
  return r;
}

/** §ACADEMIE-EPCI — Les zones « intercommunalité » : celle de chaque commune, d'après geo.api.gouv.fr. */
export function zonesEpci(communes: Pick<Commune, "code" | "epci">[]): Map<string, ZoneCommune[]> {
  const r = new Map<string, ZoneCommune[]>();
  for (const c of communes) if (c.epci) r.set(c.code, [{ cle: c.epci.code, libelle: c.epci.nom, court: courtEpci(c.epci.nom) }]);
  return r;
}

/** « Communauté d'agglomération Chartres Métropole » → « Chartres Métropole » (étiquette sur la carte). */
export function courtEpci(nom: string): string {
  return nom.replace(/^(Communauté (de communes|d'agglomération|urbaine)|CC|CA|Métropole)\s+(du |de la |des |de l'|d'|de )?/i, "").trim() || nom;
}

/**
 * §CARTE-COUVERTURE — 0.45.1 : la part de la vue occupée par le territoire le plus présent (0 à 1).
 *
 * La vue est quadrillée (12 × 12 points) ; chaque point prend la zone de la commune qui le contient.
 * Un point hors de toute commune (hors du département) ne compte pour aucune zone. Au-delà de 90 %,
 * la carte efface l'à-plat de couleur : il ne distingue plus rien et voile le fond de plan.
 */
export function partDominante(
  vue: { ouest: number; sud: number; est: number; nord: number },
  communes: { code: string; polygones: Point[][][]; boite: [number, number, number, number] }[],
  zones: Map<string, ZoneCommune[]>,
  pas = 12,
): number {
  const comptes = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < pas; i++) {
    for (let j = 0; j < pas; j++) {
      const x = vue.ouest + ((i + 0.5) / pas) * (vue.est - vue.ouest);
      const y = vue.sud + ((j + 0.5) / pas) * (vue.nord - vue.sud);
      total++;
      const c = communes.find((k) => x >= k.boite[0] && x <= k.boite[2] && y >= k.boite[1] && y <= k.boite[3] && pointDans([x, y], k.polygones));
      const z = c ? zones.get(c.code) : undefined;
      if (z?.length === 1) comptes.set(z[0].cle, (comptes.get(z[0].cle) ?? 0) + 1);
    }
  }
  return total ? Math.max(0, ...comptes.values()) / total : 0;
}

/** La boîte englobante [ouest, sud, est, nord] d'une commune. */
export function boiteDe(polygones: Point[][][]): [number, number, number, number] {
  let o = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polygones) for (const [x, y] of poly[0] ?? []) {
    if (x < o) o = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [o, s, e, n];
}
