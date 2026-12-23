/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-FORMATS — Version 0.110.0 : ce qu'une cellule montre, d'après son format d'affichage (« #,##0.00 € »,
 * « dd/mm/yyyy », « 0#" "##" "##" "##" "## »), à la française : virgule décimale, espace fine des milliers,
 * mois et jours en toutes lettres.
 *
 * Un format a jusqu'à quatre parties séparées par des points-virgules : nombres positifs, négatifs, zéro, textes.
 */
import { erreurFr } from "./jetons";
import { estErreur, Valeur } from "./modele";

export type Morceau =
  | { k: "lit"; t: string }
  | { k: "chiffre"; t: "0" | "#" | "?" }
  | { k: "point" }
  | { k: "virgule" }
  | { k: "pour" }
  | { k: "exp"; signe: boolean; n: number }
  | { k: "date"; t: string }
  | { k: "ecoule"; t: string }
  | { k: "ampm" }
  | { k: "texte" }
  | { k: "general" }
  | { k: "fraction" }
  | { k: "etoile"; t: string };

export interface Section {
  couleur?: string;
  condition?: { op: string; n: number };
  m: Morceau[];
  date: boolean;
}

const COULEURS: Record<string, string> = { black: "000000", noir: "000000", red: "CE0500", rouge: "CE0500", blue: "0000FF", bleu: "0000FF", green: "18753C", vert: "18753C", white: "FFFFFF", blanc: "FFFFFF", cyan: "00FFFF", yellow: "FFFF00", jaune: "FFFF00", magenta: "FF00FF" };

