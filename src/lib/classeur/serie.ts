/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-SERIE — Version 0.111.0 : un classeur écrit en texte (JSON), pour l'enregistrer dans Grist et le
 * relire à l'identique. Les allures n'y figurent qu'une fois, dans une liste ; chaque case en donne le rang.
 */
import { Cellule, Classeur, Dim, Feuille, Style, style, Valeur } from "./modele";

type CelluleSerie = [cle: number, valeur: Valeur, allure: number, reste?: Omit<Cellule, "v" | "s">];
type DimSerie = [rang: number, dim: Omit<Dim, "s">, allure: number];
export interface FeuilleSerie extends Omit<Feuille, "cel" | "repandu" | "ligs" | "cols"> {
  al: Style[];
  cel: CelluleSerie[];
  rep: [number, Valeur][];
  ligs: DimSerie[];
  cols: DimSerie[];
}
export interface ClasseurSerie {
  version: 1;
  feuilles: FeuilleSerie[];
  noms: Classeur["noms"];
  defaut: Classeur["defaut"];
}

export function serialiserFeuille(f: Feuille): FeuilleSerie {
  const rangs = new Map<Style, number>();
  const al: Style[] = [];
  const rang = (s: Style | undefined) => {
    if (!s) return -1;
    let r = rangs.get(s);
    if (r === undefined) {
      rangs.set(s, (r = al.length));
      al.push(s);
    }
    return r;
  };
  const dims = (m: Map<number, Dim>): DimSerie[] => [...m].map(([i, { s, ...d }]) => [i, d, rang(s)]);
  const { cel, repandu, ligs, cols, ...reste } = f;
  return {
    ...reste,
    al,
    cel: [...cel].map(([k, { v, s, ...x }]) => (Object.keys(x).length ? [k, v ?? null, rang(s), x] : [k, v ?? null, rang(s)])),
    rep: [...repandu],
    ligs: dims(ligs),
    cols: dims(cols),
  };
}

export function deserialiserFeuille(t: FeuilleSerie): Feuille {
  const { al, cel, rep, ligs, cols, ...reste } = t;
  const ss = al.map((s) => style(s));
  const dims = (d: DimSerie[]) => new Map(d.map(([i, x, s]) => [i, s < 0 ? x : { ...x, s: ss[s] }]));
  const cases = new Map<number, Cellule>();
  for (const [k, v, s, x] of cel) {
    const c: Cellule = { ...x };
    if (v !== null) c.v = v;
    if (s >= 0) c.s = ss[s];
    if (c.r) c.r = c.r.map((m) => (m.s ? { ...m, s: style(m.s) } : m));
    cases.set(k, c);
  }
  return { ...reste, cel: cases, repandu: new Map(rep), ligs: dims(ligs), cols: dims(cols) };
}

export const serialiser = (cl: Classeur): ClasseurSerie => ({ version: 1, feuilles: cl.feuilles.map(serialiserFeuille), noms: cl.noms, defaut: cl.defaut });
export function deserialiser(t: ClasseurSerie): Classeur {
  if (t.version !== 1) throw new Error("Ce classeur a été écrit par une version plus récente de l'outil : rechargez la page.");
  return { feuilles: t.feuilles.map(deserialiserFeuille), noms: t.noms, defaut: t.defaut };
}
