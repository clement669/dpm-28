/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-REPRISE-EXCEL — La reprise des tableaux du fichier Excel « Congés DPM » (.xlsm ou .xlsx).
 *
 * Le fichier est lu directement dans le navigateur : rien n'est envoyé nulle part. Un classeur
 * .xlsx n'est qu'une archive de fichiers XML ; on la décompresse (bibliothèque fflate) et l'on
 * déchiffre les feuilles nous-mêmes, sans bibliothèque Excel complète, trop lourde pour l'usage.
 *
 * Les conventions du fichier, qu'il a fallu reconstituer à partir de l'existant : un congé est
 * marqué par une croix (deux bordures en diagonale) sur une demi-journée ; une case grisée est un
 * week-end, un jour férié ou une indisponibilité ; chaque onglet qui comporte une ligne de jours
 * (« Lu », « Ma »…) est un tableau. Le même lecteur sert aussi, sous une forme plus brute, aux
 * imports de l'annuaire et des secteurs (§IMPORT-CLASSEUR-BRUT).
 */
import { unzipSync, strFromU8 } from "fflate";

export interface LigneExcel {
  nom: string;
  /** Demi-journées posées. */
  poses: { jour: number; moment: "Matin" | "Après-midi" }[];
  /** Toutes les cases de la ligne sont grisées. */
  indisponible: boolean;
}

export interface TableauExcel {
  feuille: string;
  titre: string;
  jours: number[];
  lignes: LigneExcel[];
  valide: boolean;
  /** « Validé par … le … » tel qu'écrit dans le fichier. */
  texteValidation: string;
}

interface Cellule {
  valeur: string | number | null;
  style: number;
}

const ABREVIATIONS = new Set(["lu", "ma", "me", "je", "ve", "sa", "di"]);
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

