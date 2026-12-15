/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO-RUES — Version 0.80.0 (lot 23) : la sectorisation des collèges rue par rue, d'après le
 * fichier du Conseil départemental.
 *
 * Le Département tient la sectorisation dans un classeur « sectorisation_rues » : une ligne par rue
 * ou portion de rue (commune, voie abrégée « R DE CIVRY », numéros de début et de fin, parité, école
 * de secteur), puis une ou plusieurs colonnes de collège écrites « CHATEAUDUN_EMILE ZOLA ». Chaque
 * colonne de collège est une rentrée (« collège de secteur rentrée 2026 », « NOUVELLE SECTORISATION
 * 2027 »). C'est le même fichier que Secto (Excel) importe dans sa feuille Base depuis sa 5.8.0.
 *
 * Ce module, pur et testé, sait :
 * - reconnaître le fichier et ses colonnes (§SECTO-RUES-LIRE) ;
 * - en tirer les portions de rue d'une colonne de collège (§SECTO-RUES-REGLES) ;
 * - dire le collège d'une adresse (§SECTO-RUES-CHERCHER), avec la même prudence que Secto : une
 *   rue rapprochée est dite « approchée », jamais donnée pour sûre ;
 * - comparer deux rentrées (§SECTO-RUES-CHANGEMENTS) et écrire la Base de Secto (§SECTO-RUES-BASE).
 */

export type Parite = "P" | "I" | "PI";

/** Une portion de rue enregistrée (table Grist SectoRues). */
export interface RegleRue {
  id: number;
  /** L'année de la rentrée : 2027 pour la rentrée 2027-2028. */
  rentree: number;
  codeCommune: string;
  commune: string;
  codePostal: string;
  /** La voie, type en toutes lettres : « RUE DE CIVRY ». */
  voie: string;
  /** Les numéros tels qu'écrits (« 37 bis » possible) ; vides : toute la voie. */
  debut: string;
  fin: string;
  parite: Parite;
  ecole: string;
  /** Le libellé du Département sans la commune (« EMILE ZOLA »), et le collège publié. */
  college: string;
  uaiCollege: string;
  fichier: string;
  importeLe: number;
}

/* ---------------------------------------------------------------- textes ---------------------------------------------------------------- */

/** Majuscules sans accents, ponctuation en espaces (comme NormaliserTexteBrut de Secto). */
export const normaliser = (t: string) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/Œ/g, "OE")
    .replace(/Æ/g, "AE")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

/** La clé d'une commune : « Saint-Denis-des-Puits » = « ST DENIS DES PUITS ». */
export const cleCommune = (c: string) => ` ${normaliser(c)} `.replace(/ SAINTE /g, " STE ").replace(/ SAINT /g, " ST ").trim();

/** Les abréviations de type de voie du Département (et des adresses d'élèves). */
const TYPES: Record<string, string> = {
  R: "RUE", ALL: "ALLEE", AV: "AVENUE", AVE: "AVENUE", BD: "BOULEVARD", BLD: "BOULEVARD", CHE: "CHEMIN", CHEM: "CHEMIN", CH: "CHEMIN",
  PL: "PLACE", IMP: "IMPASSE", RTE: "ROUTE", PAS: "PASSAGE", PASS: "PASSAGE", RLE: "RUELLE", CAV: "CAVEE", DSC: "DESCENTE",
  RES: "RESIDENCE", RESID: "RESIDENCE", SQ: "SQUARE", VEN: "VENELLE", CAR: "CARREFOUR", CLOI: "CLOITRE", CRS: "COURS", HAM: "HAMEAU",
  PROM: "PROMENADE", FG: "FAUBOURG", FBG: "FAUBOURG", LOT: "LOTISSEMENT", SEN: "SENTIER", SENT: "SENTIER", QU: "QUAI", GR: "GRANDE RUE",
  MTE: "MONTEE", TRA: "TRAVERSE", ESP: "ESPLANADE", RPT: "ROND POINT", CHS: "CHAUSSEE", LD: "LIEU DIT",
};
/** Les types en toutes lettres (pour la clé « large », qui les ignore). */
const TYPES_PLEINS = new Set([...Object.values(TYPES), "CITE", "CLOS", "MAIL", "PARC", "TOUR", "QUARTIER", "JARDIN", "VOIE", "ZA", "ZAC", "ZI", "SENTE", "VILLA", "DOMAINE"]);
const LIAISON = new Set(["DE", "DES", "DU", "D", "L", "LA", "LE", "LES", "AU", "AUX", "A", "ET", "EN", "SUR", "SOUS"]);
const TITRES: Record<string, string> = { SAINT: "ST", SAINTE: "STE", GENERAL: "GAL", MARECHAL: "MAL", DOCTEUR: "DR", PRESIDENT: "PDT", PREMIER: "1ER" };
const LIEU_DIT = new Set(["LIEU", "DIT", "LIEUDIT", "LD"]);

