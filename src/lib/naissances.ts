/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NAISSANCES — Version 0.41.0 (lot 22) : les naissances par commune, pour projeter la petite section.
 *
 * Les enfants qui entrent en petite section à la rentrée R sont nés l'année R − 3 (et ceux de TPS,
 * l'année R − 2). Plutôt que de prolonger la tendance de l'école, la PS projetée suit donc les
 * naissances de sa commune : PS(R + 1) = PS(R) × naissances(R − 2) / naissances(R − 3).
 *
 * Les naissances domiciliées (au domicile de la mère) viennent de l'Insee : jeu
 * « DS_ETAT_CIVIL_NAIS_COMMUNES », lu par l'API Melodi (sans clé), toutes les communes
 * d'Eure-et-Loir d'un coup. À défaut (réseau fermé), le même fichier se télécharge sur insee.fr et
 * s'importe : les deux formes de l'Insee sont reconnues (une colonne par année « NAISD24 », ou une
 * ligne par commune et par année « GEO ; TIME_PERIOD ; OBS_VALUE »).
 *
 * Une petite commune a peu de naissances : 3 puis 5 ne veut pas dire + 67 %. Le rapport de la
 * commune est donc tempéré par celui du département, avec un poids n / (n + 20) pour la commune
 * (n : ses naissances de l'année de départ). Il est tenu entre 0,6 et 1,6.
 */

/** Code INSEE de la commune → année → naissances. */
export type Naissances = Map<string, Map<number, number>>;

export const POIDS_NAISSANCES = 20;
export const RAPPORT_MIN = 0.6;
export const RAPPORT_MAX = 1.6;

export const commune = (v: unknown): string => {
  const t = String(v ?? "").trim().toUpperCase();
  // « 2025-COM-28085 » (Melodi), « COM-28085 », « 28085 », « 28085.0 » (tableur).
  const m = /(?:^|-)(\d[\dAB]\d{3})(?:\.0+)?$/.exec(t);
  return m ? m[1] : "";
};
export const nombre = (v: unknown): number | null => {
  const n = Number(String(v ?? "").replace(/\s/g, "").replace(",", "."));
  return String(v ?? "").trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

export function ajouter(r: Naissances, code: string, an: number, n: number) {
  if (!code || !Number.isInteger(an) || an < 1990 || an > 2100) return;
  if (!r.has(code)) r.set(code, new Map());
  r.get(code)!.set(an, n);
}

/** Garde les communes d'un département (« 28 »), ou toutes si vide. */
export const duDepartement = (code: string, dep: string) => !dep || code.startsWith(dep);

/**
 * La réponse JSON de l'API Melodi : `observations` = [{ dimensions: { GEO, TIME_PERIOD, … },
 * measures: { OBS_VALUE_NIVEAU: { value } } }]. Seules les naissances vivantes sont gardées
 * (mesure « LVB » quand le jeu en a plusieurs).
 */
export function lireMelodi(json: unknown, dep = "28"): Naissances {
  const r: Naissances = new Map();
  const obs = (json as { observations?: unknown[] } | null)?.observations;
  if (!Array.isArray(obs)) return r;
  for (const o of obs as { dimensions?: Record<string, unknown>; measures?: Record<string, unknown> }[]) {
    const d = o.dimensions ?? {};
    const geo = String(d.GEO ?? "");
    if (geo && !/COM|ARM|^\d/.test(geo)) continue;
    const mesure = Object.entries(d).find(([k]) => /MEASURE/.test(k))?.[1];
    if (mesure !== undefined && String(mesure) !== "LVB") continue;
    const m = Object.values(o.measures ?? {})[0];
    const v = nombre(m && typeof m === "object" ? (m as { value?: unknown }).value : m);
    const code = commune(geo);
    if (v === null || !duDepartement(code, dep)) continue;
    ajouter(r, code, Number(String(d.TIME_PERIOD ?? "").slice(0, 4)), v);
  }
  return r;
}

const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Un tableau lu d'un fichier (CSV ou classeur), en lignes de cellules. La ligne d'intitulés est
 * cherchée dans les 15 premières : une colonne de commune (CODGEO, GEO, « code commune »…), puis
 * soit des colonnes d'année (« NAISD24 », « 2024 », « Naissances 2024 »), soit TIME_PERIOD et
 * OBS_VALUE (une ligne par année).
 */
export function lireTableauNaissances(lignes: string[][], dep = "28"): Naissances {
  const r: Naissances = new Map();
  for (let h = 0; h < Math.min(15, lignes.length); h++) {
    const tetes = lignes[h].map((c) => sansAccent(String(c ?? "")));
    const iCom = tetes.findIndex((t) => /^(codgeo|geo|code ?(geo|insee|commune)|code_commune|com|depcom|code)$/.test(t));
    if (iCom < 0) continue;
    const iAn = tetes.findIndex((t) => t === "time_period" || t === "annee" || t === "an");
    const iVal = tetes.findIndex((t) => t === "obs_value" || t === "naissances" || t === "valeur");
    const iMesure = tetes.findIndex((t) => /measure/.test(t));
    if (iAn >= 0 && iVal >= 0) {
      for (const l of lignes.slice(h + 1)) {
        if (iMesure >= 0 && l[iMesure] && String(l[iMesure]).toUpperCase() !== "LVB") continue;
        const code = commune(l[iCom]);
        const v = nombre(l[iVal]);
        if (v !== null && duDepartement(code, dep)) ajouter(r, code, Number(String(l[iAn]).slice(0, 4)), v);
      }
      return r;
    }
    // Une colonne par année : « NAISD24 » (Insee), « 2024 », « Naissances 2024 ».
    const annees = tetes.map((t) => {
      const m = /^naisd(\d{2})$/.exec(t) ?? /(?:^|\D)((?:19|20)\d{2})$/.exec(t);
      if (!m) return null;
      const a = Number(m[1]);
      return m[1].length === 2 ? 2000 + a : a;
    });
    if (!annees.some((a) => a !== null)) continue;
    for (const l of lignes.slice(h + 1)) {
      const code = commune(l[iCom]);
      if (!duDepartement(code, dep)) continue;
      annees.forEach((a, i) => {
        const v = a === null ? null : nombre(l[i]);
        if (a !== null && v !== null) ajouter(r, code, a, v);
      });
    }
    return r;
  }
  return r;
}

/** Un texte CSV (séparateur « ; », « , » ou tabulation, guillemets compris) en lignes de cellules. */
export function lireCsv(texte: string): string[][] {
  const premiere = texte.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].map((s) => [s, premiere.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const r: string[][] = [];
  let ligne: string[] = [];
  let cell = "";
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') guillemets = false;
      else cell += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) {
      ligne.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(cell);
      r.push(ligne);
      ligne = [];
      cell = "";
    } else cell += c;
  }
  if (cell || ligne.length) {
    ligne.push(cell);
    r.push(ligne);
  }
  return r;
}

/** Fusionne plusieurs sources : la dernière l'emporte, année par année. */
export function fusionner(...sources: Naissances[]): Naissances {
  const r: Naissances = new Map();
  for (const s of sources) for (const [c, m] of s) for (const [a, n] of m) ajouter(r, c, a, n);
  return r;
}

/** Les naissances du département, année par année. */
export function totalParAn(n: Naissances): Map<number, number> {
  const r = new Map<number, number>();
  for (const m of n.values()) for (const [a, v] of m) r.set(a, (r.get(a) ?? 0) + v);
  return r;
}

/** Les années couvertes (de la plus ancienne à la plus récente). */
export function anneesCouvertes(n: Naissances): number[] {
  return [...totalParAn(n).keys()].sort((a, b) => a - b);
}

export interface Rapport {
  valeur: number;
  /** Les naissances de la commune (ou des communes) l'année de départ et l'année d'arrivée. */
  de: number;
  a: number;
  /** Le rapport du département, qui tempère celui de la commune. */
  departement: number;
}

/**
 * §NAISSANCES-RAPPORT — Le rapport des naissances entre deux années pour une ou plusieurs communes
 * (un RPI), tempéré par celui du département. Null si une des deux années manque.
 */
export function rapportNaissances(n: Naissances, communes: string[], anDe: number, anA: number, dep: Map<number, number> = totalParAn(n)): Rapport | null {
  const dd = dep.get(anDe);
  const da = dep.get(anA);
  if (!dd || da === undefined) return null;
  let de = 0;
  let a = 0;
  let connu = false;
  for (const c of communes) {
    const m = n.get(c);
    if (!m || !m.has(anDe) || !m.has(anA)) continue;
    de += m.get(anDe)!;
    a += m.get(anA)!;
    connu = true;
  }
  if (!connu) return null;
  const departement = da / dd;
  const w = de / (de + POIDS_NAISSANCES);
  const propre = de > 0 ? a / de : departement;
  return { valeur: Math.min(RAPPORT_MAX, Math.max(RAPPORT_MIN, w * propre + (1 - w) * departement)), de, a, departement };
}

/** Pour garder les naissances sur le poste : [commune, [année, naissances]…]. */
export const compacterNaissances = (n: Naissances): [string, [number, number][]][] => [...n].map(([c, m]) => [c, [...m]]);
export const decompacterNaissances = (x: unknown): Naissances => {
  const r: Naissances = new Map();
  if (!Array.isArray(x)) return r;
  for (const e of x) if (Array.isArray(e) && typeof e[0] === "string" && Array.isArray(e[1])) for (const [a, v] of e[1] as [number, number][]) ajouter(r, e[0], Number(a), Number(v));
  return r;
};
