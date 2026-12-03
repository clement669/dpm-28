/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTEURS-REGLES — Lot 15 : les secteurs de collège par commune, et les zones de la carte.
 *
 * La source est notre fichier « Montants CM2 par secteur de CLG » (colonnes COLLEGES, COMMUNES DU
 * SECTEUR, CM2), tel que nous le tenons depuis des années. Il a ses habitudes d'écriture, qu'il a
 * fallu apprivoiser plutôt que de demander à chacun de les changer :
 *   - le collège n'est écrit que sur la première ligne de son bloc ; on le reporte ;
 *   - les communes s'écrivent « ST-PREST », « BERCHERES S/ VESGRE », « COMMUNE NOUVELLE DE … »,
 *     avec parfois l'ancienne commune entre parenthèses, et l'on y trouve même une faute d'une
 *     lettre ; le rapprochement les reconnaît toutes (§SECTEURS-COMMUNES) ;
 *   - les villes partagées entre plusieurs collèges ont des lignes « écoles de secteur » et
 *     « écoles hors secteur » ; seules les premières dessinent le secteur ;
 *   - les communes d'autres départements sont gardées pour les totaux, sans place sur la carte.
 * Sur la feuille RS 2026 réelle : 446 lignes, 44 collèges, les 363 communes rattachées.
 *
 * On y trouve aussi les zones déduites de l'annuaire (circonscriptions, bassins) et le coloriage
 * des zones, deux voisines n'ayant jamais la même couleur (§SECTEURS-COULEURS).
 */
import { Fiche, joliNom, normaliser } from "./annuaire";

export type Origine = "secteur" | "hors-secteur";

/** Une ligne de la table Grist « Secteurs ». */
export interface Secteur {
  id: number;
  annee: string;
  codeCommune: string;
  /** Libellé de la commune tel qu'écrit dans le fichier. */
  commune: string;
  /** Libellé du collège tel qu'écrit dans le fichier (« CHARTRES H. BOUCHER »). */
  college: string;
  /** UAI du collège quand il est en Eure-et-Loir et reconnu (sinon vide : collège hors département…). */
  uai: string;
  effectif: number | null;
  origine: Origine;
}

export interface LigneSecteur {
  college: string;
  commune: string;
  effectif: number | null;
  origine: Origine;
}

/** Commune telle que l'écrivent les fichiers (« ST-PREST », « BERCHERES S/ VESGRE ») → clé de comparaison. */
export function cleCommune(nom: string): string {
  return normaliser(nom)
    .replace(/\bste\b/g, "sainte")
    .replace(/\bst\b/g, "saint")
    .replace(/\bs\b/g, "sur")
    .replace(/\s+/g, "");
}

