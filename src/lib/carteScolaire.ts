/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-SCOLAIRE — Version 0.34.0 (lot 22) : les règles de la page « Carte scolaire ».
 *
 * Chaque école du département (celles de l'annuaire, et celles qui ont fermé depuis 2009) devient
 * une ligne qu'on filtre, qu'on trie et qu'on additionne. Tous les chiffres se lisent à une
 * « rentrée de référence » et se comparent à la même école P ans plus tôt (P = 1, 3, 5, 10, 15 ou
 * depuis 2009).
 *
 * Rentrée de référence : par défaut la dernière rentrée **complète**, c'est-à-dire publiée par le
 * ministère (toutes les écoles, publiques et privées). Une rentrée qui n'existe que par un constat
 * importé (écoles publiques seulement) reste au choix, signalée « partielle » : additionnée telle
 * quelle, elle ferait croire à une chute des effectifs.
 */
import { Fiche } from "./annuaire";
import { Constat, genreEcole } from "./constat";
import { Annee, Badge, badgesEcole, NIVEAUX_HISTORIQUE, NiveauHistorique } from "./historique";
import { ECART_DEFAUT, SeuilEcart } from "./previsions";
import { lireSeuils, Seuils, SEUILS_VIDES, VIGILANCE_DEFAUT } from "./seuils";

export type TypeEcole = "maternelle" | "elementaire" | "primaire" | "";
export type Tendance = "hausse" | "baisse" | "stable";

export interface EcoleCS {
  uai: string;
  nom: string;
  /** Clé de la fiche de l'annuaire (vide pour une école fermée). */
  cle: string;
  commune: string;
  codeCommune: string;
  circonscription: string;
  /** Collège(s) de secteur de la commune. */
  secteurs: string[];
  statut: "Public" | "Privé" | "";
  type: TypeEcole;
  ep: "" | "REP" | "REP+";
  rural: boolean;
  ter: boolean;
  rpi: string;
  ips: number | null;
  /** Un constat a été importé pour cette école (seule source du milieu, du TER, du RPI). */
  aConstat: boolean;
  ouverte: boolean;
  badges: Badge[];
  serie: Annee[];
}

/** Le genre d'école d'après sa dernière rentrée (à défaut de constat ou d'annuaire). */
function typeDepuisSerie(serie: Annee[]): TypeEcole {
  const d = serie[serie.length - 1];
  if (!d) return "";
  const m = (d.maternelle ?? 0) > 0;
  const e = (d.elementaire ?? 0) > 0 || Object.entries(d.niveaux).some(([n, v]) => !["tps", "ps", "ms", "gs"].includes(n) && (v ?? 0) > 0);
  return m && e ? "primaire" : m ? "maternelle" : e ? "elementaire" : "";
}

function typeDepuisNature(nature: string): TypeEcole {
  const n = nature.toLowerCase();
  if (n.includes("maternelle")) return "maternelle";
  if (n.includes("primaire")) return "primaire";
  if (n.includes("élémentaire") || n.includes("elementaire")) return "elementaire";
  return "";
}

/**
 * Les écoles de la page. `secteursParCommune` : code INSEE → libellés des collèges de secteur ;
 * `derniere` : la dernière rentrée connue (une école sans donnée à cette rentrée ni à la précédente
 * est tenue pour fermée).
 */
export function construireEcoles(
  fiches: Fiche[],
  parEcole: Map<string, Annee[]>,
  constats: Map<string, Constat>,
  secteursParCommune: Map<string, string[]>,
  derniere: number,
): EcoleCS[] {
  const r: EcoleCS[] = [];
  const vues = new Set<string>();
  const faire = (uai: string, f: Fiche | undefined) => {
    vues.add(uai);
    const serie = parEcole.get(uai) ?? [];
    const c = constats.get(uai);
    const d = serie[serie.length - 1];
    const ep = (() => {
      const t = `${f?.educationPrioritaire ?? ""} ${c?.educationPrioritaire ?? ""} ${d?.rep ?? ""}`.toUpperCase();
      return /REP\s*\+/.test(t) ? "REP+" : /\bREP\b/.test(t) ? "REP" : "";
    })() as EcoleCS["ep"];
    const genre = c ? genreEcole(c.type) : "";
    r.push({
      uai,
      nom: f?.nom ?? (c ? c.nom : `École fermée (${uai})`),
      cle: f?.cle ?? "",
      commune: f?.commune ?? c?.commune ?? "",
      codeCommune: f?.codeCommune ?? "",
      circonscription: f?.circonscription ?? c?.circo ?? "",
      secteurs: f?.codeCommune ? secteursParCommune.get(f.codeCommune) ?? [] : [],
      statut: f?.statut || d?.secteur || "",
      type: genre || (f ? typeDepuisNature(f.nature) : "") || typeDepuisSerie(serie),
      ep,
      rural: !!c && (c.milieu.toUpperCase() === "R" || !!c.ruralEloigne),
      ter: !!c?.ter,
      rpi: c?.rpi ?? "",
      ips: c?.ips ?? null,
      aConstat: !!c,
      ouverte: !!f || (!!d && d.an >= derniere - 1),
      badges: badgesEcole(f?.educationPrioritaire ?? "", d, c),
      serie,
    });
  };
  for (const f of fiches) if (f.categorie === "ecole" && f.uai) faire(f.uai, f);
  for (const uai of parEcole.keys()) if (!vues.has(uai)) faire(uai, undefined);
  return r;
}

/** Les rentrées disponibles, de la plus récente à la plus ancienne : complète si le ministère l'a publiée. */
export function rentreesDisponibles(ecoles: EcoleCS[]): { an: number; complete: boolean; ecoles: number }[] {
  const c = new Map<number, { n: number; publiee: boolean }>();
  for (const e of ecoles)
    for (const a of e.serie) {
      const x = c.get(a.an) ?? { n: 0, publiee: false };
      x.n++;
      // Une école de constat cache la ligne publiée de la même rentrée : la rentrée reste publiée si une école l'est.
      x.publiee ||= a.source === "ouvert";
      c.set(a.an, x);
    }
  return [...c.keys()].sort((a, b) => b - a).map((an) => ({ an, ecoles: c.get(an)!.n, complete: c.get(an)!.publiee }));
}

export const rentreeParDefaut = (r: { an: number; complete: boolean }[]) => r.find((x) => x.complete)?.an ?? r[0]?.an ?? 0;

export const valeurA = (e: EcoleCS, an: number) => e.serie.find((a) => a.an === an);

/** Les chiffres d'une école à la rentrée de référence, comparés à `de`. */
export interface LigneCS {
  ecole: EcoleCS;
  a?: Annee;
  de?: Annee;
  delta: number | null;
  taux: number | null;
  deltaEd: number | null;
  tendance: Tendance | null;
}

/** En dessous de ±2 %, une école est dite stable. */
export const SEUIL_STABLE = 0.02;

export function ligne(e: EcoleCS, ref: number, de: number): LigneCS {
  const a = valeurA(e, ref);
  const d = valeurA(e, de);
  const delta = a && d ? a.eleves - d.eleves : null;
  const taux = a && d && d.eleves > 0 ? (a.eleves - d.eleves) / d.eleves : null;
  return {
    ecole: e,
    a,
    de: d,
    delta,
    taux,
    deltaEd: a?.ed != null && d?.ed != null ? Math.round((a.ed - d.ed) * 100) / 100 : null,
    tendance: taux === null ? null : taux > SEUIL_STABLE ? "hausse" : taux < -SEUIL_STABLE ? "baisse" : "stable",
  };
}

// ---------------------------------------------------------------------------
// Filtres

export interface FiltresCS {
  recherche: string;
  circonscriptions: string[];
  secteur: string;
  statuts: ("Public" | "Privé")[];
  types: Exclude<TypeEcole, "">[];
  ep: ("REP+" | "REP" | "hors")[];
  territoires: ("rural" | "ter" | "rpi" | "unique")[];
  tendances: Tendance[];
  fermees: boolean;
}

export const FILTRES_VIDES: FiltresCS = { recherche: "", circonscriptions: [], secteur: "", statuts: [], types: [], ep: [], territoires: [], tendances: [], fermees: false };

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Les filtres se cumulent : une école doit passer chacun d'eux (dans un même filtre, l'un ou l'autre suffit). */
export function filtrer(lignes: LigneCS[], f: FiltresCS): LigneCS[] {
  const q = sansAccents(f.recherche.trim());
  return lignes.filter(({ ecole: e, a, tendance }) => {
    if (!f.fermees && !e.ouverte) return false;
    if (q && !sansAccents(`${e.nom} ${e.commune} ${e.uai}`).includes(q)) return false;
    if (f.circonscriptions.length && !f.circonscriptions.includes(e.circonscription)) return false;
    if (f.secteur && !e.secteurs.includes(f.secteur)) return false;
    if (f.statuts.length && !f.statuts.includes(e.statut as "Public")) return false;
    if (f.types.length && !f.types.includes(e.type as "primaire")) return false;
    if (f.ep.length && !f.ep.some((x) => (x === "hors" ? !e.ep : e.ep === x))) return false;
    if (f.territoires.length && !f.territoires.every((t) => (t === "rural" ? e.rural : t === "ter" ? e.ter : t === "rpi" ? !!e.rpi : a?.classes === 1))) return false;
    if (f.tendances.length && (!tendance || !f.tendances.includes(tendance))) return false;
    return true;
  });
}

export const nombreFiltres = (f: FiltresCS) =>
  (f.recherche.trim() ? 1 : 0) + f.circonscriptions.length + (f.secteur ? 1 : 0) + f.statuts.length + f.types.length + f.ep.length + f.territoires.length + f.tendances.length + (f.fermees ? 1 : 0);

// ---------------------------------------------------------------------------
// Totaux et statistiques

export interface Totaux {
  ecoles: number;
  eleves: number;
  classes: number;
  /** 0.35.3 : les classes ordinaires (maternelle et élémentaire, sans les dispositifs ULIS ou UEMA). */
  divisions: number;
  ed: number | null;
}

/** Les totaux d'un ensemble d'écoles à une rentrée (E/D : élèves hors ULIS sur classes). */
export function totaux(ecoles: EcoleCS[], an: number): Totaux {
  let n = 0;
  let eleves = 0;
  let classes = 0;
  let pondere = 0;
  let classesEd = 0;
  let divisions = 0;
  for (const e of ecoles) {
    const a = valeurA(e, an);
    if (!a) continue;
    n++;
    eleves += a.eleves;
    classes += a.classes ?? 0;
    divisions += a.divisions ?? a.classes ?? 0;
    if (a.ed !== null && a.divisions) {
      pondere += a.ed * a.divisions;
      classesEd += a.divisions;
    }
  }
  return { ecoles: n, eleves, classes, divisions, ed: classesEd ? Math.round((pondere / classesEd) * 100) / 100 : null };
}

/** La série additionnée d'un ensemble d'écoles (pour la courbe de la page). */
export function serieAgregee(ecoles: EcoleCS[]): Annee[] {
  const ans = new Set<number>();
  for (const e of ecoles) for (const a of e.serie) ans.add(a.an);
  return [...ans]
    .sort((a, b) => a - b)
    .map((an) => {
      const t = totaux(ecoles, an);
      const niveaux: Partial<Record<NiveauHistorique, number>> = {};
      let maternelle = 0;
      let elementaire = 0;
      let ulis = 0;
      let source: Annee["source"] = "ouvert";
      for (const e of ecoles) {
        const a = valeurA(e, an);
        if (!a) continue;
        if (a.source === "constat") source = "constat";
        maternelle += a.maternelle ?? 0;
        elementaire += a.elementaire ?? 0;
        ulis += a.ulis ?? 0;
        for (const n of NIVEAUX_HISTORIQUE) if (a.niveaux[n] !== undefined) niveaux[n] = (niveaux[n] ?? 0) + a.niveaux[n]!;
      }
      return { an, source, eleves: t.eleves, classes: t.classes, divisions: null, ed: t.ed, maternelle, elementaire, ulis, niveaux, rep: "", secteur: "" };
    });
}

export interface Statistiques {
  ecoles: number;
  rep: number;
  repPlus: number;
  /** Parmi les écoles d'un constat (seule source du milieu). */
  rurales: number;
  avecMilieu: number;
  ter: number;
  rpi: number;
  classesUniques: number;
  ipsMin: number | null;
  ipsMax: number | null;
  ipsMediane: number | null;
  hausses: number;
  baisses: number;
  stables: number;
  ouvertures: number;
  fermetures: number;
}

/** §CARTE-SCOLAIRE-STATISTIQUES — Les chiffres de l'ensemble filtré, à la rentrée de référence. */
export function statistiques(lignes: LigneCS[], ref: number, de: number): Statistiques {
  const presentes = lignes.filter((l) => l.a);
  const ips = presentes.map((l) => l.ecole.ips).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const milieu = presentes.filter((l) => l.ecole.aConstat);
  return {
    ecoles: presentes.length,
    rep: presentes.filter((l) => l.ecole.ep === "REP").length,
    repPlus: presentes.filter((l) => l.ecole.ep === "REP+").length,
    rurales: presentes.filter((l) => l.ecole.rural).length,
    avecMilieu: milieu.length,
    ter: presentes.filter((l) => l.ecole.ter).length,
    rpi: presentes.filter((l) => l.ecole.rpi).length,
    classesUniques: presentes.filter((l) => l.a?.classes === 1).length,
    ipsMin: ips.length ? ips[0] : null,
    ipsMax: ips.length ? ips[ips.length - 1] : null,
    ipsMediane: ips.length ? (ips.length % 2 ? ips[(ips.length - 1) / 2] : (ips[ips.length / 2 - 1] + ips[ips.length / 2]) / 2) : null,
    hausses: presentes.filter((l) => l.tendance === "hausse").length,
    baisses: presentes.filter((l) => l.tendance === "baisse").length,
    stables: presentes.filter((l) => l.tendance === "stable").length,
    // Une école présente à la référence et absente P ans plus tôt a ouvert entre-temps ; l'inverse a fermé.
    ouvertures: lignes.filter((l) => l.a && !l.de && l.ecole.serie[0]?.an > de).length,
    fermetures: lignes.filter((l) => !l.a && l.de && (l.ecole.serie[l.ecole.serie.length - 1]?.an ?? ref) < ref).length,
  };
}

// ---------------------------------------------------------------------------
// RPI

export interface LigneRPI {
  code: string;
  detail: string;
  ecoles: { uai: string; nom: string; commune: string; type: string }[];
  niveaux: Record<NiveauHistorique, number>;
  maternelle: number;
  elementaire: number;
  ulis: number;
  uema: number;
  eleves: number;
  classes: number;
  /** Les classes ordinaires, sans les regroupements ULIS. */
  divisions: number;
  ed: number | null;
}

/**
 * §CARTE-SCOLAIRE-RPI — Les RPI d'une rentrée de constat, une ligne par RPI : les écoles qui le
 * composent et leurs effectifs additionnés (utile à l'enquête CUE). E/D : élèves hors ULIS et UEMA
 * sur classes.
 */
export function rpis(constats: Constat[], rentree: string): LigneRPI[] {
  const parCode = new Map<string, Constat[]>();
  for (const c of constats) if (c.rentree === rentree && c.rpi.trim()) parCode.set(c.rpi.trim(), [...(parCode.get(c.rpi.trim()) ?? []), c]);
  return [...parCode.entries()]
    .map(([code, cs]) => {
      const niveaux = Object.fromEntries(NIVEAUX_HISTORIQUE.map((n) => [n, cs.reduce((s, c) => s + ((c[n] as number | null) ?? 0), 0)])) as Record<NiveauHistorique, number>;
      const somme = (k: keyof Constat) => cs.reduce((s, c) => s + ((c[k] as number | null) ?? 0), 0);
      const eleves = somme("effTotal");
      const classes = somme("clTotal");
      const ulis = somme("effULIS");
      const uema = somme("uema");
      // Les classes ordinaires, sans les regroupements ULIS (que « Total Cl. » compte).
      const divisions = cs.reduce((s, c) => s + ((c.clMat ?? 0) + (c.clElem ?? 0) || Math.max(0, (c.clTotal ?? 0) - (c.rgtULIS ?? ((c.effULIS ?? 0) > 0 ? 1 : 0)))), 0);
      return {
        code,
        detail: cs.find((c) => c.rpiDetail)?.rpiDetail ?? "",
        ecoles: cs.map((c) => ({ uai: c.uai, nom: c.nom, commune: c.commune, type: c.type })),
        niveaux,
        maternelle: somme("effMat"),
        elementaire: somme("effElem"),
        ulis,
        uema,
        eleves,
        classes,
        divisions,
        ed: divisions ? Math.round(((eleves - ulis - uema) / divisions) * 100) / 100 : null,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code, "fr", { numeric: true }));
}

/** Un tableau en texte séparé par des tabulations (à coller dans un tableur). */
export function enTexteTabule(entetes: string[], lignes: (string | number | null | undefined)[][]): string {
  const cellule = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : typeof v === "number" ? String(v).replace(".", ",") : v.replace(/[\t\n]+/g, " "));
  return [entetes, ...lignes].map((l) => l.map(cellule).join("\t")).join("\n");
}

// ---------------------------------------------------------------------------
// Réglages de la page (communs à l'équipe, rangés dans la table Configuration)

export const CLE_REGLAGES_CS = "carteScolaire";

export interface ReglagesCS {
  /** Taille minimale (en élèves) d'une école classée parmi les plus fortes hausses ou baisses. */
  seuilRangs: number;
  /** 0.35.1 : les seuils d'ouverture et de fermeture (§SEUILS), et la marge de vigilance (élèves par classe). */
  seuils: Seuils;
  vigilance: number;
  /** 0.35.2 : à partir de quel écart (en élèves ET en part) une prévision s'écarte notablement. */
  ecart: SeuilEcart;
}

export const REGLAGES_CS_DEFAUT: ReglagesCS = { seuilRangs: 30, seuils: SEUILS_VIDES, vigilance: VIGILANCE_DEFAUT, ecart: ECART_DEFAUT };

function lireEcart(o: unknown): SeuilEcart {
  const x = (o ?? {}) as Partial<SeuilEcart>;
  const e = Number(x.eleves);
  const p = Number(x.part);
  return {
    eleves: Number.isFinite(e) && e >= 0 && e <= 100 ? Math.round(e) : ECART_DEFAUT.eleves,
    part: Number.isFinite(p) && p >= 0 && p <= 1 ? p : ECART_DEFAUT.part,
  };
}

export function lireReglagesCS(brut: string | undefined): ReglagesCS {
  try {
    const o = JSON.parse(brut || "{}") as Partial<ReglagesCS>;
    const seuil = Number(o.seuilRangs);
    const vigilance = Number(o.vigilance);
    return {
      ...REGLAGES_CS_DEFAUT,
      ...o,
      seuilRangs: Number.isFinite(seuil) && seuil >= 0 && seuil <= 500 ? Math.round(seuil) : REGLAGES_CS_DEFAUT.seuilRangs,
      seuils: lireSeuils(o.seuils),
      vigilance: Number.isFinite(vigilance) && vigilance >= 0 && vigilance <= 5 ? vigilance : VIGILANCE_DEFAUT,
      ecart: lireEcart(o.ecart),
    };
  } catch {
    return REGLAGES_CS_DEFAUT;
  }
}
