/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-RECALER — Version 0.111.0 : deux personnes agissent en même temps, sans se voir. L'une insère une
 * ligne en 3, l'autre écrit en B5 : si l'insertion passe d'abord, c'est en B6 qu'il faut écrire. `recaler`
 * traduit un geste fait « avant » un autre en ce qu'il devient « après ».
 *
 * L'ordre des lignes dans le journal de Grist fait foi. Chaque ligne dit jusqu'où son auteur avait lu (sa base) ;
 * chaque poste la recale alors sur tout ce qui s'est glissé entre-temps, avec les mêmes règles et donc le même
 * résultat. Rien n'est écarté, personne ne renvoie rien. Seuls comptent les gestes qui déplacent : lignes et
 * colonnes, tris, couper-coller, noms de feuilles. Deux saisies dans la même case : la dernière du journal reste.
 */
import { recopier, suivreDecalage, suivreDeplacement, suivreFeuille } from "./jetons";
import { Cellule } from "./modele";
import { Contenu, Op, Reglages } from "./operations";
import { suivreGraphiques } from "./graphique";
import { suivreVues } from "./vues";
import { suivreRabats } from "./rabats";
import { COLONNES_MAX, dansPlage, Decalage, decalerIndice, decalerPlage, LIGNES_MAX, Plage } from "./refs";

const AILLEURS = "\u0001";
const bouge = (x: Op) => x.o === "dec" || x.o === "tri" || x.o === "dep" || x.o === "feuNom" || x.o === "feuMoins";

/** Une formule écrite dans la feuille `f`, après le geste `x`. */
export function formule(t: string, f: string, x: Op): string {
  switch (x.o) {
    case "dec":
      return suivreDecalage(t, x, x.nom ?? AILLEURS, f === x.f ? (x.nom ?? AILLEURS) : AILLEURS);
    case "feuNom":
      return x.avant ? suivreFeuille(t, x.avant, x.nom) : t;
    case "feuMoins":
      return x.nom ? suivreFeuille(t, x.nom, null) : t;
    case "dep": {
      const ici = f === x.f ? x.nom! : f === x.f2 ? x.nom2! : AILLEURS;
      return x.nom && x.nom2 ? suivreDeplacement(t, { nom: x.nom, p: x.p }, { nom: x.nom2, l: x.l, c: x.c }, ici, ici) : t;
    }
    default:
      return t;
  }
}
/** Où va la case (l, c) de la feuille `f` après `x` ; null si elle a disparu. `dl` : de combien sa ligne a bougé (tri). */
export function place(f: string, l: number, c: number, x: Op): { f: string; l: number; c: number; dl: number } | null {
  const ici = { f, l, c, dl: 0 };
  if (!("f" in x) || x.f !== f) return ici;
  if (x.o === "dec") {
    const i = decalerIndice(x.axe === "l" ? l : c, x);
    return i < 0 ? null : x.axe === "l" ? { ...ici, l: i } : { ...ici, c: i };
  }
  if (x.o === "tri" && dansPlage(x.p, l, c)) {
    const i = x.de.indexOf(l - x.p.l1);
    return i < 0 ? ici : { ...ici, l: x.p.l1 + i, dl: x.p.l1 + i - l };
  }
  if (x.o === "dep" && dansPlage(x.p, l, c)) return { f: x.f2, l: l - x.p.l1 + x.l, c: c - x.p.c1 + x.c, dl: 0 };
  return ici;
}
const plages = (ps: Plage[], d: Decalage) => ps.map((p) => decalerPlage(p, d)).filter((p) => p !== null);

/** Une liste de cases, répartie par feuille d'arrivée (un couper-coller peut en envoyer dans une autre). */
function cases<T>(o: { f: string; d: [number, number, T][] }, x: Op, valeur: (v: T, dl: number) => T): { f: string; d: [number, number, T][] }[] {
  const r = new Map<string, [number, number, T][]>([[o.f, []]]);
  for (const [l, c, v] of o.d) {
    const p = place(o.f, l, c, x);
    if (!p) continue;
    let q = r.get(p.f);
    if (!q) r.set(p.f, (q = []));
    q.push([p.l, p.c, valeur(v, p.dl)]);
  }
  return [...r].filter(([, d]) => d.length).map(([f, d]) => ({ f, d }));
}