/** « R DE CIVRY » → « RUE DE CIVRY », « HAM. DE X » → « HAMEAU DE X » ; le reste est gardé tel quel. */
export function developperType(voie: string): string {
  const v = voie.replace(/\s+/g, " ").trim();
  const i = v.indexOf(" ");
  if (i < 0) return v;
  const plein = TYPES[v.slice(0, i).toUpperCase().replace(/\.$/, "")];
  return plein ? plein + v.slice(i) : v;
}

/**
 * La clé d'une voie, indépendante de son écriture : mots triés, sans mots de liaison, abréviations
 * développées (« R D'ALSACE » = « ALSACE (rue d') »). `large` ignore aussi le type et « lieu-dit » :
 * « LIEU LA BOISSIERE » = « LA BOISSIERE », « CHEMIN DES GATS » = « RUE DES GATS » (rapprochement).
 */
export function cleVoie(texte: string, large = false): string {
  const mots = normaliser(texte)
    .split(" ")
    .filter((m) => m && !LIAISON.has(m))
    .map((m) => TITRES[m] ?? TYPES[m] ?? m)
    .flatMap((m) => m.split(" "));
  const garde = large ? mots.filter((m) => !TYPES_PLEINS.has(m) && !LIEU_DIT.has(m) && m !== "GRANDE") : mots;
  return (garde.length ? garde : mots).sort().join(" ");
}

/** « 37 », « 37 bis », « 15B » → { n: 37, suffixe: "B" }. Null si illisible. */
export function lireNumero(t: string): { n: number; suffixe: string } | null {
  const m = /^(\d{1,7})\s*(BIS|TER|QUATER|[A-Z])?$/.exec(normaliser(t));
  if (!m) return null;
  const s = m[2] ?? "";
  return { n: Number(m[1]), suffixe: s === "BIS" ? "B" : s === "TER" ? "T" : s === "QUATER" ? "Q" : s };
}

export function lireParite(t: string): Parite {
  const s = normaliser(t);
  if (s.startsWith("IMPAIR") || s === "I") return "I";
  if (s.startsWith("PAIR") || s === "P") return "P";
  return "PI";
}

/** Les bornes d'une portion : toute la voie quand les numéros manquent ou vont de 1 (ou 2) à 998 et plus. */
export function bornes(r: Pick<RegleRue, "debut" | "fin">): { min: number; max: number; touteLaVoie: boolean } {
  const d = lireNumero(r.debut)?.n ?? 0;
  const f = lireNumero(r.fin)?.n ?? 99999;
  const [min, max] = d <= f ? [d, f] : [f, d];
  return { min, max, touteLaVoie: min <= 2 && max >= 998 };
}

/** Les numéros d'une portion, en clair : « tous », « impairs », « du 1 au 35, impairs ». */
export function numerosEnClair(r: Pick<RegleRue, "debut" | "fin" | "parite">): string {
  const b = bornes(r);
  const p = r.parite === "P" ? "pairs" : r.parite === "I" ? "impairs" : "";
  if (b.touteLaVoie) return p || "tous";
  const fin = b.max >= 998 ? `à partir du ${r.debut || b.min}` : `du ${r.debut || b.min} au ${r.fin || b.max}`;
  return p ? `${fin}, ${p}` : fin;
}

/** Le numéro n (0 : sans numéro) est-il dans la portion ? */
export function couvre(r: Pick<RegleRue, "debut" | "fin" | "parite">, n: number): boolean {
  const b = bornes(r);
  if (n <= 0) return b.touteLaVoie && r.parite === "PI";
  if (n < b.min || n > b.max) return false;
  return r.parite === "PI" || (r.parite === "P") === (n % 2 === 0);
}

