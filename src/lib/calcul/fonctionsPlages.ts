/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-FONCTIONS-PLAGES — Version 0.111.0 : les fonctions qui reçoivent des plages : totaux et
 * statistiques, NB.SI et ses cousines, recherches, tableaux dynamiques (voir §CALCUL-REGISTRE pour en ajouter).
 */
import { arrondi } from "../classeur/formats";
import { Valeur } from "../classeur/modele";
import { COLONNES_MAX, LIGNES_MAX } from "../classeur/refs";
import { large } from "./registre";
import { aJoker, chaque, cleValeur, comparer, Contexte, critere, Critere, DIV0, enMat, estMulti, etendre, garde, Mat, motif, NA, NOMBRE, nombres, OMIS, Ref, REFERENCE, seule, V, VALEUR, versLogique, versNombre, versTexte, VIDE } from "./valeurs";

// ————— Totaux et statistiques
const somme = (n: number[]) => {
  // Somme compensée (Neumaier) : 0,1 + 0,2 + 0,3 redonne bien 0,6.
  let s = 0;
  let c = 0;
  for (const x of n) {
    const t = s + x;
    c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
    s = t;
  }
  const r = s + c;
  return Number.isFinite(r) ? r : s;
};
const moyenne = (n: number[]) => {
  if (!n.length) throw DIV0;
  return somme(n) / n.length;
};
const ecarts = (n: number[]) => {
  const m = moyenne(n);
  return somme(n.map((x) => (x - m) ** 2));
};
const variance = (n: number[], echantillon: boolean) => {
  if (n.length < (echantillon ? 2 : 1)) throw DIV0;
  return ecarts(n) / (n.length - (echantillon ? 1 : 0));
};
const trie = (n: number[]) => n.slice().sort((a, b) => a - b);
const centile = (n: number[], p: number, exclu = false) => {
  if (!n.length || p < 0 || p > 1) throw NOMBRE;
  const t = trie(n);
  const r = exclu ? p * (t.length + 1) - 1 : p * (t.length - 1);
  if (r < 0 || r > t.length - 1) throw NOMBRE;
  const i = Math.floor(r);
  return i + 1 < t.length ? t[i] + (r - i) * (t[i + 1] - t[i]) : t[i];
};
const mediane = (n: number[]) => centile(n, 0.5);
const modes = (n: number[]) => {
  const vus = new Map<number, number>();
  for (const x of n) vus.set(x, (vus.get(x) ?? 0) + 1);
  const max = Math.max(0, ...vus.values());
  if (max < 2) throw NA;
  return [...vus].filter(([, k]) => k === max).map(([x]) => x);
};
const plusGrand = (n: number[]) => n.reduce((a, b) => (b > a ? b : a), n.length ? n[0] : 0);
const plusPetit = (n: number[]) => n.reduce((a, b) => (b < a ? b : a), n.length ? n[0] : 0);
const rangieme = (n: number[], k: number, grand: boolean) => {
  k = Math.ceil(k);
  if (k < 1 || k > n.length) throw NOMBRE;
  const t = trie(n);
  return grand ? t[t.length - k] : t[k - 1];
};
const STATS: Record<string, (n: number[]) => number> = {
  SUM: somme,
  AVERAGE: moyenne,
  MAX: plusGrand,
  MIN: plusPetit,
  PRODUCT: (n) => (n.length ? n.reduce((a, b) => a * b, 1) : 0),
  SUMSQ: (n) => somme(n.map((x) => x * x)),
  MEDIAN: mediane,
  "MODE MODE.SNGL": (n) => modes(n)[0],
  "STDEV STDEV.S": (n) => Math.sqrt(variance(n, true)),
  "STDEVP STDEV.P": (n) => Math.sqrt(variance(n, false)),
  "VAR VAR.S": (n) => variance(n, true),
  "VARP VAR.P": (n) => variance(n, false),
  DEVSQ: ecarts,
  AVEDEV: (n) => {
    const m = moyenne(n);
    return somme(n.map((x) => Math.abs(x - m))) / n.length;
  },
  GEOMEAN: (n) => {
    if (n.some((x) => x <= 0) || !n.length) throw NOMBRE;
    return Math.exp(somme(n.map(Math.log)) / n.length);
  },
  HARMEAN: (n) => {
    if (n.some((x) => x <= 0) || !n.length) throw NOMBRE;
    return n.length / somme(n.map((x) => 1 / x));
  },
  GCD: (n) => n.map(Math.trunc).reduce((a, b) => { while (b) [a, b] = [b, a % b]; return a; }, 0),
  LCM: (n) => n.map(Math.trunc).reduce((a, b) => {
    let [x, y] = [a, b];
    while (y) [x, y] = [y, x % y];
    return x ? (a * b) / x : 0;
  }, 1),
};
for (const [n, f] of Object.entries(STATS)) large(n, 1, 255, (a, x) => f(nombres(a, x)));
const compte = (a: V[], x: Contexte, quoi: (v: Valeur, direct: boolean) => boolean) => {
  let n = 0;
  chaque(a, x, (v, d) => {
    if (quoi(v, d)) n++;
  });
  return n;
};
large("COUNT", 1, 255, (a, x) => compte(a, x, (v, d) => typeof v === "number" || (d && v !== null && typeof garde(() => versNombre(v)) === "number")));
large("COUNTA", 1, 255, (a, x) => compte(a, x, (v, d) => v !== null || d));
large("COUNTBLANK", 1, 1, ([a], x) => {
  if (!(a instanceof Ref)) throw VALEUR;
  return a.h * a.w - compte([a], x, (v) => v !== null && v !== "");
});
const avecTextes = (a: V[], x: Contexte) => {
  const r: number[] = [];
  chaque(a, x, (v) => {
    if (v === null) return;
    if (typeof v === "object") throw v;
    r.push(typeof v === "number" ? v : v === true ? 1 : 0);
  });
  return r;
};
large("AVERAGEA", 1, 255, (a, x) => moyenne(avecTextes(a, x)));
large("MAXA", 1, 255, (a, x) => plusGrand(avecTextes(a, x)));
large("MINA", 1, 255, (a, x) => plusPetit(avecTextes(a, x)));
/** Un second argument qui peut être lui-même un tableau (GRANDE.VALEUR(A1:A9;{1;2;3})). */
const parK = (noms: string, f: (n: number[], k: number) => number) =>
  large(noms, 2, 2, ([a, k], x) => {
    const n = nombres([a], x);
    return estMulti(k) ? etendre([k], x, ([v]) => f(n, versNombre(v))) : f(n, versNombre(seule(k, x)));
  });
