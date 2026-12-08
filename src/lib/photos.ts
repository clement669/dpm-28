/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PHOTOS — Version 0.35.2 (lot 22) : les « photos » des projections de la carte scolaire.
 *
 * Une projection bouge dès qu'un constat ou des prévisions arrivent. Pour garder la trace de ce qui
 * a servi à une campagne (le dossier présenté en comité, par exemple), on la fige : une photo
 * retient, pour chaque école projetée, les élèves projetés, les classes et les élèves par classe
 * de la rentrée visée, avec les réglages du moment (correction du biais). On peut ensuite comparer
 * le calcul du jour à une photo, école par école.
 *
 * Une photo est rangée dans la table Grist « PhotosCarteScolaire », son contenu en JSON compact :
 * { v: 1, corriger, biais, ecoles: [[uai, projeté, classes, E/D], …] }.
 */
import { corriger as corrigerBiais, elevesDe, ordinairesDe, ProjectionEcole } from "./projections";

export interface LignePhoto {
  uai: string;
  projete: number;
  divisions: number | null;
  ed: number | null;
}

export interface Photo {
  id: number;
  nom: string;
  /** L'année de la rentrée projetée (2027 pour 2027-2028). */
  rentree: number;
  creeLe: number;
  creePar: string;
  corriger: boolean;
  ecoles: Map<string, LignePhoto>;
}

/**
 * Le contenu JSON d'une photo : toutes les écoles projetées jusqu'à `cible` (pas seulement celles
 * que montrent les filtres : une photo fige la campagne entière), corrigées du biais si demandé.
 */
export function contenuPhoto(projections: Map<string, ProjectionEcole>, cible: number, corriger: boolean, biais: number): string {
  const ecoles: [string, number, number | null, number | null][] = [];
  for (const p of projections.values()) {
    const fin = p.annees.get(cible);
    if (!fin) continue;
    const brut = elevesDe(fin);
    const projete = corriger ? corrigerBiais(brut, biais) : brut;
    const ordinaires = Math.round(ordinairesDe(fin) * (brut ? projete / brut : 1));
    ecoles.push([p.uai, projete, fin.divisions, fin.divisions ? Math.round((ordinaires / fin.divisions) * 100) / 100 : null]);
  }
  return JSON.stringify({ v: 1, corriger, biais: Math.round(biais * 10000) / 10000, ecoles });
}

/** La ligne Grist convertie ; un contenu illisible donne une photo vide plutôt qu'une erreur. */
export function versPhoto(l: Record<string, unknown> & { id: number }): Photo {
  const ecoles = new Map<string, LignePhoto>();
  let corriger = false;
  try {
    const o = JSON.parse(String(l.Contenu ?? "{}")) as { corriger?: boolean; ecoles?: unknown[] };
    corriger = Boolean(o.corriger);
    for (const x of o.ecoles ?? []) {
      if (!Array.isArray(x) || typeof x[0] !== "string" || typeof x[1] !== "number") continue;
      ecoles.set(x[0], { uai: x[0], projete: x[1], divisions: typeof x[2] === "number" ? x[2] : null, ed: typeof x[3] === "number" ? x[3] : null });
    }
  } catch {
    // contenu illisible : photo vide
  }
  return {
    id: l.id,
    nom: String(l.Nom ?? "") || "Photo sans nom",
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    creeLe: Number(l.CreeLe) || 0,
    creePar: String(l.CreePar ?? ""),
    corriger,
    ecoles,
  };
}

/** Le total d'une photo pour un ensemble d'écoles (null si l'une d'elles n'y figure pas). */
export function totalPhoto(photo: Photo, uais: string[]): number | null {
  let t = 0;
  for (const u of uais) {
    const x = photo.ecoles.get(u);
    if (!x) return null;
    t += x.projete;
  }
  return t;
}

/** Le nom proposé pour une nouvelle photo : « Photo du 8 décembre 2026 ». */
export function nomParDefaut(quand = new Date()): string {
  return `Photo du ${quand.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`;
}
