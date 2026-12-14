/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-36 — Tests des versions 0.36 : les séries des courbes en plein écran, les collèges, l'évolution sur la carte (0.37).
 */
import { describe, expect, it } from "vitest";
import type { EcoleCS } from "./carteScolaire";
import { colleges, compacterCollege, decompacterCollege, lireCollege, partsSecteurs, projeterColleges, totalCollege } from "./colleges";
import { couleurEvolution, evolutionsCommunes, lisser, texteEvolution, triangleEvolution } from "./evolutionCarte";
import { COULEURS_SERIES, enBase100, serieEnsemble, valeurAnnees } from "./courbes";
import type { Annee } from "./historique";

const annee = (an: number, eleves: number, divisions: number, ulis = 0, niveaux: Annee["niveaux"] = {}): Annee =>
  ({ an, source: "ouvert", eleves, classes: divisions + (ulis ? 1 : 0), divisions, ed: (eleves - ulis) / divisions, maternelle: 20, elementaire: eleves - 20 - ulis, ulis, niveaux, rep: "", secteur: "Public" });

describe("courbes (0.36.0)", () => {
  it("additionne une mesure sur plusieurs écoles d'une même rentrée", () => {
    const as = [annee(2024, 100, 4, 10, { cp: 15 }), annee(2024, 50, 2, 0, { cp: 10 })];
    expect(valeurAnnees(as, "eleves")).toBe(150);
    expect(valeurAnnees(as, "classes")).toBe(6);
    expect(valeurAnnees(as, "ed")).toBe(23.33);
    expect(valeurAnnees(as, "cp")).toBe(25);
    expect(valeurAnnees(as, "ulis")).toBe(10);
    expect(valeurAnnees(as, "maternelle")).toBe(40);
    expect(valeurAnnees([], "eleves")).toBeNull();
  });
  it("suit un ensemble d'écoles dans le temps, et le ramène en base 100", () => {
    const ecoles = [{ uai: "A", serie: [annee(2023, 100, 4), annee(2024, 90, 4)] }, { uai: "B", serie: [annee(2023, 100, 4)] }] as unknown as EcoleCS[];
    const s = serieEnsemble(ecoles, [], [2023, 2024], { cible: 2025, controles: [] }, { projection: true, fourchette: true, corriger: false }, 0, "eleves");
    // L'école B, fermée en 2024, compte encore en 2023.
    expect(s).toEqual([{ an: 2023, valeur: 200, nature: "publiee" }, { an: 2024, valeur: 90, nature: "publiee" }]);
    expect(enBase100(s).map((p) => p.valeur)).toEqual([100, 45]);
  });
  it("garde six couleurs dans un ordre fixe", () => {
    expect(COULEURS_SERIES).toHaveLength(10);
    expect(new Set(COULEURS_SERIES).size).toBe(10);
  });
});