export function normaliser(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[-'’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function decoder(t: string): string {
  return t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

/** Attributs d'une balise ouvrante (« <c r="B2" s="3"> »). */
export function attributs(balise: string): Record<string, string> {
  const r: Record<string, string> = {};
  for (const m of balise.matchAll(/([\w:]+)="([^"]*)"/g)) r[m[1]] = decoder(m[2]);
  return r;
}

/** Éléments `<nom …>…</nom>` ou `<nom …/>` : attributs et contenu. */
export function elements(xml: string, nom: string): { attr: Record<string, string>; contenu: string }[] {
  const re = new RegExp(`<${nom}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${nom}>)`, "g");
  return [...xml.matchAll(re)].map((m) => ({ attr: attributs(m[1] ?? ""), contenu: m[2] ?? "" }));
}

export const texteDe = (xml: string) => elements(xml, "t").map((t) => decoder(t.contenu)).join("");

/** « AB12 » → [12, 28]. */
export function position(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return [0, 0];
  let col = 0;
  for (const c of m[1]) col = col * 26 + (c.charCodeAt(0) - 64);
  return [Number(m[2]), col];
}

interface Styles {
  /** Style de cellule → la case porte une croix. */
  croix: boolean[];
  /** Style de cellule → la case est grisée (remplissage plein, autre que blanc). */
  grise: boolean[];
}

export function lireStyles(xml: string): Styles {
  const bordures = elements(xml.match(/<borders[\s\S]*?<\/borders>/)?.[0] ?? "", "border").map((b) => {
    const diag = elements(b.contenu, "diagonal")[0];
    return (b.attr.diagonalUp === "1" || b.attr.diagonalDown === "1" || b.attr.diagonalUp === "true" || b.attr.diagonalDown === "true") && Boolean(diag?.attr.style);
  });
  const remplissages = elements(xml.match(/<fills[\s\S]*?<\/fills>/)?.[0] ?? "", "fill").map((f) => {
    const motif = elements(f.contenu, "patternFill")[0];
    if (!motif || motif.attr.patternType !== "solid") return false;
    const couleur = (elements(motif.contenu, "fgColor")[0]?.attr.rgb ?? "").toUpperCase();
    return !["FFFFFFFF", "00FFFFFF", "FFFFFF"].includes(couleur);
  });
  const xfs = elements(xml.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "", "xf");
  return {
    croix: xfs.map((x) => bordures[Number(x.attr.borderId ?? 0)] ?? false),
    grise: xfs.map((x) => remplissages[Number(x.attr.fillId ?? 0)] ?? false),
  };
}

export function lireFeuille(xml: string, chaines: string[]): Map<number, Map<number, Cellule>> {
  const lignes = new Map<number, Map<number, Cellule>>();
  for (const c of elements(xml, "c")) {
    const [r, col] = position(c.attr.r ?? "");
    if (!r) continue;
    const v = elements(c.contenu, "v")[0]?.contenu;
    let valeur: string | number | null = null;
    if (c.attr.t === "s" && v !== undefined) valeur = chaines[Number(v)] ?? "";
    else if (c.attr.t === "inlineStr") valeur = texteDe(c.contenu);
    else if (c.attr.t === "str" && v !== undefined) valeur = decoder(v);
    else if (v !== undefined && v !== "") valeur = Number(v);
    if (!lignes.has(r)) lignes.set(r, new Map());
    lignes.get(r)!.set(col, { valeur, style: Number(c.attr.s ?? 0) });
  }
  return lignes;
}

const texte = (c: Cellule | undefined) => (typeof c?.valeur === "string" ? c.valeur.trim() : "");
/** Date Excel (jours depuis 1900) → jour Grist. */
const depuisExcel = (n: number) => Math.round(n - 25569) * 86400;

/**
 * §CONGES-LIRE-TABLEAU — Retrouve, dans une feuille, la ligne des jours, les noms, et les croix de chaque demi-journée.
 *
 * Lit un tableau de congés dans une feuille ; null si la feuille n'en contient pas.
 */
export function lireTableau(feuille: string, cellules: Map<number, Map<number, Cellule>>, styles: Styles): TableauExcel | null {
  // 1. Ligne des jours : celle qui a le plus d'abréviations (« Lu », « Ma »…).
  let ligneJours = 0;
  let colonnes: number[] = [];
  for (const [r, cs] of cellules) {
    const cols = [...cs].filter(([, c]) => ABREVIATIONS.has(normaliser(texte(c)))).map(([col]) => col).sort((a, b) => a - b);
    if (cols.length > colonnes.length) {
      colonnes = cols;
      ligneJours = r;
    }
  }
  if (colonnes.length < 2) return null;
  const colNom = colonnes[0] - 1;

  // 2. Dates : dates Excel, ou numéros de jour à compléter avec le mois et l'année.
  const titre =
    [...cellules].filter(([r]) => r < ligneJours).flatMap(([, cs]) => [...cs.values()].map(texte)).find((t) => t && !t.toLowerCase().startsWith("mode d")) ?? feuille;
  const annee = Number((titre.match(/20\d\d/) ?? feuille.match(/20\d\d/))?.[0] ?? new Date().getFullYear());
  const proches = [1, 2, 3].map((k) => cellules.get(ligneJours + k) ?? new Map<number, Cellule>());
  let mois = -1;
  for (const cs of proches) {
    for (const [, c] of [...cs].sort((a, b) => a[0] - b[0])) {
      const t = normaliser(texte(c));
      const i = MOIS.findIndex((nom) => t.startsWith(nom));
      if (i >= 0 && mois < 0) mois = i;
    }
  }
  const jours: number[] = [];
  let a = annee;
  let mo = mois < 0 ? 0 : mois;
  let precedent = 0;
  for (const col of colonnes) {
    const valeurs = proches.map((cs) => cs.get(col)?.valeur).filter((v): v is number => typeof v === "number");
    const serie = valeurs.find((v) => v > 30000);
    if (serie !== undefined) {
      jours.push(depuisExcel(serie));
      continue;
    }
    const numero = valeurs.find((v) => v >= 1 && v <= 31);
    if (numero === undefined || mois < 0) return null;
    if (precedent && numero < precedent) {
      mo++;
      if (mo > 11) {
        mo = 0;
        a++;
      }
    }
    precedent = numero;
    jours.push(Date.UTC(a, mo, numero) / 1000);
  }

  // 3. Lignes des agents, jusqu'à « Présents » ou la mention de validation.
  const lignes: LigneExcel[] = [];
  let valide = false;
  let texteValidation = "";
  const numeros = [...cellules.keys()].filter((r) => r > ligneJours).sort((x, y) => x - y);
  let fini = false;
  for (const r of numeros) {
    const nom = texte(cellules.get(r)?.get(colNom));
    const n = normaliser(nom);
    if (n.startsWith("valide")) {
      valide = true;
      texteValidation = nom;
    }
    if (fini || !nom) continue;
    if (n.startsWith("presents") || n.startsWith("pour validation") || n.startsWith("valide")) {
      fini = true;
      continue;
    }
    const cs = cellules.get(r)!;
    const poses: LigneExcel["poses"] = [];
    let grises = 0;
    colonnes.forEach((col, i) => {
      (["Matin", "Après-midi"] as const).forEach((moment, k) => {
        const s = cs.get(col + k)?.style ?? 0;
        if (styles.grise[s]) grises++;
        else if (styles.croix[s]) poses.push({ jour: jours[i], moment });
      });
    });
    // Toutes les cases grisées : indisponibilité longue.
    lignes.push({ nom, poses, indisponible: grises === colonnes.length * 2 });
  }
  if (!lignes.length) return null;
  return { feuille, titre, jours, lignes, valide, texteValidation };
}

/** Tous les tableaux de congés d'un classeur. */
export function lireClasseurConges(octets: Uint8Array): TableauExcel[] {
  const fichiers = unzipSync(octets, { filter: (f) => f.name.startsWith("xl/") && !f.name.includes("vbaProject") && !f.name.includes("media/") });
  const lire = (nom: string) => (fichiers[nom] ? strFromU8(fichiers[nom]) : "");
  const chaines = elements(lire("xl/sharedStrings.xml"), "si").map((si) => texteDe(si.contenu));
  const styles = lireStyles(lire("xl/styles.xml"));
  const liens = new Map(elements(lire("xl/_rels/workbook.xml.rels"), "Relationship").map((r) => [r.attr.Id, r.attr.Target]));
  const tableaux: TableauExcel[] = [];
  for (const f of elements(lire("xl/workbook.xml"), "sheet")) {
    const cible = liens.get(f.attr["r:id"]);
    if (!cible) continue;
    const chemin = cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`;
    const t = lireTableau(f.attr.name ?? "", lireFeuille(lire(chemin), chaines), styles);
    if (t) tableaux.push(t);
  }
  return tableaux;
}

/** « Validé par Marc Durand le 15/12/2026 à 10:00 » → « Marc Durand ». */
export function valideurDe(texteValidation: string): string {
  return /valid[ée]+ par (.+?)(?: le \d|$)/i.exec(texteValidation)?.[1]?.trim() ?? "";
}

/**
 * §CONGES-RAPPROCHER-NOMS — Rapproche un nom écrit dans Excel d'une fiche agent, sans souci des accents ni de l'ordre.
 *
 * Rapproche un nom écrit dans Excel (« MORIN Hélène ») d'une fiche agent.
 */
export function rapprocher<T extends { prenom: string; nom: string }>(nomExcel: string, agents: T[]): T | undefined {
  const n = normaliser(nomExcel);
  return agents.find((a) => [`${a.nom} ${a.prenom}`, `${a.prenom} ${a.nom}`].map(normaliser).includes(n));
}

/**
 * §IMPORT-CLASSEUR-BRUT — Toutes les feuilles d'un classeur, en simples tableaux de textes (imports de l'annuaire et des secteurs).
 *
 * Lot 14 : toutes les feuilles d'un classeur, en tableaux de textes (lignes × colonnes), pour les
 * imports simples (civilités de l'annuaire). Les nombres sont rendus sans décimales inutiles.
 */
export function lireClasseurBrut(octets: Uint8Array): { nom: string; lignes: string[][] }[] {
  const fichiers = unzipSync(octets, { filter: (f) => f.name.startsWith("xl/") && !f.name.includes("vbaProject") && !f.name.includes("media/") });
  const lire = (nom: string) => (fichiers[nom] ? strFromU8(fichiers[nom]) : "");
  const chaines = elements(lire("xl/sharedStrings.xml"), "si").map((si) => texteDe(si.contenu));
  const liens = new Map(elements(lire("xl/_rels/workbook.xml.rels"), "Relationship").map((r) => [r.attr.Id, r.attr.Target]));
  const feuilles: { nom: string; lignes: string[][] }[] = [];
  for (const f of elements(lire("xl/workbook.xml"), "sheet")) {
    const cible = liens.get(f.attr["r:id"]);
    if (!cible) continue;
    const chemin = cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`;
    const cellules = lireFeuille(lire(chemin), chaines);
    const numeros = [...cellules.keys()].sort((a, b) => a - b);
    const lignes = numeros.map((r) => {
      const cs = cellules.get(r)!;
      const max = Math.max(0, ...cs.keys());
      return Array.from({ length: max + 1 }, (_, c) => {
        const v = cs.get(c)?.valeur;
        return v === null || v === undefined ? "" : typeof v === "number" ? String(Number.isInteger(v) ? v : v) : v;
      });
    });
    feuilles.push({ nom: decoder(f.attr.name ?? ""), lignes });
  }
  return feuilles;
}
