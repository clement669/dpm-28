/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURBES — Version 0.36.0 (lot 22) : les séries de la vue en courbes plein écran.
 *
 * Une série est un ensemble d'écoles (l'ensemble filtré, une circonscription, une commune, une
 * école) suivi dans le temps pour une mesure : élèves, classes ordinaires, élèves par classe, ou un
 * niveau. Le passé vient des rentrées publiées (écoles fermées depuis comprises) ; la suite, de la
 * dernière rentrée connue et des projections (§PROJECTIONS), mesures simulées comprises.
 *
 * Les couleurs suivent un ordre fixe (jamais recalculé d'après le rang) : une série garde sa
 * couleur quand on en ajoute ou en retire une autre. Palette vérifiée pour les daltonismes et les
 * deux thèmes (contraste faible de deux teintes compensé par les étiquettes directes et le tableau).
 */
import type { EcoleCS } from "./carteScolaire";
import { Annee, NIVEAUX_HISTORIQUE, NiveauHistorique } from "./historique";
import { Controle, corriger, elevesDe, Etat, LigneProj } from "./projections";

// 0.49.0 : dix couleurs (§COURBES-COUCHES), les six premières inchangées.
export const COULEURS_SERIES = ["#417DC4", "#E4794A", "#009081", "#B8901F", "#A558A0", "#6A6AF4", "#68A532", "#D1335B", "#7D4E5B", "#5D5D5D"];
export const SERIES_MAX = COULEURS_SERIES.length;

export type MesureCourbe = "eleves" | "classes" | "ed" | "maternelle" | "elementaire" | "ulis" | NiveauHistorique;

export const MESURES_COURBES: { cle: MesureCourbe; libelle: string; unite: string; groupe: "principal" | "niveau" }[] = [
  { cle: "eleves", libelle: "Élèves", unite: "élèves", groupe: "principal" },
  { cle: "classes", libelle: "Classes", unite: "classes", groupe: "principal" },
  { cle: "ed", libelle: "Élèves par classe", unite: "élèves par classe", groupe: "principal" },
  { cle: "maternelle", libelle: "Maternelle", unite: "élèves", groupe: "niveau" },
  { cle: "elementaire", libelle: "Élémentaire", unite: "élèves", groupe: "niveau" },
  ...(["cp", "ce1", "ce2", "cm1", "cm2"] as const).map((n) => ({ cle: n, libelle: n.toUpperCase(), unite: "élèves", groupe: "niveau" as const })),
  { cle: "ulis", libelle: "ULIS", unite: "élèves", groupe: "niveau" },
];

export interface PointSerie {
  an: number;
  valeur: number;
  nature: "publiee" | "connue" | "projetee";
  bas?: number;
  haut?: number;
}

/** La valeur d'une mesure pour plusieurs écoles à une même rentrée (null si aucune n'a la donnée). */
export function valeurAnnees(annees: Annee[], mesure: MesureCourbe): number | null {
  if (!annees.length) return null;
  const somme = (f: (a: Annee) => number | null | undefined) => {
    let t = 0;
    let vu = false;
    for (const a of annees) {
      const v = f(a);
      if (v !== null && v !== undefined) {
        t += v;
        vu = true;
      }
    }
    return vu ? t : null;
  };
  switch (mesure) {
    case "eleves":
      return somme((a) => a.eleves);
    case "classes":
      return somme((a) => a.divisions ?? a.classes);
    case "ed": {
      const d = somme((a) => (a.ed !== null ? a.divisions : null));
      const p = somme((a) => (a.ed !== null && a.divisions ? a.ed * a.divisions : null));
      return d && p !== null ? Math.round((p / d) * 100) / 100 : null;
    }
    case "maternelle":
      return somme((a) => a.maternelle ?? (NIVEAUX_HISTORIQUE.slice(0, 4).some((n) => a.niveaux[n] !== undefined) ? NIVEAUX_HISTORIQUE.slice(0, 4).reduce((s, n) => s + (a.niveaux[n] ?? 0), 0) : null));
    case "elementaire":
      return somme((a) => a.elementaire ?? (NIVEAUX_HISTORIQUE.slice(4).some((n) => a.niveaux[n] !== undefined) ? NIVEAUX_HISTORIQUE.slice(4).reduce((s, n) => s + (a.niveaux[n] ?? 0), 0) : null));
    case "ulis":
      return somme((a) => a.ulis);
    default:
      return somme((a) => a.niveaux[mesure]);
  }
}

/** La même mesure sur des rentrées projetées (états de projection). */
export function valeurEtats(etats: Etat[], mesure: MesureCourbe): number | null {
  if (!etats.length) return null;
  const t = (f: (e: Etat) => number) => etats.reduce((s, e) => s + f(e), 0);
  const ordinaires = (e: Etat) => NIVEAUX_HISTORIQUE.reduce((s, n) => s + e.niveaux[n], 0);
  switch (mesure) {
    case "eleves":
      return t(elevesDe);
    case "classes":
      return t((e) => e.divisions ?? e.classes ?? 0);
    case "ed": {
      const d = t((e) => e.divisions ?? 0);
      return d ? Math.round((t(ordinaires) / d) * 100) / 100 : null;
    }
    case "maternelle":
      return t((e) => NIVEAUX_HISTORIQUE.slice(0, 4).reduce((s, n) => s + e.niveaux[n], 0));
    case "elementaire":
      return t((e) => NIVEAUX_HISTORIQUE.slice(4).reduce((s, n) => s + e.niveaux[n], 0));
    case "ulis":
      return t((e) => e.ulis);
    default:
      return t((e) => e.niveaux[mesure]);
  }
}

/**
 * §COURBES-SERIE — La série d'un ensemble d'écoles : les rentrées publiées (`completes`, écoles
 * fermées comprises dans `ecoles`), la dernière rentrée connue de chaque école projetée, puis les
 * rentrées projetées de ses lignes (une ligne par école, mesures comprises).
 */
export function serieEnsemble(
  ecoles: EcoleCS[],
  lignes: LigneProj[],
  completes: number[],
  pr: { cible: number; controles: Controle[] },
  options: { projection: boolean; fourchette: boolean; corriger: boolean },
  biais: number,
  mesure: MesureCourbe,
): PointSerie[] {
  const points: PointSerie[] = [];
  for (const an of completes) {
    const v = valeurAnnees(ecoles.flatMap((e) => e.serie.filter((a) => a.an === an)), mesure);
    if (v !== null) points.push({ an, valeur: v, nature: "publiee" });
  }
  if (!options.projection || !lignes.length) return points;
  const projections = lignes.flatMap((l) => l.projections);
  const base = Math.max(...projections.map((p) => p.base));
  if (!completes.includes(base)) {
    const v = valeurEtats(projections.map((p) => p.annees.get(p.base)!), mesure);
    if (v !== null) points.push({ an: base, valeur: v, nature: "connue" });
  }
  const ecartTotal = pr.controles.length ? pr.controles.reduce((s, c) => s + Math.abs(c.biais), 0) / pr.controles.length : 0.02;
  for (let an = base + 1; an <= pr.cible; an++) {
    const etats = lignes.map((l) => l.annees.get(an)).filter((e): e is Etat => !!e);
    if (etats.length !== lignes.length) continue;
    let v = valeurEtats(etats, mesure);
    if (v === null) continue;
    // La correction du biais porte sur les effectifs, pas sur les classes ni leur moyenne de base.
    if (options.corriger && mesure !== "classes") v = mesure === "ed" ? Math.round((v / (1 + biais)) * 100) / 100 : corriger(v, biais);
    const m = mesure === "classes" ? 0 : v * ecartTotal * (an - base);
    const arrondi = (x: number) => (mesure === "ed" ? Math.round(x * 10) / 10 : Math.round(x));
    points.push({ an, valeur: v, nature: "projetee", ...(options.fourchette && m ? { bas: arrondi(v - m), haut: arrondi(v + m) } : {}) });
  }
  return points;
}

/** Une série ramenée à 100 pour sa première rentrée (pour comparer des ensembles de tailles différentes). */
export function enBase100(points: PointSerie[]): PointSerie[] {
  const ref = points[0]?.valeur;
  if (!ref) return points;
  const f = (x: number) => Math.round((x / ref) * 1000) / 10;
  return points.map((p) => ({ ...p, valeur: f(p.valeur), ...(p.bas !== undefined ? { bas: f(p.bas), haut: f(p.haut!) } : {}) }));
}
