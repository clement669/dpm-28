/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-SAISIE — Version 0.111.0 : ce qu'une personne tape dans une case, compris comme elle l'entend :
 * « 1 234,5 » est un nombre, « 12 % » un pourcentage, « 1er sept. 2026 » une date, « 8h30 » une heure.
 *
 * Un code qui commence par zéro (« 01000 », « 0612345678 ») reste un texte : le tableur ne mange pas les zéros.
 */
import { numeroDeDate } from "./formats";
import type { Valeur } from "./modele";

export interface Saisie {
  v: Valeur;
  /** Le format qui va avec, si la case n'en a pas déjà un. */
  fmt?: string;
}

const MOIS = ["jan", "fev", "mar", "avr", "mai", "juin", "juil", "aou", "sep", "oct", "nov", "dec"];
const MOIS_COMPLETS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const nu = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function moisDe(t: string): number {
  const m = nu(t).replace(/\.$/, "");
  if (m.length < 3) return 0;
  const i = MOIS_COMPLETS.findIndex((x, k) => x === m || (x.startsWith(m) && m.length >= MOIS[k].length));
  return i + 1;
}
const annee = (t: string | undefined) => (t === undefined ? new Date().getFullYear() : t.length <= 2 ? (Number(t) < 30 ? 2000 : 1900) + Number(t) : Number(t));

function jour(a: number, m: number, j: number): number | null {
  if (m < 1 || m > 12 || j < 1 || a < 1900 || a > 9999) return null;
  if (j > new Date(Date.UTC(a, m, 0)).getUTCDate()) return null;
  return numeroDeDate(a, m, j);
}

/** Une date écrite à la française (ou « 2026-09-01 »), en numéro de jour ; null si ce n'en est pas une. */
export function lireDate(t: string): Saisie | null {
  const s = t.trim();
  let m = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{4}|\d{2}))?$/.exec(s);
  if (m && (m[4] || m[2] === "/")) {
    const v = jour(annee(m[4]), Number(m[3]), Number(m[1]));
    return v === null ? null : { v, fmt: "dd/mm/yyyy" };
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const v = jour(Number(m[1]), Number(m[2]), Number(m[3]));
    return v === null ? null : { v, fmt: "dd/mm/yyyy" };
  }
  m = /^(?:(?:lun|mar|mer|jeu|ven|sam|dim)\p{L}*\.?\s+)?(\d{1,2})(?:er)?[\s-]+(\p{L}{3,9}\.?)(?:[\s-]+(\d{4}|\d{2}))?$/iu.exec(s);
  if (m && moisDe(m[2])) {
    const v = jour(annee(m[3]), moisDe(m[2]), Number(m[1]));
    return v === null ? null : { v, fmt: "d mmmm yyyy" };
  }
  m = /^(\p{L}{3,9}\.?)[\s-]+(\d{4})$/u.exec(s);
  if (m && moisDe(m[1])) return { v: numeroDeDate(Number(m[2]), moisDe(m[1]), 1), fmt: "mmmm yyyy" };
  return null;
}

/** Une heure (« 8:30 », « 8h30 », « 14:05:20 »), en fraction de jour. */
export function lireHeure(t: string): Saisie | null {
  const m = /^(\d{1,4})\s*(?::|h)\s*(\d{2})(?::(\d{2}))?$/i.exec(t.trim());
  if (!m || Number(m[2]) > 59 || Number(m[3] ?? 0) > 59) return null;
  const h = Number(m[1]);
  return { v: (h * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0)) / 86400, fmt: h > 23 ? "[h]:mm:ss" : m[3] ? "hh:mm:ss" : "hh:mm" };
}

/** Un nombre à la française, avec ses espaces, son « % » ou son « € » ; null sinon. */
export function lireNombre(t: string): Saisie | null {
  let s = t.trim().replace(/[\u00a0\u202f\u2009]/g, " ").replace(/^[−–]/, "-");
  let fmt: string | undefined;
  let diviseur = 1;
  if (/%$/.test(s)) {
    s = s.slice(0, -1).trim();
    diviseur = 100;
    fmt = /[.,]\d/.test(s) ? "0.00%" : "0%";
  } else if (/€$/.test(s)) {
    s = s.slice(0, -1).trim();
    fmt = "#,##0.00 €";
  }
  const m = /^([+-]?)\s*(\d{1,3}(?: \d{3})+|\d+|)(?:[.,](\d*))?(?:E([+-]?\d{1,3}))?$/i.exec(s);
  if (!m || (!m[2] && !m[3])) return null;
  if (m[2].includes(" ")) fmt ??= m[3] ? "#,##0.00" : "#,##0";
  const v = Number(`${m[1]}${m[2].replace(/ /g, "") || "0"}.${m[3] || "0"}${m[4] ? `e${m[4]}` : ""}`);
  return Number.isFinite(v) ? { v: diviseur === 1 ? v : Number((v / diviseur).toPrecision(15)), fmt } : null;
}

/** Ce qui se tape dans une case, hors formule. Une apostrophe devant force le texte. */
export function lireSaisie(t: string, format?: string): Saisie {
  if (t === "") return { v: null };
  if (t.startsWith("'")) return { v: t.slice(1) };
  if (format === "@") return { v: t };
  const s = t.trim();
  const haut = s.toUpperCase();
  if (haut === "VRAI" || haut === "TRUE") return { v: true };
  if (haut === "FAUX" || haut === "FALSE") return { v: false };
  if (!/\d/.test(s)) return { v: t };
  // Un code à zéro de tête (code postal, téléphone, UAI) n'est pas une quantité.
  if (/^0\d/.test(s) && !/[/:h,.-]/i.test(s)) return { v: t };
  const n = lireNombre(s);
  if (n) {
    // Dans une case déjà en pourcentage, « 12 » veut dire 12 %.
    if (format?.includes("%") && !s.endsWith("%")) return { v: Number(((n.v as number) / 100).toPrecision(15)) };
    return n;
  }
  const d = lireDate(s) ?? lireHeure(s);
  if (d) return d;
  const x = /^(\S+)\s+(\d{1,2}(?::|h)\d{2}(?::\d{2})?)$/i.exec(s);
  const d1 = x && lireDate(x[1]);
  const h1 = x && lireHeure(x[2]);
  if (d1 && h1 && (h1.v as number) < 1) return { v: (d1.v as number) + (h1.v as number), fmt: "dd/mm/yyyy hh:mm" };
  return { v: t };
}

/** Le nombre que dit un texte, pour un calcul (« 01000 » vaut 1000, « 01/09/2026 » son numéro de jour) ; null sinon. */
export function nombreDe(t: string): number | null {
  const s = t.trim();
  if (!s || !/\d/.test(s)) return null;
  const n = lireNombre(s) ?? lireDate(s) ?? lireHeure(s);
  if (n) return n.v as number;
  const x = lireSaisie(s);
  return typeof x.v === "number" ? x.v : null;
}
