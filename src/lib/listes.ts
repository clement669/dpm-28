/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-LISTES — Version 0.24.0 : la logique de la famille « Listes et fichiers » de la boîte à
 * outils (lire et écrire un CSV, comparer deux listes, retirer les doublons d'un tableau, fusionner
 * plusieurs tableaux). Rien ici ne touche à la page : tout se teste à part (lot024.test.ts).
 *
 * Deux valeurs sont « les mêmes » quand elles ne diffèrent que par les accents, les majuscules, la
 * ponctuation ou des espaces en trop : « Saint-Prest » et « ST PREST » ne le sont pas (abréviation),
 * « Saint-Prest » et « saint prest » le sont. C'est volontairement prudent : mieux vaut un doublon
 * laissé qu'une ligne retirée à tort.
 */

/** §BOITE-LISTES-CLE — La forme de comparaison d'une valeur. */
export function cleListe(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’'`´\-_.,;:!?()[\]{}"«»/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * §BOITE-CSV-DECODER — Les octets d'un fichier texte, en texte : UTF-8 s'il en est (avec ou sans
 * marque d'ordre), sinon Windows-1252 (« ANSI »), l'encodage des CSV enregistrés par Excel en France.
 */
export function decoderTexte(octets: Uint8Array): { texte: string; encodage: "UTF-8" | "ANSI" } {
  try {
    const texte = new TextDecoder("utf-8", { fatal: true }).decode(octets);
    return { texte: texte.replace(/^﻿/, ""), encodage: "UTF-8" };
  } catch {
    return { texte: new TextDecoder("windows-1252").decode(octets), encodage: "ANSI" };
  }
}

/** Le séparateur le plus probable : celui qui revient le même nombre de fois sur les premières lignes. */
export function separateurProbable(texte: string): string {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  let meilleur = ";";
  let score = -1;
  for (const s of [";", "\t", ",", "|"]) {
    const comptes = lignes.map((l) => l.split(s).length - 1);
    if (!comptes.length || !comptes[0]) continue;
    const reguliers = comptes.filter((c) => c === comptes[0]).length;
    const sc = reguliers * 100 + comptes[0];
    if (sc > score) {
      score = sc;
      meilleur = s;
    }
  }
  return meilleur;
}

/** §BOITE-CSV-LIRE — Un CSV en lignes de cellules (guillemets doublés, retours à la ligne entre guillemets). */
export function lireCsv(texte: string, separateur = separateurProbable(texte)): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = "";
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cellule += '"';
        i++;
      } else if (c === '"') guillemets = false;
      else cellule += c;
    } else if (c === '"' && cellule === "") guillemets = true;
    else if (c === separateur) {
      ligne.push(cellule);
      cellule = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(cellule);
      lignes.push(ligne);
      ligne = [];
      cellule = "";
    } else cellule += c;
  }
  if (cellule !== "" || ligne.length) {
    ligne.push(cellule);
    lignes.push(ligne);
  }
  return lignes.filter((l) => l.some((c) => c.trim() !== ""));
}