/** « CHARTRES (écoles de secteur) » → « CHARTRES » ; « COMMUNE NOUVELLE DE DANGEAU - BULLOU (2018) » → « DANGEAU - BULLOU ». */
export function nettoyerCommune(libelle: string): string {
  return libelle
    .replace(/\(.*$/s, "")
    .replace(/^\s*commune( nouvelle)?( de| d')?\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Commune d'un autre département : « MUZY (Eure - 27) », « VILLEBOUT (LOIR ET CHER 41) ». */
export function horsDepartement(libelle: string): boolean {
  return /\([^)]*\b(?!28\b)\d{2}\s*\)/.test(libelle);
}

/** Vrai si a et b diffèrent d'au plus une lettre (ajoutée, ôtée ou changée). */
function presque(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/**
 * §SECTEURS-COMMUNES — Commune du fichier → code INSEE, par essais successifs du plus sûr au plus tolérant.
 *
 * Commune du fichier → code INSEE. Essais successifs : le libellé entier, chacune de ses parties
 * séparées par « - » (« AUNEAU-BLEURY ST SYMPHORIEN - BLEURY »), les anciennes communes déléguées
 * ou associées, le début d'un nom (« MITTAINVILLIERS » → Mittainvilliers-Vérigny), puis une faute
 * d'une lettre. Chaque essai ne retient qu'une réponse unique ; sinon, rien (à vérifier à la main).
 */
export function rapprocherCommune(libelle: string, communes: { code: string; nom: string }[], anciennes: { nom: string; chefLieu: string }[] = []): string {
  if (horsDepartement(libelle)) return "";
  const net = nettoyerCommune(libelle);
  const essais = [net, ...net.split(/\s+-\s+/)].map(cleCommune).filter((c) => c.length >= 2);
  const cles = communes.map((c) => ({ code: c.code, cle: cleCommune(c.nom) }));
  const anc = anciennes.map((a) => ({ code: a.chefLieu, cle: cleCommune(a.nom) }));
  const unique = (codes: string[]) => (new Set(codes).size === 1 ? codes[0] : "");
  for (const e of essais) {
    const r = unique(cles.filter((c) => c.cle === e).map((c) => c.code)) || unique(anc.filter((a) => a.cle === e).map((a) => a.code));
    if (r) return r;
  }
  for (const e of essais.filter((x) => x.length >= 6)) {
    const r = unique(cles.filter((c) => c.cle.startsWith(e)).map((c) => c.code));
    if (r) return r;
  }
  for (const e of essais.filter((x) => x.length >= 8)) {
    const r = unique([...cles, ...anc].filter((c) => presque(c.cle, e)).map((c) => c.code));
    if (r) return r;
  }
  return "";
}

/**
 * §SECTEURS-LIRE-FICHIER — Lit une feuille du fichier : collège reporté, commune, effectif de CM2.
 *
 * Lit une feuille du fichier (lignes × colonnes) : collège (reporté sur les lignes suivantes), commune, effectif CM2.
 */
export function lireFichierSecteurs(lignes: string[][]): { lignes: LigneSecteur[]; colonnes: { college: string; commune: string; effectif: string } } | null {
  for (let i = 0; i < Math.min(lignes.length, 20); i++) {
    const en = lignes[i].map((c) => normaliser(c ?? ""));
    const cCol = en.findIndex((h) => /^colleges?$/.test(h));
    const cCom = en.findIndex((h) => /^communes?\b/.test(h));
    if (cCol < 0 || cCom < 0) continue;
    const cEff = en.findIndex((h) => /\bcm2\b/.test(h));
    const r: LigneSecteur[] = [];
    let college = "";
    for (const l of lignes.slice(i + 1)) {
      const c = String(l[cCol] ?? "").replace(/\s+/g, " ").trim();
      const commune = String(l[cCom] ?? "").replace(/\s+/g, " ").trim();
      if (/total/i.test(c + commune)) continue;
      if (c) college = c;
      if (!commune || !college) continue;
      const brut = cEff >= 0 ? String(l[cEff] ?? "").trim() : "";
      const n = Number(brut.replace(",", "."));
      r.push({ college, commune, effectif: brut !== "" && Number.isFinite(n) ? n : null, origine: /hors secteur|^autres communes/i.test(commune) ? "hors-secteur" : "secteur" });
    }
    // « ARTENAY J. MOULIN (Loiret) » puis « ARTENAY J. MOULIN » : un seul collège, sous son libellé le plus complet.
    const complet = new Map<string, string>();
    for (const x of r) if ((complet.get(cleCollege(x.college)) ?? "").length < x.college.length) complet.set(cleCollege(x.college), x.college);
    for (const x of r) x.college = complet.get(cleCollege(x.college)) ?? x.college;
    return { lignes: r, colonnes: { college: lignes[i][cCol], commune: lignes[i][cCom], effectif: cEff >= 0 ? lignes[i][cEff] : "" } };
  }
  return null;
}

/** Clé d'un libellé de collège : sans casse, ponctuation ni département entre parenthèses. */
export function cleCollege(libelle: string): string {
  return normaliser(libelle.replace(/\([^)]*\)/g, ""));
}

/** Rentrée d'une feuille d'après son nom : « RS 2026 1er degré public » → « 2026 ». */
export function anneeDeFeuille(nom: string): string {
  return /\bRS\s*(20\d\d)\b/i.exec(nom)?.[1] ?? /\b(20\d\d)\b/.exec(nom)?.[1] ?? "";
}

/**
 * §SECTEURS-COLLEGES — Libellé de collège du fichier → UAI de l'annuaire, seulement s'il n'y a qu'une possibilité.
 *
 * Libellé de collège du fichier (« CHARTRES H. BOUCHER », « ANET ») → UAI de l'annuaire, si une seule possibilité.
 */
export function rapprocherCollege(libelle: string, colleges: Fiche[]): string {
  if (/\((loiret|eure|yvelines|essonne|orne|sarthe|loir|\d{2})\)/i.test(libelle)) return "";
  const mots = normaliser(libelle).split(" ");
  colleges = colleges.filter((f) => f.categorie === "college" && f.statut !== "Privé" && !/section d.enseignement|segpa/i.test(`${f.nom} ${f.nature}`));
  // La commune du collège ouvre le libellé : on prend la plus longue qui correspond.
  let meilleurs: Fiche[] = [];
  let taille = 0;
  for (const f of colleges) {
    const commune = normaliser(f.commune).split(" ");
    const libelleCommune = mots.slice(0, commune.length).join(" ").replace(/\bst\b/g, "saint");
    if (libelleCommune !== commune.join(" ")) continue;
    if (commune.length > taille) {
      meilleurs = [f];
      taille = commune.length;
    } else if (commune.length === taille) meilleurs.push(f);
  }
  if (!meilleurs.length) return "";
  // Après la commune, le nom du collège (« H. BOUCHER ») : il doit se retrouver dans celui de l'annuaire.
  const reste = mots.slice(taille).filter((m) => m.length >= 3);
  if (!reste.length) return meilleurs.length === 1 ? meilleurs[0].uai : "";
  const notes = meilleurs.map((f) => ({ f, n: reste.filter((m) => ` ${normaliser(f.nom)} `.includes(` ${m}`)).length }));
  const max = Math.max(...notes.map((x) => x.n));
  const gagnants = notes.filter((x) => x.n === max && max > 0);
  return gagnants.length === 1 ? gagnants[0].f.uai : "";
}

/** Libellé lisible d'un collège : « Collège Hélène Boucher (Chartres) », ou « Artenay J. Moulin (Loiret) » hors annuaire. */
export function joliCollege(libelle: string, colleges: Fiche[], uai: string): string {
  const f = uai ? colleges.find((c) => c.uai === uai) : undefined;
  if (f) return `${f.nom} (${f.commune})`;
  // Initiales en majuscules : « J.C. Dauphin ».
  return joliNom(libelle).replace(/(^|[\s.])(\p{Ll})(?=\.)/gu, (m) => m.toUpperCase());
}

export interface ZoneCommune {
  /** Clé de la zone (UAI ou libellé du collège, nom de circonscription…). */
  cle: string;
  libelle: string;
  /** Étiquette courte posée sur la carte. */
  court: string;
}

/**
 * §SECTEURS-ZONES — Les collèges de secteur de chaque commune, pour une rentrée.
 *
 * Collèges de secteur de chaque commune (sans les lignes « hors secteur »), pour une année.
 */
export function zonesSecteurs(secteurs: Secteur[], annee: string, colleges: Fiche[]): Map<string, ZoneCommune[]> {
  const r = new Map<string, ZoneCommune[]>();
  for (const s of secteurs) {
    if (s.annee !== annee || s.origine !== "secteur" || !s.codeCommune) continue;
    const cle = s.uai || cleCollege(s.college);
    const liste = r.get(s.codeCommune) ?? [];
    if (!liste.some((z) => z.cle === cle)) {
      const f = s.uai ? colleges.find((c) => c.uai === s.uai) : undefined;
      liste.push({ cle, libelle: joliCollege(s.college, colleges, s.uai), court: f ? f.nom.replace(/^Collège\s+/i, "") : joliCollege(s.college, [], "") });
    }
    r.set(s.codeCommune, liste);
  }
  return r;
}

/** Zone de chaque commune d'après ses établissements (circonscription des écoles publiques, bassin…). */
export function zonesDepuisAnnuaire(fiches: Fiche[], champ: "circonscription" | "bassin"): Map<string, ZoneCommune[]> {
  const comptes = new Map<string, Map<string, number>>();
  for (const f of fiches) {
    const v = champ === "circonscription" ? (f.categorie === "ecole" && f.statut !== "Privé" ? f.circonscription : "") : f.bassin;
    if (!v || !f.codeCommune) continue;
    const m = comptes.get(f.codeCommune) ?? new Map<string, number>();
    m.set(v, (m.get(v) ?? 0) + 1);
    comptes.set(f.codeCommune, m);
  }
  const r = new Map<string, ZoneCommune[]>();
  for (const [code, m] of comptes) r.set(code, [...m.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => ({ cle: v, libelle: v, court: v })));
  return r;
}

/**
 * §SECTEURS-COULEURS — Le coloriage des zones : deux zones voisines n'ont jamais la même couleur.
 *
 * Couleurs des zones : deux zones voisines (une commune de l'une touche une commune de l'autre)
 * n'ont pas la même couleur. Les zones les plus contraintes sont servies d'abord ; résultat stable.
 */
export function colorierZones(zones: Map<string, ZoneCommune[]>, voisines: Map<string, Set<string>>, nbCouleurs: number): Map<string, number> {
  const contact = new Map<string, Set<string>>();
  const ajouter = (a: string, b: string) => {
    if (a === b) return;
    contact.set(a, (contact.get(a) ?? new Set()).add(b));
    contact.set(b, (contact.get(b) ?? new Set()).add(a));
  };
  for (const [code, zs] of zones) {
    for (const z of zs) contact.set(z.cle, contact.get(z.cle) ?? new Set());
    for (const v of voisines.get(code) ?? []) for (const a of zs) for (const b of zones.get(v) ?? []) ajouter(a.cle, b.cle);
  }
  const ordre = [...contact.keys()].sort((a, b) => contact.get(b)!.size - contact.get(a)!.size || a.localeCompare(b));
  const r = new Map<string, number>();
  for (const z of ordre) {
    const prises = new Map<number, number>();
    for (const v of contact.get(z)!) if (r.has(v)) prises.set(r.get(v)!, (prises.get(r.get(v)!) ?? 0) + 1);
    let c = [...Array(nbCouleurs).keys()].find((i) => !prises.has(i));
    // Palette épuisée : la couleur la moins présente chez les voisines.
    if (c === undefined) c = [...Array(nbCouleurs).keys()].sort((a, b) => (prises.get(a) ?? 0) - (prises.get(b) ?? 0))[0];
    r.set(z, c);
  }
  return r;
}