parK("LARGE", (n, k) => rangieme(n, k, true));
parK("SMALL", (n, k) => rangieme(n, k, false));
parK("PERCENTILE PERCENTILE.INC", (n, k) => centile(n, k));
parK("PERCENTILE.EXC", (n, k) => centile(n, k, true));
parK("QUARTILE QUARTILE.INC", (n, k) => centile(n, Math.trunc(k) / 4));
parK("QUARTILE.EXC", (n, k) => centile(n, Math.trunc(k) / 4, true));
parK("TRIMMEAN", (n, k) => {
  const c = Math.floor((n.length * k) / 2);
  return moyenne(trie(n).slice(c, n.length - c));
});
const rang = (moyen: boolean) => ([v, a, o]: V[], x: Contexte) => {
  const n = nombres([a], x);
  const croissant = o !== undefined && o !== OMIS && versNombre(seule(o, x)) !== 0;
  const un = (q: number) => {
    let avant = 0;
    let pareils = 0;
    for (const y of n) {
      if (y === q) pareils++;
      else if (croissant ? y < q : y > q) avant++;
    }
    if (!pareils) throw NA;
    return avant + 1 + (moyen ? (pareils - 1) / 2 : 0);
  };
  return estMulti(v) ? etendre([v], x, ([q]) => un(versNombre(q))) : un(versNombre(seule(v, x)));
};
large("RANK RANK.EQ", 2, 3, rang(false));
large("RANK.AVG", 2, 3, rang(true));
/** Deux séries lues ensemble : seules les paires de nombres comptent. */
const paires = (a: V, b: V, x: Contexte) => {
  const [m, n] = [enMat(a, x.m), enMat(b, x.m)];
  const p: number[] = [];
  const q: number[] = [];
  if (Math.max(m.d.length, n.d.length) === 0) throw NA;
  for (let i = 0; i < Math.min(m.d.length, n.d.length); i++) {
    const [u, v] = [m.d[i], n.d[i]];
    if (typeof u === "number" && typeof v === "number") {
      p.push(u);
      q.push(v);
    }
  }
  if (!p.length) throw DIV0;
  const [mp, mq] = [moyenne(p), moyenne(q)];
  return { n: p.length, mp, mq, pq: somme(p.map((v, i) => (v - mp) * (q[i] - mq))), pp: ecarts(p), qq: ecarts(q) };
};
const div = (a: number, b: number) => {
  if (!b) throw DIV0;
  return a / b;
};
large("CORREL PEARSON", 2, 2, ([a, b], x) => {
  const p = paires(a, b, x);
  return div(p.pq, Math.sqrt(p.pp * p.qq));
});
large("RSQ", 2, 2, ([a, b], x) => {
  const p = paires(a, b, x);
  return div(p.pq ** 2, p.pp * p.qq);
});
large("SLOPE", 2, 2, ([y, z], x) => {
  const p = paires(y, z, x);
  return div(p.pq, p.qq);
});
large("INTERCEPT", 2, 2, ([y, z], x) => {
  const p = paires(y, z, x);
  return p.mp - div(p.pq, p.qq) * p.mq;
});
large("FORECAST FORECAST.LINEAR", 3, 3, ([v, y, z], x) => {
  const p = paires(y, z, x);
  return p.mp + div(p.pq, p.qq) * (versNombre(seule(v, x)) - p.mq);
});
large("COVAR COVARIANCE.P", 2, 2, ([a, b], x) => {
  const p = paires(a, b, x);
  return p.pq / p.n;
});
large("COVARIANCE.S", 2, 2, ([a, b], x) => {
  const p = paires(a, b, x);
  return div(p.pq, p.n - 1);
});
large("SUMPRODUCT", 1, 255, (a, x) => {
  const ms = a.map((v) => enMat(v, x.m));
  // Des colonnes entières ne sont lues que jusqu'à la dernière ligne remplie : la plus longue l'emporte.
  const [h, w] = [Math.max(...ms.map((m) => m.h)), Math.max(...ms.map((m) => m.w))];
  a.forEach((v, i) => {
    const [vh, vw] = v instanceof Ref ? [v.h, v.w] : [ms[i].h, ms[i].w];
    const [r0h, r0w] = a[0] instanceof Ref ? [a[0].h, a[0].w] : [ms[0].h, ms[0].w];
    if (vh !== r0h || vw !== r0w) throw VALEUR;
  });
  const t: number[] = [];
  for (let l = 0; l < h; l++)
    for (let c = 0; c < w; c++) {
      let p = 1;
      for (const m of ms) {
        const v = l < m.h && c < m.w ? m.at(l, c) : null;
        if (v !== null && typeof v === "object") throw v;
        p *= typeof v === "number" ? v : 0;
      }
      t.push(p);
    }
  return somme(t);
}, { matricielle: true });
for (const [n, f] of [["SUMX2MY2", (a, b) => a * a - b * b], ["SUMX2PY2", (a, b) => a * a + b * b], ["SUMXMY2", (a, b) => (a - b) ** 2]] as [string, (a: number, b: number) => number][])
  large(n, 2, 2, ([a, b], x) => {
    const [m, q] = [enMat(a, x.m), enMat(b, x.m)];
    return somme(m.d.map((v, i) => (typeof v === "number" && typeof q.d[i] === "number" ? f(v, q.d[i] as number) : 0)));
  }, { matricielle: true });
