/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COLLEGES — Version 0.36.1 (lot 22) : les collèges dans le temps, et leurs projections.
 *
 * Les effectifs viennent du jeu « Effectifs d'élèves par niveau, sexe et langue des collèges »
 * (data.education.gouv.fr), publié depuis la rentrée 2019 : par collège et par niveau (6e à 3e),
 * SEGPA et ULIS comprises. Seuls les établissements nommés « collège » sont gardés (les lycées
 * professionnels qui ont une 3e prépa-métiers ne le sont pas).
 *
 * La projection d'un collège public :
 *  - **6e** : les CM2 des communes de son secteur, l'année d'avant, pondérés par la part de chaque
 *    commune qui va dans ce collège (les secteurs importés sur la carte), multipliés par le taux
 *    d'arrivée observé du collège (6e réelles ÷ CM2 attendus, sur ses trois dernières rentrées :
 *    il tient compte des départs vers le privé ou hors du département) ;
 *  - **5e, 4e, 3e** : le glissement des cohortes, avec les taux de passage du collège lissés sur
 *    trois passages (comme pour les écoles, §PROJECTIONS).
 * Un collège sans secteur connu (un collège privé, ou faute de secteurs importés) garde la moyenne
 * de ses trois dernières 6e.
 */
export interface LigneCollege {
  uai: string;
  an: number;
  codeCommune: string;
  commune: string;
  nom: string;
  secteur: "Public" | "Privé" | "";
  rep: boolean;
  segpa: number;
  ulis: number;
  n6: number;
  n5: number;
  n4: number;
  n3: number;
}

export const COLONNES_COLLEGES = [
  "rentree_scolaire", "numero_college", "code_commune", "commune", "denomination_principale", "patronyme", "secteur", "rep",
  "nombre_d_eleves_total_segpa", "nombre_d_eleves_total_ulis", "nombre_total_de_6emes", "nombre_total_de_5emes", "nombre_total_de_4emes", "nombre_total_de_3emes",
] as const;

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
/** « CHARTRES » → « Chartres », « AUNEAU-BLEURY-SAINT-SYMPHORIEN » → « Auneau-Bleury-Saint-Symphorien ». */
export const casse = (s: string) => s.toLocaleLowerCase("fr").replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("fr")).replace(/(?<=[\s-])(De|Du|Des|La|Le|Les|Sur|En|Et|Aux)(?=[\s-])/g, (x) => x.toLocaleLowerCase("fr"));

export function lireCollege(r: Record<string, unknown>): LigneCollege | null {
  const uai = String(r.numero_college ?? "").trim().toUpperCase();
  const an = Number(String(r.rentree_scolaire ?? "").slice(0, 4));
  const denomination = String(r.denomination_principale ?? "").toUpperCase();
  if (!/^\d{7}[A-Z]$/.test(uai) || !(an > 2000) || !denomination.includes("COLLEGE")) return null;
  const secteur = String(r.secteur ?? "").toUpperCase();
  const prive = secteur.startsWith("PR");
  const patronyme = String(r.patronyme ?? "").trim();
  return {
    uai,
    an,
    codeCommune: String(r.code_commune ?? ""),
    commune: casse(String(r.commune ?? "")),
    nom: `Collège${prive ? " privé" : ""}${patronyme ? ` ${casse(patronyme)}` : ""}`,
    secteur: secteur.startsWith("PU") ? "Public" : prive ? "Privé" : "",
    rep: n(r.rep) > 0,
    segpa: n(r.nombre_d_eleves_total_segpa),
    ulis: n(r.nombre_d_eleves_total_ulis),
    n6: n(r.nombre_total_de_6emes),
    n5: n(r.nombre_total_de_5emes),
    n4: n(r.nombre_total_de_4emes),
    n3: n(r.nombre_total_de_3emes),
  };
}

const ORDRE: (keyof LigneCollege)[] = ["uai", "an", "codeCommune", "commune", "nom", "secteur", "rep", "segpa", "ulis", "n6", "n5", "n4", "n3"];
export const compacterCollege = (l: LigneCollege) => ORDRE.map((k) => l[k]);
export function decompacterCollege(t: unknown[]): LigneCollege | null {
  if (!Array.isArray(t) || t.length !== ORDRE.length) return null;
  return Object.fromEntries(ORDRE.map((k, i) => [k, t[i]])) as unknown as LigneCollege;
}

export const NIVEAUX_COLLEGE = ["n6", "n5", "n4", "n3"] as const;
export type NiveauCollege = (typeof NIVEAUX_COLLEGE)[number];
export const LIBELLES_COLLEGE: Record<NiveauCollege, string> = { n6: "6e", n5: "5e", n4: "4e", n3: "3e" };

export interface AnneeCollege {
  an: number;
  niveaux: Record<NiveauCollege, number>;
  segpa: number;
  ulis: number;
  projete: boolean;
}
export const totalCollege = (a: AnneeCollege) => NIVEAUX_COLLEGE.reduce((s, k) => s + a.niveaux[k], 0);

