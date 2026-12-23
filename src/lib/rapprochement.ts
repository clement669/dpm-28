/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RAPPROCHER — Version 0.109.0 : « Rapprocher deux tableaux », la RECHERCHEX sans formule à écrire.
 *
 * À gauche, le tableau à compléter ; à droite, celui où l'on cherche (la référence). Ce fichier trouve la
 * colonne commune (§RAPPROCHER-DEVINER), rapproche les lignes (§RAPPROCHER-LIGNES), et propose, pour
 * celles qui ne trouvent rien, les écritures voisines (§RAPPROCHER-PROCHES). Une écriture voisine n'est
 * jamais retenue d'office : elle se valide. Tout se teste à part (lot109.test.ts).
 *
 * Deux valeurs sont les mêmes malgré les accents, les majuscules, la ponctuation, « St » pour « Saint »
 * et, dans une colonne de codes, les zéros en tête perdus par Excel (01000 et 1000).
 */
import { cleListe } from "./listes";
import { distance } from "./publipostage";
import { estVide, formatDate, jourIso, Tableau, texteValeur, Valeur } from "./tableauType";

/** Une colonne du tableau à compléter, et sa jumelle dans la référence. */
export interface Paire {
  a: number;
  b: number;
}

export type Nature = "uai" | "code" | "date" | "texte";

const UAI = /^\d{7}[a-z]$/;

/** §RAPPROCHER-CLE — La forme de comparaison d'une cellule. */
export function cleCellule(v: Valeur | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && formatDate(v.format)) return jourIso(v.n);
  const t = texteValeur(v);
  const date = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(t);
  if (date) return `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`;
  const colle = t.replace(/[\s\u00a0\u202f]/g, "").toLowerCase();
  if (UAI.test(colle)) return colle;
  return cleListe(t.replace(/[œŒ]/g, "oe").replace(/[æÆ]/g, "ae").replace(/&/g, " et ").replace(/[\u00a0\u202f]/g, " "))
    .replace(/\bst (?=[a-z])/g, "saint ")
    .replace(/\bste (?=[a-z])/g, "sainte ")
    .replace(/ cedex( \d+)?$/, "");
}

/** La nature d'une colonne, d'après ce qu'elle contient à neuf dixièmes. */
export function natureColonne(cles: string[]): Nature {
  const pleines = cles.filter(Boolean).slice(0, 2000);
  if (!pleines.length) return "texte";
  const part = (re: RegExp) => pleines.filter((c) => re.test(c)).length / pleines.length;
  if (part(UAI) >= 0.9) return "uai";
  if (part(/^\d+$/) >= 0.9) return "code";
  if (part(/^\d{4}-\d\d-\d\d/) >= 0.9) return "date";
  return "texte";
}

/** Absent de toute clé nettoyée, et sans effet dans les critères de NB.SI.ENS. */
const SEPARATEUR = " / ";
const colonne = (t: Tableau, c: number) => t.lignes.map((l) => cleCellule(l[c]));
const sansZeros = (c: string) => (/^\d+$/.test(c) ? c.replace(/^0+(?=\d)/, "") : c);

interface Cles {
  a: string[];
  b: string[];
  natures: Nature[];
}

/** Les clés des deux tableaux, sur une ou plusieurs colonnes communes ; vide si toutes ses parties le sont. */
export function clesDe(A: Tableau, B: Tableau, paires: Paire[]): Cles {
  const parts = paires.map((p) => {
    let a = colonne(A, p.a);
    let b = colonne(B, p.b);
    const na = natureColonne(a);
    const nb = natureColonne(b);
    if (na === "code" && nb === "code") {
      a = a.map(sansZeros);
      b = b.map(sansZeros);
    }
    return { a, b, nature: na === nb ? na : ("texte" as Nature) };
  });
  const joindre = (cote: "a" | "b", n: number) =>
    Array.from({ length: n }, (_, i) => {
      const x = parts.map((p) => p[cote][i]);
      return x.some(Boolean) ? x.join(SEPARATEUR) : "";
    });
  return { a: joindre("a", A.lignes.length), b: joindre("b", B.lignes.length), natures: parts.map((p) => p.nature) };
}

