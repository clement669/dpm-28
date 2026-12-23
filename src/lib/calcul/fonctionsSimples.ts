/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-FONCTIONS-SIMPLES — Version 0.111.0 : les fonctions qui travaillent valeur par valeur : nombres,
 * textes, dates, tests, finance (voir §CALCUL-REGISTRE pour en ajouter).
 */
import { arrondi, dateDe, montrer, numeroDeDate } from "../classeur/formats";
import { estErreur, Valeur } from "../classeur/modele";
import { lettres } from "../classeur/refs";
import { lireDate, lireHeure, nombreDe } from "../classeur/saisie";
import { simple } from "./registre";
import { aJoker, DIV0, motif, NA, NOMBRE, VALEUR, versTexte } from "./valeurs";

// ————— Nombres
const fini = (n: number) => {
  if (!Number.isFinite(n)) throw NOMBRE;
  return n;
};
const M1: Record<string, (n: number) => number> = {
  ABS: Math.abs, ACOS: Math.acos, ACOSH: Math.acosh, ASIN: Math.asin, ASINH: Math.asinh, ATAN: Math.atan, ATANH: Math.atanh, COS: Math.cos, COSH: Math.cosh,
  EXP: Math.exp, SIN: Math.sin, SINH: Math.sinh, SQRT: Math.sqrt, TAN: Math.tan, TANH: Math.tanh, SIGN: Math.sign, LN: Math.log, LOG10: Math.log10,
  INT: Math.floor, DEGREES: (n) => (n * 180) / Math.PI, RADIANS: (n) => (n * Math.PI) / 180, SQRTPI: (n) => Math.sqrt(n * Math.PI),
  COT: (n) => 1 / Math.tan(n), SEC: (n) => 1 / Math.cos(n), CSC: (n) => 1 / Math.sin(n),
};
for (const [n, f] of Object.entries(M1)) simple(n, "n", (x: number) => fini(f(x)));
simple("PI", "", () => Math.PI);
simple("ATAN2", "nn", (x: number, y: number) => {
  if (!x && !y) throw DIV0;
  return Math.atan2(y, x);
});
simple("POWER", "nn", (a: number, b: number) => fini(a ** b));
simple("LOG", "nn?", (n: number, b = 10) => fini(n <= 0 || b <= 0 ? NaN : Math.log(n) / Math.log(b)));
simple("MOD", "nn", (a: number, b: number) => {
  if (!b) throw DIV0;
  return arrondi(a - b * Math.floor(a / b), 12);
});
simple("QUOTIENT", "nn", (a: number, b: number) => {
  if (!b) throw DIV0;
  return Math.trunc(a / b);
});
const versZero = (n: number, d: number) => {
  const k = 10 ** Math.trunc(d);
  return Math.trunc(Number((n * k).toPrecision(15))) / k;
};
simple("ROUND", "nn", (n: number, d: number) => arrondi(n, Math.trunc(d)));
simple("ROUNDDOWN", "nn", versZero);
simple("TRUNC", "nn?", (n: number, d = 0) => versZero(n, d));
simple("ROUNDUP", "nn", (n: number, d: number) => {
  const k = 10 ** Math.trunc(d);
  return (Math.sign(n) * Math.ceil(Number((Math.abs(n) * k).toPrecision(15)))) / k;
});
const multiple = (n: number, p: number, f: (x: number) => number) => (p ? Number((f(Number((n / p).toPrecision(15))) * p).toPrecision(15)) : 0);
simple("MROUND", "nn", (n: number, p: number) => {
  if (n * p < 0) throw NOMBRE;
  return multiple(n, p, Math.round);
});
simple("CEILING", "nn", (n: number, p: number) => {
  if (n > 0 && p < 0) throw NOMBRE;
  return multiple(n, p, Math.ceil);
});
simple("FLOOR", "nn", (n: number, p: number) => {
  if (n > 0 && p < 0) throw NOMBRE;
  if (!p && n) throw DIV0;
  return multiple(n, p, Math.floor);
});
simple("CEILING.MATH", "nn?n?", (n: number, p = 1, mode = 0) => multiple(n, Math.abs(p), n < 0 && mode ? Math.floor : Math.ceil));
simple("FLOOR.MATH", "nn?n?", (n: number, p = 1, mode = 0) => multiple(n, Math.abs(p), n < 0 && mode ? Math.ceil : Math.floor));
simple("CEILING.PRECISE ISO.CEILING", "nn?", (n: number, p = 1) => multiple(n, Math.abs(p), Math.ceil));
simple("FLOOR.PRECISE", "nn?", (n: number, p = 1) => multiple(n, Math.abs(p), Math.floor));
const loin = (n: number, impair: boolean) => {
  const s = n < 0 ? -1 : 1;
  let k = Math.ceil(Math.abs(n));
  if (k % 2 !== (impair ? 1 : 0)) k++;
  return s * k;
};
simple("EVEN", "n", (n: number) => loin(n, false));
simple("ODD", "n", (n: number) => loin(n, true));
simple("ISEVEN", "n", (n: number) => Math.trunc(Math.abs(n)) % 2 === 0);
simple("ISODD", "n", (n: number) => Math.trunc(Math.abs(n)) % 2 === 1);
const fact = (n: number) => {
  if (n < 0 || n > 170) throw NOMBRE;
  let r = 1;
  for (let i = 2; i <= Math.floor(n); i++) r *= i;
  return r;
};
simple("FACT", "n", fact);
const combin = (n: number, k: number) => {
  n = Math.trunc(n);
  k = Math.trunc(k);
  if (n < 0 || k < 0 || k > n) throw NOMBRE;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - Math.min(k, n - k) + i)) / i;
  return Math.round(r);
};
simple("COMBIN", "nn", combin);
simple("PERMUT", "nn", (n: number, k: number) => {
  if (k > n) throw NOMBRE;
  return Math.round(fact(n) / fact(n - k));
});
simple("RAND", "", () => Math.random(), { volatile: true });
simple("RANDBETWEEN", "nn", (a: number, b: number) => {
  if (Math.ceil(a) > Math.floor(b)) throw NOMBRE;
  return Math.ceil(a) + Math.floor(Math.random() * (Math.floor(b) - Math.ceil(a) + 1));
}, { volatile: true });
simple("BASE", "nnn?", (n: number, b: number, l = 0) => Math.trunc(n).toString(b).toUpperCase().padStart(l, "0"));
simple("DECIMAL", "tn", (t: string, b: number) => {
  const r = parseInt(t, b);
  if (Number.isNaN(r)) throw NOMBRE;
  return r;
});
const ROMAINS: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
simple("ROMAN", "nn?", (n: number) => {
  n = Math.trunc(n);
  if (n < 0 || n > 3999) throw VALEUR;
  let r = "";
  for (const [v, t] of ROMAINS) for (; n >= v; n -= v) r += t;
  return r;
});
simple("ARABIC", "t", (t: string) => {
  let r = 0;
  let s = t.trim().toUpperCase();
  for (const [v, x] of ROMAINS) for (; s.startsWith(x); s = s.slice(x.length)) r += v;
  if (s) throw VALEUR;
  return r;
});