const PAR_NUMERO = ["", "AVERAGE", "COUNT", "COUNTA", "MAX", "MIN", "PRODUCT", "STDEV STDEV.S", "STDEVP STDEV.P", "SUM", "VAR VAR.S", "VARP VAR.P", "MEDIAN", "MODE MODE.SNGL"];
/** Les valeurs visibles d'une plage : sans les lignes filtrées, ni les sous-totaux qu'elle contient déjà. */
const visibles = (a: V[], x: Contexte, cachees: boolean, sansErreur: boolean, sansTotaux: boolean) => {
  const r: Valeur[] = [];
  for (const v of a) {
    if (!(v instanceof Ref)) {
      r.push(...enMat(v, x.m).d.filter((y) => !sansErreur || y === null || typeof y !== "object"));
      continue;
    }
    const p = x.m.borner(v).p;
    for (let l = p.l1; l <= p.l2; l++) {
      if (x.m.ligneCachee(v.f, l, !cachees)) continue;
      for (let c = p.c1; c <= p.c2; c++) {
        if (sansTotaux && x.m.estTotal(v.f, l, c)) continue;
        const y = x.m.lire(v.f, l, c);
        if (sansErreur && y !== null && typeof y === "object") continue;
        r.push(y);
      }
    }
  }
  return new Mat(r.length, 1, r);
};
const total = (n: number, m: Mat, x: Contexte): V => {
  if (n === 2) return compte([m], x, (v) => typeof v === "number");
  if (n === 3) return compte([m], x, (v) => v !== null);
  if (!PAR_NUMERO[n]) throw VALEUR;
  return STATS[PAR_NUMERO[n]](nombres([m], x));
};
large("SUBTOTAL", 2, 255, ([n, ...a], x) => {
  const k = Math.trunc(versNombre(seule(n, x)));
  if (k % 100 > 11) throw VALEUR;
  return total(k % 100, visibles(a, x, k > 100, false, true), x);
});
large("AGGREGATE", 3, 255, ([n, o, ...a], x) => {
  const k = Math.trunc(versNombre(seule(n, x)));
  const op = Math.trunc(versNombre(seule(o, x)));
  const cachees = op === 1 || op === 3 || op === 5 || op === 7;
  const m = visibles(k > 13 ? [a[0]] : a, x, cachees, op === 2 || op === 3 || op === 6 || op === 7, op < 4);
  if (k <= 13) return total(k, m, x);
  const q = versNombre(seule(a[1], x));
  const v = nombres([m], x);
  const f = [(): number => rangieme(v, q, true), () => rangieme(v, q, false), () => centile(v, q), () => centile(v, q / 4), () => centile(v, q, true), () => centile(v, q / 4, true)][k - 14];
  if (!f) throw VALEUR;
  return f();
}, { matricielle: true });
large("FREQUENCY", 2, 2, ([a, b], x) => {
  const n = nombres([a], x);
  const bornes = trie(nombres([b], x));
  const r = new Array<Valeur>(bornes.length + 1).fill(0);
  for (const v of n) {
    const i = bornes.findIndex((y) => v <= y);
    (r[i < 0 ? bornes.length : i] as number)++;
  }
  return new Mat(r.length, 1, r);
}, { matricielle: true, multi: true });
large("MODE.MULT", 1, 255, (a, x) => {
  const r = modes(nombres(a, x));
  return new Mat(r.length, 1, r);
}, { matricielle: true, multi: true });
large("NPV", 2, 255, ([t, ...a], x) => {
  const k = versNombre(seule(t, x));
  return somme(nombres(a, x).map((v, i) => v / (1 + k) ** (i + 1)));
});
const racine = (f: (t: number) => number, x0: number) => {
  let x = x0;
  for (let i = 0; i < 200; i++) {
    const y = f(x);
    if (Math.abs(y) < 1e-9) return x;
    const d = (f(x + 1e-6) - y) / 1e-6;
    let z = x - y / d;
    if (z <= -1) z = (x - 1) / 2;
    if (!Number.isFinite(z)) break;
    if (Math.abs(z - x) < 1e-13) return z;
    x = z;
  }
  throw NOMBRE;
};
large("IRR", 1, 2, ([a, e], x) => {
  const n = nombres([a], x);
  return racine((t) => somme(n.map((v, i) => v / (1 + t) ** i)), e === undefined || e === OMIS ? 0.1 : versNombre(seule(e, x)));
});
const dates = (v: V, d: V, x: Contexte) => {
  const [n, j] = [nombres([v], x), nombres([d], x)];
  if (n.length !== j.length || !n.length) throw NOMBRE;
  return (t: number) => somme(n.map((y, i) => y / (1 + t) ** ((j[i] - j[0]) / 365)));
};
large("XNPV", 3, 3, ([t, v, d], x) => dates(v, d, x)(versNombre(seule(t, x))));
large("XIRR", 2, 3, ([v, d, e], x) => racine(dates(v, d, x), e === undefined || e === OMIS ? 0.1 : versNombre(seule(e, x))));

// ————— Logique et textes sur des plages
const logiques = (a: V[], x: Contexte) => {
  const r: boolean[] = [];
  chaque(a, x, (v, d) => {
    if (v !== null && typeof v === "object") throw v;
    if (d) r.push(versLogique(v));
    else if (typeof v === "boolean" || typeof v === "number") r.push(Boolean(v));
  });
  if (!r.length) throw VALEUR;
  return r;
};
large("AND", 1, 255, (a, x) => logiques(a, x).every(Boolean));
large("OR", 1, 255, (a, x) => logiques(a, x).some(Boolean));
large("XOR", 1, 255, (a, x) => logiques(a, x).filter(Boolean).length % 2 === 1);
const court = (t: string) => {
  if (t.length > 32767) throw VALEUR;
  return t;
};
large("CONCAT", 1, 255, (a, x) => {
  let r = "";
  chaque(a, x, (v) => {
    r += versTexte(v);
  });
  return court(r);
}, { matricielle: true });
large("TEXTJOIN", 3, 255, ([s, vides, ...a], x) => {
  const seps = enMat(s, x.m).d.map(versTexte);
  const sansVides = versLogique(seule(vides, x));
  const r: string[] = [];
  chaque(a, x, (v) => {
    const t = versTexte(v);
    if (t || !sansVides) r.push(t);
  });
  return court(r.reduce((t, y, i) => t + (i ? seps[(i - 1) % seps.length] : "") + y, ""));
}, { matricielle: true });
large("ARRAYTOTEXT", 1, 2, ([a], x) => enMat(a, x.m).d.map(versTexte).join("; "), { matricielle: true });