/** clé → rangs de ses lignes dans la référence. */
export function indexer(cles: string[]): Map<string, number[]> {
  const m = new Map<string, number[]>();
  cles.forEach((k, i) => {
    if (!k) return;
    const l = m.get(k);
    if (l) l.push(i);
    else m.set(k, [i]);
  });
  return m;
}

/**
 * §RAPPROCHER-DEVINER — La colonne commune : celle dont les valeurs se retrouvent le plus en face, et qui
 * distingue le mieux les lignes. Une colonne « Niveau » se retrouve partout mais ne distingue rien ; un
 * petit nombre (un effectif) ressemble à n'importe quel autre. Si la clé trouvée désigne plusieurs lignes,
 * une seconde colonne est ajoutée quand elle lève le doute, ou quand elle désigne visiblement la même chose
 * elle aussi : pour une école, la commune seule rapporterait sans rien dire une autre école de la ville. Mieux
 * vaut alors quelques lignes à valider qu'un rapprochement faux.
 */
export function devinerPaires(A: Tableau, B: Tableau): Paire[] {
  const cotes = [A, B].map((t) =>
    t.titres.map((titre, c) => {
      const cles = colonne(t, c);
      const nature = natureColonne(cles);
      const valeurs = new Set((nature === "code" ? cles.map(sansZeros) : cles).filter(Boolean));
      return { titre: cleListe(titre), nature, valeurs };
    }),
  );
  const essais: { p: Paire; score: number; part: number }[] = [];
  cotes[0].forEach((x, a) =>
    cotes[1].forEach((y, b) => {
      if (!x.valeurs.size || !y.valeurs.size || (x.nature === "code") !== (y.nature === "code") || (x.nature === "date") !== (y.nature === "date")) return;
      const [petit, grand] = x.valeurs.size <= y.valeurs.size ? [x.valeurs, y.valeurs] : [y.valeurs, x.valeurs];
      let trouves = 0;
      for (const v of petit) if (grand.has(v)) trouves++;
      // L'un peut contenir l'autre dans les deux sens : tous les élèves de l'académie, ceux d'une commune.
      const part = Math.max(trouves / x.valeurs.size, (0.9 * trouves) / y.valeurs.size);
      if (part < 0.05) return;
      let score = part * (Math.log(1 + y.valeurs.size) / Math.log(1 + Math.max(2, B.lignes.length)));
      if (x.titre && x.titre === y.titre) score *= 1.15;
      if (x.nature === "uai") score *= 1.2;
      if (x.nature === "date") score *= 0.4;
      if (x.nature === "code" && x.titre !== y.titre && [...y.valeurs].slice(0, 200).every((v) => v.length < 4)) score *= 0.3;
      essais.push({ p: { a, b }, score, part });
    }),
  );
  essais.sort((x, y) => y.score - x.score);
  const meilleur = essais[0];
  if (!meilleur || meilleur.score < 0.12) {
    // Rien ne se retrouve tel quel : deux colonnes de même titre feront l'affaire, à corriger à la main.
    const a = cotes[0].findIndex((x) => x.nature !== "date" && cotes[1].some((y) => y.titre === x.titre && y.nature === x.nature));
    return a >= 0 ? [{ a, b: cotes[1].findIndex((y) => y.titre === cotes[0][a].titre) }] : [];
  }
  const paires = [meilleur.p];
  if (cotes[0][meilleur.p.a].nature === "uai") return paires;
  const etat = (ps: Paire[]) => {
    const k = clesDe(A, B, ps);
    const idx = indexer(k.b);
    const trouvees = k.a.filter((x) => idx.has(x));
    return { trouvees: trouvees.length, doubles: trouvees.filter((x) => idx.get(x)!.length > 1).length, valeurs: idx.size };
  };
  const seul = etat(paires);
  if (seul.doubles <= seul.trouvees * 0.02) return paires;
  let choix: { p: Paire; doubles: number; part: number } | null = null;
  const taille = cotes[1][meilleur.p.b].valeurs.size;
  for (const e of essais.slice(1, 12)) {
    if (e.p.a === meilleur.p.a || e.p.b === meilleur.p.b) continue;
    const r = etat([...paires, e.p]);
    const leveLeDoute = r.trouvees >= seul.trouvees * 0.9 && r.doubles <= seul.doubles * 0.5;
    const designeAussi = e.part >= 0.5 && r.trouvees >= seul.trouvees * 0.5 && r.valeurs > seul.valeurs && cotes[1][e.p.b].valeurs.size >= taille * 0.3;
    if ((leveLeDoute || designeAussi) && (!choix || r.doubles < choix.doubles || (r.doubles === choix.doubles && e.part > choix.part))) choix = { p: e.p, doubles: r.doubles, part: e.part };
  }
  // Dans l'ordre des colonnes du tableau : « École » puis « Commune » se lit mieux que l'inverse.
  return choix ? [...paires, choix.p].sort((x, y) => x.a - y.a) : paires;
}