export interface College {
  uai: string;
  nom: string;
  commune: string;
  codeCommune: string;
  secteur: "Public" | "Privé" | "";
  rep: boolean;
  serie: AnneeCollege[];
}

/** Les collèges et leur série (rentrées publiées). */
export function colleges(lignes: LigneCollege[]): College[] {
  const m = new Map<string, LigneCollege[]>();
  for (const l of lignes) m.set(l.uai, [...(m.get(l.uai) ?? []), l]);
  return [...m.values()]
    .map((ls) => {
      const tri = [...ls].sort((a, b) => a.an - b.an);
      const d = tri[tri.length - 1];
      return {
        uai: d.uai,
        nom: d.nom,
        commune: d.commune,
        codeCommune: d.codeCommune,
        secteur: d.secteur,
        rep: d.rep,
        serie: tri.map((l) => ({ an: l.an, niveaux: { n6: l.n6, n5: l.n5, n4: l.n4, n3: l.n3 }, segpa: l.segpa, ulis: l.ulis, projete: false })),
      };
    })
    .sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr"));
}

// ---------------------------------------------------------------------------
// §COLLEGES-PROJECTION

export const TAUX_COLLEGE_MIN = 0.5;
export const TAUX_COLLEGE_MAX = 1.5;
const borne = (x: number) => Math.min(TAUX_COLLEGE_MAX, Math.max(TAUX_COLLEGE_MIN, x));

/** Une part de secteur : la commune et la part de ses CM2 qui vont dans le collège. */
export interface PartSecteur {
  codeCommune: string;
  commune: string;
  part: number;
}

export interface ProjectionCollege {
  uai: string;
  base: number;
  annees: Map<number, AnneeCollege>;
  /** Le taux d'arrivée en 6e (6e réelles ÷ CM2 attendus du secteur), ou null s'il n'a pas de secteur. */
  arrivee: { valeur: number; rentrees: number[] } | null;
  passages: Record<"n6>n5" | "n5>n4" | "n4>n3", number>;
  secteur: PartSecteur[];
  /** Pour chaque rentrée projetée, les CM2 attendus de chaque commune du secteur (pour le camembert). */
  origines: Map<number, { codeCommune: string; commune: string; cm2: number }[]>;
  /**
   * 0.41.1 : les élèves de CM2 affectés au collège par Secto pour une rentrée (§SECTO), et le taux
   * d'arrivée appliqué (celui du collège, à défaut la moyenne des collèges).
   */
  secto: { rentree: number; affectes: number; taux: number; tauxPropre: boolean } | null;
}

/** Les parts de secteur de chaque collège, d'après les secteurs importés (la dernière année). */
export function partsSecteurs(secteurs: { annee: string; codeCommune: string; commune: string; uai: string; effectif: number | null }[]): Map<string, PartSecteur[]> {
  const annee = secteurs.reduce((a, s) => (s.annee > a ? s.annee : a), "");
  const lignes = secteurs.filter((s) => s.annee === annee && s.codeCommune);
  const totalCommune = new Map<string, number>();
  for (const s of lignes) totalCommune.set(s.codeCommune, (totalCommune.get(s.codeCommune) ?? 0) + (s.effectif ?? 0));
  const r = new Map<string, PartSecteur[]>();
  for (const s of lignes) {
    if (!s.uai || !s.effectif) continue;
    const t = totalCommune.get(s.codeCommune) ?? 0;
    if (!t) continue;
    const liste = r.get(s.uai) ?? [];
    const x = liste.find((p) => p.codeCommune === s.codeCommune);
    if (x) x.part += s.effectif / t;
    else liste.push({ codeCommune: s.codeCommune, commune: casse(s.commune.replace(/\s*\(.*\)\s*$/, "")), part: s.effectif / t });
    r.set(s.uai, liste);
  }
  return r;
}

/**
 * Projette chaque collège jusqu'à `cible`. `cm2` donne les CM2 d'une commune à une rentrée (connus
 * ou projetés, null si inconnus).
 */