// ————— §CALCUL-SI-ENS — NB.SI, SOMME.SI.ENS et leurs cousines
function retenus(plages: Ref[], criteres: Critere[], x: Contexte, fn: (l: number, c: number) => void): void {
  const p0 = plages[0];
  if (plages.some((p) => p.h !== p0.h || p.w !== p0.w)) throw VALEUR;
  // Une égalité sur une seule colonne : l'index donne tout de suite les lignes, le reste se vérifie.
  const i0 = p0.w === 1 ? criteres.findIndex((c) => c.egal !== undefined) : -1;
  const bon = (l: number, c: number, sauf: number) => {
    for (let i = 0; i < plages.length; i++) if (i !== sauf && !criteres[i].test(x.m.lire(plages[i].f, plages[i].p.l1 + l, plages[i].p.c1 + c))) return false;
    return true;
  };
  if (i0 >= 0) {
    const e = criteres[i0].egal!;
    const { rangs } = x.m.index(plages[i0]);
    const listes = (typeof e === "number" ? [rangs.get(`n${e}`), rangs.get(`x${e}`)] : [rangs.get(`t${e}`)]).filter((r) => r !== undefined);
    const tous = listes.length === 2 ? [...listes[0], ...listes[1]].sort((a, b) => a - b) : (listes[0] ?? []);
    for (const l of tous) if (bon(l, 0, i0)) fn(l, 0);
    return;
  }
  // Une case vide peut convenir (« <>fait ») : on ne s'arrête alors qu'à la fin de la plage voulue.
  const vide = criteres.every((c) => c.test(null));
  const b = plages.map((p) => x.m.borner(p));
  const h = vide ? p0.h : Math.max(...b.map((p) => p.h));
  const w = vide ? p0.w : Math.max(...b.map((p) => p.w));
  for (let l = 0; l < h; l++) for (let c = 0; c < w; c++) if (bon(l, c, -1)) fn(l, c);
}
const enRef = (v: V): Ref => {
  if (!(v instanceof Ref)) throw VALEUR;
  return v;
};
/** Un critère peut être un tableau (NB.SI(A:A;B2:B9)) : on rend alors un tableau. */
function parCriteres(paires: V[], x: Contexte, un: (plages: Ref[], criteres: Critere[]) => Valeur): V {
  if (paires.length % 2) throw VALEUR;
  const plages = paires.filter((_, i) => i % 2 === 0).map(enRef);
  const cs = paires.filter((_, i) => i % 2 === 1);
  if (cs.some(estMulti)) return etendre(cs, x, (v) => un(plages, v.map(critere)));
  return un(plages, cs.map((c) => critere(seule(c, x))));
}
const compter = (plages: Ref[], cs: Critere[], x: Contexte) => {
  let n = 0;
  retenus(plages, cs, x, () => n++);
  return n;
};
large("COUNTIF", 2, 2, (a, x) => parCriteres(a, x, (p, c) => compter(p, c, x)));
large("COUNTIFS", 2, 254, (a, x) => parCriteres(a, x, (p, c) => compter(p, c, x)));
const valeursSi = (cible: Ref, plages: Ref[], cs: Critere[], x: Contexte) => {
  const r: number[] = [];
  retenus(plages, cs, x, (l, c) => {
    const v = x.m.lire(cible.f, cible.p.l1 + l, cible.p.c1 + c);
    if (typeof v === "number") r.push(v);
    else if (v !== null && typeof v === "object") throw v;
  });
  return r;
};
const SI: [string, string, (n: number[]) => number][] = [["SUMIF", "SUMIFS", somme], ["AVERAGEIF", "AVERAGEIFS", moyenne]];
for (const [un, plusieurs, f] of SI) {
  large(un, 2, 3, ([p, c, s], x) => {
    const plage = enRef(p);
    const d = s === undefined || s === OMIS ? plage : enRef(s);
    const cible = new Ref(d.f, { l1: d.p.l1, c1: d.p.c1, l2: Math.min(LIGNES_MAX - 1, d.p.l1 + plage.h - 1), c2: Math.min(COLONNES_MAX - 1, d.p.c1 + plage.w - 1) });
    return parCriteres([p, c], x, (ps, cs) => f(valeursSi(cible, ps, cs, x)));
  });
  large(plusieurs, 3, 255, ([s, ...a], x) => parCriteres(a, x, (ps, cs) => memeTaille(enRef(s), ps[0]) && f(valeursSi(enRef(s), ps, cs, x))));
}
const memeTaille = (a: Ref, b: Ref): true => {
  if (a.h !== b.h || a.w !== b.w) throw VALEUR;
  return true;
};
large("MAXIFS", 3, 255, ([s, ...a], x) => parCriteres(a, x, (ps, cs) => memeTaille(enRef(s), ps[0]) && plusGrand(valeursSi(enRef(s), ps, cs, x))));
large("MINIFS", 3, 255, ([s, ...a], x) => parCriteres(a, x, (ps, cs) => memeTaille(enRef(s), ps[0]) && plusPetit(valeursSi(enRef(s), ps, cs, x))));

