/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXTRACTION — Ce que l'on tire d'un document : un tableau, des dates.
 *
 * Ces fonctions ne lisent ni image ni PDF : elles reçoivent des mots avec leur position (venus de
 * la reconnaissance de texte, ou d'un PDF « numérique ») ou un texte brut, et en font un tableau
 * ou une liste d'échéances. Elles se testent donc sans navigateur, et servent aux deux sources.
 */

/** Un mot et sa boîte, en pixels, origine en haut à gauche. */
export interface Mot {
  texte: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** La ligne du mot (reconnaissance de texte) : son haut et son bas, communs à tous ses mots. */
  ligneY0?: number;
  ligneY1?: number;
}

const mediane = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

interface Cellule {
  texte: string;
  x0: number;
  x1: number;
}

/** Les lignes du document, et dans chacune les cellules (mots rapprochés). */
export function lignesEtCellules(mots: Mot[]): Cellule[][] {
  const propres = mots.filter((m) => m.texte.trim() && m.x1 > m.x0 && m.y1 > m.y0);
  if (!propres.length) return [];
  const h = mediane(propres.map((m) => m.y1 - m.y0)) || 1;
  const tries = [...propres].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const lignes: { yc: number; mots: Mot[] }[] = [];
  for (const m of tries) {
    const yc = (m.y0 + m.y1) / 2;
    const l = lignes[lignes.length - 1];
    if (l && Math.abs(yc - l.yc) <= 0.6 * h) {
      l.mots.push(m);
      l.yc = (l.yc * (l.mots.length - 1) + yc) / l.mots.length;
    } else lignes.push({ yc, mots: [m] });
  }
  return lignes.map((l) => {
    const ms = l.mots.sort((a, b) => a.x0 - b.x0);
    const cellules: Cellule[] = [];
    for (const m of ms) {
      const c = cellules[cellules.length - 1];
      // Un écart de plus d'une hauteur de ligne sépare deux colonnes ; en deçà, deux mots d'une même cellule.
      if (c && m.x0 - c.x1 < 1.1 * h) {
        c.texte += ` ${m.texte}`;
        c.x1 = m.x1;
      } else cellules.push({ texte: m.texte, x0: m.x0, x1: m.x1 });
    }
    return cellules;
  });
}

/**
 * §EXTRACTION-TABLEAU — Le plus grand tableau de la page : la plus longue suite de lignes à
 * plusieurs cellules, rangées dans des colonnes alignées sur le début des cellules.
 */
export function tableauDepuisMots(mots: Mot[]): string[][] {
  const lignes = lignesEtCellules(mots);
  // La plus longue suite de lignes d'au moins deux cellules.
  let meilleur: [number, number] = [0, -1];
  let debut = -1;
  lignes.forEach((l, i) => {
    if (l.length >= 2) {
      if (debut < 0) debut = i;
      if (i - debut > meilleur[1] - meilleur[0]) meilleur = [debut, i];
    } else debut = -1;
  });
  if (meilleur[1] < meilleur[0]) return [];
  const bloc = lignes.slice(meilleur[0], meilleur[1] + 1);
  const h = mediane(mots.map((m) => m.y1 - m.y0)) || 1;
  // Les colonnes : les débuts de cellule, regroupés quand ils sont proches.
  const debuts = bloc.flat().map((c) => c.x0).sort((a, b) => a - b);
  const colonnes: number[][] = [];
  for (const x of debuts) {
    const c = colonnes[colonnes.length - 1];
    if (c && x - c[c.length - 1] < 1.5 * h) c.push(x);
    else colonnes.push([x]);
  }
  const ancres = colonnes.filter((c) => c.length >= Math.max(2, bloc.length * 0.3)).map((c) => c.reduce((s, x) => s + x, 0) / c.length);
  const axes = ancres.length >= 2 ? ancres : colonnes.map((c) => c[0]);
  return bloc.map((l) => {
    const rang = axes.map(() => "");
    for (const c of l) {
      let i = 0;
      // La colonne dont l'ancre est la plus proche, sans dépasser la fin de la cellule.
      axes.forEach((a, k) => {
        if (Math.abs(a - c.x0) < Math.abs(axes[i] - c.x0)) i = k;
      });
      rang[i] = rang[i] ? `${rang[i]} ${c.texte}` : c.texte;
    }
    return rang;
  });
}

/**
 * §EXTRACTION-GRILLE — Version 0.21.8 : un tableau à filets (traits de la grille repérés sur
 * l'image, §NUMERISATION-GRILLE). Les traits donnent les rangées et les colonnes ; un trait absent
 * entre deux cases les fusionne (titres sur plusieurs colonnes ou plusieurs rangées). Chaque mot va
 * dans la case qui contient son centre ; le texte d'une case garde ses retours à la ligne. C'est
 * bien plus sûr que de deviner les colonnes à l'alignement des mots, dès que des cellules
 * tiennent sur plusieurs lignes (une école, son adresse et son téléphone, par exemple).
 */
export interface Grille {
  /** Les traits horizontaux (y), du haut vers le bas, bords compris. */
  h: number[];
  /** Les traits verticaux (x), de gauche à droite, bords compris. */
  v: number[];
  /** murV[i][j] : le trait vertical v[j] est-il tracé dans la rangée i (entre h[i] et h[i+1]) ? */
  murV: boolean[][];
  /** murH[i][j] : le trait horizontal h[i] est-il tracé dans la colonne j (entre v[j] et v[j+1]) ? */
  murH: boolean[][];
}

/** Une case du tableau, éventuellement fusionnée : de la rangée i à i2, de la colonne j à j2 (incluses). */
export interface Zone {
  i: number;
  j: number;
  i2: number;
  j2: number;
}

/** Les cases du tableau, cases fusionnées regroupées, de haut en bas puis de gauche à droite. */
export function zonesDeGrille(g: Grille): Zone[] {
  const R = g.h.length - 1;
  const C = g.v.length - 1;
  if (R < 1 || C < 1) return [];
  const parent = Array.from({ length: R * C }, (_, k) => k);
  const racine = (k: number): number => (parent[k] === k ? k : (parent[k] = racine(parent[k])));
  const unir = (a: number, b: number) => {
    const ra = racine(a);
    const rb = racine(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      if (j < C - 1 && !g.murV[i]?.[j + 1]) unir(i * C + j, i * C + j + 1);
      if (i < R - 1 && !g.murH[i + 1]?.[j]) unir(i * C + j, (i + 1) * C + j);
    }
  const zones = new Map<number, Zone>();
  for (let k = 0; k < R * C; k++) {
    const r = racine(k);
    const i = Math.floor(k / C);
    const j = k % C;
    const z = zones.get(r);
    if (!z) zones.set(r, { i, j, i2: i, j2: j });
    else {
      z.i = Math.min(z.i, i);
      z.j = Math.min(z.j, j);
      z.i2 = Math.max(z.i2, i);
      z.j2 = Math.max(z.j2, j);
    }
  }
  return [...zones.values()].sort((a, b) => a.i - b.i || a.j - b.j);
}

/**
 * Le tableau final : le texte de chaque case dans sa première case (en haut à gauche), comme
 * Excel le fait d'une cellule fusionnée ; rangées et colonnes entièrement vides retirées.
 */
export function tableauDeZones(g: Grille, zones: Zone[], texte: (z: Zone, k: number) => string): string[][] {
  const R = g.h.length - 1;
  const C = g.v.length - 1;
  const sortie = Array.from({ length: R }, () => Array.from({ length: C }, () => ""));
  zones.forEach((z, k) => (sortie[z.i][z.j] = texte(z, k).trim()));
  // Un cadre accolé au tableau (coordonnées de l'agent, titre) forme une rangée d'une ou deux
  // grandes cases : en haut ou en bas d'un tableau d'au moins quatre colonnes, il est écarté.
  const casesParRangee = Array.from({ length: R }, (_, i) => zones.filter((z) => z.i <= i && z.i2 >= i).length);
  let debut = 0;
  let fin = R - 1;
  if (C >= 4) {
    while (debut < fin && casesParRangee[debut] <= 2) debut++;
    while (fin > debut && casesParRangee[fin] <= 2) fin--;
  }
  const lignes = sortie.slice(debut, fin + 1).filter((l) => l.some((c) => c));
  const garder = Array.from({ length: C }, (_, j) => lignes.some((l) => l[j]));
  return lignes.map((l) => l.filter((_, j) => garder[j]));
}

/** Pour un PDF « numérique » : chaque mot va dans la case qui contient son centre. */
export function tableauDepuisGrille(mots: Mot[], g: Grille): string[][] {
  const zones = zonesDeGrille(g);
  const dans = (axes: number[], x: number, a: number, b: number) => x >= axes[a] && x < axes[b + 1];
  return tableauDeZones(g, zones, (z) =>
    lignesEtCellules(mots.filter((m) => m.texte.trim() && dans(g.h, (m.y0 + m.y1) / 2, z.i, z.i2) && dans(g.v, (m.x0 + m.x1) / 2, z.j, z.j2)))
      .map((l) => l.map((c) => c.texte).join(" "))
      .join("\n"),
  );
}

/** « 1 874 », « 1 874,5 », « -12 » → nombre ; sinon null (le texte reste du texte). */
export function nombreFrancais(s: string): number | null {
  const t = s.trim().replace(/[  ]/g, " ");
  if (!/^-?\d{1,3}(?: \d{3})*(?:,\d+)?$|^-?\d+(?:,\d+)?$/.test(t)) return null;
  return Number(t.replace(/ /g, "").replace(",", "."));
}

/** Le tableau en texte tabulé, prêt à coller dans un tableur. */
/** Pour coller dans Excel : une case sur plusieurs lignes est mise entre guillemets, comme Excel le fait. */
export const enTsv = (t: string[][]) =>
  t.map((l) => l.map((c) => (c.includes("\n") ? `"${c.replace(/\t/g, " ").replace(/"/g, '""')}"` : c.replace(/\t/g, " "))).join("\t")).join("\n");

// ————————————————————————————————————————————————————————————— Les dates d'un texte

const MOIS: Record<string, number> = {
  janvier: 1, janv: 1, fevrier: 2, fevr: 2, fev: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6, juillet: 7, juil: 7,
  aout: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11, decembre: 12, dec: 12,
};
const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const MOIS_RE = "janvier|janv\\.?|f[ée]vrier|f[ée]vr?\\.?|mars|avril|avr\\.?|mai|juin|juillet|juil\\.?|ao[ûu]t|septembre|sept\\.?|octobre|oct\\.?|novembre|nov\\.?|d[ée]cembre|d[ée]c\\.?";
const JOUR_RE = "(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+";
const mois = (s: string) => MOIS[sansAccents(s).replace(".", "")] ?? 0;

export interface Echeance {
  /** AAAA-MM-JJ */
  date: string;
  /** Fin d'une période (« du 8 au 19 mars »), sinon vide. */
  fin: string;
  titre: string;
  /** « échéance » (avant le, jusqu'au), « début » (à partir du), « période », ou « date ». */
  nature: "date" | "échéance" | "début" | "période";
  /** La ligne d'où vient la date, telle quelle. */
  ligne: string;
}

const iso = (a: number, m: number, j: number) => `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
function valide(a: number, m: number, j: number) {
  const d = new Date(a, m - 1, j);
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j;
}

/** L'année d'une date donnée sans année : celle qui la place au plus près de la référence (de deux mois avant à quatorze mois après). */
function anneePour(m: number, j: number, ref: Date): number {
  const a = ref.getFullYear();
  const d = new Date(a, m - 1, j);
  return d.getTime() < ref.getTime() - 61 * 86400000 ? a + 1 : a;
}

/**
 * §EXTRACTION-CALENDRIER — Les dates d'un texte (une note, un calendrier de campagne), chacune
 * avec un titre tiré de sa ligne : « lundi 11 janvier 2027 : ouverture de la saisie » donne le
 * 11 janvier 2027, « Ouverture de la saisie ». Les périodes (« du 8 au 19 mars ») donnent leur
 * premier jour, avec la fin en note ; « avant le », « jusqu'au » font une échéance.
 */
export function echeancesDuTexte(texte: string, reference = new Date()): Echeance[] {
  const res: Echeance[] = [];
  const vu = new Set<string>();
  const ajouter = (e: Echeance) => {
    const cle = `${e.date}|${sansAccents(e.titre)}`;
    if (!vu.has(cle)) {
      vu.add(cle);
      res.push(e);
    }
  };
  const motifs: { re: RegExp; lire: (m: RegExpExecArray) => { debut: [number, number, number]; fin?: [number, number, number] } | null }[] = [
    {
      // du 8 au 19 mars 2027 ; du 28 février au 3 mars 2027
      re: new RegExp(`du\\s+(?:${JOUR_RE})?(1er|\\d{1,2})(?:\\s+(${MOIS_RE}))?(?:\\s+(\\d{4}))?\\s+au\\s+(?:${JOUR_RE})?(1er|\\d{1,2})\\s+(${MOIS_RE})(?!\\p{L})(?:\\s+(\\d{4}))?`, "giu"),
      lire: (m) => {
        const j1 = m[1] === "1er" ? 1 : Number(m[1]);
        const j2 = m[4] === "1er" ? 1 : Number(m[4]);
        const m2 = mois(m[5]);
        const m1 = m[2] ? mois(m[2]) : m2;
        const a2 = m[6] ? Number(m[6]) : anneePour(m2, j2, reference);
        const a1 = m[3] ? Number(m[3]) : m1 > m2 ? a2 - 1 : a2;
        return { debut: [a1, m1, j1], fin: [a2, m2, j2] };
      },
    },
    {
      // (lundi) 11 janvier (2027) ; 1er mars
      re: new RegExp(`(?:${JOUR_RE})?(?<!\\d)(1er|\\d{1,2})\\s+(${MOIS_RE})(?!\\p{L})(?:\\s+(\\d{4}))?`, "giu"),
      lire: (m) => {
        const j = m[1] === "1er" ? 1 : Number(m[1]);
        const mo = mois(m[2]);
        return { debut: [m[3] ? Number(m[3]) : anneePour(mo, j, reference), mo, j] };
      },
    },
    {
      // 11/01/2027
      re: /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/gu,
      lire: (m) => {
        const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        return { debut: [a, Number(m[2]), Number(m[1])] };
      },
    },
    {
      // 0.54.0 (§COURRIEL-LU) : « vendredi 27/11 », sans année, comme on l'écrit dans un courriel.
      re: /(?<![\d/°.,])(?<!n[°o]\s*)(\d{1,2})\/(\d{1,2})(?![\d/.,]\d|\d|\/)/gu,
      lire: (m) => {
        const j = Number(m[1]);
        const mo = Number(m[2]);
        return mo >= 1 && mo <= 12 ? { debut: [anneePour(mo, j, reference), mo, j] } : null;
      },
    },
  ];
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (!ligne) continue;
    const prises: [number, number][] = [];
    for (const { re, lire } of motifs) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(ligne)) !== null) {
        const [d, f] = [m.index, m.index + m[0].length];
        if (prises.some(([a, b]) => d < b && a < f)) continue;
        const lu = lire(m);
        if (!lu || !valide(...lu.debut) || (lu.fin && !valide(...lu.fin))) continue;
        prises.push([d, f]);
        const avant = ligne.slice(Math.max(0, d - 22), d).toLowerCase();
        const nature: Echeance["nature"] = lu.fin ? "période" : /(avant le|jusqu['’]au|au plus tard le|d['’]ici le|date limite)\s*$/u.test(avant) ? "échéance" : /(à partir du|à compter du|dès le)\s*$/u.test(avant) ? "début" : "date";
        // Le titre : la ligne sans la date ni ce qui l'annonce, ni la ponctuation qui l'entoure.
        let titre = (ligne.slice(0, d).replace(/(avant le|jusqu['’]au|au plus tard le|d['’]ici le|à partir du|à compter du|dès le|le|au|du)\s*$/iu, "") + " " + ligne.slice(f))
          .replace(/^[\s\-–•*·]+/u, "")
          .replace(/^[\s:;,.–-]+|[\s:;,.–-]+$/gu, "")
          .replace(/\s{2,}/g, " ")
          .trim();
        if (!titre) titre = ligne;
        if (titre.length > 90) titre = `${titre.slice(0, 88).replace(/\s+\S*$/, "")}…`;
        ajouter({ date: iso(...lu.debut), fin: lu.fin ? iso(...lu.fin) : "", titre: titre.charAt(0).toUpperCase() + titre.slice(1), nature, ligne });
      }
    }
  }
  return res.sort((a, b) => a.date.localeCompare(b.date));
}