export function projeterColleges(
  liste: College[],
  parts: Map<string, PartSecteur[]>,
  cm2: (codeCommune: string, an: number) => number | null,
  cible: number,
  secto?: { rentree: number; attendus: Map<string, number> },
): Map<string, ProjectionCollege> {
  // 0.41.1 : avec Secto, les 6e d'une rentrée viennent des CM2 affectés au collège ; un collège sans
  // taux d'arrivée propre prend la moyenne de ceux qui en ont un (premier passage, sans Secto).
  let tauxMoyen = 0.9;
  if (secto?.attendus.size) {
    const t = [...projeterColleges(liste, parts, cm2, cible).values()].map((p) => p.arrivee?.valeur).filter((x): x is number => x !== undefined);
    if (t.length) tauxMoyen = t.reduce((a, b) => a + b, 0) / t.length;
  }
  const r = new Map<string, ProjectionCollege>();
  for (const c of liste) {
    if (!c.serie.length) continue;
    const base = c.serie[c.serie.length - 1].an;
    const parAn = new Map(c.serie.map((a) => [a.an, a]));
    const secteur = parts.get(c.uai) ?? [];
    const attendus = (an: number) => {
      let t = 0;
      for (const p of secteur) {
        const v = cm2(p.codeCommune, an - 1);
        if (v === null) return null;
        t += v * p.part;
      }
      return secteur.length ? t : null;
    };
    // Le taux d'arrivée, sur les trois dernières rentrées où l'on connaît à la fois les 6e et les CM2.
    let reel = 0;
    let attendu = 0;
    const rentrees: number[] = [];
    for (let an = base; an > base - 6 && rentrees.length < 3; an--) {
      const a = parAn.get(an);
      const x = attendus(an);
      if (!a || x === null || x <= 0) continue;
      reel += a.niveaux.n6;
      attendu += x;
      rentrees.push(an);
    }
    const arrivee = attendu >= 20 ? { valeur: borne(reel / attendu), rentrees } : null;
    // Les taux de passage, sur trois passages additionnés.
    const passage = (de: NiveauCollege, a: NiveauCollege) => {
      let d = 0;
      let ar = 0;
      for (let an = base; an > base - 3; an--) {
        const x = parAn.get(an - 1);
        const y = parAn.get(an);
        if (!x || !y) continue;
        d += x.niveaux[de];
        ar += y.niveaux[a];
      }
      return d >= 10 ? borne(ar / d) : 1;
    };
    const passages = { "n6>n5": passage("n6", "n5"), "n5>n4": passage("n5", "n4"), "n4>n3": passage("n4", "n3") };
    const moyenne6 = (() => {
      const xs = c.serie.slice(-3).map((a) => a.niveaux.n6);
      return xs.reduce((s, x) => s + x, 0) / xs.length;
    })();
    const annees = new Map(parAn);
    const origines = new Map<number, { codeCommune: string; commune: string; cm2: number }[]>();
    const affectes = secto && secto.rentree > base ? secto.attendus.get(c.uai) : undefined;
    const sectoC = affectes !== undefined ? { rentree: secto!.rentree, affectes, taux: arrivee?.valeur ?? tauxMoyen, tauxPropre: !!arrivee } : null;
    for (let an = base + 1; an <= cible; an++) {
      const p = annees.get(an - 1)!;
      const x = arrivee ? attendus(an) : null;
      const n6 = sectoC && an === sectoC.rentree ? Math.round(sectoC.affectes * sectoC.taux) : x !== null && arrivee ? Math.round(x * arrivee.valeur) : Math.round(moyenne6);
      if (x !== null) origines.set(an, secteur.map((s) => ({ codeCommune: s.codeCommune, commune: s.commune, cm2: Math.round((cm2(s.codeCommune, an - 1) ?? 0) * s.part) })));
      annees.set(an, {
        an,
        niveaux: { n6, n5: Math.round(p.niveaux.n6 * passages["n6>n5"]), n4: Math.round(p.niveaux.n5 * passages["n5>n4"]), n3: Math.round(p.niveaux.n4 * passages["n4>n3"]) },
        segpa: p.segpa,
        ulis: p.ulis,
        projete: true,
      });
    }
    r.set(c.uai, { uai: c.uai, base, annees, arrivee, passages, secteur, origines, secto: sectoC });
  }
  return r;
}

/**
 * §COLLEGES-CONTROLE — La justesse, rejouée : la dernière rentrée connue projetée à partir de la
 * précédente (les mêmes CM2, les séries coupées un an plus tôt), puis comparée au réel.
 */
export function controlerColleges(liste: College[], parts: Map<string, PartSecteur[]>, cm2: (codeCommune: string, an: number) => number | null): { an: number; erreurMoyenne: number; biais: number } | null {
  const derniere = Math.max(...liste.flatMap((c) => c.serie.map((a) => a.an)));
  if (!Number.isFinite(derniere)) return null;
  const coupees = liste.map((c) => ({ ...c, serie: c.serie.filter((a) => a.an < derniere) })).filter((c) => c.serie.length);
  const p = projeterColleges(coupees, parts, cm2, derniere);
  let absolu = 0;
  let projete = 0;
  let reel = 0;
  let k = 0;
  for (const c of liste) {
    const vrai = c.serie.find((a) => a.an === derniere);
    const x = p.get(c.uai)?.annees.get(derniere);
    if (!vrai || !x) continue;
    absolu += Math.abs(totalCollege(x) - totalCollege(vrai));
    projete += totalCollege(x);
    reel += totalCollege(vrai);
    k++;
  }
  return k && reel ? { an: derniere, erreurMoyenne: absolu / k, biais: (projete - reel) / reel } : null;
}
