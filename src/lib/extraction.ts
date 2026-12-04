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

/** « 1 874 », « 1 874,5 », « -12 » → nombre ; sinon null (le texte reste du texte). */
export function nombreFrancais(s: string): number | null {
  const t = s.trim().replace(/[  ]/g, " ");
  if (!/^-?\d{1,3}(?: \d{3})*(?:,\d+)?$|^-?\d+(?:,\d+)?$/.test(t)) return null;
  return Number(t.replace(/ /g, "").replace(",", "."));
}

/** Le tableau en texte tabulé, prêt à coller dans un tableur. */
export const enTsv = (t: string[][]) => t.map((l) => l.map((c) => c.replace(/[\t\n]/g, " ")).join("\t")).join("\n");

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
      re: new RegExp(`du\\s+(?:${JOUR_RE})?(1er|\\d{1,2})(?:\\s+(${MOIS_RE}))?(?:\\s+(\\d{4}))?\\s+au\\s+(?:${JOUR_RE})?(1er|\\d{1,2})\\s+(${MOIS_RE})(?:\\s+(\\d{4}))?`, "giu"),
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
      re: new RegExp(`(?:${JOUR_RE})?(1er|\\d{1,2})\\s+(${MOIS_RE})(?:\\s+(\\d{4}))?`, "giu"),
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