/** « CHATEAUDUN_EMILE ZOLA » → commune « CHATEAUDUN », nom « EMILE ZOLA ». */
export function decouperCollege(brut: string): { prefixe: string; nom: string } {
  const b = brut.replace(/\s+/g, " ").trim();
  const i = b.indexOf("_");
  return i > 0 && i < b.length - 1 ? { prefixe: b.slice(0, i).trim(), nom: b.slice(i + 1).trim() } : { prefixe: "", nom: b };
}

/* ---------------------------------------------------------------- lecture ---------------------------------------------------------------- */

type Role = "insee" | "cp" | "lieu" | "commune" | "voie" | "debut" | "fin" | "parite" | "ecole";

export interface ColonneCollege {
  index: number;
  entete: string;
  /** L'année lue dans l'en-tête (« rentrée 2026 » → 2026), null sinon. */
  rentree: number | null;
}

export interface FichierDepartement {
  feuille: string;
  /** Index de la ligne d'en-têtes. */
  entete: number;
  roles: Partial<Record<Role, number>>;
  colonnes: ColonneCollege[];
  lignes: string[][];
}

function role(entete: string): Role | "college" | null {
  const h = ` ${normaliser(entete)} `;
  if (!h.trim()) return null;
  if (h.includes("INSEE")) return "insee";
  if (h.includes("PARITE")) return "parite";
  if (h.includes(" DEBUT ")) return "debut";
  if (h.includes(" FIN ")) return "fin";
  if (h.includes(" LIEU DIT ") || h.includes(" LIEUDIT ")) return "lieu";
  if ((h.includes("COLLEGE") || h.includes("SECTORISATION")) && !h.includes(" CODE ")) return "college";
  if (h.includes(" COMMUNE ") && !h.includes(" CODE ")) return "commune";
  if (h.includes(" VOIE ") || h.trim() === "ADRESSE" || h.trim() === "RUE") return "voie";
  if (["CODEPOSTAL", "CODE POSTAL", "CP"].includes(h.trim())) return "cp";
  if (h.includes(" ECOLE ") && !h.includes(" CODE ")) return "ecole";
  return null;
}

/**
 * §SECTO-RUES-LIRE — Le fichier du Département dans un classeur (ses feuilles en lignes de cellules) :
 * la première feuille dont une des 20 premières lignes a une commune, une voie (ou un lieu-dit) et au
 * moins une colonne de collège. Null si aucune.
 */
export function lireFichierDepartement(feuilles: { nom: string; lignes: string[][] }[]): FichierDepartement | null {
  for (const f of feuilles) {
    for (let i = 0; i < Math.min(20, f.lignes.length); i++) {
      const roles: Partial<Record<Role, number>> = {};
      const colonnes: ColonneCollege[] = [];
      f.lignes[i].forEach((c, j) => {
        const r = role(String(c ?? ""));
        if (r === "college") {
          const entete = String(c).replace(/\s+/g, " ").trim();
          const an = /\b(20\d\d)\b/.exec(entete);
          colonnes.push({ index: j, entete, rentree: an ? Number(an[1]) : null });
        } else if (r && roles[r] === undefined) roles[r] = j;
      });
      if ((roles.commune !== undefined || roles.insee !== undefined) && (roles.voie !== undefined || roles.lieu !== undefined) && colonnes.length) {
        return { feuille: f.nom, entete: i, roles, colonnes, lignes: f.lignes };
      }
    }
  }
  return null;
}

/** Une portion de rue lue, avant le choix du collège publié. */
export type RegleLue = Omit<RegleRue, "id" | "rentree" | "uaiCollege" | "fichier" | "importeLe"> & { libelle: string; ligne: number };

export interface Lecture {
  regles: RegleLue[];
  /** Numéros de ligne (comptés depuis 1, comme dans Excel) des lignes sans collège. */
  sansCollege: { ligne: number; voie: string }[];
  /** Lignes sans commune, rattachées à celle du même code INSEE, de la même voie ou de la ligne d'avant. */
  communeDeduite: number[];
  sansCommune: number;
  /** Libellé brut → libellé écrit (« CHATEAUDUN_EMILE ZOLA » → « EMILE ZOLA ») ; communes des rues. */
  libelles: Map<string, { college: string; communes: Set<string> }>;
}

