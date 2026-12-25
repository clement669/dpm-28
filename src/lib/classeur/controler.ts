/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-CONTROLER — Version 0.111.0 : les règles de saisie d'une feuille (listes déroulantes, nombres bornés),
 * et le format qu'une formule neuve mérite (une date additionnée à des jours reste une date).
 */
import type { Moteur } from "../calcul/moteur";
import { Arbre, lireFormule } from "../calcul/ast";
import { Mat } from "../calcul/valeurs";
import { estErreur, Feuille, Valeur, Validation } from "./modele";
import { estDate, montrer } from "./formats";
import { recopier } from "./jetons";
import { cle, dansPlage } from "./refs";

export const regleEn = (f: Feuille, l: number, c: number): Validation | undefined => f.valid.find((v) => v.type !== "none" && v.plages.some((p) => dansPlage(p, l, c)));

const calculer = (m: Moteur, f: Feuille, v: Validation, formule: string, l: number, c: number, mat = false) => {
  const o = { l: Math.min(...v.plages.map((p) => p.l1)), c: Math.min(...v.plages.map((p) => p.c1)) };
  return m.essayer(f, cle(l, c), recopier(formule, l - o.l, c - o.c), mat);
};
/** Les choix d'une liste déroulante, ou null si la case n'en a pas. */
export function choixEn(m: Moteur, f: Feuille, l: number, c: number): string[] | null {
  const v = regleEn(f, l, c);
  if (!v || v.type !== "list" || v.sansFleche || !v.f1) return null;
  const direct = /^"([\s\S]*)"$/.exec(v.f1);
  if (direct) return direct[1].split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const r = calculer(m, f, v, v.f1, l, c, true);
  const vs = r instanceof Mat ? r.d : [r];
  return [...new Set(vs.filter((x) => x !== null && x !== "" && !estErreur(x)).map((x) => montrer(x).t))];
}

/** §CLASSEUR-CONTROLER-SAISIE — Pourquoi cette valeur est refusée ici, ou "". */
export function refuser(m: Moteur, f: Feuille, l: number, c: number, x: Valeur): string {
  const v = regleEn(f, l, c);
  if (v?.forme) return x === null || x === "" || typeof x === "boolean" ? "" : "Cette case se coche : cliquez dessus, ou appuyez sur Espace.";
  if (!v || !v.erreur || (v.erreur.genre && v.erreur.genre !== "stop") || x === null || x === "") return "";
  const message = (t: string) => (v.erreur && v.erreur.texte ? v.erreur.texte : t);
  if (v.type === "list") {
    const l1 = choixEn(m, f, l, c);
    return !l1 || l1.some((y) => y.toLowerCase() === montrer(x).t.toLowerCase()) ? "" : message("Cette case n'accepte que les choix de sa liste.");
  }
  if (v.type === "custom") return calculer(m, f, v, v.f1 ?? "TRUE", l, c) === false ? message("Cette valeur ne respecte pas la règle de la case.") : "";
  const n = v.type === "textLength" ? montrer(x).t.length : x;
  if (typeof n !== "number") return message(v.type === "date" ? "Cette case attend une date." : v.type === "time" ? "Cette case attend une heure." : "Cette case attend un nombre.");
  if (v.type === "whole" && !Number.isInteger(n)) return message("Cette case attend un nombre entier.");
  const borne = (t?: string) => (t === undefined ? null : calculer(m, f, v, t, l, c));
  const a = borne(v.f1);
  const b = borne(v.f2);
  if (typeof a !== "number") return "";
  const dit = (y: number) => montrer(y, v.type === "date" ? "dd/mm/yyyy" : v.type === "time" ? "hh:mm" : undefined).t;
  const [bon, t] =
    v.op === "notBetween" ? [n < a || n > (b as number), `en dehors de ${dit(a)} à ${dit(b as number)}`]
    : v.op === "equal" ? [n === a, `égal à ${dit(a)}`]
    : v.op === "notEqual" ? [n !== a, `différent de ${dit(a)}`]
    : v.op === "greaterThan" ? [n > a, `plus grand que ${dit(a)}`]
    : v.op === "lessThan" ? [n < a, `plus petit que ${dit(a)}`]
    : v.op === "greaterThanOrEqual" ? [n >= a, `d'au moins ${dit(a)}`]
    : v.op === "lessThanOrEqual" ? [n <= a, `d'au plus ${dit(a)}`]
    : [n >= a && n <= (b as number), `entre ${dit(a)} et ${dit(b as number)}`];
  return bon ? "" : message(`Cette case attend ${v.type === "textLength" ? "un texte dont le nombre de caractères est" : v.type === "date" ? "une date" : v.type === "time" ? "une heure" : "un nombre"} ${t}.`);
}

const DATES = /^(TODAY|DATE|EDATE|EOMONTH|WORKDAY|WORKDAY\.INTL|DATEVALUE)$/;
/** L'argument dont le résultat prend la forme. */
const SUIT: Record<string, number> = { SUM: 0, MAX: 0, MIN: 0, AVERAGE: 0, MEDIAN: 0, ROUND: 0, ROUNDUP: 0, ROUNDDOWN: 0, INDEX: 0, IFERROR: 0, IFNA: 0, IF: 1, XLOOKUP: 2, SUMIFS: 0, AVERAGEIFS: 0, MAXIFS: 0, MINIFS: 0, LARGE: 0, SMALL: 0 };
/** §CLASSEUR-FORMAT-DEVINE — Le format à donner à une formule écrite dans une case qui n'en a pas. */
export function formatDevine(cl: Moteur["cl"], f: Feuille, formule: string): string | undefined {
  const de = (a: Arbre | undefined): string | undefined => {
    if (!a) return undefined;
    if (a.t === "ref") {
      const g = a.feuille ? cl.feuilles.find((x) => x.nom.toLowerCase() === a.feuille!.toLowerCase()) : f;
      for (let l = a.p.l1; g && l <= Math.min(a.p.l2, a.p.l1 + 20); l++) {
        const x = g.cel.get(cle(l, a.p.c1));
        if (typeof x?.v === "number") return x.s?.fmt;
      }
      return undefined;
    }
    if (a.t === "f") {
      if (DATES.test(a.n)) return "dd/mm/yyyy";
      if (a.n === "NOW") return "dd/mm/yyyy hh:mm";
      if (a.n === "SUMIF" || a.n === "AVERAGEIF") return de(a.a[2] ?? a.a[0]);
      return a.n in SUIT ? de(a.a[SUIT[a.n]]) : undefined;
    }
    if (a.t === "moins") return de(a.a);
    if (a.t === "op" && "+-*/".includes(a.o)) {
      const [x, y] = [de(a.a), de(a.b)];
      const [dx, dy] = [estDate(x), estDate(y)];
      if (dx || dy) return a.o === "-" && dx && dy ? "0" : a.o === "+" || a.o === "-" ? (dx ? x : y) : undefined;
      if (a.o === "/" && x && y) return undefined;
      const pour = (t?: string) => t?.includes("%");
      return a.o === "*" ? (pour(x) ? y : pour(y) ? x : (x ?? y)) : a.o === "/" ? (pour(x) ? undefined : x) : (x ?? y);
    }
    return undefined;
  };
  try {
    return de(lireFormule(formule));
  } catch {
    return undefined;
  }
}
