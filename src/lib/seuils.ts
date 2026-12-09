/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SEUILS — Version 0.35.1 (lot 22) : les seuils d'ouverture et de fermeture de classe.
 *
 * Il n'y a pas de grille nationale : chaque département fixe les siens, et ils peuvent changer
 * d'une campagne à l'autre. Ils se saisissent donc dans les réglages de la carte scolaire (communs à
 * l'équipe), en élèves par classe : une moyenne au-delà de laquelle une ouverture s'envisage, une
 * moyenne en deçà de laquelle une fermeture s'envisage. Un seuil laissé vide n'est pas appliqué.
 *
 * Une ligne par genre d'école (maternelle, élémentaire, primaire) ; deux lignes facultatives pour
 * l'éducation prioritaire (REP, REP+), qui l'emportent sur le genre quand elles sont remplies. La
 * « vigilance » signale les écoles proches d'un seuil sans l'avoir franchi.
 *
 * Les élèves comptés sont ceux des classes ordinaires (sans ULIS ni UEMA), divisés par les classes
 * ordinaires : la convention des élèves par classe de tout l'outil (§HISTORIQUE).
 */
import type { TypeEcole } from "./carteScolaire";

export type CategorieSeuil = "maternelle" | "elementaire" | "primaire" | "rep" | "repPlus";

export const CATEGORIES_SEUIL: { cle: CategorieSeuil; libelle: string }[] = [
  { cle: "maternelle", libelle: "Maternelle" },
  { cle: "elementaire", libelle: "Élémentaire" },
  { cle: "primaire", libelle: "Primaire" },
  { cle: "rep", libelle: "REP" },
  { cle: "repPlus", libelle: "REP+" },
];

export interface Seuil {
  ouverture: number | null;
  fermeture: number | null;
}
export type Seuils = Record<CategorieSeuil, Seuil>;

export const SEUILS_VIDES: Seuils = Object.fromEntries(CATEGORIES_SEUIL.map((c) => [c.cle, { ouverture: null, fermeture: null }])) as unknown as Seuils;
export const VIGILANCE_DEFAUT = 1;

const nombre = (v: unknown, min: number, max: number): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : null;
};

/** Des seuils relus (enregistrés ou saisis) : une valeur hors de 1 à 50 est ignorée. */
export function lireSeuils(o: unknown): Seuils {
  const r = structuredClone(SEUILS_VIDES);
  if (!o || typeof o !== "object") return r;
  for (const c of CATEGORIES_SEUIL) {
    const s = (o as Record<string, Partial<Seuil> | undefined>)[c.cle];
    if (s) r[c.cle] = { ouverture: nombre(s.ouverture, 1, 50), fermeture: nombre(s.fermeture, 1, 50) };
  }
  return r;
}

export const aDesSeuils = (s: Seuils) => CATEGORIES_SEUIL.some((c) => s[c.cle].ouverture !== null || s[c.cle].fermeture !== null);

/** Un seuil incohérent : la fermeture au niveau de l'ouverture ou au-dessus. */
export const incoherent = (s: Seuil) => s.ouverture !== null && s.fermeture !== null && s.fermeture >= s.ouverture;

/** Le seuil qui s'applique à une école : celui de l'éducation prioritaire s'il est rempli, sinon celui de son genre. */
export function seuilDe(seuils: Seuils, type: TypeEcole, ep: "" | "REP" | "REP+"): { seuil: Seuil; categorie: CategorieSeuil } | null {
  const genre: CategorieSeuil = type === "maternelle" ? "maternelle" : type === "elementaire" ? "elementaire" : "primaire";
  const prio: CategorieSeuil | null = ep === "REP+" ? "repPlus" : ep === "REP" ? "rep" : null;
  const fusion = (a: Seuil, b: Seuil): Seuil => ({ ouverture: a.ouverture ?? b.ouverture, fermeture: a.fermeture ?? b.fermeture });
  const s = prio ? fusion(seuils[prio], seuils[genre]) : seuils[genre];
  if (s.ouverture === null && s.fermeture === null) return null;
  return { seuil: s, categorie: prio && (seuils[prio].ouverture !== null || seuils[prio].fermeture !== null) ? prio : genre };
}

export type Signal = "ouverture" | "procheOuverture" | "fermeture" | "procheFermeture";

