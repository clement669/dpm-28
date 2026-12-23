/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-CONDITIONNEL — Version 0.111.0 : les mises en forme conditionnelles, calculées pour l'écran : ce
 * qu'une règle ajoute à l'allure d'une case, sans jamais toucher à la case elle-même.
 */
import { Mat } from "../calcul/valeurs";
import type { Moteur } from "../calcul/moteur";
import { recopier } from "./jetons";
import { estErreur, Feuille, MiseEnForme, RegleMfc, Style, Valeur } from "./modele";
import { valeurDe } from "./parcourir";
import { cle, dansPlage, Plage } from "./refs";
import { etendue } from "./modele";

export interface Parure {
  s?: Style;
  /** Barre de données : la part remplie (0 à 1) et sa couleur. */
  barre?: { part: number; c: string };
}
/** Ce qu'une règle a besoin de savoir de toute sa plage, calculé une fois. */
interface Fond {
  nombres: number[];
  compte: Map<string, number>;
}
const id = (v: Valeur) => (typeof v === "string" ? `t${v.toLowerCase()}` : `n${String(v)}`);

export class Conditionnel {
  private fonds = new Map<MiseEnForme, Fond>();
  constructor(
    private m: Moteur,
    private f: Feuille,
  ) {}
  get vide(): boolean {
    return !this.f.mfc.length;
  }
  private fond(x: MiseEnForme): Fond {
    let r = this.fonds.get(x);
    if (r) return r;
    r = { nombres: [], compte: new Map() };
    const e = etendue(this.f);
    for (const p of x.plages)
      for (let l = p.l1; l <= Math.min(p.l2, e.l); l++)
        for (let c = p.c1; c <= Math.min(p.c2, e.c); c++) {
          const v = valeurDe(this.f, l, c);
          if (v === null || v === "") continue;
          if (typeof v === "number") r.nombres.push(v);
          r.compte.set(id(v), (r.compte.get(id(v)) ?? 0) + 1);
        }
    r.nombres.sort((a, b) => a - b);
    this.fonds.set(x, r);
    return r;
  }
  private calcul(formule: string, origine: Plage, l: number, c: number): Valeur {
    const v = this.m.essayer(this.f, cle(l, c), recopier(formule, l - origine.l1, c - origine.c1));
    return v instanceof Mat ? (v.d[0] ?? null) : v;
  }
  private borne(b: { type: string; val?: string }, ns: number[], o: Plage): number {
    const bas = ns[0] ?? 0;
    const haut = ns[ns.length - 1] ?? 0;
    const n = Number(b.val);
    if (b.type === "min" || b.type === "autoMin") return b.type === "autoMin" ? Math.min(0, bas) : bas;
    if (b.type === "max" || b.type === "autoMax") return haut;
    if (b.type === "percent") return bas + ((haut - bas) * n) / 100;
    if (b.type === "percentile") {
      const i = ((ns.length - 1) * n) / 100;
      const e = Math.floor(i);
      return (ns[e] ?? 0) + ((ns[e + 1] ?? ns[e] ?? 0) - (ns[e] ?? 0)) * (i - e);
    }
    if (Number.isFinite(n)) return n;
    const v = this.calcul(b.val ?? "0", o, o.l1, o.c1);
    return typeof v === "number" ? v : 0;
  }
  private tient(r: RegleMfc, x: MiseEnForme, l: number, c: number, v: Valeur): boolean {
    const o = { l1: Math.min(...x.plages.map((p) => p.l1)), c1: Math.min(...x.plages.map((p) => p.c1)), l2: 0, c2: 0 };
    const texte = () => (v === null ? "" : estErreur(v) ? v.e : String(v)).toLowerCase();
    const cherche = (r.autres?.text ?? "").toLowerCase();
    const vide = v === null || (typeof v === "string" && v.trim() === "");
    switch (r.type) {
      case "expression": {
        const y = this.calcul(r.formules[0] ?? "FALSE", o, l, c);
        return typeof y === "number" ? y !== 0 : y === true;
      }
      case "cellIs": {
        const a = this.calcul(r.formules[0] ?? "0", o, l, c);
        const b = r.formules[1] !== undefined ? this.calcul(r.formules[1], o, l, c) : null;
        const cmp = (y: Valeur) => {
          const u = v === null ? (typeof y === "string" ? "" : 0) : v;
          if (typeof u === "number" && typeof y === "number") return u - y;
          if (typeof u === "string" && typeof y === "string") return u.toLowerCase() === y.toLowerCase() ? 0 : u.localeCompare(y, "fr");
          if (u === y) return 0;
          return typeof u === "string" ? 1 : typeof y === "string" ? -1 : NaN;
        };
        if (estErreur(v) || estErreur(a)) return false;
        const k = cmp(a);
        // Une case vide n'est « plus petite » que rien, comme dans Excel : elle vaut zéro, sauf pour une égalité.
        if (r.op === "between") return k >= 0 && cmp(b) <= 0;
        if (r.op === "notBetween") return !(k >= 0 && cmp(b) <= 0);
        return r.op === "equal" ? k === 0 && !(vide && a !== "") : r.op === "notEqual" ? k !== 0 : r.op === "greaterThan" ? k > 0 : r.op === "lessThan" ? k < 0 : r.op === "greaterThanOrEqual" ? k >= 0 : k <= 0;
      }
      case "containsText":
        return Boolean(cherche) && texte().includes(cherche);
      case "notContainsText":
        return !texte().includes(cherche);
      case "beginsWith":
        return Boolean(cherche) && texte().startsWith(cherche);
      case "endsWith":
        return Boolean(cherche) && texte().endsWith(cherche);
      case "containsBlanks":
        return vide;
      case "notContainsBlanks":
        return !vide;
      case "containsErrors":
        return estErreur(v);
      case "notContainsErrors":
        return !estErreur(v);
      case "duplicateValues":
        return !vide && (this.fond(x).compte.get(id(v)) ?? 0) > 1;
      case "uniqueValues":
        return !vide && this.fond(x).compte.get(id(v)) === 1;
      case "top10": {
        if (typeof v !== "number") return false;
        const ns = this.fond(x).nombres;
        const rang = Number(r.autres?.rank ?? 10);
        const n = Math.max(1, r.autres?.percent === "1" ? Math.floor((ns.length * rang) / 100) : rang);
        return r.autres?.bottom === "1" ? v <= (ns[Math.min(n, ns.length) - 1] ?? -Infinity) : v >= (ns[Math.max(0, ns.length - n)] ?? Infinity);
      }
      case "aboveAverage": {
        if (typeof v !== "number") return false;
        const ns = this.fond(x).nombres;
        const m = ns.reduce((a, b) => a + b, 0) / ns.length;
        const sous = r.autres?.aboveAverage === "0";
        return (sous ? v < m : v > m) || (r.autres?.equalAverage === "1" && v === m);
      }
      case "timePeriod":
        return r.formules[0] ? this.calcul(r.formules[0], o, l, c) === true : false;
      default:
        return false;
    }
  }
  /** §CLASSEUR-CONDITIONNEL-CASE — Ce que les règles ajoutent à cette case ; la première qui parle l'emporte. */
  parure(l: number, c: number): Parure | null {
    const regles = this.f.mfc.filter((x) => x.plages.some((p) => dansPlage(p, l, c))).flatMap((x) => x.regles.map((r) => ({ r, x })));
    if (!regles.length) return null;
    regles.sort((a, b) => a.r.priorite - b.r.priorite);
    const v = valeurDe(this.f, l, c);
    let s: Style = {};
    let barre: Parure["barre"];
    for (const { r, x } of regles) {
      if (r.type === "colorScale" || r.type === "dataBar") {
        if (typeof v !== "number") continue;
        const ns = this.fond(x).nombres;
        const b = (r.bornes ?? []).map((y) => this.borne(y, ns, x.plages[0]));
        if (r.type === "dataBar") {
          const [bas, haut] = [b[0] ?? ns[0], b[1] ?? ns[ns.length - 1]];
          barre ??= { part: haut > bas ? Math.min(1, Math.max(0, (v - bas) / (haut - bas))) : 1, c: r.couleurs?.[0] ?? "638EC6" };
        } else if (!s.fond && r.couleurs) s = { ...s, fond: teinteEntre(v, b, r.couleurs) };
        continue;
      }
      if (!this.tient(r, x, l, c, v)) continue;
      s = { ...r.s, ...s };
      if (r.stop) break;
    }
    return Object.keys(s).length || barre ? { s, barre } : null;
  }
}
function teinteEntre(v: number, bornes: number[], couleurs: string[]): string {
  const n = Math.min(bornes.length, couleurs.length);
  if (n < 2 || v <= bornes[0]) return couleurs[0];
  for (let i = 1; i < n; i++) {
    if (v > bornes[i]) continue;
    const t = bornes[i] === bornes[i - 1] ? 1 : (v - bornes[i - 1]) / (bornes[i] - bornes[i - 1]);
    return [0, 2, 4].map((k) => Math.round(parseInt(couleurs[i - 1].slice(k, k + 2), 16) * (1 - t) + parseInt(couleurs[i].slice(k, k + 2), 16) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  return couleurs[n - 1];
}