/** Les écritures voisines validées à la main : clé du tableau → clé de la référence. */
export type Decisions = Record<string, string>;

export type Statut = "retrouvee" | "validee" | "introuvable" | "vide";

export interface Rapprochement {
  statuts: Statut[];
  /** Pour chaque ligne du tableau, la clé de la référence retenue ("" : aucune). */
  retenues: string[];
  /** Pour chaque ligne du tableau, les rangs des lignes trouvées dans la référence. */
  lignes: number[][];
  clesA: string[];
  clesB: string[];
  index: Map<string, number[]>;
  natures: Nature[];
  /** Les clés sans réponse, les plus fréquentes d'abord. */
  sansReponse: { cle: string; lignes: number[] }[];
  /** Les lignes de la référence que personne ne cite. */
  jamaisCitees: number[];
  /** Lignes du tableau dont la clé désigne plusieurs lignes de la référence. */
  multiples: number;
  /** Lignes retrouvées malgré une écriture différente (accents, majuscules, « St »…). */
  autrementEcrites: number;
}

const RIEN: number[] = [];

/** §RAPPROCHER-LIGNES — Chaque ligne du tableau, avec ce qu'elle trouve dans la référence. */
export function rapprocherTableaux(A: Tableau, B: Tableau, paires: Paire[], decisions: Decisions = {}): Rapprochement {
  const { a, b, natures } = clesDe(A, B, paires);
  const index = indexer(b);
  const cites = new Set<string>();
  const sans = new Map<string, number[]>();
  const retenues: string[] = [];
  let multiples = 0;
  let autrementEcrites = 0;
  const statuts = a.map((k, i): Statut => {
    const decidee = Object.prototype.hasOwnProperty.call(decisions, k) ? decisions[k] : "";
    const cible = !k ? "" : index.has(k) ? k : index.has(decidee) ? decidee : "";
    retenues.push(cible);
    if (cible) {
      cites.add(cible);
      const rangs = index.get(cible)!;
      if (rangs.length > 1) multiples++;
      if (cible !== k) return "validee";
      if (!paires.every((p) => texteValeur(A.lignes[i][p.a]) === texteValeur(B.lignes[rangs[0]][p.b]))) autrementEcrites++;
      return "retrouvee";
    }
    if (!k) return "vide";
    const l = sans.get(k);
    if (l) l.push(i);
    else sans.set(k, [i]);
    return "introuvable";
  });
  return {
    statuts,
    retenues,
    lignes: retenues.map((k) => (k ? index.get(k)! : RIEN)),
    clesA: a,
    clesB: b,
    index,
    natures,
    sansReponse: [...sans].map(([cle, lignes]) => ({ cle, lignes })).sort((x, y) => y.lignes.length - x.lignes.length),
    jamaisCitees: b.map((_, i) => i).filter((i) => !cites.has(b[i])),
    multiples,
    autrementEcrites,
  };
}

/* ————————————————————————————————————————————————————————————————— les écritures voisines */