describe("collèges (0.36.1)", () => {
  const lignes = [2022, 2023, 2024].map((an, i) =>
    lireCollege({ rentree_scolaire: String(an), numero_college: "0289904D", code_commune: "28085", commune: "NOGENT-LE-ROTROU", denomination_principale: "COLLEGE", patronyme: "LES TROIS PONTS", secteur: "PUBLIC", rep: 0, nombre_d_eleves_total_segpa: 10, nombre_d_eleves_total_ulis: 5, nombre_total_de_6emes: 40 + i, nombre_total_de_5emes: 40, nombre_total_de_4emes: 40, nombre_total_de_3emes: 40 })!,
  );
  it("lit un collège, écarte un lycée, et met les noms en casse", () => {
    expect(lignes[0]).toMatchObject({ uai: "0289904D", an: 2022, nom: "Collège Les Trois Ponts", commune: "Nogent-le-Rotrou", secteur: "Public", n6: 40 });
    expect(lireCollege({ rentree_scolaire: "2024", numero_college: "0289905E", denomination_principale: "LYCEE POLYVALENT" })).toBeNull();
    expect(decompacterCollege(compacterCollege(lignes[0]))).toEqual(lignes[0]);
  });
  const liste = colleges(lignes);
  it("tire les 6e des CM2 du secteur, avec le taux d'arrivée observé", () => {
    const parts = partsSecteurs([
      { annee: "2026", codeCommune: "A", commune: "COMMUNE A (écoles)", uai: "0289904D", effectif: 30 },
      { annee: "2026", codeCommune: "A", commune: "COMMUNE A (écoles)", uai: "", effectif: 10 },
      { annee: "2026", codeCommune: "B", commune: "B", uai: "0289904D", effectif: 20 },
    ]);
    expect(parts.get("0289904D")).toEqual([{ codeCommune: "A", commune: "Commune A", part: 0.75 }, { codeCommune: "B", commune: "B", part: 1 }]);
    // CM2 : 40 dans A, 20 dans B chaque année → 50 attendus ; 6e réelles 41 en moyenne sur 2022-2024 (40, 41, 42).
    const cm2 = (code: string) => (code === "A" ? 40 : 20);
    const p = projeterColleges(liste, parts, cm2, 2026).get("0289904D")!;
    expect(p.arrivee!.valeur).toBeCloseTo(123 / 150, 5);
    expect(p.annees.get(2025)!.niveaux.n6).toBe(Math.round(50 * (123 / 150)));
    expect(p.annees.get(2025)!.niveaux.n5).toBe(Math.round(42 * p.passages["n6>n5"]));
    expect(totalCollege(p.annees.get(2026)!)).toBeGreaterThan(0);
    expect(p.origines.get(2026)).toEqual([{ codeCommune: "A", commune: "Commune A", cm2: 30 }, { codeCommune: "B", commune: "B", cm2: 20 }]);
  });
  it("garde la moyenne des 6e sans secteur", () => {
    const p = projeterColleges(liste, new Map(), () => null, 2025).get("0289904D")!;
    expect(p.arrivee).toBeNull();
    expect(p.annees.get(2025)!.niveaux.n6).toBe(41);
  });
});

describe("évolution sur la carte (0.37.0)", () => {
  const ecole = (uai: string, codeCommune: string, effectifs: Record<number, [number, number]>) =>
    ({ uai, codeCommune, serie: Object.entries(effectifs).map(([an, [eleves, divisions]]) => ({ an: Number(an), eleves, divisions, ed: eleves / divisions, source: "ouvert" })) }) as unknown as EcoleCS;
  const es = [ecole("A", "1", { 2022: [100, 4], 2025: [110, 4] }), ecole("B", "1", { 2022: [50, 2] }), ecole("C", "2", { 2022: [200, 8], 2025: [180, 8] })];
  it("additionne les écoles d'une commune, fermées comprises", () => {
    const m = evolutionsCommunes(es, 2022, 2025, "eleves");
    expect(m.get("1")!.valeur).toBeCloseTo(110 / 150 - 1, 6);
    expect(m.get("2")!.valeur).toBeCloseTo(-0.1, 6);
    expect(evolutionsCommunes(es, 2022, 2025, "ed").get("2")!.valeur).toBeCloseTo(-2.5, 6);
  });
  it("lisse avec les voisines, pondéré par les élèves", () => {
    const m = evolutionsCommunes(es, 2022, 2025, "eleves");
    const l = lisser(m, new Map([["1", new Set(["2"])], ["2", new Set(["1"])], ["3", new Set(["2"])]]), ["1", "2", "3"]);
    expect(l.get("3")).toBeCloseTo(-0.1, 6);
    expect(l.get("1")).toBeCloseTo((m.get("1")!.valeur * 220 + -0.1 * 180) / 400, 6);
  });
  it("colore du bleu à l'orangé et dessine un triangle", () => {
    expect(couleurEvolution(0, 0.15)).toBe("rgb(229, 229, 229)");
    expect(couleurEvolution(1, 0.15)).toBe("rgb(38, 72, 154)");
    expect(couleurEvolution(-1, 0.15)).toBe("rgb(169, 70, 0)");
    expect(triangleEvolution(0.1, 0.15).html).toContain("M12 3");
    expect(triangleEvolution(-0.1, 0.15).html).toContain("M12 21");
    expect(texteEvolution(-0.042, "eleves")).toBe("−4,2 %");
  });
});
