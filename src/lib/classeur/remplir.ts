/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-REMPLIR — Version 0.111.0 : la poignée de recopie. On tire le coin d'une sélection, et la suite se
 * devine : 1, 2 donne 3 ; lundi donne mardi ; « École 1 » donne « École 2 » ; une formule suit ses cases.
 */
import { recopier } from "./jetons";
import { Cellule, Feuille, Style } from "./modele";
import { Op } from "./operations";
import { cle, Plage } from "./refs";
import { dateDe, estDate, numeroDeDate } from "./formats";

const LISTES = [
  ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
  ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
  ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
];
const allureComme = (modele: string, t: string) => (modele === modele.toUpperCase() ? t.toUpperCase() : modele[0] === modele[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t);
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** La suite d'une série de cases : `i` compte depuis la première (négatif vers le haut ou la gauche). */
export function suite(cases: (Cellule | undefined)[]): (i: number) => { v?: Cellule["v"]; copie: number } {
  const n = cases.length;
  const copie = (i: number) => ({ v: cases[mod(i, n)]?.v, copie: mod(i, n) });
  if (cases.some((c) => !c || c.f !== undefined || c.v === undefined || c.v === null)) return copie;
  const vs = cases.map((c) => c!.v!);
  if (vs.every((v): v is number => typeof v === "number")) {
    const fmt = cases[0]!.s?.fmt;
    if (n === 1) {
      // Une date seule avance d'un jour ; un nombre seul se recopie.
      return estDate(fmt) && Number.isInteger(vs[0]) ? (i) => ({ v: vs[0] + i, copie: 0 }) : copie;
    }
    if (estDate(fmt) && vs.every(Number.isInteger)) {
      // Le même jour de mois en mois (ou d'année en année) : on compte en mois, pas en jours.
      const d = vs.map(dateDe);
      const mois = d.map((x) => x.a * 12 + x.m - 1);
      const pas = mois[1] - mois[0];
      if (pas && d.every((x, i) => x.j === d[0].j && mois[i] - mois[0] === pas * i)) {
        return (i) => {
          const m = mois[0] + pas * i;
          const dernier = numeroDeDate(Math.floor(m / 12), mod(m, 12) + 2, 0);
          return { v: Math.min(dernier, numeroDeDate(Math.floor(m / 12), mod(m, 12) + 1, d[0].j)), copie: mod(i, n) };
        };
      }
    }
    // La droite qui passe au mieux par les points, comme Excel.
    const mx = (n - 1) / 2;
    const my = vs.reduce((a, b) => a + b, 0) / n;
    const pente = vs.reduce((a, v, i) => a + (i - mx) * (v - my), 0) / vs.reduce<number>((a, _, i) => a + (i - mx) ** 2, 0);
    return (i) => ({ v: Number((my + pente * (i - mx)).toPrecision(14)), copie: mod(i, n) });
  }
  if (vs.every((v): v is string => typeof v === "string" && v.length > 0)) {
    for (const l of LISTES) {
      const r = vs.map((v) => l.indexOf(v.toLowerCase()));
      if (r.some((x) => x < 0)) continue;
      const pas = n === 1 ? 1 : mod(r[1] - r[0], l.length);
      if (pas && r.every((x, i) => x === mod(r[0] + pas * i, l.length))) return (i) => ({ v: allureComme(vs[0], l[mod(r[0] + pas * i, l.length)]), copie: mod(i, n) });
    }
    // « École 1 », « Lot 07 » : le nombre de la fin avance.
    const m = vs.map((v) => /^(.*?)(\d{1,9})$/.exec(v));
    if (m.every((x) => x && x[1] === m[0]![1] && x[1])) {
      const k = m.map((x) => Number(x![2]));
      const pas = n === 1 ? 1 : k[1] - k[0];
      const large = m[0]![2].startsWith("0") ? m[0]![2].length : 0;
      if (pas && k.every((x, i) => x === k[0] + pas * i)) return (i) => (k[0] + pas * i < 0 ? copie(i) : { v: m[0]![1] + String(k[0] + pas * i).padStart(large, "0"), copie: mod(i, n) });
    }
  }
  return copie;
}

/** §CLASSEUR-REMPLIR-GESTE — Le geste qui étend `de` jusqu'à `vers` (qui le contient, plus loin dans un seul sens). */
export function remplir(f: Feuille, de: Plage, vers: Plage, copierSeulement = false): Op[] {
  const d: [number, number, Cellule | null][] = [];
  const enLignes = vers.l1 !== de.l1 || vers.l2 !== de.l2;
  const n = enLignes ? de.l2 - de.l1 + 1 : de.c2 - de.c1 + 1;
  const base = enLignes ? de.l1 : de.c1;
  const lit = (rang: number, i: number) => (enLignes ? f.cel.get(cle(de.l1 + i, rang)) : f.cel.get(cle(rang, de.c1 + i)));
  for (let rang = enLignes ? de.c1 : de.l1; rang <= (enLignes ? de.c2 : de.l2); rang++) {
    const cases = Array.from({ length: n }, (_, i) => lit(rang, i));
    const s = copierSeulement ? (i: number) => ({ v: cases[mod(i, n)]?.v, copie: mod(i, n) }) : suite(cases);
    const allure = (i: number): Style | undefined => cases[mod(i, n)]?.s;
    for (let x = enLignes ? vers.l1 : vers.c1; x <= (enLignes ? vers.l2 : vers.c2); x++) {
      const i = x - base;
      if (i >= 0 && i < n) continue;
      const [l, c] = enLignes ? [x, rang] : [rang, x];
      const r = s(i);
      const m = cases[r.copie];
      const saut = i - r.copie;
      const { note: _n, ...nue } = m ?? {};
      d.push([l, c, m ? { ...nue, v: r.v, ...(m.f !== undefined ? { f: recopier(m.f, enLignes ? saut : 0, enLignes ? 0 : saut), v: null } : {}), ...(m.r && r.v !== m.v ? { r: undefined } : {}), s: allure(i) } : null]);
    }
  }
  return d.length ? [{ o: "pos", f: f.id, d }] : [];
}
