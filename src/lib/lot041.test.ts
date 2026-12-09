/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-41 — Tests des versions 0.41 : les naissances par commune, les collèges par Secto.
 */
import { describe, expect, it } from "vitest";
import { anneesCouvertes, compacterNaissances, decompacterNaissances, fusionner, lireCsv, lireMelodi, lireTableauNaissances, rapportNaissances, totalParAn } from "./naissances";

const obs = (geo: string, an: string, v: number, mesure = "LVB") => ({ dimensions: { GEO: geo, FREQ: "A", TIME_PERIOD: an, EC_MEASURE: mesure }, measures: { OBS_VALUE_NIVEAU: { value: v } } });

describe("Naissances (§NAISSANCES)", () => {
  it("lit la réponse de l'API Melodi (communes du département, naissances vivantes)", () => {
    const n = lireMelodi({ observations: [obs("2025-COM-28085", "2023", 520), obs("2025-COM-28085", "2024", 498), obs("2025-COM-45234", "2024", 10), obs("2025-COM-28085", "2024", 3, "SVB"), obs("2025-DEP-28", "2024", 4000)] });
    expect([...n]).toEqual([["28085", new Map([[2023, 520], [2024, 498]])]]);
  });
  it("lit un fichier en colonnes d'années (NAISD24) ou en lignes (TIME_PERIOD, OBS_VALUE)", () => {
    const large = lireTableauNaissances([["Naissances domiciliées"], ["CODGEO", "LIBGEO", "NAISD22", "NAISD23", "NAISD24"], ["28085", "Chartres", "530", "520", "498"], ["45234", "Orléans", "1", "2", "3"]]);
    expect([...large.get("28085")!]).toEqual([[2022, 530], [2023, 520], [2024, 498]]);
    expect(large.has("45234")).toBe(false);
    const long = lireTableauNaissances(lireCsv("GEO;GEO_OBJECT;TIME_PERIOD;EC_MEASURE;OBS_VALUE\r\n28085;COM;2024;LVB;498\r\n28085;COM;2023;LVB;520\r\n"));
    expect([...long.get("28085")!]).toEqual([[2024, 498], [2023, 520]]);
  });
  it("lit un CSV avec guillemets et virgules", () => {
    expect(lireCsv('a,b\n"x, y",2\n')).toEqual([["a", "b"], ["x, y", "2"]]);
  });
  it("tempère le rapport d'une petite commune par le département, et le borne", () => {
    const n = fusionner(new Map([["A", new Map([[2020, 400], [2021, 360]])], ["B", new Map([[2020, 4], [2021, 8]])]]));
    const dep = totalParAn(n);
    // Grande commune : à peu près son propre rapport (0,9), un peu tiré vers le département (368/404).
    expect(rapportNaissances(n, ["A"], 2020, 2021, dep)!.valeur).toBeCloseTo((400 / 420) * 0.9 + (20 / 420) * (368 / 404), 5);
    // Petite commune : 4 → 8 (× 2) devient presque le rapport du département.
    const b = rapportNaissances(n, ["B"], 2020, 2021, dep)!;
    expect(b.valeur).toBeCloseTo((4 / 24) * 2 + (20 / 24) * (368 / 404), 5);
    expect(rapportNaissances(n, ["C"], 2020, 2021, dep)).toBeNull();
    expect(rapportNaissances(n, ["A"], 2021, 2022, dep)).toBeNull();
  });
  it("garde et relit une copie compacte", () => {
    const n = new Map([["28085", new Map([[2024, 498]])]]);
    expect(decompacterNaissances(JSON.parse(JSON.stringify(compacterNaissances(n))))).toEqual(n);
    expect(anneesCouvertes(n)).toEqual([2024]);
  });
});