export interface Diagnostic {
  signal: Signal;
  /** Élèves au-delà du seuil (ouverture, fermeture) ou qui manquent pour l'atteindre (proche). */
  eleves: number;
  /** Le seuil en jeu, en élèves par classe. */
  seuil: number;
  /** 0.39.0 : le seuil avant la tolérance d'une école fragile, quand elle l'a abaissé (§FRAGILITE). */
  seuilBase?: number;
  /**
   * 0.39.0 : ce que dit la structure pédagogique (§STRUCTURES). « fermetureImpossible » : la moyenne
   * appelle une fermeture, mais aucune répartition en une classe de moins ne tient ;
   * « ouvertureNecessaire » : les classes actuelles ne suffisent pas à répartir les niveaux.
   */
  structure?: "fermetureImpossible" | "ouvertureNecessaire";
  raison?: string;
}

/**
 * §SEUILS-DIAGNOSTIC — Où en est une école face à ses seuils, avec `eleves` élèves (classes
 * ordinaires) et `classes` classes ordinaires. Null si rien à signaler.
 */
export function diagnostic(eleves: number, classes: number | null, s: Seuil, vigilance = VIGILANCE_DEFAUT, base?: Seuil): Diagnostic | null {
  if (!classes || classes <= 0) return null;
  const d = diagnosticBrut(eleves, classes, s, vigilance);
  if (!d || !base) return d;
  const b = d.signal === "ouverture" || d.signal === "procheOuverture" ? base.ouverture : base.fermeture;
  return b !== null && b !== d.seuil ? { ...d, seuilBase: b } : d;
}

function diagnosticBrut(eleves: number, classes: number, s: Seuil, vigilance: number): Diagnostic | null {
  const ed = eleves / classes;
  if (s.ouverture !== null) {
    const limite = s.ouverture * classes;
    // Au-delà du seuil : la moyenne le dépasse strictement.
    if (ed > s.ouverture) return { signal: "ouverture", eleves: Math.max(1, Math.ceil(eleves - limite)), seuil: s.ouverture };
    if (ed > s.ouverture - vigilance) return { signal: "procheOuverture", eleves: Math.floor(limite) + 1 - eleves, seuil: s.ouverture };
  }
  if (s.fermeture !== null) {
    const limite = s.fermeture * classes;
    if (ed < s.fermeture) return { signal: "fermeture", eleves: Math.max(1, Math.ceil(limite - eleves)), seuil: s.fermeture };
    if (ed < s.fermeture + vigilance) return { signal: "procheFermeture", eleves: eleves - Math.ceil(limite) + 1, seuil: s.fermeture };
  }
  return null;
}

const pl = (n: number) => `${n} élève${n > 1 ? "s" : ""}`;

/** Le diagnostic en mots (pour un badge et son infobulle). */
export function texteDiagnostic(d: Diagnostic): { court: string; long: string; classe: string } {
  if (d.structure === "ouvertureNecessaire")
    return { court: "Ouverture (structure)", long: `Sous le seuil d'ouverture, mais les classes actuelles ne suffisent pas : ${d.raison}.`, classe: "fr-badge--info" };
  const t0 = texteDiagnosticBrut(d);
  const t =
    d.structure === "fermetureImpossible"
      ? { court: d.signal === "fermeture" ? "Fermeture à revoir" : `${t0.court} (à revoir)`, long: `${t0.long} Mais avec une classe de moins, ${d.raison} : la fermeture serait difficile à organiser.`, classe: "pj-badge--proche" }
      : t0;
  if (d.seuilBase === undefined) return t;
  return { ...t, long: `${t.long} Seuil abaissé de ${d.seuilBase.toLocaleString("fr-FR")} à ${d.seuil.toLocaleString("fr-FR")} pour une école fragile.` };
}

function texteDiagnosticBrut(d: Diagnostic): { court: string; long: string; classe: string } {
  const s = d.seuil.toLocaleString("fr-FR");
  switch (d.signal) {
    case "ouverture":
      return { court: "Ouverture", long: `Au-delà du seuil d'ouverture (${s} élèves par classe) : ${pl(d.eleves)} de plus que le seuil.`, classe: "fr-badge--info" };
    case "procheOuverture":
      return { court: `Ouverture à ${d.eleves}`, long: `Proche du seuil d'ouverture (${s} élèves par classe) : ${pl(d.eleves)} de plus pour le franchir.`, classe: "pj-badge--proche" };
    case "fermeture":
      return { court: "Fermeture", long: `En deçà du seuil de fermeture (${s} élèves par classe) : il manque ${pl(d.eleves)}.`, classe: "fr-badge--warning" };
    case "procheFermeture":
      return { court: `Fermeture à ${d.eleves}`, long: `Proche du seuil de fermeture (${s} élèves par classe) : ${pl(d.eleves)} de moins pour le franchir.`, classe: "pj-badge--proche" };
  }
}