// ————— §CALCUL-RECHERCHES
/** Une ligne ou une colonne où chercher. */
interface Suite {
  n: number;
  lire: (i: number) => Valeur;
  ref?: Ref;
  vertical: boolean;
}
function suite(v: V, x: Contexte): Suite {
  if (v instanceof Ref) {
    if (v.h > 1 && v.w > 1) throw VALEUR;
    const b = x.m.borner(v);
    const { l1, c1 } = v.p;
    const vertical = v.w === 1;
    return { n: vertical ? b.h : b.w, lire: vertical ? (i) => x.m.lire(v.f, l1 + i, c1) : (i) => x.m.lire(v.f, l1, c1 + i), ref: vertical ? v : undefined, vertical };
  }
  const m = enMat(v, x.m);
  if (m.h > 1 && m.w > 1) throw VALEUR;
  return { n: m.d.length, lire: (i) => m.d[i], vertical: m.w === 1 };
}
const memeType = (a: Valeur, b: Valeur) => typeof a === typeof b && a !== null && typeof a !== "object";
/** Le rang où se trouve `q`, ou -1. mode : 0 exact, -1 ou le plus petit suivant, 1 ou le plus grand suivant, 2 jokers. */
function chercher(q: Valeur, s: Suite, x: Contexte, mode: number, sens: number): number {
  if (q !== null && typeof q === "object") throw q;
  if (q === null) q = mode === 2 ? "" : 0;
  if (mode === 2 && typeof q === "string" && aJoker(q)) {
    const re = motif(q);
    for (let k = 0; k < s.n; k++) {
      const i = sens < 0 ? s.n - 1 - k : k;
      const v = s.lire(i);
      if (typeof v === "string" && re.test(v)) return i;
    }
    return -1;
  }
  if (s.ref) {
    const r = x.m.index(s.ref).rangs.get(cleValeur(q));
    if (r) return sens < 0 ? r[r.length - 1] : r[0];
  } else {
    const k0 = cleValeur(q);
    for (let k = 0; k < s.n; k++) {
      const i = sens < 0 ? s.n - 1 - k : k;
      if (cleValeur(s.lire(i)) === k0) return i;
    }
  }
  if (mode !== 1 && mode !== -1) return -1;
  let mieux = -1;
  let v0: Valeur = null;
  for (let k = 0; k < s.n; k++) {
    const i = sens < 0 ? s.n - 1 - k : k;
    const v = s.lire(i);
    if (!memeType(v, q)) continue;
    const c = comparer(v, q);
    if ((mode < 0 ? c < 0 : c > 0) && (mieux < 0 || (mode < 0 ? comparer(v, v0) > 0 : comparer(v, v0) < 0))) {
      mieux = i;
      v0 = v;
    }
  }
  return mieux;
}
/** Dans une liste triée : la dernière valeur qui ne dépasse pas `q` (RECHERCHEV en « VRAI », EQUIV en 1), ou -1. */
function approcher(q: Valeur, s: Suite, decroissant = false): number {
  if (q !== null && typeof q === "object") throw q;
  if (q === null) q = 0;
  let r = -1;
  for (let i = 0; i < s.n; i++) {
    const v = s.lire(i);
    if (!memeType(v, q)) continue;
    const c = comparer(v, q);
    if (decroissant ? c < 0 : c > 0) break;
    r = i;
  }
  return r;
}
const option = (v: V | undefined, x: Contexte, d: number) => (v === undefined || v === OMIS ? d : Math.trunc(versNombre(seule(v, x))));
large("XMATCH", 2, 4, ([q, ou, mode, sens], x) => {
  const s = suite(ou, x);
  const [m, d] = [option(mode, x, 0), option(sens, x, 1)];
  const un = (v: Valeur) => {
    const i = chercher(v, s, x, m, d);
    if (i < 0) throw NA;
    return i + 1;
  };
  return estMulti(q) ? etendre([q], x, ([v]) => un(v)) : un(seule(q, x));
});
large("MATCH", 2, 3, ([q, ou, mode], x) => {
  const s = suite(ou, x);
  const m = option(mode, x, 1);
  const un = (v: Valeur) => {
    const i = m === 0 ? chercher(v, s, x, 2, 1) : approcher(v, s, m < 0);
    if (i < 0) throw NA;
    return i + 1;
  };
  return estMulti(q) ? etendre([q], x, ([v]) => un(v)) : un(seule(q, x));
});
large("XLOOKUP", 3, 6, ([q, ou, retour, absent, mode, sens], x) => {
  const s = suite(ou, x);
  const [m, d] = [option(mode, x, 0), option(sens, x, 1)];
  const rm = retour instanceof Ref ? null : enMat(retour, x.m);
  const [rh, rw] = retour instanceof Ref ? [retour.h, retour.w] : [rm!.h, rm!.w];
  const long = s.vertical ? rh : rw;
  if (ou instanceof Ref ? long !== (s.vertical ? ou.h : ou.w) : long !== s.n) throw VALEUR;
  const rendre = (i: number): V => {
    if (retour instanceof Ref) {
      const p = retour.p;
      return new Ref(retour.f, s.vertical ? { l1: p.l1 + i, l2: p.l1 + i, c1: p.c1, c2: p.c2 } : { l1: p.l1, l2: p.l2, c1: p.c1 + i, c2: p.c1 + i });
    }
    return s.vertical ? new Mat(1, rw, rm!.d.slice(i * rw, (i + 1) * rw)) : new Mat(rh, 1, Array.from({ length: rh }, (_, l) => rm!.at(l, i)));
  };
  const un = (v: Valeur): V => {
    const i = chercher(v, s, x, m, d);
    if (i >= 0) return rendre(i);
    if (absent === undefined || absent === OMIS) return NA;
    return absent;
  };
  return estMulti(q) ? etendre([q], x, ([v]) => seule(un(v), x)) : un(seule(q, x));
});
const colonneOuLigne = (vertical: boolean) => ([q, t, k, proche]: V[], x: Contexte): V => {
  const m = t instanceof Ref ? null : enMat(t, x.m);
  const [h, w] = t instanceof Ref ? [t.h, t.w] : [m!.h, m!.w];
  const s = suite(t instanceof Ref ? new Ref(t.f, vertical ? { ...t.p, c2: t.p.c1 } : { ...t.p, l2: t.p.l1 }) : vertical ? new Mat(h, 1, Array.from({ length: h }, (_, l) => m!.at(l, 0))) : new Mat(1, w, m!.d.slice(0, w)), x);
  const exact = proche !== undefined && (proche === OMIS || !versLogique(seule(proche, x)));
  const un = (v: Valeur, kv: Valeur): Valeur => {
    const n = Math.trunc(versNombre(kv));
    if (n < 1) throw VALEUR;
    if (n > (vertical ? w : h)) throw REFERENCE;
    const i = exact ? chercher(v, s, x, 2, 1) : approcher(v, s);
    if (i < 0) throw NA;
    if (t instanceof Ref) return vertical ? x.m.lire(t.f, t.p.l1 + i, t.p.c1 + n - 1) : x.m.lire(t.f, t.p.l1 + n - 1, t.p.c1 + i);
    return vertical ? m!.at(i, n - 1) : m!.at(n - 1, i);
  };
  return estMulti(q) || estMulti(k) ? etendre([q, k], x, ([v, n]) => un(v, n)) : un(seule(q, x), seule(k, x));
};
large("VLOOKUP", 3, 4, colonneOuLigne(true));
large("HLOOKUP", 3, 4, colonneOuLigne(false));
large("LOOKUP", 2, 3, ([q, ou, retour], x) => {
  const m = enMat(ou, x.m);
  // Une seule plage : on cherche dans sa première colonne (ou ligne) et l'on rend la dernière.
  const vertical = m.h >= m.w;
  const [n, w] = [m.h, m.w];
  const s: Suite = { n: vertical ? n : w, lire: vertical ? (i) => m.at(i, 0) : (i) => m.at(0, i), vertical };
  const r = retour === undefined ? null : enMat(retour, x.m);
  const un = (v: Valeur) => {
    const i = approcher(v, s);
    if (i < 0) throw NA;
    return r ? r.d[i] : vertical ? m.at(i, w - 1) : m.at(n - 1, i);
  };
  return estMulti(q) ? etendre([q], x, ([v]) => un(v)) : un(seule(q, x));
}, { matricielle: true });

