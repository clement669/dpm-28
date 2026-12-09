/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §HISTORIQUE — Version 0.33.0 (lot 22, carte scolaire) : la série historique de chaque école.
 *
 * Deux sources, réunies rentrée par rentrée :
 * - les données ouvertes du ministère (data.education.gouv.fr, jeu « Effectifs d'élèves par niveau et
 *   nombre de classes par école ») : pour l'Eure-et-Loir, les rentrées 2009 à 2025, écoles publiques
 *   et privées ; l'élémentaire niveau par niveau, la maternelle en un seul total ;
 * - les constats importés (§CONSTAT) : écoles publiques, maternelle détaillée (TPS à GS), RPI, milieu,
 *   territoire éducatif rural. Pour une même rentrée, le constat fait foi.
 *
 * Une rentrée est désignée par son année de début : 2025 pour 2025-2026 (le constat « 2026-2027 »
 * devient 2026).
 *
 * E/D (élèves par division, c'est-à-dire par classe) : convention de la DEPP, sans les élèves d'ULIS
 * ni d'UEEA ou d'UEMA, et sans les dispositifs eux-mêmes. Car le nombre total de classes, dans les
 * données publiées comme dans le constat (« Total Cl. Ecole »), compte chaque regroupement ULIS
 * comme une classe (vérifié sur le constat 2026 : Cl. Mat + Cl. Elem + Rgt ULIS = Total). D'où les
 * « divisions » : les classes ordinaires, sans ces dispositifs. Les données publiées ne disent pas
 * combien de regroupements ULIS a une école : on en compte un dès qu'elle a des élèves d'ULIS (de
 * même pour l'UEEA). Le constat, lui, le dit (Rgt ULIS), et donne les classes de maternelle et
 * d'élémentaire. NB : la « Moy. Ecole » du constat compte, elle, les élèves et la classe d'ULIS.
 */
import { Constat } from "./constat";

export const NIVEAUX_HISTORIQUE = ["tps", "ps", "ms", "gs", "cp", "ce1", "ce2", "cm1", "cm2"] as const;
export type NiveauHistorique = (typeof NIVEAUX_HISTORIQUE)[number];
export const LIBELLES_NIVEAUX: Record<NiveauHistorique, string> = { tps: "TPS", ps: "PS", ms: "MS", gs: "GS", cp: "CP", ce1: "CE1", ce2: "CE2", cm1: "CM1", cm2: "CM2" };

/** Une ligne des données ouvertes, réduite à l'utile. */
export interface LigneOuverte {
  uai: string;
  an: number;
  commune: string;
  secteur: "Public" | "Privé" | "";
  rep: "" | "REP" | "REP+";
  classes: number | null;
  eleves: number;
  maternelle: number | null;
  elementaire: number | null;
  ulis: number | null;
  ueea: number | null;
  cp: number | null;
  ce1: number | null;
  ce2: number | null;
  cm1: number | null;
  cm2: number | null;
}

/** Les colonnes demandées au jeu de données (aucune autre). */
export const COLONNES_OUVERTES = [
  "rentree_scolaire", "numero_ecole", "code_commune_insee", "secteur", "rep", "rep_plus", "nombre_total_classes", "nombre_total_eleves",
  "nombre_eleves_preelementaire_hors_ulis", "nombre_eleves_elementaire_hors_ulis", "nombre_eleves_ulis", "nombre_eleves_ueea",
  "nombre_eleves_cp_hors_ulis", "nombre_eleves_ce1_hors_ulis", "nombre_eleves_ce2_hors_ulis", "nombre_eleves_cm1_hors_ulis", "nombre_eleves_cm2_hors_ulis",
] as const;

const nombre = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : null;
};
const vrai = (v: unknown) => v === 1 || v === "1" || v === true || (typeof v === "string" && /^(oui|o|true)$/i.test(v));

/** Un enregistrement de l'API (champs nommés comme dans COLONNES_OUVERTES) ; null s'il est inutilisable. */
export function lireEnregistrement(r: Record<string, unknown>): LigneOuverte | null {
  const uai = String(r.numero_ecole ?? "").trim().toUpperCase();
  // « 2025 », ou une date « 2025-01-01T00:00:00+00:00 » selon la façon de lire le jeu.
  const an = Number(String(r.rentree_scolaire ?? "").slice(0, 4));
  const eleves = nombre(r.nombre_total_eleves);
  if (!/^\d{7}[A-Z]$/.test(uai) || !(an > 1990) || eleves === null) return null;
  const secteur = String(r.secteur ?? "").toUpperCase();
  return {
    uai,
    an,
    commune: String(r.code_commune_insee ?? ""),
    secteur: secteur.startsWith("PU") ? "Public" : secteur.startsWith("PR") ? "Privé" : "",
    rep: vrai(r.rep_plus) ? "REP+" : vrai(r.rep) ? "REP" : "",
    classes: nombre(r.nombre_total_classes),
    eleves,
    maternelle: nombre(r.nombre_eleves_preelementaire_hors_ulis),
    elementaire: nombre(r.nombre_eleves_elementaire_hors_ulis),
    ulis: nombre(r.nombre_eleves_ulis),
    ueea: nombre(r.nombre_eleves_ueea),
    cp: nombre(r.nombre_eleves_cp_hors_ulis),
    ce1: nombre(r.nombre_eleves_ce1_hors_ulis),
    ce2: nombre(r.nombre_eleves_ce2_hors_ulis),
    cm1: nombre(r.nombre_eleves_cm1_hors_ulis),
    cm2: nombre(r.nombre_eleves_cm2_hors_ulis),
  };
}

/** Rangement compact sur le poste (une ligne = un tableau), et retour. */
const ORDRE: (keyof LigneOuverte)[] = ["uai", "an", "commune", "secteur", "rep", "classes", "eleves", "maternelle", "elementaire", "ulis", "ueea", "cp", "ce1", "ce2", "cm1", "cm2"];
export const compacter = (l: LigneOuverte) => ORDRE.map((k) => l[k]);
export function decompacter(t: unknown[]): LigneOuverte | null {
  if (!Array.isArray(t) || t.length !== ORDRE.length) return null;
  const l = Object.fromEntries(ORDRE.map((k, i) => [k, t[i]])) as unknown as LigneOuverte;
  return typeof l.uai === "string" && typeof l.an === "number" ? l : null;
}

/** Une rentrée d'une école. */
export interface Annee {
  an: number;
  source: "ouvert" | "constat";
  eleves: number;
  /** Toutes les classes, regroupements ULIS compris (comme les comptent le ministère et le constat). */
  classes: number | null;
  /** Les classes ordinaires (divisions), sans les dispositifs ULIS, UEEA ou UEMA. */
  divisions: number | null;
  /** Élèves par division, sans ULIS ni UEEA ou UEMA (convention de la DEPP). */
  ed: number | null;
  maternelle: number | null;
  elementaire: number | null;
  ulis: number | null;
  niveaux: Partial<Record<NiveauHistorique, number>>;
  rep: "" | "REP" | "REP+";
  secteur: "Public" | "Privé" | "";
}

const division = (a: number, b: number | null) => (b && b > 0 ? Math.round((a / b) * 100) / 100 : null);

function depuisOuvert(l: LigneOuverte): Annee {
  const niveaux: Partial<Record<NiveauHistorique, number>> = {};
  for (const n of ["cp", "ce1", "ce2", "cm1", "cm2"] as const) if (l[n] !== null) niveaux[n] = l[n]!;
  // Un regroupement ULIS (et une UEEA) dès qu'il y a des élèves : le nombre exact n'est pas publié.
  const dispositifs = ((l.ulis ?? 0) > 0 ? 1 : 0) + ((l.ueea ?? 0) > 0 ? 1 : 0);
  const divisions = l.classes === null ? null : Math.max(0, l.classes - dispositifs);
  return {
    an: l.an,
    source: "ouvert",
    eleves: l.eleves,
    classes: l.classes,
    divisions,
    ed: division(l.eleves - (l.ulis ?? 0) - (l.ueea ?? 0), divisions),
    maternelle: l.maternelle,
    elementaire: l.elementaire,
    ulis: l.ulis,
    niveaux,
    rep: l.rep,
    secteur: l.secteur,
  };
}

/** L'année de début d'une rentrée de constat (« 2026-2027 » → 2026). */
export const anDeRentree = (rentree: string) => Number(rentree.slice(0, 4)) || 0;

function depuisConstat(c: Constat, ouvert?: Annee): Annee | null {
  const an = anDeRentree(c.rentree);
  if (!an || c.effTotal === null) return null;
  const niveaux: Partial<Record<NiveauHistorique, number>> = {};
  for (const n of NIVEAUX_HISTORIQUE) if (typeof c[n] === "number") niveaux[n] = c[n] as number;
  const rep = /\+/.test(c.educationPrioritaire) ? "REP+" : /rep/i.test(c.educationPrioritaire) ? "REP" : (ouvert?.rep ?? "");
  // Les classes ordinaires : maternelle + élémentaire, ou à défaut le total sans les regroupements ULIS.
  const divisions = (c.clMat ?? 0) + (c.clElem ?? 0) > 0 ? (c.clMat ?? 0) + (c.clElem ?? 0) : c.clTotal === null ? null : Math.max(0, c.clTotal - (c.rgtULIS ?? ((c.effULIS ?? 0) > 0 ? 1 : 0)));
  return {
    an,
    source: "constat",
    eleves: c.effTotal,
    classes: c.clTotal,
    divisions,
    ed: division(c.effTotal - (c.effULIS ?? 0) - (c.uema ?? 0), divisions),
    maternelle: c.effMat,
    elementaire: c.effElem,
    ulis: c.effULIS,
    niveaux,
    rep,
    secteur: "Public",
  };
}

/** §HISTORIQUE-SERIES — Les séries de toutes les écoles, chacune rangée par rentrée. */
export function series(ouvertes: LigneOuverte[], constats: Constat[]): Map<string, Annee[]> {
  const parEcole = new Map<string, Map<number, Annee>>();
  const ecole = (uai: string) => {
    let m = parEcole.get(uai);
    if (!m) parEcole.set(uai, (m = new Map()));
    return m;
  };
  for (const l of ouvertes) ecole(l.uai).set(l.an, depuisOuvert(l));
  for (const c of constats) {
    const m = ecole(c.uai);
    const a = depuisConstat(c, m.get(anDeRentree(c.rentree)));
    if (a) m.set(a.an, a);
  }
  return new Map([...parEcole].map(([uai, m]) => [uai, [...m.values()].sort((a, b) => a.an - b.an)]));
}

/** La dernière rentrée connue, toutes écoles confondues. */
export function derniereRentree(s: Map<string, Annee[]>): number {
  let max = 0;
  for (const a of s.values()) if (a.length) max = Math.max(max, a[a.length - 1].an);
  return max;
}

export interface Evolution {
  de: Annee;
  a: Annee;
  /** Écart en élèves. */
  delta: number;
  /** Écart en pourcentage (0,042 = +4,2 %). */
  taux: number;
  /** Écart d'E/D, si les deux rentrées en ont un. */
  deltaEd: number | null;
}

/** L'évolution entre la dernière rentrée de l'école et celle d'il y a `ans` ans (exactement). */
export function evolution(serie: Annee[], ans: number): Evolution | null {
  const a = serie[serie.length - 1];
  const de = a && serie.find((x) => x.an === a.an - ans);
  if (!a || !de || de.eleves <= 0) return null;
  return {
    de,
    a,
    delta: a.eleves - de.eleves,
    taux: (a.eleves - de.eleves) / de.eleves,
    deltaEd: a.ed !== null && de.ed !== null ? Math.round((a.ed - de.ed) * 100) / 100 : null,
  };
}

export interface Rang {
  sens: "hausse" | "baisse";
  rang: number;
  /** Écoles classées (celles d'au moins `seuil` élèves, présentes aux deux rentrées). */
  sur: number;
}

/**
 * §HISTORIQUE-RANGS — Les 10 plus fortes hausses et les 10 plus fortes baisses du département, en
 * pourcentage, parmi les écoles encore ouvertes à la dernière rentrée et d'au moins `seuil` élèves
 * (une petite école passe trop vite de +5 élèves à +40 %).
 */
export function rangs(s: Map<string, Annee[]>, ans: number, seuil = 30, combien = 10): Map<string, Rang> {
  const derniere = derniereRentree(s);
  const classees: { uai: string; taux: number }[] = [];
  for (const [uai, serie] of s) {
    const e = evolution(serie, ans);
    if (e && e.a.an === derniere && e.a.eleves >= seuil) classees.push({ uai, taux: e.taux });
  }
  const r = new Map<string, Rang>();
  const hausses = classees.filter((x) => x.taux > 0).sort((a, b) => b.taux - a.taux).slice(0, combien);
  const baisses = classees.filter((x) => x.taux < 0).sort((a, b) => a.taux - b.taux).slice(0, combien);
  hausses.forEach((x, i) => r.set(x.uai, { sens: "hausse", rang: i + 1, sur: classees.length }));
  baisses.forEach((x, i) => r.set(x.uai, { sens: "baisse", rang: i + 1, sur: classees.length }));
  return r;
}

/**
 * La moyenne E/D du département, rentrée par rentrée (classes et élèves cumulés, hors ULIS), d'après
 * les seules données publiées : elles couvrent toutes les écoles, publiques et privées, alors qu'un
 * constat importé ne couvre que les écoles publiques (voire quelques-unes).
 */
export function edDepartement(s: Map<string, Annee[]>): Map<number, number> {
  const cumul = new Map<number, { e: number; c: number }>();
  for (const serie of s.values())
    for (const a of serie) {
      if (a.source !== "ouvert" || a.ed === null || !a.divisions) continue;
      const x = cumul.get(a.an) ?? { e: 0, c: 0 };
      x.e += a.ed * a.divisions;
      x.c += a.divisions;
      cumul.set(a.an, x);
    }
  return new Map([...cumul].map(([an, x]) => [an, Math.round((x.e / x.c) * 100) / 100]));
}

export interface Badge {
  code: "rep+" | "rep" | "ter" | "r" | "rpi" | "unique";
  libelle: string;
  titre: string;
}

/**
 * §HISTORIQUE-BADGES — Les marques d'une école : éducation prioritaire (annuaire, constat ou données
 * ouvertes), territoire éducatif rural, milieu rural et RPI (constat), classe unique (dernière rentrée).
 */
export function badgesEcole(educationPrioritaire: string, derniere: Annee | undefined, constat: Constat | undefined): Badge[] {
  const b: Badge[] = [];
  const ep = `${educationPrioritaire} ${constat?.educationPrioritaire ?? ""} ${derniere?.rep ?? ""}`.toUpperCase();
  if (/REP\s*\+|REP\+/.test(ep)) b.push({ code: "rep+", libelle: "rep+", titre: "Éducation prioritaire renforcée (REP+)" });
  else if (/\bREP\b/.test(ep)) b.push({ code: "rep", libelle: "rep", titre: "Éducation prioritaire (REP)" });
  if (constat?.ter) b.push({ code: "ter", libelle: "ter", titre: "Territoire éducatif rural" });
  if (constat && (constat.milieu.toUpperCase() === "R" || constat.ruralEloigne)) b.push({ code: "r", libelle: "r", titre: constat.ruralEloigne ? "École rurale éloignée" : "École en milieu rural" });
  if (constat?.rpi) b.push({ code: "rpi", libelle: "RPI", titre: `Regroupement pédagogique intercommunal${constat.rpiDetail ? ` : ${constat.rpiDetail}` : ""}` });
  if (derniere?.classes === 1) b.push({ code: "unique", libelle: "classe unique", titre: "Une seule classe à la dernière rentrée" });
  return b;
}

/** « +4,2 % », « −12 % », « = ». */
export function pourcentage(taux: number): string {
  if (Math.abs(taux) < 0.0005) return "=";
  const v = Math.abs(taux * 100).toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(taux) < 0.1 ? 1 : 0 });
  return `${taux > 0 ? "+" : "−"}${v} %`;
}