function reglages(f: string, v: Reglages, x: Op): Reglages {
  const r: Reglages = { ...v };
  const fo = (t: string | undefined) => t && formule(t, f, x);
  if (r.valid) r.valid = r.valid.map((y) => ({ ...y, f1: fo(y.f1), f2: fo(y.f2) }));
  if (r.mfc) r.mfc = r.mfc.map((y) => ({ ...y, regles: y.regles.map((z) => ({ ...z, formules: z.formules.map((t) => fo(t) ?? t) })) }));
  if (x.o !== "dec" || x.f !== f) return r;
  if (r.fusions) r.fusions = plages(r.fusions, x);
  if (r.rabats) r.rabats = suivreRabats(r.rabats, x);
  if (r.graphiques) r.graphiques = suivreGraphiques(r.graphiques, x);
  if (r.vues) r.vues = suivreVues(r.vues, x);
  if (r.valid) r.valid = r.valid.map((y) => ({ ...y, plages: plages(y.plages, x) })).filter((y) => y.plages.length);
  if (r.mfc) r.mfc = r.mfc.map((y) => ({ ...y, plages: plages(y.plages, x) })).filter((y) => y.plages.length);
  // Un tableau dont le nombre de colonnes a changé entre-temps garde la forme que le collègue lui a donnée.
  if (r.tableaux) {
    const t = r.tableaux.flatMap((y) => {
      const p = decalerPlage(y.plage, x);
      return p ? [{ ...y, plage: p }] : [];
    });
    if (t.some((y) => y.plage.c2 - y.plage.c1 + 1 !== y.colonnes.length)) delete r.tableaux;
    else r.tableaux = t;
  }
  if (r.filtre) {
    const p = decalerPlage(r.filtre.plage, x);
    const c0 = r.filtre.plage.c1;
    r.filtre = p && {
      plage: p,
      criteres: r.filtre.criteres.flatMap((y) => {
        const j = x.axe === "c" ? decalerIndice(c0 + y.c, x) : c0 + y.c;
        return j < 0 ? [] : [{ ...y, c: j - p.c1 }];
      }),
    };
  }
  return r;
}

/** Ce que devient le geste `o`, fait sans connaître `x`, une fois `x` passé. */
export function recaler(o: Op, x: Op): Op[] {
  if (!bouge(x)) return [o];
  switch (o.o) {
    case "cel":
    case "pos": {
      const fin = (f: string) => (v: Contenu | Cellule | null, dl: number) => {
        if (v?.f === undefined) return v;
        let t = formule(v.f, f, x);
        if (dl) t = recopier(t, dl, 0);
        return t === v.f ? v : { ...v, f: t };
      };
      return cases(o as { f: string; d: [number, number, Contenu | Cellule | null][] }, x, fin(o.f)).map((r) => ({ o: o.o, ...r }) as Op);
    }
    case "stys":
      return cases(o, x, (v) => v).map((r) => ({ o: "stys", ...r }));
    case "note": {
      const p = place(o.f, o.l, o.c, x);
      return p ? [{ ...o, f: p.f, l: p.l, c: p.c }] : [];
    }
    case "sty": {
      if (x.o !== "dec" || x.f !== o.f) return [o];
      const p = plages(o.p, x);
      return p.length ? [{ ...o, p }] : [];
    }
    case "dims":
      if (x.o !== "dec" || x.f !== o.f || x.axe !== o.axe) return [o];
      return [{ ...o, d: o.d.flatMap(([i, d]) => (decalerIndice(i, x) < 0 ? [] : [[decalerIndice(i, x), d] as (typeof o.d)[number]])) }];
    case "fus": {
      if (x.o !== "dec" || x.f !== o.f) return [o];
      const p = decalerPlage(o.p, x);
      return p && (p.l1 !== p.l2 || p.c1 !== p.c2) ? [{ ...o, p }] : [];
    }
    case "tri": {
      if (x.o !== "dec" || x.f !== o.f) return [o];
      const p = decalerPlage(o.p, x);
      if (!p) return [];
      if (x.axe === "c") return [{ ...o, p }];
      if (p.l2 - p.l1 === o.p.l2 - o.p.l1) return [{ ...o, p }];
      // Des lignes ajoutées ou retirées au milieu du tri : les autres gardent l'ordre voulu, les nouvelles leur place.
      const rang = (i: number) => decalerIndice(o.p.l1 + i, x) - p.l1;
      const h = p.l2 - p.l1 + 1;
      const de = Array.from({ length: h }, (_, i) => i);
      const places = o.de.map((_, i) => (decalerIndice(o.p.l1 + i, x) < 0 ? -1 : rang(i))).filter((i) => i >= 0);
      const sources = o.de.filter((i) => decalerIndice(o.p.l1 + i, x) >= 0).map(rang);
      places.forEach((l, i) => (de[l] = sources[i]));
      return [{ ...o, p, de }];
    }
    case "dep": {
      let r = { ...o };
      if (x.o === "feuNom") {
        if (o.f === x.f) r.nom = x.nom;
        if (o.f2 === x.f) r.nom2 = x.nom;
      }
      if (x.o === "dec" && x.f === o.f) {
        const p = decalerPlage(o.p, x);
        if (!p) return [];
        r = { ...r, p };
      }
      if (x.o === "dec" && x.f === o.f2) {
        const i = decalerIndice(x.axe === "l" ? o.l : o.c, x);
        r = x.axe === "l" ? { ...r, l: i < 0 ? x.a : i } : { ...r, c: i < 0 ? x.a : i };
      }
      return [r];
    }
    case "prop":
      return [{ ...o, v: reglages(o.f, o.v, x) }];
    case "noms":
      return [{ ...o, v: o.v.map((n) => ({ ...n, f: formule(n.f, AILLEURS, x) })) }];
    case "dec": {
      if (x.o === "feuNom" && x.f === o.f) return [{ ...o, nom: x.nom }];
      if (x.o !== "dec" || x.f !== o.f || x.axe !== o.axe) return [o];
      if (o.n > 0) {
        const i = decalerIndice(o.a, x);
        return [{ ...o, a: i < 0 ? x.a : i }];
      }
      const fin = o.a - o.n; // première ligne gardée
      if (x.n > 0) {
        if (x.a <= o.a) return [{ ...o, a: o.a + x.n }];
        if (x.a >= fin) return [o];
        // Le collègue a inséré au milieu de ce que je supprime : ses lignes restent.
        return [{ ...o, a: x.a + x.n, n: -(fin - x.a) }, { ...o, n: -(x.a - o.a) }];
      }
      const xfin = x.a - x.n;
      const restent = Math.max(0, Math.min(fin, x.a) - o.a) + Math.max(0, fin - Math.max(o.a, xfin));
      if (!restent) return [];
      return [{ ...o, a: o.a < x.a ? o.a : o.a < xfin ? x.a : o.a + x.n, n: -restent }];
    }
    case "feuNom":
      return x.o === "feuNom" && x.f === o.f ? [{ ...o, avant: x.nom }] : [o];
    case "feuMoins":
      return x.o === "feuNom" && x.f === o.f ? [{ ...o, nom: x.nom }] : [o];
    default:
      return [o];
  }
}

