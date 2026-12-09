/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO — Version 0.41.1 (lot 22) : les 6e attendues d'après les fichiers de sectorisation (Secto).
 *
 * Secto affecte chaque élève de CM2 à son collège de secteur, d'après son adresse (colonne
 * « CLG AFFECTATION »). Compter ces affectations donne, collège par collège, les élèves attendus en
 * 6e à la rentrée suivante : plus juste que la part de chaque commune dans le secteur, que la
 * projection des collèges utilise à défaut (§COLLEGES-PROJECTION).
 *
 * Deux formes de fichier sont reconnues :
 * - un fichier de bassin (Lucé, Dreux…) : une feuille par école, les élèves avec leur collège ;
 * - un fichier départemental (Châteaudun) : une feuille « CM2 » avec tous les élèves. Les feuilles
 *   CM1, CE2… (classes plus jeunes, pour les scénarios) et les copies « -28 » sont écartées.
 *
 * Seuls les nombres d'élèves par collège sortent du fichier : ni nom, ni INE, ni adresse ne sont
 * gardés. Les libellés de collège de Secto (« Les Petits Sentiers », « Anatole France ») sont
 * rapprochés des collèges publiés par leur nom et leur commune ; un libellé qui ne se rapproche pas
 * se choisit à la main.
 */
import { intitule } from "./constat";

export interface AffectationsLues {
  /** Libellé du collège dans Secto → élèves affectés. */
  parCollege: Map<string, number>;
  /** Libellé → communes des élèves (pour rapprocher un libellé ambigu). */
  communes: Map<string, Set<string>>;
  /** Les feuilles lues, et celles écartées (pour le dire). */
  feuilles: string[];
  ecartees: string[];
  eleves: number;
}

const ECARTEES = /^(base|vieillebase|synthese|parametres|divi|ce1|ce2|cm1|.*-28)$/;
const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const vide = (v: string) => !v || v === "0" || /^(#n\/a|#ref!?|non trouve|aucun|a verifier|\?)$/.test(normal(v));

/**
 * §SECTO-LIRE — Les affectations d'un classeur Secto (ses feuilles en lignes de cellules). Une feuille
 * compte si l'une de ses cinq premières lignes a une colonne « CLG AFFECTATION » ; la ligne suivante
 * est le premier élève.
 */
export function lireSecto(feuilles: { nom: string; lignes: string[][] }[]): AffectationsLues {
  const r: AffectationsLues = { parCollege: new Map(), communes: new Map(), feuilles: [], ecartees: [], eleves: 0 };
  // Un fichier départemental a une feuille « CM2 » : elle seule compte.
  const cm2 = feuilles.find((f) => normal(f.nom) === "cm2");
  for (const f of feuilles) {
    const nom = normal(f.nom);
    if (cm2 ? f !== cm2 : ECARTEES.test(nom)) {
      if (f.lignes.some((l) => l.some((c) => normal(String(c ?? "")) === "clg affectation"))) r.ecartees.push(f.nom);
      continue;
    }
    let h = -1;
    let col = -1;
    for (let i = 0; i < Math.min(5, f.lignes.length) && col < 0; i++) {
      col = f.lignes[i].findIndex((c) => normal(String(c ?? "")) === "clg affectation");
      if (col >= 0) h = i;
    }
    if (col < 0) continue;
    const tetes = f.lignes[h].map((c) => normal(String(c ?? "")));
    const iCommune = tetes.findIndex((t) => t === "commune");
    const iNiveau = tetes.findIndex((t) => t === "niveau" || t === "classe");
    let n = 0;
    for (const l of f.lignes.slice(h + 1)) {
      if (iNiveau >= 0 && l[iNiveau] && !/cm2/i.test(String(l[iNiveau]))) continue;
      const clg = String(l[col] ?? "").trim();
      if (vide(clg)) continue;
      r.parCollege.set(clg, (r.parCollege.get(clg) ?? 0) + 1);
      if (iCommune >= 0 && l[iCommune]) {
        if (!r.communes.has(clg)) r.communes.set(clg, new Set());
        r.communes.get(clg)!.add(normal(String(l[iCommune])));
      }
      n++;
    }
    r.eleves += n;
    r.feuilles.push(f.nom);
  }
  return r;
}

/** Les mots d'un nom de collège qui comptent (sans « collège », « de », « la »…). */
const mots = (t: string) =>
  new Set(
    normal(intitule(t))
      .replace(/\b(college|clg|public|prive|privee|de|du|des|la|le|l|d|et|saint|st)\b/g, " ")
      .split(" ")
      .filter((m) => m.length > 1),
  );

/**
 * §SECTO-RAPPROCHER — Le collège publié qui correspond à un libellé de Secto : les mots du nom en
 * commun, avec un bonus quand le collège est dans une commune des élèves. Null si aucun ne
 * ressort nettement (score sous 0,5, ou deux collèges trop proches).
 */
export function rapprocherCollege(libelle: string, communes: Set<string> | undefined, colleges: { uai: string; nom: string; commune: string }[]): string | null {
  const a = mots(libelle);
  if (!a.size) return null;
  const notes = colleges
    .map((c) => {
      const b = mots(c.nom);
      const communs = [...a].filter((m) => b.has(m)).length;
      const jaccard = communs / new Set([...a, ...b]).size;
      // Tous les mots du libellé dans le nom du collège : le libellé est un nom abrégé.
      const inclus = communs === a.size ? 0.25 : 0;
      const ici = communes?.has(normal(c.commune)) ? 0.3 : 0;
      return { uai: c.uai, note: communs ? jaccard + inclus + ici : 0 };
    })
    .sort((x, y) => y.note - x.note);
  const [p, d] = notes;
  if (!p || p.note < 0.5 || (d && p.note - d.note < 0.1)) return null;
  return p.uai;
}

/** Une ligne de la table AffectationsSecto. */
export interface AffectationSecto {
  id: number;
  rentree: number;
  college: string;
  uaiCollege: string;
  eleves: number;
  fichier: string;
  importeLe: number;
}

export function versAffectation(l: Record<string, unknown>): AffectationSecto {
  return {
    id: Number(l.id) || 0,
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    college: String(l.College ?? ""),
    uaiCollege: String(l.UAICollege ?? "").toUpperCase(),
    eleves: Math.max(0, Math.round(Number(l.Eleves) || 0)),
    fichier: String(l.Fichier ?? ""),
    importeLe: Number(l.ImporteLe) || 0,
  };
}

/** Les élèves attendus en 6e par collège (UAI), pour une rentrée, tous fichiers additionnés. */
export function attendusSecto(affectations: AffectationSecto[], rentree: number): Map<string, number> {
  const r = new Map<string, number>();
  for (const a of affectations) if (a.rentree === rentree && a.uaiCollege) r.set(a.uaiCollege, (r.get(a.uaiCollege) ?? 0) + a.eleves);
  return r;
}