// ————— §CALCUL-DYNAMIQUES — Les fonctions qui remplissent plusieurs cases
const D = { matricielle: true, multi: true };
const lignes = (m: Mat): Valeur[][] => Array.from({ length: m.h }, (_, l) => m.d.slice(l * m.w, (l + 1) * m.w));
const deLignes = (r: Valeur[][]): Mat => {
  if (!r.length || !r[0].length) throw VIDE;
  return new Mat(r.length, r[0].length, r.flat());
};
const retourner = (m: Mat) => new Mat(m.w, m.h, Array.from({ length: m.d.length }, (_, i) => m.at(i % m.h, Math.floor(i / m.h))));
large("TRANSPOSE", 1, 1, ([a], x) => retourner(enMat(a, x.m)), D);
large("FILTER", 2, 3, ([a, c, sinon], x) => {
  const m = enMat(a, x.m);
  const k = enMat(c, x.m);
  const parLigne = k.w === 1 && (k.h !== 1 || m.h === 1);
  const vrai = (i: number) => {
    const v = k.d[i] ?? null;
    if (v !== null && typeof v === "object") throw v;
    return typeof v === "string" ? versLogique(v) : Boolean(v);
  };
  if (!parLigne && k.h !== 1) throw VALEUR;
  if (c instanceof Mat && a instanceof Ref === false && k.d.length !== (parLigne ? m.h : m.w)) throw VALEUR;
  const r = parLigne ? lignes(m).filter((_, i) => vrai(i)) : lignes(retourner(m)).filter((_, i) => vrai(i));
  if (!r.length) {
    if (sinon === undefined || sinon === OMIS) throw VIDE;
    return sinon;
  }
  return parLigne ? deLignes(r) : retourner(deLignes(r));
}, D);
const ordreVide = (a: Valeur, b: Valeur, s: number) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : s * comparer(a, b));
large("SORT", 1, 4, ([a, k, s, col], x) => {
  const parCol = col !== undefined && col !== OMIS && versLogique(seule(col, x));
  const m0 = enMat(a, x.m);
  const m = parCol ? retourner(m0) : m0;
  const ks = k === undefined || k === OMIS ? [1] : enMat(k, x.m).d.map(versNombre);
  const ss = s === undefined || s === OMIS ? [1] : enMat(s, x.m).d.map(versNombre);
  if (ks.some((n) => n < 1 || n > m.w)) throw VALEUR;
  const r = deLignes(lignes(m).sort((p, q) => {
    for (let i = 0; i < ks.length; i++) {
      const o = ordreVide(p[ks[i] - 1], q[ks[i] - 1], ss[i] ?? ss[0]);
      if (o) return o;
    }
    return 0;
  }));
  return parCol ? retourner(r) : r;
}, D);
large("SORTBY", 2, 255, ([a, ...par], x) => {
  const m = enMat(a, x.m);
  const cles: { d: Valeur[]; s: number }[] = [];
  for (let i = 0; i < par.length; i += 2) cles.push({ d: enMat(par[i], x.m).d, s: option(par[i + 1], x, 1) });
  const vertical = cles[0].d.length === m.h;
  const t = vertical ? m : retourner(m);
  if (cles.some((c) => c.d.length !== t.h)) throw VALEUR;
  const r = deLignes(lignes(t).map((l, i) => ({ l, i })).sort((p, q) => {
    for (const c of cles) {
      const o = ordreVide(c.d[p.i], c.d[q.i], c.s);
      if (o) return o;
    }
    return p.i - q.i;
  }).map((o) => o.l));
  return vertical ? r : retourner(r);
}, D);
large("UNIQUE", 1, 3, ([a, col, seules], x) => {
  const parCol = col !== undefined && col !== OMIS && versLogique(seule(col, x));
  const m = enMat(a, x.m);
  const ls = lignes(parCol ? retourner(m) : m);
  const n = new Map<string, number>();
  const cles = ls.map((l) => l.map(cleValeur).join("\u0001"));
  for (const k of cles) n.set(k, (n.get(k) ?? 0) + 1);
  const une = seules !== undefined && seules !== OMIS && versLogique(seule(seules, x));
  const vus = new Set<string>();
  const r = deLignes(ls.filter((_, i) => (une ? n.get(cles[i]) === 1 : !vus.has(cles[i]) && vus.add(cles[i]))));
  return parCol ? retourner(r) : r;
}, D);
const taille = (h: number, w: number) => {
  if (h < 1 || w < 1 || h * w > 1000000) throw VALEUR;
  return [h, w];
};
large("SEQUENCE", 1, 4, ([h0, w0, d, p], x) => {
  const [h, w] = taille(option(h0, x, 1), option(w0, x, 1));
  const [deb, pas] = ([d, p] as V[]).map((v) => (v === undefined || v === OMIS ? 1 : versNombre(seule(v, x))));
  return new Mat(h, w, Array.from({ length: h * w }, (_, i) => arrondi(deb + i * pas, 12)));
}, D);
large("RANDARRAY", 0, 5, ([h0, w0, a, b, ent], x) => {
  const [h, w] = taille(option(h0, x, 1), option(w0, x, 1));
  const [mi, ma] = ([a, b] as V[]).map((v, i) => (v === undefined || v === OMIS ? i : versNombre(seule(v, x))));
  const entier = ent !== undefined && ent !== OMIS && versLogique(seule(ent, x));
  return new Mat(h, w, Array.from({ length: h * w }, () => (entier ? mi + Math.floor(Math.random() * (ma - mi + 1)) : mi + Math.random() * (ma - mi))));
}, { ...D, volatile: true });
const tranche = (n: number, k: number, garder: boolean): [number, number] => {
  const r: [number, number] = garder ? (k >= 0 ? [0, Math.min(n, k)] : [Math.max(0, n + k), n]) : k >= 0 ? [Math.min(n, k), n] : [0, Math.max(0, n + k)];
  if (r[0] >= r[1]) throw VIDE;
  return r;
};
for (const [nom, garder] of [["TAKE", true], ["DROP", false]] as [string, boolean][])
  large(nom, 2, 3, ([a, h, w], x) => {
    const m = enMat(a, x.m);
    const [l1, l2] = h === OMIS ? [0, m.h] : tranche(m.h, option(h, x, 0), garder);
    const [c1, c2] = w === undefined || w === OMIS ? [0, m.w] : tranche(m.w, option(w, x, 0), garder);
    return deLignes(lignes(m).slice(l1, l2).map((l) => l.slice(c1, c2)));
  }, D);
const choisir = (m: Mat, ks: V[], x: Contexte) =>
  deLignes(ks.flatMap((k) => enMat(k, x.m).d.map(versNombre)).map((k) => {
    const i = k < 0 ? m.h + Math.trunc(k) : Math.trunc(k) - 1;
    if (!k || i < 0 || i >= m.h) throw VALEUR;
    return lignes(m)[i];
  }));