/** Deux suites de gestes parties du même état : ce que devient chacune après l'autre (`xs` passe d'abord). */
export function croiser(os: Op[], xs: Op[]): { os: Op[]; xs: Op[] } {
  if (!xs.some(bouge) && !os.some(bouge)) return { os, xs };
  let suite = xs;
  const sortie: Op[] = [];
  for (const o of os) {
    // `o` traverse la suite, geste après geste ; la suite, elle, se recale derrière lui.
    let moi = [o];
    const neuve: Op[] = [];
    for (const x of suite) {
      const r = moi.flatMap((m) => recaler(m, x));
      let lui = [x];
      for (const m of moi) lui = lui.flatMap((y) => recaler(y, m));
      neuve.push(...lui);
      moi = r;
    }
    sortie.push(...moi);
    suite = neuve;
  }
  return { os: sortie, xs: suite };
}

/**
 * §CLASSEUR-RECALER-TOUCHE — Version 0.112.0 : les cases qu'un geste a changées, là où elles sont une fois le geste
 * passé. Pour montrer d'un éclair ce qu'un collègue vient de faire, et ce que contient une ligne de l'historique.
 */
export function touchees(gestes: Op[]): { f: string; plage: Plage }[] {
  let r: { f: string; plage: Plage }[] = [];
  const tout = { l1: 0, c1: 0, l2: LIGNES_MAX - 1, c2: COLONNES_MAX - 1 };
  for (const g of gestes) {
    // Ce qui a été montré avant se décale avec les gestes d'après.
    if (g.o === "dec") r = r.flatMap((x) => (x.f === g.f ? plages([x.plage], g).map((plage) => ({ f: x.f, plage })) : [x]));
    switch (g.o) {
      case "cel":
      case "pos":
      case "stys": {
        // Quelques cases éparses se montrent une à une ; un bloc, d'un seul tenant.
        if (g.d.length <= 12) for (const [l, c] of g.d) r.push({ f: g.f, plage: { l1: l, c1: c, l2: l, c2: c } });
        else {
          const p = { l1: LIGNES_MAX, c1: COLONNES_MAX, l2: 0, c2: 0 };
          for (const [l, c] of g.d) Object.assign(p, { l1: Math.min(p.l1, l), c1: Math.min(p.c1, c), l2: Math.max(p.l2, l), c2: Math.max(p.c2, c) });
          r.push({ f: g.f, plage: p });
        }
        break;
      }
      case "sty":
        r.push(...g.p.map((plage) => ({ f: g.f, plage })));
        break;
      case "note":
        r.push({ f: g.f, plage: { l1: g.l, c1: g.c, l2: g.l, c2: g.c } });
        break;
      case "dec":
        if (g.n > 0) r.push({ f: g.f, plage: g.axe === "l" ? { ...tout, l1: g.a, l2: g.a + g.n - 1 } : { ...tout, c1: g.a, c2: g.a + g.n - 1 } });
        break;
      case "dep":
        r.push({ f: g.f2, plage: { l1: g.l, c1: g.c, l2: g.l + g.p.l2 - g.p.l1, c2: g.c + g.p.c2 - g.p.c1 } });
        break;
      case "tri":
      case "fus":
        r.push({ f: g.f, plage: g.p });
    }
  }
  // Une même case écrite dix fois ne clignote qu'une fois.
  const vues = new Set<string>();
  return r.filter((x) => {
    const k = `${x.f}|${Object.values(x.plage).join()}`;
    return !vues.has(k) && vues.add(k);
  });
}