/** §SECTO-RUES-REGLES — Les portions de rue d'une colonne de collège du fichier. */
export function reglesDuFichier(f: FichierDepartement, colonne: number): Lecture {
  const cel = (l: string[], r: Role) => (f.roles[r] === undefined ? "" : String(l[f.roles[r]!] ?? "").replace(/ /g, " ").trim());
  const voieDe = (l: string[]) => developperType(cel(l, "voie") || cel(l, "lieu"));
  const corps = f.lignes.slice(f.entete + 1);

  // Communes connues par code INSEE et par voie, pour les lignes où la commune manque.
  const parInsee = new Map<string, string>();
  const parVoie = new Map<string, string>();
  for (const l of corps) {
    const c = cel(l, "commune");
    if (!c) continue;
    const i = cel(l, "insee");
    if (i && !parInsee.has(i)) parInsee.set(i, c);
    const v = voieDe(l);
    if (v) {
      const k = cleVoie(v);
      const d = parVoie.get(k);
      if (d === undefined) parVoie.set(k, c);
      else if (cleCommune(d) !== cleCommune(c)) parVoie.set(k, "");
    }
  }

  // Libellés : la commune en préfixe tombe, sauf si deux communes ont un collège de même nom.
  const prefixes = new Map<string, Set<string>>();
  for (const l of corps) {
    const b = String(l[colonne] ?? "").trim();
    if (!b) continue;
    const { prefixe, nom } = decouperCollege(b);
    const k = normaliser(nom);
    if (!prefixes.has(k)) prefixes.set(k, new Set());
    prefixes.get(k)!.add(normaliser(prefixe));
  }
  const libelles: Lecture["libelles"] = new Map();
  const r: Lecture = { regles: [], sansCollege: [], communeDeduite: [], sansCommune: 0, libelles };
  let communePrec = "";
  let cpPrec = "";
  corps.forEach((l, k) => {
    const ligne = f.entete + k + 2;
    const voie = voieDe(l);
    let commune = cel(l, "commune");
    const insee = cel(l, "insee");
    const brut = String(l[colonne] ?? "").replace(/\s+/g, " ").trim();
    if (!voie && !commune && !insee && !brut) return;
    if (!commune) {
      commune = (insee && parInsee.get(insee)) || (voie && parVoie.get(cleVoie(voie))) || communePrec;
      if (!commune) {
        r.sansCommune++;
        return;
      }
      r.communeDeduite.push(ligne);
    }
    if (!brut) {
      r.sansCollege.push({ ligne, voie });
      communePrec = commune;
      return;
    }
    if (!libelles.has(brut)) {
      const { prefixe, nom } = decouperCollege(brut);
      libelles.set(brut, { college: (prefixes.get(normaliser(nom))?.size ?? 0) > 1 && prefixe ? `${nom} (${prefixe})` : nom, communes: new Set() });
    }
    libelles.get(brut)!.communes.add(cleCommune(commune));
    let codePostal = cel(l, "cp");
    if (!codePostal && cleCommune(communePrec) === cleCommune(commune)) codePostal = cpPrec;
    r.regles.push({
      codeCommune: insee,
      commune,
      codePostal,
      voie,
      debut: cel(l, "debut"),
      fin: cel(l, "fin"),
      parite: lireParite(cel(l, "parite")),
      ecole: cel(l, "ecole"),
      college: libelles.get(brut)!.college,
      libelle: brut,
      ligne,
    });
    communePrec = commune;
    if (codePostal) cpPrec = codePostal;
  });
  // Un code INSEE manquant se reprend d'une autre ligne de la même commune.
  const inseeDe = new Map<string, string>();
  for (const x of r.regles) if (x.codeCommune && !inseeDe.has(cleCommune(x.commune))) inseeDe.set(cleCommune(x.commune), x.codeCommune);
  for (const x of r.regles) if (!x.codeCommune) x.codeCommune = inseeDe.get(cleCommune(x.commune)) ?? "";
  return r;
}

/* ---------------------------------------------------------------- recherche ---------------------------------------------------------------- */

export type Statut = "trouve" | "approche" | "ambigu" | "introuvable" | "hors";