// ————— Textes
simple("LEN", "t", (t: string) => t.length);
simple("LEFT", "tn?", (t: string, n = 1) => {
  if (n < 0) throw VALEUR;
  return t.slice(0, Math.trunc(n));
});
simple("RIGHT", "tn?", (t: string, n = 1) => {
  if (n < 0) throw VALEUR;
  return Math.trunc(n) ? t.slice(-Math.trunc(n)) : "";
});
simple("MID", "tnn", (t: string, d: number, n: number) => {
  if (d < 1 || n < 0) throw VALEUR;
  return t.slice(Math.trunc(d) - 1, Math.trunc(d) - 1 + Math.trunc(n));
});
simple("LOWER", "t", (t: string) => t.toLocaleLowerCase("fr"));
simple("UPPER", "t", (t: string) => t.toLocaleUpperCase("fr"));
simple("PROPER", "t", (t: string) => t.toLocaleLowerCase("fr").replace(/\p{L}+/gu, (m) => m[0].toLocaleUpperCase("fr") + m.slice(1)));
simple("TRIM", "t", (t: string) => t.replace(/ +/g, " ").replace(/^ | $/g, ""));
// eslint-disable-next-line no-control-regex
simple("CLEAN", "t", (t: string) => t.replace(/[\u0000-\u001f]/g, ""));
simple("EXACT", "tt", (a: string, b: string) => a === b);
simple("REPT", "tn", (t: string, n: number) => {
  if (n < 0 || t.length * n > 32767) throw VALEUR;
  return t.repeat(Math.trunc(n));
});
simple("CHAR UNICHAR", "n", (n: number) => {
  if (n < 1) throw VALEUR;
  return String.fromCodePoint(Math.trunc(n));
});
simple("CODE UNICODE", "t", (t: string) => {
  if (!t) throw VALEUR;
  return t.codePointAt(0)!;
});
simple("FIND", "ttn?", (q: string, t: string, d = 1) => {
  const i = t.indexOf(q, Math.trunc(d) - 1);
  if (i < 0 || d < 1) throw VALEUR;
  return i + 1;
});
simple("SEARCH", "ttn?", (q: string, t: string, d = 1) => {
  if (d < 1) throw VALEUR;
  const depart = Math.trunc(d) - 1;
  const i = aJoker(q) ? t.slice(depart).search(motif(q, false)) : t.toLowerCase().indexOf(q.toLowerCase(), depart) - depart;
  if (i < 0) throw VALEUR;
  return depart + i + 1;
});
simple("SUBSTITUTE", "tttn?", (t: string, a: string, b: string, n?: number) => {
  if (!a) return t;
  if (n === undefined) return t.split(a).join(b);
  if (n < 1) throw VALEUR;
  let i = -1;
  for (let k = 0; k < Math.trunc(n); k++) if ((i = t.indexOf(a, i < 0 ? 0 : i + a.length)) < 0) return t;
  return t.slice(0, i) + b + t.slice(i + a.length);
});
simple("REPLACE", "tnnt", (t: string, d: number, n: number, par: string) => {
  if (d < 1 || n < 0) throw VALEUR;
  return t.slice(0, Math.trunc(d) - 1) + par + t.slice(Math.trunc(d) - 1 + Math.trunc(n));
});
const entre = (t: string, sep: string, n: number, mode: number, fin: number, absent: Valeur | undefined, avant: boolean): Valeur => {
  if (!n) throw VALEUR;
  const [T, S] = mode ? [t.toLowerCase(), sep.toLowerCase()] : [t, sep];
  const rangs: number[] = [];
  for (let i = S ? T.indexOf(S) : 0; i >= 0 && S; i = T.indexOf(S, i + S.length)) rangs.push(i);
  if (!S) return (avant ? n > 0 : n < 0) ? "" : t;
  const i = n > 0 ? rangs[n - 1] : rangs[rangs.length + n];
  if (i === undefined) {
    if (fin && Math.abs(n) === rangs.length + 1) return avant === n > 0 ? t : "";
    if (absent !== undefined) return absent;
    throw NA;
  }
  return avant ? t.slice(0, i) : t.slice(i + S.length);
};
simple("TEXTBEFORE", "ttn?n?n?v?", (t: string, s: string, n = 1, mode = 0, fin = 0, absent?: Valeur) => entre(t, s, n, mode, fin, absent, true));
simple("TEXTAFTER", "ttn?n?n?v?", (t: string, s: string, n = 1, mode = 0, fin = 0, absent?: Valeur) => entre(t, s, n, mode, fin, absent, false));
simple("T", "v", (v: Valeur) => (typeof v === "string" ? v : ""));
simple("N", "v", (v: Valeur) => (typeof v === "number" ? v : v === true ? 1 : 0));
simple("VALUE", "v", (v: Valeur) => {
  if (typeof v === "number") return v;
  const n = typeof v === "string" ? nombreDe(v) : v === null ? 0 : null;
  if (n === null) throw VALEUR;
  return n;
});
simple("NUMBERVALUE", "tt?t?", (t: string, dec = ",", mil = " ") => {
  const s = t.replace(/\s/g, "").split(mil).join("").replace(dec, ".");
  const pour = /%+$/.exec(s)?.[0].length ?? 0;
  const n = Number(s.slice(0, s.length - pour) || "0");
  if (Number.isNaN(n)) throw VALEUR;
  return n / 100 ** pour;
});
/** Dans TEXTE(), le format s'écrit en français (« jj/mm/aaaa », « # ##0,00 »), mais un format anglais passe aussi. */
export function formatCommun(f: string): string {
  const hors = f.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
  const francais = /[ja]/i.test(hors.replace(/am\/pm/i, "")) || (/,/.test(hors) && !/#,##|\./.test(hors)) || /[#0][ \u00a0\u202f][#0]/.test(hors);
  if (!francais) return f;
  return f
    .split(/("[^"]*"|\\.|\[[^\]]*\])/)
    .map((p, i) => (i % 2 ? p : p.replace(/[#0][ \u00a0\u202f](?=[#0])/g, (m) => `${m[0]}\u0001`).replace(/,/g, ".").replace(/\u0001/g, ",").replace(/j/gi, "d").replace(/a(?!\/|m\/)/gi, "y")))
    .join("");
}
simple("TEXT", "vt", (v: Valeur, f: string) => {
  const n = typeof v === "string" ? (nombreDe(v) ?? v) : v;
  return f === "" ? "" : montrer(n, formatCommun(f)).t.replace(/\u2007/g, " ");
});
simple("FIXED", "nn?b?", (n: number, d = 2, sans = false) => montrer(arrondi(n, d), `${sans ? "0" : "#,##0"}${d > 0 ? `.${"0".repeat(d)}` : ""}`).t);
simple("DOLLAR", "nn?", (n: number, d = 2) => montrer(arrondi(n, d), `#,##0${d > 0 ? `.${"0".repeat(d)}` : ""} €`).t);
simple("HYPERLINK", "vv?", (a: Valeur, b?: Valeur) => (b === undefined ? a : b));
simple("ENCODEURL", "t", (t: string) => encodeURIComponent(t));

// ————— Dates
const jourDe = (n: number) => {
  if (n < 0 || n >= 2958466) throw NOMBRE;
  return dateDe(n);
};
simple("DATE", "nnn", (a: number, m: number, j: number) => {
  a = Math.trunc(a);
  if (a >= 0 && a < 1900) a += 1900;
  const n = numeroDeDate(a, Math.trunc(m), 1) + Math.trunc(j) - 1;
  if (n < 0 || a > 9999) throw NOMBRE;
  return n;
});
simple("YEAR", "n", (n: number) => jourDe(n).a);
simple("MONTH", "n", (n: number) => jourDe(n).m);
simple("DAY", "n", (n: number) => jourDe(n).j);
simple("HOUR", "n", (n: number) => jourDe(n).h);
simple("MINUTE", "n", (n: number) => jourDe(n).mn);
simple("SECOND", "n", (n: number) => jourDe(n).s);
simple("TIME", "nnn", (h: number, m: number, s: number) => {
  const t = (Math.trunc(h) * 3600 + Math.trunc(m) * 60 + Math.trunc(s)) / 86400;
  if (t < 0) throw NOMBRE;
  return t % 1;
});
simple("DATEVALUE", "t", (t: string) => {
  const d = lireDate(t.trim().split(/\s+(?=\d+[:h])/)[0]);
  if (!d) throw VALEUR;
  return d.v;
});
simple("TIMEVALUE", "t", (t: string) => {
  const d = lireHeure(t.trim().split(/\s+(?=\d+[:h])/).pop()!);
  if (!d) throw VALEUR;
  return (d.v as number) % 1;
});
// dimanche = 0
const semaine = (n: number) => (((Math.floor(n) - 1) % 7) + 7) % 7;
simple("WEEKDAY", "nn?", (n: number, mode = 1) => {
  jourDe(n);
  const d = semaine(n);
  if (mode === 1 || mode === 17) return d + 1;
  if (mode === 2 || mode === 11) return ((d + 6) % 7) + 1;
  if (mode === 3) return (d + 6) % 7;
  if (mode >= 12 && mode <= 16) return ((d - (mode - 10) + 7) % 7) + 1;
  throw NOMBRE;
});
const iso = (n: number) => {
  const jeudi = Math.floor(n) - ((semaine(n) + 6) % 7) + 3;
  return Math.floor((jeudi - numeroDeDate(dateDe(jeudi).a, 1, 1)) / 7) + 1;
};
simple("ISOWEEKNUM", "n", (n: number) => iso(n));
simple("WEEKNUM", "nn?", (n: number, mode = 1) => {
  if (mode === 21) return iso(n);
  const debut = mode === 1 || mode === 17 ? 0 : mode === 2 || mode === 11 ? 1 : mode - 10;
  const un = numeroDeDate(jourDe(n).a, 1, 1);
  return Math.floor((Math.floor(n) - un + ((semaine(un) - debut + 7) % 7)) / 7) + 1;
});
const moisPlus = (n: number, k: number, fin: boolean) => {
  const d = jourDe(n);
  const m = d.m - 1 + Math.trunc(k);
  const dernier = numeroDeDate(d.a, m + 2, 1) - numeroDeDate(d.a, m + 1, 1);
  const r = numeroDeDate(d.a, m + 1, fin ? dernier : Math.min(d.j, dernier));
  if (r < 0) throw NOMBRE;
  return r;
};
simple("EDATE", "nn", (n: number, k: number) => moisPlus(n, k, false));
simple("EOMONTH", "nn", (n: number, k: number) => moisPlus(n, k, true));
simple("DAYS", "nn", (a: number, b: number) => Math.floor(a) - Math.floor(b));
const d360 = (a: number, b: number, euro: boolean) => {
  const x = dateDe(a);
  const y = dateDe(b);
  let j1 = x.j;
  let j2 = y.j;
  if (euro) {
    j1 = Math.min(j1, 30);
    j2 = Math.min(j2, 30);
  } else {
    const finFev = (d: typeof x) => d.m === 2 && dateDe(d.jour + 1).m === 3;
    if (finFev(x) || j1 === 31) j1 = 30;
    if (j2 === 31 && j1 === 30) j2 = 30;
  }
  return (y.a - x.a) * 360 + (y.m - x.m) * 30 + j2 - j1;
};
simple("DAYS360", "nnb?", (a: number, b: number, e = false) => d360(a, b, e));
simple("YEARFRAC", "nnn?", (a: number, b: number, base = 0) => {
  [a, b] = [Math.floor(Math.min(a, b)), Math.floor(Math.max(a, b))];
  if (base === 0 || base === 4) return d360(a, b, base === 4) / 360;
  if (base === 2) return (b - a) / 360;
  if (base === 3) return (b - a) / 365;
  const [x, y] = [dateDe(a), dateDe(b)];
  if (b <= moisPlus(a, 12, false)) {
    const bis = [x.a, y.a].some((n) => {
      const f = numeroDeDate(n, 3, 1) - 1;
      return dateDe(f).j === 29 && f >= a && f <= b;
    });
    return (b - a) / (bis || (x.a === y.a && numeroDeDate(x.a, 3, 0) - numeroDeDate(x.a, 2, 28) === 1) ? 366 : 365);
  }
  return (b - a) / ((numeroDeDate(y.a + 1, 1, 1) - numeroDeDate(x.a, 1, 1)) / (y.a - x.a + 1));
});
simple("DATEDIF", "nnt", (a: number, b: number, u: string) => {
  a = Math.floor(a);
  b = Math.floor(b);
  if (a > b) throw NOMBRE;
  const [x, y] = [dateDe(a), dateDe(b)];
  const mois = (y.a - x.a) * 12 + y.m - x.m - (y.j < x.j ? 1 : 0);
  switch (u.toUpperCase()) {
    case "D":
      return b - a;
    case "M":
      return mois;
    case "Y":
      return Math.floor(mois / 12);
    case "YM":
      return mois % 12;
    case "MD":
      return y.j >= x.j ? y.j - x.j : b - numeroDeDate(y.a, y.m - 1, x.j);
    case "YD": {
      const d = numeroDeDate(y.a, x.m, x.j);
      return b - (d > b ? numeroDeDate(y.a - 1, x.m, x.j) : d);
    }
    default:
      throw NOMBRE;
  }
});

// ————— Tests
simple("ISBLANK", "e", (v: Valeur) => v === null);
simple("ISNUMBER", "e", (v: Valeur) => typeof v === "number");
simple("ISTEXT", "e", (v: Valeur) => typeof v === "string");
simple("ISNONTEXT", "e", (v: Valeur) => typeof v !== "string");
simple("ISLOGICAL", "e", (v: Valeur) => typeof v === "boolean");
simple("ISERROR", "e", (v: Valeur) => estErreur(v));
simple("ISERR", "e", (v: Valeur) => estErreur(v) && v.e !== "#N/A");
simple("ISNA", "e", (v: Valeur) => estErreur(v) && v.e === "#N/A");
simple("NA", "", () => NA);
simple("TRUE", "", () => true);
simple("FALSE", "", () => false);
simple("NOT", "b", (b: boolean) => !b);
const CODES = ["#NULL!", "#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#NUM!", "#N/A", "#GETTING_DATA", "#SPILL!"];
simple("ERROR.TYPE", "e", (v: Valeur) => {
  if (!estErreur(v)) throw NA;
  return v.e === "#CALC!" ? 14 : CODES.indexOf(v.e) + 1;
});
simple("ADDRESS", "nnn?b?t?", (l: number, c: number, abs = 1, a1 = true, feuille?: string) => {
  if (l < 1 || c < 1) throw VALEUR;
  const f = feuille === undefined ? "" : `${/^[\p{L}_][\p{L}\d_]*$/u.test(feuille) ? feuille : `'${feuille.replace(/'/g, "''")}'`}!`;
  if (!a1) return `${f}${abs === 1 || abs === 2 ? `L${l}` : `L(${l})`}${abs === 1 || abs === 3 ? `C${c}` : `C(${c})`}`;
  return `${f}${abs === 1 || abs === 3 ? "$" : ""}${lettres(c - 1)}${abs === 1 || abs === 2 ? "$" : ""}${l}`;
});

// ————— Finance
const vpm = (t: number, n: number, va: number, vc = 0, deb = 0) => {
  if (!n) throw NOMBRE;
  if (!t) return -(va + vc) / n;
  const k = (1 + t) ** n;
  return (-t * (va * k + vc)) / ((1 + t * deb) * (k - 1));
};
const vc_ = (t: number, n: number, p: number, va = 0, deb = 0) => (t ? -(va * (1 + t) ** n + (p * (1 + t * deb) * ((1 + t) ** n - 1)) / t) : -(va + p * n));
const interet = (t: number, per: number, n: number, va: number, vc = 0, deb = 0) => {
  if (per < 1 || per > n) throw NOMBRE;
  const p = vpm(t, n, va, vc, deb);
  if (deb && per === 1) return 0;
  const reste = vc_(t, per - 1 - (deb ? 1 : 0), p, va, deb) - (deb ? p : 0);
  return reste * t;
};
simple("PMT", "nnnn?n?", vpm);
simple("FV", "nnnn?n?", vc_);
simple("PV", "nnnn?n?", (t: number, n: number, p: number, vc = 0, deb = 0) => (t ? -(vc + (p * (1 + t * deb) * ((1 + t) ** n - 1)) / t) / (1 + t) ** n : -(vc + p * n)));
simple("NPER", "nnnn?n?", (t: number, p: number, va: number, vc = 0, deb = 0) => {
  if (!t) return -(va + vc) / p;
  const q = p * (1 + t * deb);
  return fini(Math.log((q - vc * t) / (q + va * t)) / Math.log(1 + t));
});
simple("IPMT", "nnnnn?n?", interet);
simple("PPMT", "nnnnn?n?", (t: number, per: number, n: number, va: number, vc = 0, deb = 0) => vpm(t, n, va, vc, deb) - interet(t, per, n, va, vc, deb));
simple("RATE", "nnnn?n?n?", (n: number, p: number, va: number, vc = 0, deb = 0, x = 0.1) => {
  const f = (t: number) => vc_(t, n, p, va, deb) + vc;
  let [a, b] = [x, x * 1.1 + 1e-4];
  let [fa, fb] = [f(a), f(b)];
  for (let i = 0; i < 100; i++) {
    if (Math.abs(fb) < 1e-9 || fb === fa) break;
    [a, b, fa] = [b, b - (fb * (b - a)) / (fb - fa), fb];
    fb = f(b);
  }
  return fini(Math.abs(fb) < 1e-5 ? b : NaN);
});
simple("SLN", "nnn", (c: number, r: number, d: number) => (c - r) / d);

// ————— Loi normale
const phi = (z: number) => {
  // Série puis fraction continue : quinze chiffres exacts, bien plus qu'il n'en faut.
  if (Math.abs(z) > 6.5) {
    const s = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) / (Math.abs(z) + 1 / (Math.abs(z) + 2 / (Math.abs(z) + 3 / Math.abs(z))));
    return z > 0 ? 1 - s : s;
  }
  let t = z;
  let s = z;
  for (let i = 1; Math.abs(t) > 1e-17 && i < 300; i++) s += t *= (z * z) / (2 * i + 1);
  return 0.5 + (s * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI);
};
const densite = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
const phiInv = (p: number) => {
  if (p <= 0 || p >= 1) throw NOMBRE;
  let [a, b] = [-39, 39];
  for (let i = 0; i < 200 && b - a > 1e-15 * Math.max(1, Math.abs(a)); i++) {
    const m = (a + b) / 2;
    if (phi(m) < p) a = m;
    else b = m;
  }
  return (a + b) / 2;
};
simple("NORM.DIST NORMDIST", "nnnb", (x: number, m: number, s: number, cumul: boolean) => {
  if (s <= 0) throw NOMBRE;
  return cumul ? phi((x - m) / s) : densite((x - m) / s) / s;
});
simple("NORM.INV NORMINV", "nnn", (p: number, m: number, s: number) => m + s * phiInv(p));
simple("NORM.S.DIST", "nb", (z: number, c: boolean) => (c ? phi(z) : densite(z)));
simple("NORMSDIST", "n", phi);
simple("NORM.S.INV NORMSINV", "n", phiInv);
simple("STANDARDIZE", "nnn", (x: number, m: number, s: number) => (x - m) / s);
simple("CONCATENATE", "v*", (...v: Valeur[]) => v.map(versTexte).join(""));