large("CHOOSEROWS", 2, 255, ([a, ...ks], x) => choisir(enMat(a, x.m), ks, x), D);
large("CHOOSECOLS", 2, 255, ([a, ...ks], x) => retourner(choisir(retourner(enMat(a, x.m)), ks, x)), D);
const empiler = (ms: Mat[]) => {
  const w = Math.max(...ms.map((m) => m.w));
  return deLignes(ms.flatMap((m) => lignes(m).map((l) => (l.length < w ? [...l, ...new Array<Valeur>(w - l.length).fill(NA)] : l))));
};
large("VSTACK", 1, 254, (a, x) => empiler(a.map((v) => enMat(v, x.m))), D);
large("HSTACK", 1, 254, (a, x) => retourner(empiler(a.map((v) => retourner(enMat(v, x.m))))), D);
const aplatir = ([a, ignorer, col]: V[], x: Contexte) => {
  const m = enMat(a, x.m);
  const i = option(ignorer, x, 0);
  const d = (col !== undefined && col !== OMIS && versLogique(seule(col, x)) ? retourner(m) : m).d;
  return d.filter((v) => !((i === 1 || i === 3) && v === null) && !(i >= 2 && v !== null && typeof v === "object"));
};
large("TOCOL", 1, 3, (a, x) => deLignes(aplatir(a, x).map((v) => [v])), D);
large("TOROW", 1, 3, (a, x) => deLignes([aplatir(a, x)]), D);
const couper = ([a, n, plus]: V[], x: Contexte) => {
  const d = enMat(a, x.m).d.slice();
  const k = option(n, x, 1);
  if (k < 1) throw NOMBRE;
  const complement = plus === undefined || plus === OMIS ? NA : seule(plus, x);
  while (d.length % k) d.push(complement);
  return new Mat(d.length / k, k, d);
};
large("WRAPROWS", 2, 3, couper, D);
large("WRAPCOLS", 2, 3, (a, x) => retourner(couper(a, x)), D);
large("EXPAND", 2, 4, ([a, h0, w0, plus], x) => {
  const m = enMat(a, x.m);
  const [h, w] = [option(h0, x, m.h), option(w0, x, m.w)];
  if (h < m.h || w < m.w) throw VALEUR;
  taille(h, w);
  const c = plus === undefined || plus === OMIS ? NA : seule(plus, x);
  return new Mat(h, w, Array.from({ length: h * w }, (_, i) => (Math.floor(i / w) < m.h && i % w < m.w ? m.at(Math.floor(i / w), i % w) : c)));
}, D);
large("TEXTSPLIT", 2, 6, ([t, col, lig, vides, casse, plus], x) => {
  const sans = vides !== undefined && vides !== OMIS && versLogique(seule(vides, x));
  const insensible = option(casse, x, 0) === 1;
  const decoupe = (s: string, par: V | undefined) => {
    if (par === undefined || par === OMIS) return [s];
    const seps = enMat(par, x.m).d.map(versTexte).filter(Boolean);
    if (!seps.length) throw VALEUR;
    const re = new RegExp(seps.map((y) => y.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")).join("|"), insensible ? "giu" : "gu");
    const r = s.split(re);
    return sans ? r.filter(Boolean) : r;
  };
  const r = decoupe(versTexte(seule(t, x)), lig).map((l) => decoupe(l, col) as Valeur[]);
  const w = Math.max(...r.map((l) => l.length));
  const c = plus === undefined || plus === OMIS ? NA : seule(plus, x);
  return deLignes(r.map((l) => [...l, ...new Array<Valeur>(w - l.length).fill(c)]));
}, D);
large("MMULT", 2, 2, ([a, b], x) => {
  const [m, n] = [enMat(a, x.m), enMat(b, x.m)];
  if (m.w !== n.h) throw VALEUR;
  return new Mat(m.h, n.w, Array.from({ length: m.h * n.w }, (_, i) => {
    let s = 0;
    for (let k = 0; k < m.w; k++) s += versNombre(m.at(Math.floor(i / n.w), k)) * versNombre(n.at(k, i % n.w));
    return s;
  }));
}, D);
large("MUNIT", 1, 1, ([a], x) => {
  const [n] = taille(option(a, x, 1), 1);
  return new Mat(n, n, Array.from({ length: n * n }, (_, i) => (i % (n + 1) ? 0 : 1)));
}, D);
/** Déterminant et matrice inverse, par pivots de Gauss. */
const gauss = (m: Mat) => {
  if (m.h !== m.w) throw VALEUR;
  const n = m.h;
  const a = lignes(m).map((l, i) => [...l.map(versNombre), ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(a[l][c]) > Math.abs(a[p][c])) p = l;
    if (Math.abs(a[p][c]) < 1e-14) return { det: 0, inv: null };
    if (p !== c) {
      [a[p], a[c]] = [a[c], a[p]];
      det = -det;
    }
    const k = a[c][c];
    det *= k;
    a[c] = a[c].map((v) => v / k);
    for (let l = 0; l < n; l++) if (l !== c && a[l][c]) a[l] = a[l].map((v, j) => v - a[l][c] * a[c][j]);
  }
  return { det, inv: a.map((l) => l.slice(n)) };
};
large("MDETERM", 1, 1, ([a], x) => gauss(enMat(a, x.m)).det, { matricielle: true });
large("MINVERSE", 1, 1, ([a], x) => {
  const { inv } = gauss(enMat(a, x.m));
  if (!inv) throw NOMBRE;
  return deLignes(inv);
}, D);

// ————— Jours ouvrés
const semaine = (n: number) => (((Math.floor(n) - 2) % 7) + 7) % 7; // lundi = 0
const FINS = ["", "0000011", "1000001", "1100000", "0110000", "0011000", "0001100", "0000110"];
const chomes = (v: V | undefined, x: Contexte): string => {
  if (v === undefined || v === OMIS) return FINS[1];
  const s = seule(v, x);
  if (typeof s === "string") {
    if (!/^[01]{7}$/.test(s) || s === "1111111") throw VALEUR;
    return s;
  }
  const n = versNombre(s);
  if (n >= 11 && n <= 17) return Array.from({ length: 7 }, (_, i) => (i === (n - 11 + 6) % 7 ? "1" : "0")).join("");
  if (!FINS[n]) throw NOMBRE;
  return FINS[n];
};
const feries = (v: V | undefined, x: Contexte) => new Set(v === undefined || v === OMIS ? [] : nombres([v], x).map(Math.floor));
const ouvres = (a: V, b: V, w: V | undefined, f: V | undefined, x: Contexte) => {
  const [d, e] = ([a, b] as V[]).map((v) => Math.floor(versNombre(seule(v, x))));
  const [s, j] = [chomes(w, x), feries(f, x)];
  let n = 0;
  for (let i = Math.min(d, e); i <= Math.max(d, e); i++) if (s[semaine(i)] === "0" && !j.has(i)) n++;
  return d <= e ? n : -n;
};
large("NETWORKDAYS", 2, 3, ([a, b, f], x) => ouvres(a, b, undefined, f, x));
large("NETWORKDAYS.INTL", 2, 4, ([a, b, w, f], x) => ouvres(a, b, w, f, x));
const apres = (a: V, k: V, w: V | undefined, f: V | undefined, x: Contexte) => {
  let d = Math.floor(versNombre(seule(a, x)));
  let n = Math.trunc(versNombre(seule(k, x)));
  const [s, j] = [chomes(w, x), feries(f, x)];
  const pas = n < 0 ? -1 : 1;
  for (n = Math.abs(n); n > 0; ) {
    d += pas;
    if (d < 0) throw NOMBRE;
    if (s[semaine(d)] === "0" && !j.has(d)) n--;
  }
  return d;
};
large("WORKDAY", 2, 3, ([a, k, f], x) => apres(a, k, undefined, f, x));
large("WORKDAY.INTL", 2, 4, ([a, k, w, f], x) => apres(a, k, w, f, x));
large("TODAY", 0, 0, (_, x) => Math.floor(x.m.maintenant), { volatile: true });
large("NOW", 0, 0, (_, x) => x.m.maintenant, { volatile: true });

// ————— Adresses et informations
const deRef = (v: V | undefined, x: Contexte): Ref => (v === undefined ? new Ref(x.f, { l1: x.l, l2: x.l, c1: x.c, c2: x.c }) : enRef(v));
large("ROW", 0, 1, ([a], x) => {
  const r = deRef(a, x);
  return r.h === 1 ? r.p.l1 + 1 : new Mat(Math.min(r.h, 100000), 1, Array.from({ length: Math.min(r.h, 100000) }, (_, i) => r.p.l1 + 1 + i));
});
large("COLUMN", 0, 1, ([a], x) => {
  const r = deRef(a, x);
  return r.w === 1 ? r.p.c1 + 1 : new Mat(1, r.w, Array.from({ length: r.w }, (_, i) => r.p.c1 + 1 + i));
});
large("ROWS", 1, 1, ([a], x) => (a instanceof Ref ? a.h : enMat(a, x.m).h), { matricielle: true });
large("COLUMNS", 1, 1, ([a], x) => (a instanceof Ref ? a.w : enMat(a, x.m).w), { matricielle: true });
large("SHEET", 0, 1, ([a], x) => {
  const f = a instanceof Ref ? a.f : a === undefined ? x.f : x.m.feuille(versTexte(seule(a, x)));
  if (!f) throw NA;
  return x.m.cl.feuilles.indexOf(f) + 1;
});
large("SHEETS", 0, 0, (_, x) => x.m.cl.feuilles.length);
large("ISREF", 1, 1, ([a]) => a instanceof Ref);
large("TYPE", 1, 1, ([a], x) => {
  if (estMulti(a)) return 64;
  const v = seule(a, x);
  return typeof v === "number" || v === null ? 1 : typeof v === "string" ? 2 : typeof v === "boolean" ? 4 : 16;
});
large("INDEX", 2, 4, ([a, l0, c0], x) => {
  const [h, w] = a instanceof Ref ? [a.h, a.w] : [enMat(a, x.m).h, enMat(a, x.m).w];
  // Un seul rang sur une ligne : il désigne la colonne.
  const seulRang = c0 === undefined;
  const un = (lv: Valeur, cv: Valeur): V => {
    let l = Math.trunc(versNombre(lv));
    let c = Math.trunc(versNombre(cv));
    if (seulRang && h === 1 && w > 1) [l, c] = [1, l];
    else if (seulRang && w === 1) c = 1;
    if (l < 0 || c < 0) throw VALEUR;
    if (l > h || c > w) throw REFERENCE;
    if (a instanceof Ref) {
      const p = a.p;
      return new Ref(a.f, { l1: l ? p.l1 + l - 1 : p.l1, l2: l ? p.l1 + l - 1 : p.l2, c1: c ? p.c1 + c - 1 : p.c1, c2: c ? p.c1 + c - 1 : p.c2 });
    }
    const m = enMat(a, x.m);
    if (l && c) return m.at(l - 1, c - 1);
    if (!l && !c) return m;
    return l ? new Mat(1, w, lignes(m)[l - 1]) : new Mat(h, 1, lignes(m).map((y) => y[c - 1]));
  };
  const c1: V = c0 === undefined || c0 === OMIS ? 0 : c0;
  const l1: V = l0 === OMIS ? 0 : l0;
  if (estMulti(l1) || estMulti(c1)) return etendre([l1, c1], x, ([p, q]) => seule(un(p, q), x));
  return un(seule(l1, x), seule(c1, x));
});
large("OFFSET", 3, 5, ([a, dl, dc, h0, w0], x) => {
  const r = enRef(a);
  const [l, c] = [r.p.l1 + option(dl, x, 0), r.p.c1 + option(dc, x, 0)];
  const [h, w] = [option(h0, x, r.h), option(w0, x, r.w)];
  if (!h || !w) throw REFERENCE;
  const p = { l1: h > 0 ? l : l + h + 1, l2: h > 0 ? l + h - 1 : l, c1: w > 0 ? c : c + w + 1, c2: w > 0 ? c + w - 1 : c };
  if (p.l1 < 0 || p.c1 < 0 || p.l2 >= LIGNES_MAX || p.c2 >= COLONNES_MAX) throw REFERENCE;
  return new Ref(r.f, p);
}, { volatile: true });
large(":", 2, 2, ([a, b]) => {
  const [p, q] = [enRef(a), enRef(b)];
  if (p.f !== q.f) throw VALEUR;
  return new Ref(p.f, { l1: Math.min(p.p.l1, q.p.l1), l2: Math.max(p.p.l2, q.p.l2), c1: Math.min(p.p.c1, q.p.c1), c2: Math.max(p.p.c2, q.p.c2) });
});