export interface Reponse {
  statut: Statut;
  /** Les collèges possibles (un seul quand le statut est « trouve » ou « approche »). */
  colleges: { college: string; uai: string }[];
  /** Les portions retenues (pour montrer pourquoi). */
  regles: RegleRue[];
  /** La voie de la sectorisation quand l'adresse a été rapprochée d'une autre écriture. */
  voieRapprochee?: string;
  numero: number;
}

/** Une adresse d'élève : « 12 bis R DE CIVRY » → numéro 12, voie « RUE DE CIVRY ». */
export function decouperAdresse(adresse: string): { numero: number; voie: string } {
  const s = normaliser(adresse);
  const m = /^(\d{1,6})(?:\s*(?:BIS|TER|QUATER)\b|[A-Z]\b)?\s*(.*)$/.exec(s);
  return m ? { numero: Number(m[1]), voie: developperType(m[2]) } : { numero: 0, voie: developperType(s) };
}

/** Distance de Damerau-Levenshtein (transpositions voisines), arrêtée au-delà de `max`. */
export function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + c);
    }
  }
  return d[a.length][b.length];
}

const collegesDe = (regles: RegleRue[]) => [...new Map(regles.map((r) => [r.uaiCollege || normaliser(r.college), { college: r.college, uai: r.uaiCollege }])).values()];

/**
 * §SECTO-RUES-CHERCHER — Le collège d'une adresse, parmi les portions d'une rentrée. On cherche la
 * voie dans sa commune (même écriture d'abord, puis sans le type ni « lieu-dit », puis à une faute de
 * frappe près pour les noms de 6 lettres et plus), puis la portion qui couvre le numéro et sa parité.
 * Une voie rapprochée donne une réponse « approchée » ; plusieurs collèges possibles, « ambiguë ».
 */
export function chercherCollege(regles: RegleRue[], commune: string, adresse: string): Reponse {
  const { numero, voie } = decouperAdresse(adresse);
  const vide: Reponse = { statut: "introuvable", colleges: [], regles: [], numero };
  const ici = regles.filter((r) => cleCommune(r.commune) === cleCommune(commune) || (r.codeCommune && r.codeCommune === commune.trim()));
  if (!ici.length) return { ...vide, statut: "hors" };
  if (!voie) return vide;

  let candidates = ici.filter((r) => cleVoie(r.voie) === cleVoie(voie));
  let approche = false;
  if (!candidates.length) {
    const k = cleVoie(voie, true);
    candidates = ici.filter((r) => cleVoie(r.voie, true) === k);
    if (!candidates.length && k.replace(/ /g, "").length >= 6) {
      const proches = ici.map((r) => ({ r, d: distance(cleVoie(r.voie, true), k, 1) })).filter((x) => x.d <= 1);
      const voies = new Set(proches.map((x) => cleVoie(x.r.voie)));
      if (voies.size === 1) candidates = proches.map((x) => x.r);
      else if (voies.size > 1) return { ...vide, statut: "ambigu", colleges: collegesDe(proches.map((x) => x.r)), regles: proches.map((x) => x.r) };
    }
    approche = candidates.length > 0;
  }
  if (!candidates.length) return vide;

  // Plusieurs voies de même clé large (« CHEMIN DES GATS » et « RUE DES GATS ») : la réponse n'est sûre que si elles vont au même collège.
  const couvrantes = candidates.filter((r) => couvre(r, numero));
  const retenues = couvrantes.length ? couvrantes : candidates;
  const colleges = collegesDe(retenues);
  const voieRapprochee = approche ? [...new Set(retenues.map((r) => r.voie))].join(" / ") : undefined;
  // Un seul collège pour toute la voie : la réponse est sûre même si le numéro manque ou sort des fourchettes.
  if (colleges.length === 1) return { statut: approche ? "approche" : "trouve", colleges, regles: retenues, voieRapprochee, numero };
  return { statut: "ambigu", colleges, regles: retenues, voieRapprochee, numero };
}

/* ---------------------------------------------------------------- comparaison et export ---------------------------------------------------------------- */

const cleDe = (r: Pick<RegleRue, "commune" | "voie">) => `${cleCommune(r.commune)}|${cleVoie(r.voie)}`;
const nomCollege = (r: RegleRue) => r.college;

export interface Changement {
  commune: string;
  voie: string;
  avant: string[];
  apres: string[];
}

