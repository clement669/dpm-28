/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-EVALUER — Version 0.111.0 : le résultat d'une formule, lue comme un arbre (§CALCUL-ARBRE).
 *
 * `mat` dit si la formule peut remplir plusieurs cases : alors « A1:A9*2 » donne neuf valeurs. Sinon, une plage
 * là où il faut une valeur se réduit à la case de la même ligne (ce qu'Excel note « @ »).
 */
import { estErreur, Valeur } from "../classeur/modele";
import { viser } from "../classeur/tableaux";
import { Arbre, FormuleFausse, lireFormule } from "./ast";
import "./fonctionsPlages";
import "./fonctionsSimples";
import { FONCTIONS, Fonction, large, paresseuse } from "./registre";
import { comparer, Contexte, DIV0, enMat, err, estMulti, etendre, garde, Lambda, Mat, NA, NOM, NOMBRE, OMIS, Ref, REFERENCE, seule, V, VALEUR, versLogique, versNombre, versTexte } from "./valeurs";

function operer(o: string, a: Valeur, b: Valeur): Valeur {
  if (a !== null && typeof a === "object") throw a;
  if (b !== null && typeof b === "object") throw b;
  switch (o) {
    case "&":
      return versTexte(a) + versTexte(b);
    case "=":
      return comparer(a, b) === 0;
    case "<>":
      return comparer(a, b) !== 0;
    case "<":
      return comparer(a, b) < 0;
    case ">":
      return comparer(a, b) > 0;
    case "<=":
      return comparer(a, b) <= 0;
    case ">=":
      return comparer(a, b) >= 0;
  }
  const x = versNombre(a);
  const y = versNombre(b);
  let r: number;
  switch (o) {
    case "+":
    case "-":
      r = o === "+" ? x + y : x - y;
      // 0,3 - 0,1 - 0,2 doit donner 0, pas un milliardième de milliardième.
      if (r !== 0 && Math.abs(r) < 1e-15 * Math.max(Math.abs(x), Math.abs(y)) * 4) r = 0;
      break;
    case "*":
      r = x * y;
      break;
    case "/":
      if (y === 0) throw DIV0;
      r = x / y;
      break;
    default:
      if (x === 0 && y === 0) throw NOMBRE;
      if (x === 0 && y < 0) throw DIV0;
      r = x ** y;
  }
  if (!Number.isFinite(r)) throw NOMBRE;
  return r;
}

const convertir = (v: Valeur, t: string): unknown => {
  switch (t) {
    case "n":
      return versNombre(v);
    case "t":
      return versTexte(v);
    case "b":
      return versLogique(v);
    case "v":
      if (estErreur(v)) throw v;
      return v;
    default:
      return v;
  }
};
function appelerSimple(f: Fonction, vals: V[], x: Contexte, mat: boolean): V {
  const types = f.types!;
  const fn = f.simple as (...a: unknown[]) => Valeur;
  const type = (i: number) => types[Math.min(i, types.length - 1)] ?? "v";
  const applique = (vs: Valeur[]) => {
    const n = new Array<unknown>(vs.length);
    for (let i = 0; i < vs.length; i++) {
      const t = type(i);
      n[i] = vals[i] === OMIS && t[1] === "?" ? undefined : convertir(vs[i], t[0]);
    }
    return fn(...n);
  };
  if (mat && vals.some(estMulti)) return etendre(vals, x, applique);
  return applique(vals.map((v) => seule(v, x)));
}

export function appeler(f: V, args: V[]): V {
  if (!(f instanceof Lambda)) throw VALEUR;
  if (args.length > f.params.length) throw VALEUR;
  const vars = new Map(f.ctx.vars);
  f.params.forEach((p, i) => vars.set(p, args[i] ?? OMIS));
  return evaluer(f.corps, { ...f.ctx, vars }, true);
}

/** Le nom défini `n`, vu de la feuille du contexte : sa formule, ou undefined. */
export function nomDefini(x: Pick<Contexte, "m" | "f">, n: string, feuille?: string): string | undefined {
  const bas = n.toLocaleLowerCase("fr");
  const f = feuille ? x.m.feuille(feuille) : x.f;
  const memes = x.m.cl.noms.filter((d) => d.nom.toLocaleLowerCase("fr") === bas);
  return (memes.find((d) => d.feuille === f?.id) ?? memes.find((d) => !d.feuille))?.f;
}

let profondeur = 0;
export function evaluer(a: Arbre, x: Contexte, mat: boolean): V {
  switch (a.t) {
    case "v":
      return a.v;
    case "ref": {
      const f = a.feuille === undefined ? x.f : x.m.feuille(a.feuille);
      return f ? new Ref(f, a.p) : REFERENCE;
    }
    case "op": {
      const p = evaluer(a.a, x, mat);
      const q = evaluer(a.b, x, mat);
      if (mat && (estMulti(p) || estMulti(q))) return etendre([p, q], x, (v) => operer(a.o, v[0], v[1]));
      return garde(() => operer(a.o, seule(p, x), seule(q, x)));
    }
    case "f":
      return garde(() => fonction(a.n, a.a, x, mat));
    case "moins":
    case "pour": {
      const v = evaluer(a.a, x, mat);
      const fn = ([y]: Valeur[]) => (a.t === "moins" ? -versNombre(y) || 0 : versNombre(y) / 100);
      return mat && estMulti(v) ? etendre([v], x, fn) : garde(() => fn([seule(v, x)]));
    }
    case "tab": {
      const v = viser(x.m.cl, a.s, x.f, x.l, x.c);
      return typeof v === "string" ? err(v) : new Ref(v.feuille, v.plage);
    }
    case "nom": {
      const lu = !a.feuille && x.vars?.get(a.n.toUpperCase());
      if (lu !== undefined && lu !== false) return lu;
      const d = nomDefini(x, a.n, a.feuille);
      if (d !== undefined) {
        if (profondeur > 40) return NOM;
        profondeur++;
        try {
          return evaluer(lireFormule(d), { ...x, vars: undefined }, mat);
        } catch (e) {
          if (e instanceof FormuleFausse) return NOM;
          throw e;
        } finally {
          profondeur--;
        }
      }
      const v = viser(x.m.cl, a.n, x.f, x.l, x.c);
      return typeof v === "string" ? NOM : new Ref(v.feuille, v.plage);
    }
    case "mat":
      return new Mat(a.h, a.w, a.d);
    case "dieze": {
      const v = evaluer(a.a, x, mat);
      if (!(v instanceof Ref)) return REFERENCE;
      return x.m.repandu(v.f, v.p.l1, v.p.c1) ?? (v.un && REFERENCE) ?? REFERENCE;
    }
    case "arobase":
      return seule(evaluer(a.a, x, false), x);
    case "appel":
      return garde(() => appeler(evaluer(a.f, x, true), a.a.map((y) => evaluer(y, x, true))));
    case "omis":
      return OMIS;
  }
}

function fonction(n: string, args: Arbre[], x: Contexte, mat: boolean): V {
  const d = FONCTIONS.get(n);
  if (!d) {
    // Une fonction écrite par la personne : LET(double; LAMBDA(…); double(3)), ou un nom du classeur.
    const l = x.vars?.get(n) ?? (nomDefini(x, n) !== undefined ? evaluer({ t: "nom", n }, x, true) : undefined);
    if (l === undefined) throw NOM;
    return appeler(l, args.map((y) => evaluer(y, x, true)));
  }
  if (args.length < d.min || args.length > d.max) throw VALEUR;
  if (d.paresseuse) return d.paresseuse(args, x, mat, evaluer);
  const m = mat || Boolean(d.matricielle);
  const vals = new Array<V>(args.length);
  for (let i = 0; i < args.length; i++) vals[i] = evaluer(args[i], x, m);
  return d.simple ? appelerSimple(d, vals, x, mat) : d.large!(vals, x);
}

// ————— Les fonctions qui choisissent quoi calculer
const plein = (v: V): V => (v === OMIS ? 0 : v);
paresseuse("IF", 2, 3, (a, x, mat, ev) => {
  const c = ev(a[0], x, mat);
  if (mat && estMulti(c)) {
    const b1 = plein(ev(a[1], x, true));
    const b2: V = a[2] ? plein(ev(a[2], x, true)) : false;
    return etendre([c, b1, b2], x, ([v, p, q]) => (versLogique(v) ? p : q));
  }
  if (versLogique(seule(c, x))) return plein(ev(a[1], x, mat));
  return a[2] ? plein(ev(a[2], x, mat)) : false;
});
paresseuse("IFS", 2, 254, (a, x, mat, ev) => {
  if (a.length % 2) throw VALEUR;
  if (mat) {
    const vs = a.map((y) => ev(y, x, true));
    if (vs.some((v, i) => i % 2 === 0 && estMulti(v)))
      return etendre(vs, x, (v) => {
        for (let i = 0; i < v.length; i += 2) if (versLogique(v[i])) return v[i + 1];
        return NA;
      });
  }
  for (let i = 0; i < a.length; i += 2) if (versLogique(seule(ev(a[i], x, mat), x))) return plein(ev(a[i + 1], x, mat));
  throw NA;
});
const siErreur = (na: boolean) => (a: Arbre[], x: Contexte, mat: boolean, ev: typeof evaluer): V => {
  const rate = (v: Valeur) => estErreur(v) && (!na || v.e === "#N/A");
  const v = garde(() => ev(a[0], x, mat));
  if (mat && estMulti(v)) return etendre([v, plein(ev(a[1], x, true))], x, ([p, q]) => (rate(p) ? q : p));
  const s = seule(v, x);
  return rate(s) ? plein(ev(a[1], x, mat)) : estMulti(v) ? s : v;
};
paresseuse("IFERROR", 2, 2, siErreur(false));
paresseuse("IFNA", 2, 2, siErreur(true));
paresseuse("SWITCH", 3, 254, (a, x, mat, ev) => {
  const q = ev(a[0], x, mat);
  if (mat && estMulti(q)) {
    const vs = a.slice(1).map((y) => plein(ev(y, x, true)));
    return etendre([q, ...vs], x, ([v, ...r]) => {
      for (let i = 0; i + 1 < r.length; i += 2) if (comparer(v, r[i]) === 0) return r[i + 1];
      return r.length % 2 ? r[r.length - 1] : NA;
    });
  }
  const v = seule(q, x);
  if (estErreur(v)) throw v;
  let i = 1;
  for (; i + 1 < a.length; i += 2) if (comparer(v, seule(ev(a[i], x, mat), x)) === 0) return plein(ev(a[i + 1], x, mat));
  if (i < a.length) return plein(ev(a[i], x, mat));
  throw NA;
});
paresseuse("CHOOSE", 2, 255, (a, x, mat, ev) => {
  const k = ev(a[0], x, mat);
  const un = (v: Valeur) => {
    const i = Math.trunc(versNombre(v));
    if (i < 1 || i >= a.length) throw VALEUR;
    return plein(ev(a[i], x, mat));
  };
  if (mat && k instanceof Mat && k.h === 1 && k.d.length > 1) {
    // CHOISIR({1.2};…) : des colonnes mises côte à côte.
    const ms = k.d.map((v) => enMat(un(v), x.m));
    const h = Math.max(...ms.map((m) => m.h));
    return new Mat(h, ms.length, Array.from({ length: h * ms.length }, (_, i) => {
      const m = ms[i % ms.length];
      const l = m.h === 1 ? 0 : Math.floor(i / ms.length);
      return l < m.h ? m.at(l, 0) : NA;
    }));
  }
  return un(seule(k, x));
});
paresseuse("LET", 3, 253, (a, x, mat, ev) => {
  if (a.length % 2 === 0) throw VALEUR;
  const vars = new Map(x.vars);
  const y = { ...x, vars };
  for (let i = 0; i + 1 < a.length; i += 2) {
    const n = a[i];
    if (n.t !== "nom") throw NOM;
    vars.set(n.n.toUpperCase(), ev(a[i + 1], { ...y, vars: new Map(vars) }, mat));
  }
  return ev(a[a.length - 1], y, mat);
});
paresseuse("LAMBDA", 1, 253, (a, x) => new Lambda(a.slice(0, -1).map((p) => {
  if (p.t !== "nom") throw NOM;
  return p.n.toUpperCase();
}), a[a.length - 1], x));
paresseuse("(", 1, 1, (a, x, mat, ev) => ev(a[0], x, mat));
paresseuse("ISOMITTED", 1, 1, (a, x, mat, ev) => ev(a[0], x, mat) === OMIS);
paresseuse("ISFORMULA", 1, 1, (a, x, mat, ev) => {
  const r = ev(a[0], x, mat);
  if (!(r instanceof Ref)) throw VALEUR;
  return r.f.cel.get(r.p.l1 * 16384 + r.p.c1)?.f !== undefined;
});
const D = { matricielle: true, multi: true };
const unique = (v: V, x: Contexte) => {
  const s = seule(v, x);
  return estMulti(v) ? err("#CALC!") : s;
};
large("MAP", 2, 255, (a, x) => {
  const fn = a[a.length - 1];
  const ms = a.slice(0, -1).map((v) => enMat(v, x.m));
  const [h, w] = [Math.max(...ms.map((m) => m.h)), Math.max(...ms.map((m) => m.w))];
  return new Mat(h, w, Array.from({ length: h * w }, (_, i) => {
    const [l, c] = [Math.floor(i / w), i % w];
    return garde(() => unique(appeler(fn, ms.map((m) => (l < m.h && c < m.w ? m.at(l, c) : NA))), x));
  }));
}, D);
large("REDUCE", 3, 3, ([d, a, fn], x) => enMat(a, x.m).d.reduce<V>((s, v) => appeler(fn, [s, v]), d), D);
large("SCAN", 3, 3, ([d, a, fn], x) => {
  const m = enMat(a, x.m);
  let s: V = d;
  let premier = d === OMIS;
  return new Mat(m.h, m.w, m.d.map((v) => {
    s = premier ? v : garde(() => unique(appeler(fn, [s, v]), x));
    premier = false;
    return s as Valeur;
  }));
}, D);
large("BYROW", 2, 2, ([a, fn], x) => {
  const m = enMat(a, x.m);
  return new Mat(m.h, 1, Array.from({ length: m.h }, (_, l) => garde(() => unique(appeler(fn, [new Mat(1, m.w, m.d.slice(l * m.w, (l + 1) * m.w))]), x))));
}, D);
large("BYCOL", 2, 2, ([a, fn], x) => {
  const m = enMat(a, x.m);
  return new Mat(1, m.w, Array.from({ length: m.w }, (_, c) => garde(() => unique(appeler(fn, [new Mat(m.h, 1, Array.from({ length: m.h }, (_, l) => m.at(l, c)))]), x))));
}, D);
large("MAKEARRAY", 3, 3, ([h0, w0, fn], x) => {
  const [h, w] = ([h0, w0] as V[]).map((v) => Math.trunc(versNombre(seule(v, x))));
  if (h < 1 || w < 1 || h * w > 1000000) throw VALEUR;
  return new Mat(h, w, Array.from({ length: h * w }, (_, i) => garde(() => unique(appeler(fn, [Math.floor(i / w) + 1, (i % w) + 1]), x))));
}, D);
paresseuse("INDIRECT", 1, 2, (a, x, mat, ev) => {
  const t = versTexte(seule(ev(a[0], x, mat), x));
  let arbre: Arbre;
  try {
    arbre = lireFormule(t);
  } catch (e) {
    if (e instanceof FormuleFausse) throw REFERENCE;
    throw e;
  }
  if (arbre.t !== "ref" && arbre.t !== "nom" && arbre.t !== "tab") throw REFERENCE;
  const r = ev(arbre, { ...x, vars: undefined }, mat);
  if (!(r instanceof Ref)) throw REFERENCE;
  return r;
}, { volatile: true });

/**
 * §CALCUL-DEMANDE-TABLEAU — Cette formule peut-elle remplir plusieurs cases, ou faire travailler une fonction
 * ordinaire sur une plage ? On le décide à la saisie, comme Excel.
 */
export function demandeTableau(a: Arbre, plusieurs: (a: Arbre) => boolean): boolean {
  let besoin = false;
  const multi = (y: Arbre, vars: Map<string, boolean>, haut: boolean): boolean => {
    const M = (z: Arbre) => multi(z, vars, false);
    switch (y.t) {
      case "ref":
        return !y.un && (y.p.l1 !== y.p.l2 || y.p.c1 !== y.p.c2);
      case "tab":
        return plusieurs(y);
      case "nom":
        return vars.get(y.n.toUpperCase()) ?? plusieurs(y);
      case "mat":
        return y.h * y.w > 1;
      case "dieze":
        return true;
      case "arobase":
        M(y.a);
        return false;
      case "moins":
      case "pour": {
        const m = M(y.a);
        if (m) besoin = true;
        return m;
      }
      case "op": {
        const p = M(y.a);
        const q = M(y.b);
        if (p || q) besoin = true;
        return p || q;
      }
      case "appel":
        y.a.forEach(M);
        besoin = true;
        return true;
      case "f": {
        const d = FONCTIONS.get(y.n);
        if (y.n === "LET") {
          const v2 = new Map(vars);
          for (let i = 0; i + 1 < y.a.length; i += 2) {
            const n = y.a[i];
            const m = multi(y.a[i + 1], v2, false);
            if (n.t === "nom") v2.set(n.n.toUpperCase(), m);
          }
          return multi(y.a[y.a.length - 1], v2, haut);
        }
        if (y.n === "LAMBDA") return false;
        const ms = y.a.map(M);
        if (!d) {
          besoin = true;
          return true;
        }
        if (d.multi) {
          besoin = true;
          return true;
        }
        if (d.simple) {
          if (ms.some(Boolean)) besoin = true;
          return ms.some(Boolean);
        }
        switch (y.n) {
          case "IF":
            if (ms[0]) besoin = true;
            return ms.some(Boolean);
          case "IFS":
          case "SWITCH":
          case "IFERROR":
          case "IFNA":
          case "CHOOSE":
            if (ms[0]) besoin = true;
            return ms.some(Boolean);
          case "INDEX": {
            const zero = (z?: Arbre) => z !== undefined && (z.t === "omis" || (z.t === "v" && z.v === 0));
            if (ms[1] || ms[2]) besoin = true;
            return ms[1] || ms[2] || zero(y.a[1]) || zero(y.a[2]);
          }
          case "XLOOKUP": {
            const [ou, retour] = [y.a[1], y.a[2]];
            const large_ = ou?.t === "ref" && retour?.t === "ref" && (ou.p.c1 === ou.p.c2 ? retour.p.c1 !== retour.p.c2 : retour.p.l1 !== retour.p.l2);
            if (ms[0]) besoin = true;
            return ms[0] || large_;
          }
          case "VLOOKUP":
          case "HLOOKUP":
            if (ms[0] || ms[2]) besoin = true;
            return ms[0] || ms[2];
          case "MATCH":
          case "XMATCH":
          case "LOOKUP":
          case "RANK":
          case "RANK.EQ":
          case "RANK.AVG":
            if (ms[0]) besoin = true;
            return ms[0];
          case "LARGE":
          case "SMALL":
          case "PERCENTILE":
          case "QUARTILE":
            if (ms[1]) besoin = true;
            return ms[1];
          case "COUNTIF":
          case "SUMIF":
          case "AVERAGEIF":
            if (ms[1]) besoin = true;
            return ms[1];
          case "COUNTIFS":
          case "SUMIFS":
          case "AVERAGEIFS":
          case "MAXIFS":
          case "MINIFS": {
            const m = ms.some((v, i) => v && i % 2 === (y.n === "COUNTIFS" ? 1 : 0) && i > 0);
            if (m) besoin = true;
            return m;
          }
          case "ROW":
          case "COLUMN":
            return ms[0] ?? false;
          case "INDIRECT":
            return haut;
          case "OFFSET":
            return y.a.length > 3 || (ms[0] ?? false);
          case ":":
            return true;
        }
        return false;
      }
    }
    return false;
  };
  return multi(a, new Map(), true) || besoin;
}