function lireSection(t: string): Section {
  const s: Section = { m: [], date: false };
  let i = 0;
  const lit = (x: string) => {
    const d = s.m[s.m.length - 1];
    if (d?.k === "lit") d.t += x;
    else s.m.push({ k: "lit", t: x });
  };
  while (i < t.length) {
    const r = t.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^"([^"]*)"?/.exec(r))) lit(m[1]);
    else if ((m = /^\\([\s\S])/.exec(r))) lit(m[1]);
    else if ((m = /^_[\s\S]/.exec(r))) lit("\u00a0");
    else if ((m = /^\*([\s\S])/.exec(r))) s.m.push({ k: "etoile", t: m[1] });
    else if ((m = /^\[([hms]+)\]/i.exec(r))) {
      s.m.push({ k: "ecoule", t: m[1].toLowerCase() });
      s.date = true;
    } else if ((m = /^\[(<=|>=|<>|<|>|=)(-?[\d.]+)\]/.exec(r))) s.condition = { op: m[1], n: Number(m[2]) };
    else if ((m = /^\[\$([^\]-]*)(?:-[^\]]*)?\]/.exec(r))) {
      if (m[1]) lit(m[1]);
    } else if ((m = /^\[([^\]]*)\]/.exec(r))) {
      const c = COULEURS[m[1].toLowerCase()];
      if (c) s.couleur = c;
    } else if ((m = /^(general|standard)/i.exec(r))) s.m.push({ k: "general" });
    else if ((m = /^(AM\/PM|A\/P)/i.exec(r))) s.m.push({ k: "ampm" });
    else if ((m = /^E([+-])(0+)/i.exec(r))) s.m.push({ k: "exp", signe: m[1] === "+", n: m[2].length });
    // Un format français (« jj/mm/aaaa ») se lit aussi.
    else if ((m = /^(y+|a{2,}|m+|d+|j+|h+|s+(?:\.0+)?)/i.exec(r))) {
      s.m.push({ k: "date", t: m[1].toLowerCase().replace(/a/g, "y").replace(/j/g, "d") });
      s.date = true;
    } else if ((m = /^[0#?]/.exec(r))) s.m.push({ k: "chiffre", t: m[0] as "0" });
    else if ((m = /^\./.exec(r))) s.m.push({ k: "point" });
    else if ((m = /^,/.exec(r))) s.m.push({ k: "virgule" });
    else if ((m = /^%/.exec(r))) s.m.push({ k: "pour" });
    else if ((m = /^@/.exec(r))) s.m.push({ k: "texte" });
    else if ((m = /^\/(?=[?#\d])/.exec(r)) && s.m.some((x) => x.k === "chiffre")) s.m.push({ k: "fraction" });
    else {
      m = /^[\s\S]/.exec(r)!;
      lit(m[0]);
    }
    i += m[0].length;
  }
  // « mm » après des heures ou avant des secondes : des minutes.
  s.m.forEach((x, k) => {
    if (x.k !== "date" || !/^m{1,2}$/.test(x.t)) return;
    const voisin = (pas: number) => {
      for (let j = k + pas; s.m[j]; j += pas) if (s.m[j].k === "date" || s.m[j].k === "ecoule") return (s.m[j] as { t: string }).t[0];
      return "";
    };
    if (voisin(-1) === "h" || voisin(1) === "s") x.t = x.t.replace(/m/g, "n");
  });
  return s;
}

const lus = new Map<string, Section[]>();
export function lireFormat(f: string): Section[] {
  let r = lus.get(f);
  if (!r) {
    const parties = f.match(/(?:"[^"]*"?|\\[\s\S]|\[[^\]]*\]|[^;])+|;/g) ?? [];
    const textes: string[] = [""];
    for (const p of parties) {
      if (p === ";") textes.push("");
      else textes[textes.length - 1] += p;
    }
    lus.set(f, (r = textes.slice(0, 4).map(lireSection)));
  }
  return r;
}

/** Ce format montre-t-il une date ou une heure ? */
export const estDate = (f: string | undefined) => Boolean(f) && lireFormat(f!)[0].date;

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** Le numéro de jour d'Excel → année, mois (1 à 12), jour, jour de semaine, heures, minutes, secondes. */
export function dateDe(n: number) {
  let jour = Math.floor(n);
  let s = Math.round((n - jour) * 86400);
  if (s === 86400) {
    s = 0;
    jour++;
  }
  // Excel croit que le 29 février 1900 a existé : avant lui, ses numéros ont un jour d'avance.
  const d = new Date((jour - 25569 + (jour > 0 && jour < 60 ? 1 : 0)) * 86400000);
  return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, j: d.getUTCDate(), js: d.getUTCDay(), h: Math.floor(s / 3600), mn: Math.floor(s / 60) % 60, s: s % 60, jour, secondes: s };
}
export function numeroDeDate(a: number, m: number, j: number): number {
  const d = new Date(Date.UTC(2000, 0, 1));
  d.setUTCFullYear(a, m - 1, j);
  const n = Math.round(d.getTime() / 86400000) + 25569;
  return n < 61 && n > 0 ? n - 1 : n;
}

const FINE = "\u202f";
const groupes = (t: string) => t.replace(/\B(?=(\d{3})+(?!\d))/g, FINE);
const deux = (n: number) => String(n).padStart(2, "0");

/** Un nombre sans format : au plus 11 chiffres, comme Excel dans une colonne ordinaire. */
export function general(n: number): string {
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-9) return Number(n.toPrecision(6)).toExponential().replace(".", ",").replace(/e([+-])(\d)$/, "E$10$2").replace("e", "E");
  return String(Number(n.toPrecision(a >= 1 ? Math.max(10, Math.ceil(Math.log10(a + 1))) : 9))).replace(/e.*/, (e) => e.toUpperCase()).replace(".", ",");
}
/** Tous les chiffres d'un nombre, pour le modifier. */
export const complet = (n: number) => String(Number(n.toPrecision(15))).replace(".", ",").replace("e", "E");

/** Arrondi « à l'humaine » : 1,005 à deux décimales donne 1,01, comme dans Excel. */
export function arrondi(n: number, d: number): number {
  if (!Number.isFinite(n)) return n;
  const [m, e] = Number(Math.abs(n).toPrecision(15)).toExponential().split("e");
  const r = Math.round(Number(`${m}e${Number(e) + d}`));
  const x = Number(`${r}e${-d}`);
  return n < 0 ? -x : x;
}
function fixe(n: number, d: number): string {
  const x = arrondi(Math.abs(n), Math.min(d, 100));
  return x >= 1e21 ? BigInt(Math.round(x)).toString() + (d ? `.${"0".repeat(d)}` : "") : x.toFixed(Math.min(d, 100));
}

function nombre(s: Section, n: number): string {
  let v = Math.abs(n);
  for (const x of s.m) if (x.k === "pour") v *= 100;
  const point = s.m.findIndex((x) => x.k === "point");
  const exp = s.m.find((x) => x.k === "exp") as { signe: boolean; n: number } | undefined;
  const indices = s.m.map((x, i) => (x.k === "chiffre" ? i : -1)).filter((i) => i >= 0);
  if (s.m.some((x) => x.k === "fraction")) return fraction(s, v);
  const finEnt = point >= 0 ? point : s.m.length;
  const entiers = indices.filter((i) => i < finEnt);
  const dec = indices.filter((i) => i > finEnt);
  // Une virgule entre des chiffres sépare les milliers ; à la fin, elle divise par mille.
  let milliers = false;
  const dernier = Math.max(-1, ...indices);
  s.m.forEach((x, i) => {
    if (x.k !== "virgule") return;
    if (entiers.some((e) => e < i) && entiers.some((e) => e > i)) milliers = true;
    else if (i > dernier || i === (entiers[entiers.length - 1] ?? -9) + 1) v /= 1000;
  });
  let e = 0;
  if (exp && v) {
    const pas = Math.max(1, entiers.length);
    e = Math.floor(Math.log10(v));
    e = pas > 1 ? Math.floor(e / pas) * pas : e;
    v /= 10 ** e;
    if (Number(fixe(v, dec.length)) >= 10 ** pas) {
      v /= 10 ** pas;
      e += pas;
    }
  }
  const [ent0, d0 = ""] = fixe(v, dec.length).split(".");
  const ent = ent0 === "0" ? "" : ent0;
  const mini = entiers.length - Math.max(0, entiers.findIndex((i) => (s.m[i] as { t: string }).t === "0"));
  const zeros = entiers.some((i) => (s.m[i] as { t: string }).t === "0") ? mini : 0;
  let chiffres = ent.padStart(zeros, "0");
  if (chiffres.length < entiers.length) chiffres = chiffres.padStart(entiers.length, "\u0001");
  // Les décimales facultatives (« # ») tombent quand elles valent zéro.
  let garde = dec.length;
  while (garde > 0 && (s.m[dec[garde - 1]] as { t: string }).t === "#" && d0[garde - 1] === "0") garde--;
  let sortie = "";
  let pose = 0;
  let rangDec = 0;
  const total = chiffres.length;
  const chiffre = (c: string, reste: number, t: string) => (c === "\u0001" ? (t === "?" ? "\u2007" : "") : c + (milliers && reste > 0 && reste % 3 === 0 ? FINE : ""));
  s.m.forEach((x, i) => {
    if (x.k === "lit") sortie += x.t;
    else if (x.k === "chiffre" && i < finEnt) {
      // Le premier emplacement prend tous les chiffres en trop.
      const n1 = pose === 0 ? total - entiers.length + 1 : 1;
      for (let k = 0; k < n1; k++) {
        sortie += chiffre(chiffres[pose], total - pose - 1, x.t);
        pose++;
      }
    } else if (x.k === "chiffre") {
      const r = rangDec++;
      if (r < garde) sortie += x.t === "?" && /^0*$/.test(d0.slice(r)) ? "\u2007" : d0[r];
    } else if (x.k === "point") {
      if (!entiers.length) sortie += ent;
      if (garde > 0 || dec.some((k) => (s.m[k] as { t: string }).t !== "#")) sortie += ",";
      else if (!dec.length) sortie += ",";
    } else if (x.k === "pour") sortie += "%";
    else if (x.k === "exp") sortie += `E${e < 0 ? "-" : x.signe ? "+" : ""}${String(Math.abs(e)).padStart(x.n, "0")}`;
    else if (x.k === "general") sortie += general(v);
  });
  return sortie;
}

function fraction(s: Section, v: number): string {
  const f = s.m.findIndex((x) => x.k === "fraction");
  const apres = s.m.slice(f + 1);
  const fixeTexte = apres.map((x) => (x.k === "lit" ? x.t : x.k === "chiffre" ? x.t : "")).join("");
  const impose = /^\d+$/.test(fixeTexte.trim()) ? Number(fixeTexte) : 0;
  const max = 10 ** apres.filter((x) => x.k === "chiffre").length - 1;
  const avecEntier = s.m.slice(0, f).some((x, i) => x.k === "lit" && /\s/.test(x.t) && s.m.slice(0, i).some((y) => y.k === "chiffre"));
  const ent = avecEntier ? Math.floor(v) : 0;
  const reste = v - ent;
  let [bn, bd] = [Math.round(reste * (impose || 1)), impose || 1];
  if (!impose) {
    let err = Math.abs(reste - bn);
    for (let d = 2; d <= max && err > 1e-9; d++) {
      const n = Math.round(reste * d);
      if (Math.abs(reste - n / d) < err - 1e-12) [bn, bd, err] = [n, d, Math.abs(reste - n / d)];
    }
  }
  if (avecEntier && bn === bd) return String(ent + 1);
  if (avecEntier && bn === 0) return String(ent);
  return `${avecEntier && ent ? `${ent} ` : ""}${bn}/${bd}`;
}

function date(s: Section, n: number): string {
  // Les secondes montrées sans décimales s'arrondissent ; les minutes, elles, se tronquent.
  const d = dateDe(n);
  const demi = s.m.some((x) => x.k === "ampm");
  return s.m
    .map((x) => {
      if (x.k === "lit") return x.t;
      if (x.k === "point") return ",";
      if (x.k === "ampm") return d.h < 12 ? "AM" : "PM";
      if (x.k === "ecoule") {
        const total = Math.round(Math.abs(n) * 86400);
        const v = x.t[0] === "h" ? Math.floor(total / 3600) : x.t[0] === "m" ? Math.floor(total / 60) : total;
        return (n < 0 ? "-" : "") + String(v).padStart(x.t.length, "0");
      }
      if (x.k !== "date") return x.k === "chiffre" ? x.t : x.k === "pour" ? "%" : x.k === "virgule" ? "," : "";
      const h = demi ? d.h % 12 || 12 : d.h;
      switch (x.t[0]) {
        case "y":
          return x.t.length <= 2 ? deux(d.a % 100) : String(d.a).padStart(4, "0");
        case "m":
          return x.t.length === 1 ? String(d.m) : x.t.length === 2 ? deux(d.m) : x.t.length === 3 ? MOIS_COURTS[d.m - 1] : x.t.length === 5 ? MOIS[d.m - 1][0].toUpperCase() : MOIS[d.m - 1];
        case "d":
          return x.t.length === 1 ? String(d.j) : x.t.length === 2 ? deux(d.j) : x.t.length === 3 ? `${JOURS[d.js].slice(0, 3)}.` : JOURS[d.js];
        case "h":
          return x.t.length === 1 ? String(h) : deux(h);
        case "n":
          return x.t.length === 1 ? String(d.mn) : deux(d.mn);
        default: {
          const dec = x.t.split(".")[1]?.length ?? 0;
          if (!dec) return x.t.length === 1 ? String(d.s) : deux(d.s);
          const reste = (((Math.abs(n) % 1) * 86400) % 60).toFixed(dec);
          return reste.padStart(3 + dec, "0").replace(".", ",");
        }
      }
    })
    .join("");
}

const verifie = (c: { op: string; n: number }, v: number) => (c.op === "<" ? v < c.n : c.op === ">" ? v > c.n : c.op === "<=" ? v <= c.n : c.op === ">=" ? v >= c.n : c.op === "=" ? v === c.n : v !== c.n);

export interface Montre {
  t: string;
  /** Une couleur posée par le format (« [Rouge] »). */
  c?: string;
}

/** §CLASSEUR-FORMATS-MONTRER — La valeur, telle qu'elle se lit dans la cellule. */
export function montrer(v: Valeur | undefined, f?: string): Montre {
  if (v === null || v === undefined) return { t: "" };
  if (estErreur(v)) return { t: erreurFr(v.e) };
  if (typeof v === "boolean") return { t: v ? "VRAI" : "FAUX" };
  if (!f || f === "@") return { t: typeof v === "number" ? general(v) : v };
  const s = lireFormat(f);
  if (typeof v === "string") {
    const t = s.length === 4 ? s[3] : s.find((x) => x.m.some((y) => y.k === "texte"));
    if (!t) return { t: v };
    return { t: t.m.map((x) => (x.k === "texte" ? v : x.k === "lit" ? x.t : "")).join(""), c: t.couleur };
  }
  let section: Section;
  let signe = v < 0;
  if (s.some((x) => x.condition)) {
    const nombres = s.slice(0, 3);
    section = nombres.find((x) => (x.condition ? verifie(x.condition, v) : true)) ?? nombres[nombres.length - 1];
    if (section.condition && section !== s[0] && v < 0) signe = false;
  } else if (v < 0 && s.length > 1) {
    section = s[1];
    signe = false;
  } else section = v === 0 && s.length > 2 ? s[2] : s[0];
  if (section.m.length === 1 && section.m[0].k === "texte") return { t: general(v), c: section.couleur };
  if (section.date) return v < 0 && !section.m.some((x) => x.k === "ecoule") ? { t: "########" } : { t: date(section, v), c: section.couleur };
  const t = nombre(section, v);
  // Un nombre négatif arrondi à zéro ne garde pas son signe.
  const nul = !/[1-9]/.test(t) && !section.m.some((x) => x.k === "general");
  return { t: signe && !nul && section.m.some((x) => x.k === "chiffre" || x.k === "general") ? `-${t}` : t, c: section.couleur };
}

const VERS_FR: [RegExp, string][] = [[/y/g, "a"], [/d/g, "j"]];
/** Un format montré en français : « jj/mm/aaaa », « # ##0,00 € ». */
export const formatFrancais = (f: string) =>
  f.split(/("[^"]*"|\\.|\[[^\]]*\])/).map((p, i) => (i % 2 ? p.replace(/^\\/, "") : (/[dyh]/.test(p) ? VERS_FR.reduce((t, [a, b]) => t.replace(a, b), p) : p.replace(/[.,]/g, (x) => (x === "." ? "," : "\u00a0"))))).join("");