/** §BOITE-CSV-ECRIRE — Des lignes en CSV, au séparateur voulu (point-virgule par défaut, comme Excel en France). */
export function enCsv(lignes: string[][], separateur = ";"): string {
  const proteger = (c: string) => (/[";\r\n]/.test(c) || c.includes(separateur) || /^\s|\s$/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return lignes.map((l) => l.map((c) => proteger(c ?? "")).join(separateur)).join("\r\n") + "\r\n";
}

/**
 * Le texte en Windows-1252, pour un CSV « ANSI » (ouvert sans surprise par les anciens Excel). Un
 * caractère hors de cette table devient « ? » ; on le compte pour le dire.
 */
export function encoderAnsi(texte: string): { octets: Uint8Array; perdus: number } {
  const SPECIAUX: Record<number, number> = {
    0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e,
    0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
  };
  const octets = new Uint8Array(texte.length);
  let perdus = 0;
  let n = 0;
  for (const car of texte) {
    const c = car.codePointAt(0)!;
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) octets[n++] = c;
    else if (SPECIAUX[c] !== undefined) octets[n++] = SPECIAUX[c];
    else if (c === 0x202f || c === 0x2007) octets[n++] = 0xa0; // espaces fines insécables → insécable
    else {
      octets[n++] = 0x3f;
      perdus++;
    }
  }
  return { octets: octets.slice(0, n), perdus };
}

/** Les éléments d'une liste collée : une ligne par élément, lignes vides ignorées. */
export const elementsDe = (texte: string) =>
  texte
    .split(/\r?\n/)
    .map((x) => x.replace(/\t/g, " ").trim())
    .filter(Boolean);

export interface Comparaison {
  seulementA: string[];
  seulementB: string[];
  communs: string[];
  /** Éléments répétés dans une même liste (comptés une fois). */
  repetesA: number;
  repetesB: number;
}

/** §BOITE-COMPARER — Ce qui n'est que dans la première liste, que dans la seconde, dans les deux. */
export function comparerListes(a: string[], b: string[]): Comparaison {
  const index = (l: string[]) => {
    const m = new Map<string, string>();
    for (const x of l) {
      const k = cleListe(x);
      if (k && !m.has(k)) m.set(k, x);
    }
    return m;
  };
  const ia = index(a);
  const ib = index(b);
  return {
    seulementA: [...ia].filter(([k]) => !ib.has(k)).map(([, v]) => v),
    seulementB: [...ib].filter(([k]) => !ia.has(k)).map(([, v]) => v),
    communs: [...ia].filter(([k]) => ib.has(k)).map(([, v]) => v),
    repetesA: a.filter((x) => cleListe(x)).length - ia.size,
    repetesB: b.filter((x) => cleListe(x)).length - ib.size,
  };
}

export interface Dedoublonnage {
  gardees: string[][];
  /** Les lignes retirées, avec le numéro (dans le fichier, en-tête compris) de la ligne gardée. */
  retirees: { ligne: string[]; numero: number; gardee: number }[];
}

/**
 * §BOITE-DEDOUBLONNER — Les lignes d'un tableau, sans les doublons sur les colonnes choisies
 * (toutes si aucune). La première occurrence est gardée, dans l'ordre d'origine. Une ligne dont les
 * colonnes choisies sont toutes vides n'est jamais prise pour un doublon.
 */
export function dedoublonner(lignes: string[][], colonnes: number[], entete: boolean): Dedoublonnage {
  const debut = entete ? 1 : 0;
  const largeur = Math.max(0, ...lignes.map((l) => l.length));
  const cols = colonnes.length ? colonnes : Array.from({ length: largeur }, (_, i) => i);
  const vus = new Map<string, number>();
  const gardees = lignes.slice(0, debut);
  const retirees: Dedoublonnage["retirees"] = [];
  lignes.slice(debut).forEach((l, i) => {
    const numero = i + debut + 1;
    const parts = cols.map((c) => cleListe(l[c] ?? ""));
    if (parts.every((p) => !p)) {
      gardees.push(l);
      return;
    }
    const cle = parts.join("\u0001");
    const deja = vus.get(cle);
    if (deja !== undefined) retirees.push({ ligne: l, numero, gardee: deja });
    else {
      vus.set(cle, numero);
      gardees.push(l);
    }
  });
  return { gardees, retirees };
}

export interface Fusion {
  colonnes: string[];
  lignes: string[][];
  /** Pour chaque tableau, les colonnes qui n'existaient que chez lui. */
  propres: { nom: string; colonnes: string[] }[];
}

/**
 * §BOITE-FUSIONNER — Plusieurs tableaux (première ligne = en-têtes) mis bout à bout : les colonnes
 * de même nom (aux accents et majuscules près) sont alignées, les autres ajoutées à droite. Une
 * colonne « Fichier d'origine » peut dire d'où vient chaque ligne.
 */
export function fusionnerTableaux(tableaux: { nom: string; lignes: string[][] }[], origine: boolean): Fusion {
  const colonnes: string[] = [];
  const cles: string[] = [];
  const parTableau = tableaux.map((t) => {
    const entetes = (t.lignes[0] ?? []).map((e, i) => e.trim() || `Colonne ${i + 1}`);
    return entetes.map((e) => {
      const k = cleListe(e);
      let i = cles.indexOf(k);
      if (i < 0) {
        i = cles.length;
        cles.push(k);
        colonnes.push(e);
      }
      return i;
    });
  });
  const lignes: string[][] = [];
  tableaux.forEach((t, n) => {
    for (const l of t.lignes.slice(1)) {
      const sortie = Array<string>(colonnes.length).fill("");
      parTableau[n].forEach((pos, i) => (sortie[pos] = l[i] ?? ""));
      lignes.push(origine ? [t.nom, ...sortie] : sortie);
    }
  });
  const propres = tableaux.map((t, n) => ({
    nom: t.nom,
    colonnes: parTableau[n].filter((pos) => parTableau.filter((p) => p.includes(pos)).length === 1 && tableaux.length > 1).map((pos) => colonnes[pos]),
  }));
  return { colonnes: origine ? ["Fichier d'origine", ...colonnes] : colonnes, lignes, propres };
}

/** Une ligne d'en-têtes plausible : que du texte court, pas de nombre seul, pas de cellule vide au début. */
export function ressembleAEntete(l: string[] | undefined): boolean {
  if (!l || !l.length) return false;
  const pleines = l.filter((c) => c.trim());
  return pleines.length >= Math.ceil(l.length / 2) && pleines.every((c) => c.length <= 60 && !/^[\d\s.,/-]+$/.test(c.trim()));
}

/** Des noms de fichiers uniques dans une archive (« photo.jpg », « photo (2).jpg »). */
export function nomsUniques(noms: string[]): string[] {
  const vus = new Set<string>();
  return noms.map((nom) => {
    let n = nom;
    let i = 2;
    const point = nom.lastIndexOf(".");
    const base = point > 0 ? nom.slice(0, point) : nom;
    const ext = point > 0 ? nom.slice(point) : "";
    while (vus.has(n.toLowerCase())) n = `${base} (${i++})${ext}`;
    vus.add(n.toLowerCase());
    return n;
  });
}

/** Les formats déjà compressés : inutile (et lent) de les recompresser dans une archive. */
export const dejaCompresse = (nom: string) => /\.(jpe?g|png|gif|webp|pdf|zip|docx|xlsx|xlsm|pptx|odt|ods|mp4|mp3|heic)$/i.test(nom);