/** §SECTO-RUES-CHANGEMENTS — Les voies dont le ou les collèges changent d'une rentrée à l'autre. */
export function changements(avant: RegleRue[], apres: RegleRue[]): Changement[] {
  const grouper = (rs: RegleRue[]) => {
    const g = new Map<string, { commune: string; voie: string; colleges: Set<string> }>();
    for (const r of rs) {
      const k = cleDe(r);
      if (!g.has(k)) g.set(k, { commune: r.commune, voie: r.voie, colleges: new Set() });
      g.get(k)!.colleges.add(nomCollege(r));
    }
    return g;
  };
  const a = grouper(avant);
  const b = grouper(apres);
  // On ne compare que les communes présentes des deux côtés : une commune pas encore importée ne « change » pas.
  const communesA = new Set(avant.map((r) => cleCommune(r.commune)));
  const communesB = new Set(apres.map((r) => cleCommune(r.commune)));
  const r: Changement[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const c = k.split("|")[0];
    if (!communesA.has(c) || !communesB.has(c)) continue;
    const x = [...(a.get(k)?.colleges ?? [])].sort();
    const y = [...(b.get(k)?.colleges ?? [])].sort();
    if (x.join("|") !== y.join("|")) r.push({ commune: (b.get(k) ?? a.get(k))!.commune, voie: (b.get(k) ?? a.get(k))!.voie, avant: x, apres: y });
  }
  return r.sort((p, q) => p.commune.localeCompare(q.commune, "fr") || p.voie.localeCompare(q.voie, "fr"));
}

/**
 * §SECTO-RUES-BASE — Les lignes de la feuille Base de Secto (ÉTABLISSEMENT, COMMUNE, CP, ADRESSE) :
 * une voie qui va toute au même collège donne une ligne sans numéros ; sinon une ligne par portion,
 * au format que lit Secto : « RUE DE CIVRY (du 1 au 13 I) », « RUE DE VARIZE (Pairs) ».
 */
export function lignesBase(regles: RegleRue[]): [string, string, string, string][] {
  const groupes = new Map<string, RegleRue[]>();
  for (const r of regles) {
    const k = cleDe(r);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k)!.push(r);
  }
  const lignes: [string, string, string, string][] = [];
  for (const g of groupes.values()) {
    const unSeul = new Set(g.map(nomCollege)).size === 1;
    const vus = new Set<string>();
    for (const r of unSeul ? [g[0]] : g) {
      let texte = r.voie;
      if (!unSeul && r.voie) {
        const b = bornes(r);
        const n = (t: string, v: number) => {
          const x = lireNumero(t);
          return x ? `${x.n}${x.suffixe}` : String(v);
        };
        texte =
          b.touteLaVoie && r.parite !== "PI"
            ? `${r.voie} (${r.parite === "P" ? "Pairs" : "Impairs"})`
            : `${r.voie} (du ${n(r.debut, b.min || 1)} au ${n(r.fin, b.max >= 99999 ? 9999 : b.max)} ${r.parite})`;
      }
      const cle = `${r.college}|${texte}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      lignes.push([r.college, r.commune, r.codePostal, texte]);
    }
  }
  return lignes;
}

/* ---------------------------------------------------------------- Grist ---------------------------------------------------------------- */

export function versRegleRue(l: Record<string, unknown>): RegleRue {
  const p = String(l.Parite ?? "");
  return {
    id: Number(l.id) || 0,
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    codeCommune: String(l.CodeCommune ?? ""),
    commune: String(l.Commune ?? ""),
    codePostal: String(l.CodePostal ?? ""),
    voie: String(l.Voie ?? ""),
    debut: String(l.NumDebut ?? ""),
    fin: String(l.NumFin ?? ""),
    parite: p === "P" || p === "I" ? p : "PI",
    ecole: String(l.Ecole ?? ""),
    college: String(l.College ?? ""),
    uaiCollege: String(l.UAICollege ?? "").toUpperCase(),
    fichier: String(l.Fichier ?? ""),
    importeLe: Number(l.ImporteLe) || 0,
  };
}

/** « 2027 » → « 2027-2028 », la forme des rentrées dans Grist. */
export const libelleRentree = (an: number) => `${an}-${an + 1}`;