// ---------------------------------------------------------------------------
// §HISTORIQUE-FERMEES — Version 0.35.4 : les établissements fermés (jeu « fr-en-etablissements-fermes »).
// Les effectifs publiés ne donnent ni le nom ni la commune d'une école fermée : ce jeu donne sa
// commune, sa nature (maternelle, élémentaire) et sa date de fermeture.

export interface Fermee {
  uai: string;
  /** « ECOLE MATERNELLE », « ECOLE DE NIVEAU ELEMENTAIRE »… */
  nature: string;
  codeCommune: string;
  commune: string;
  /** La première rentrée sans l'école (fermeture au 31 août 2013 → 2013). */
  fermeture: number | null;
  nom: string;
}

export const COLONNES_FERMEES = ["numero_uai", "appellation_officielle", "patronyme_uai", "date_fermeture", "nature_uai_libe", "code_commune", "libelle_commune"] as const;

export function lireFermee(r: Record<string, unknown>): Fermee | null {
  const uai = String(r.numero_uai ?? "").trim().toUpperCase();
  const nature = String(r.nature_uai_libe ?? "").toUpperCase();
  if (!/^\d{7}[A-Z]$/.test(uai) || !nature.includes("ECOLE")) return null;
  const date = String(r.date_fermeture ?? "");
  const an = Number(date.slice(0, 4));
  return {
    uai,
    nature,
    codeCommune: String(r.code_commune ?? ""),
    commune: String(r.libelle_commune ?? ""),
    // Une fermeture au 31 août est effective à la rentrée de la même année.
    fermeture: an > 1990 ? (Number(date.slice(5, 7)) >= 9 ? an + 1 : an) : null,
    nom: String(r.appellation_officielle ?? r.patronyme_uai ?? "").trim(),
  };
}

/** Le nom d'une école fermée : le sien s'il est connu, sinon sa nature et sa commune. */
export function nomFermee(f: Fermee): string {
  if (f.nom) return f.nom;
  const nature = f.nature.includes("MATERNELLE") ? "École maternelle" : f.nature.includes("ELEMENTAIRE") ? "École élémentaire" : f.nature.includes("PRIMAIRE") ? "École primaire" : "École";
  return `${nature} (fermée)${f.commune ? `, ${f.commune}` : ""}`;
}