/** Les mots qui ne distinguent pas une école d'une autre. */
const MOTS_VIDES = new Set(["ecole", "ecoles", "elementaire", "maternelle", "primaire", "publique", "public", "privee", "prive", "college", "lycee", "commune", "ville", "mairie", "de", "du", "des", "la", "le", "les", "l", "d", "et", "en", "sur", "sous", "saint", "sainte", "groupe", "scolaire"]);

/** Une maternelle n'est pas une élémentaire, même quand elles portent le même nom. */
const GENRES = ["maternelle", "elementaire", "primaire", "college", "lycee", "publique", "privee"];

const jetons = (cle: string) => cle.split(/[ /]+/).filter(Boolean);
const paires2 = (mots: string[]) => {
  const s = new Set<string>();
  for (const m of mots) {
    const t = ` ${m} `;
    for (let i = 0; i < t.length - 1; i++) s.add(t.slice(i, i + 2));
  }
  return s;
};

interface Fiche {
  cle: string;
  parts: string[];
  mots: string[];
  forts: string[];
  chiffres: string;
  bi: Set<string>;
}
function fiche(cle: string): Fiche {
  const mots = jetons(cle);
  return { cle, parts: cle.split(SEPARATEUR), mots, forts: mots.filter((m) => !MOTS_VIDES.has(m)), chiffres: mots.filter((m) => /\d/.test(m)).sort().join(" "), bi: paires2(mots) };
}

/** De 0 à 1 : à quel point deux écritures se ressemblent. */
function ressemblance(x: Fiche, y: Fiche): number {
  let communs = 0;
  for (const p of x.bi) if (y.bi.has(p)) communs++;
  let s = (2 * communs) / Math.max(1, x.bi.size + y.bi.size);
  const long = Math.max(x.cle.length, y.cle.length);
  if (long <= 80) s = Math.max(s, 1 - distance(x.cle, y.cle) / long);
  const [petit, grand] = x.forts.length <= y.forts.length ? [x, y] : [y, x];
  // Tous les mots qui comptent de l'un sont chez l'autre, dans n'importe quel ordre (« DUPONT Marie »).
  if (petit.forts.some((m) => m.length >= 4) && petit.forts.every((m) => grand.forts.includes(m))) s = Math.max(s, petit.forts.length === grand.forts.length ? 0.9 : 0.78);
  const [gx, gy] = [x, y].map((f) => GENRES.filter((g) => f.mots.includes(g)).join(" "));
  return gx && gy && gx !== gy ? Math.min(s, 0.8) : s;
}

export interface Proche {
  cle: string;
  score: number;
}
export interface Chercheur {
  /** Les écritures voisines d'une clé, les plus ressemblantes d'abord. */
  proches: (cle: string) => Proche[];
  /** Une recherche tapée à la main : les clés qui contiennent tous les mots. */
  chercher: (texte: string, max?: number) => string[];
}

/** En dessous, deux écritures n'ont plus de rapport. */
export const SEUIL_PROCHE = 0.7;
/** Au-dessus, et sans rivale, la proposition est très probable. */
export const SEUIL_PROBABLE = 0.85;

/**
 * §RAPPROCHER-PROCHES — Les écritures voisines (« Chateaudin » pour « Châteaudun »). Deux garde-fous : un
 * code (UAI, code postal, date) ne se devine jamais, car un chiffre d'écart désigne autre chose ; et deux
 * noms dont les numéros diffèrent (« École 1 », « École 2 ») ne sont pas voisins.
 */
