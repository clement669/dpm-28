/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-35 — Tests de la version 0.35.0 : les projections de la carte scolaire.
 */
import { describe, expect, it } from "vitest";
import { Constat } from "./constat";
import { Annee, NiveauHistorique } from "./historique";
import { biaisMoyen, contexte, controler, corriger, edDe, elevesDe, etatDepuisAnnee, marge, originesCP, projeter, tauxDepartement } from "./projections";

/** Une rentrée détaillée par niveau (comme celles des constats). */
const annee = (an: number, niveaux: Partial<Record<NiveauHistorique, number>>, divisions = 4): Annee => {
  const eleves = Object.values(niveaux).reduce((s, x) => s + (x ?? 0), 0);
  return { an, source: "constat", eleves, classes: divisions, divisions, ed: eleves / divisions, maternelle: null, elementaire: null, ulis: 0, niveaux, rep: "", secteur: "Public" };
};
const constat = (uai: string, an: number, alimente = "") => ({ uai, rentree: `${an}-${an + 1}`, alimente, uema: 0 }) as unknown as Constat;

// Une maternelle (0289901A) qui alimente une élémentaire (0289902B), sur trois rentrées.
const series = new Map<string, Annee[]>([
  ["0289901A", [annee(2023, { ps: 20, ms: 20, gs: 20 }, 3), annee(2024, { ps: 22, ms: 20, gs: 20 }, 3), annee(2025, { ps: 24, ms: 22, gs: 30 }, 3)]],
  ["0289902B", [annee(2023, { cp: 20, ce1: 20, ce2: 20, cm1: 20, cm2: 20 }), annee(2024, { cp: 20, ce1: 18, ce2: 20, cm1: 20, cm2: 20 }), annee(2025, { cp: 20, ce1: 18, ce2: 18, cm1: 20, cm2: 20 })]],
]);
const constats = [constat("0289901A", 2025, "0289902B"), constat("0289902B", 2025), constat("0289901A", 2024, "0289902B"), constat("0289902B", 2024)];

describe("projections", () => {
  const ctx = contexte(series, constats);
  const p = projeter(ctx, 2027);
  const e = p.get("0289902B")!;
  it("fait glisser les cohortes avec le taux de passage de l'école", () => {
    // 20 CP deviennent 18 CE1 deux années de suite : taux 0,9.
    expect(e.taux["cp>ce1"]).toMatchObject({ valeur: 0.9, source: "école", depart: 40, arrivee: 36 });
    expect(e.annees.get(2026)!.niveaux.ce1).toBe(18);
    expect(e.annees.get(2026)!.projete).toBe(true);
  });
  it("forme le CP avec les grandes sections des maternelles qui alimentent l'école", () => {
    expect(e.taux["gs>cp"]).toMatchObject({ valeur: 1, source: "école" });
    expect(e.annees.get(2026)!.niveaux.cp).toBe(30);
    expect(originesCP(ctx, p, "0289902B", 2026)).toEqual([{ uai: "0289901A", gs: 30, part: 1 }]);
  });
  it("prolonge la tendance de la maternelle pour la petite section", () => {
    const m = p.get("0289901A")!;
    expect(m.tendance.base).toBe("maternelle");
    expect(m.tendance.valeur).toBeCloseTo(Math.pow(76 / 60, 1 / 2) - 1, 5);
    expect(m.annees.get(2026)!.niveaux.ps).toBe(Math.round(24 * (1 + m.tendance.valeur)));
    // Une maternelle n'a pas d'élémentaire.
    expect(m.annees.get(2026)!.niveaux.cp).toBe(0);
  });
  it("garde les classes et calcule les élèves par classe", () => {
    const fin = e.annees.get(2027)!;
    expect(fin.divisions).toBe(4);
    expect(edDe(fin)).toBe(Math.round((elevesDe(fin) / 4) * 100) / 100);
    expect(edDe(fin, 5)).toBe(Math.round((elevesDe(fin) / 5) * 100) / 100);
  });
  it("prend le taux du département quand l'école a trop peu d'élèves", () => {
    const petite = new Map(series).set("0289903C", [annee(2024, { cp: 3, ce1: 2 }, 1), annee(2025, { cp: 2, ce1: 3 }, 1)]);
    const c = contexte(petite, constats);
    const t = projeter(c, 2026).get("0289903C")!.taux["cp>ce1"];
    expect(t.source).toBe("département");
    expect(t.valeur).toBe(tauxDepartement(c)["cp>ce1"].valeur);
  });
  it("répartit une maternelle non détaillée et le signale", () => {
    const a = { ...annee(2025, { cp: 10 }), maternelle: 31 };
    expect(etatDepuisAnnee(a)).toMatchObject({ niveaux: { ps: 10, ms: 10, gs: 11, cp: 10 }, estime: true });
  });
  it("écarte une école fermée", () => {
    const avec = new Map(series).set("0289909J", [annee(2020, { cp: 20 })]);
    expect(projeter(contexte(avec, constats), 2026).has("0289909J")).toBe(false);
  });
});

describe("contrôle a posteriori", () => {
  it("compare la projection de chaque rentrée passée au réel", () => {
    const c = controler(series, constats, 2025, 2);
    expect(c.map((x) => x.an)).toEqual([2025, 2024]);
    expect(c[0].reel).toBe(96 + 76);
    expect(c[0].parEcole.has("0289902B")).toBe(true);
  });
  it("corrige du biais et chiffre la marge", () => {
    expect(corriger(103, 0.03)).toBe(100);
    expect(biaisMoyen([])).toBe(0);
    expect(marge([], "X", 200)).toBe(10);
    const c = controler(series, constats, 2025, 2);
    expect(marge(c, "0289902B", 100)).toBe(Math.max(1, Math.abs(c[0].parEcole.get("0289902B")!)));
  });
});