export function chercheur(index: Map<string, number[]>, natures: Nature[]): Chercheur {
  const fiches = [...index.keys()].map(fiche);
  const textes = natures.map((n) => n === "texte");
  const parPaire = new Map<string, number[]>();
  if (textes.some(Boolean))
    fiches.forEach((f, i) => {
      for (const p of f.bi) {
        const l = parPaire.get(p);
        if (l) l.push(i);
        else parPaire.set(p, [i]);
      }
    });
  return {
    proches: (cle) => {
      if (!textes.some(Boolean)) return [];
      const x = fiche(cle);
      const compte = new Map<number, number>();
      for (const p of x.bi) for (const i of parPaire.get(p) ?? RIEN) compte.set(i, (compte.get(i) ?? 0) + 1);
      return [...compte]
        .filter(([i, n]) => n >= Math.min(x.bi.size, fiches[i].bi.size) * 0.5)
        .sort((u, v) => (2 * v[1]) / (x.bi.size + fiches[v[0]].bi.size) - (2 * u[1]) / (x.bi.size + fiches[u[0]].bi.size))
        .slice(0, 40)
        .map(([i]) => fiches[i])
        .filter((y) => y.chiffres === x.chiffres && textes.every((t, n) => t || x.parts[n] === y.parts[n]))
        .map((y) => ({ cle: y.cle, score: ressemblance(x, y) }))
        .filter((y) => y.score >= SEUIL_PROCHE)
        .sort((u, v) => v.score - u.score)
        .slice(0, 5);
    },
    chercher: (texte, max = 8) => {
      const mots = jetons(cleCellule(texte));
      if (!mots.length) return [];
      const r: string[] = [];
      for (const f of fiches) {
        if (mots.every((m) => f.cle.includes(m))) r.push(f.cle);
        if (r.length >= max) break;
      }
      return r;
    },
  };
}

/** La proposition très probable d'une liste de voisines, s'il y en a une seule qui se détache. */
export function probable(p: Proche[]): Proche | null {
  return p.length && p[0].score >= SEUIL_PROBABLE && (p.length === 1 || p[0].score - p[1].score >= 0.05) ? p[0] : null;
}

/* ————————————————————————————————————————————————————————————————— ce qu'on rapporte */

/** Quand une clé désigne plusieurs lignes : laquelle, ou comment les réunir. */
export type Mode = "premiere" | "derniere" | "somme" | "liste";

/** Une colonne à rapporter ; « nombre » : le nombre de lignes trouvées. */
export type Rapport = { colonne: number; mode: Mode } | { nombre: true };

export const estNombre = (v: Valeur | undefined) => typeof v === "number" || (typeof v === "object" && v !== null && !formatDate(v.format));

/** Une colonne qui s'additionne : des nombres, même rangés en texte, mais ni codes ni dates. */
export function colonneNumerique(t: Tableau, c: number): boolean {
  const pleines = t.lignes.map((l) => l[c]).filter((v) => !estVide(v));
  if (!pleines.length) return false;
  return pleines.every((v) => estNombre(v) || (typeof v === "string" && /^-?(0|[1-9]\d{0,11})([.,]\d+)?$/.test(v.replace(/[\s\u00a0\u202f]/g, ""))));
}
export const colonneDates = (t: Tableau, c: number) => t.lignes.some((l) => typeof l[c] === "object" && l[c] !== null && formatDate((l[c] as { format: string }).format));

/** À plusieurs réponses, un effectif s'additionne ; le reste, codes compris (28085, 28218…), se prend à la première ligne. */
export function modeParDefaut(t: Tableau, c: number): Mode {
  if (!colonneNumerique(t, c)) return "premiere";
  const textes = t.lignes.map((l) => l[c]).filter((v) => !estVide(v)).map((v) => texteValeur(v));
  return textes.every((x) => /^\d{4,}$/.test(x) && x.length === textes[0].length) ? "premiere" : "somme";
}

/** Les colonnes proposées d'office : celles que le tableau n'a pas déjà, quatre au plus. */
export function rapportsParDefaut(A: Tableau, B: Tableau, paires: Paire[]): Rapport[] {
  const deja = new Set(A.titres.map(cleListe));
  return B.titres
    .map((t, colonne) => ({ t, colonne }))
    .filter(({ t, colonne }) => !paires.some((p) => p.b === colonne) && !deja.has(cleListe(t)) && B.lignes.some((l) => !estVide(l[colonne])))
    .slice(0, 4)
    .map(({ colonne }) => ({ colonne, mode: modeParDefaut(B, colonne) }));
}
