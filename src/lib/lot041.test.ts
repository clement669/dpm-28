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

import { colleges as collegesDe, projeterColleges } from "./colleges";
import { attendusSecto, lireSecto, rapprocherCollege, versAffectation } from "./secto";

describe("Secto (§SECTO)", () => {
  const ecole = (nom: string, lignes: string[][]) => ({ nom, lignes: [["Adresse", "Cp", "Commune", "CLG AFFECTATION", "", "", "", "", "école :"], ...lignes] });
  it("compte les affectations d'un fichier de bassin, sans la feuille Base", () => {
    const r = lireSecto([
      { nom: "Base", lignes: [["ÉTABLISSEMENT", "COMMUNE", "CP", "ADRESSE", "", "", "", "", "CLG AFFECTATION"], ["Les Lilas", "LUCE", "28110", "rue x", "", "", "", "", "Les Lilas"]] },
      ecole("Ferry", [["1 rue a", "28110", "LUCE", "Les Lilas"], ["2 rue b", "28110", "LUCE", "Les Lilas"], ["3 rue c", "28110", "LUCE", "0"], ["4 rue d", "28110", "Lucé", "Jean Zay"]]),
      ecole("Zay", [["5 rue e", "28110", "LUCE", "Jean Zay"]]),
    ]);
    expect([...r.parCollege]).toEqual([["Les Lilas", 2], ["Jean Zay", 2]]);
    expect(r).toMatchObject({ eleves: 4, feuilles: ["Ferry", "Zay"], ecartees: ["Base"] });
  });
  it("ne lit que la feuille CM2 d'un fichier départemental", () => {
    const tete = ["INE", "Adresse", "Cp", "Commune", "NOM-ECOLE", "UAI ACTUEL", "CLG AFFECTATION"];
    const r = lireSecto([
      { nom: "CM2", lignes: [tete, ["x", "a", "28200", "CHATEAUDUN", "E", "U", "ANATOLE FRANCE"], ["y", "b", "28200", "CHATEAUDUN", "E", "U", ""]] },
      { nom: "CM1", lignes: [tete, ["z", "c", "28200", "CHATEAUDUN", "E", "U", "ANATOLE FRANCE"]] },
      { nom: "CM2-28", lignes: [tete, ["x", "a", "28200", "CHATEAUDUN", "E", "U", "ANATOLE FRANCE"]] },
    ]);
    expect([...r.parCollege]).toEqual([["ANATOLE FRANCE", 1]]);
    expect(r.ecartees).toEqual(["CM1", "CM2-28"]);
  });
  it("rapproche un libellé d'un collège publié, la commune départageant", () => {
    const cs = [
      { uai: "A", nom: "Collège Jean Moulin", commune: "Chartres" },
      { uai: "B", nom: "Collège Jean Moulin", commune: "Dreux" },
      { uai: "C", nom: "Collège Les Petits Sentiers", commune: "Lucé" },
    ];
    expect(rapprocherCollege("Les Petits Sentiers", new Set(["luce"]), cs)).toBe("C");
    expect(rapprocherCollege("Jean Moulin", new Set(["dreux"]), cs)).toBe("B");
    expect(rapprocherCollege("Jean Moulin", undefined, cs)).toBeNull();
    expect(rapprocherCollege("Collège du Bois", undefined, cs)).toBeNull();
  });
  it("additionne les fichiers et remplace les 6e de la rentrée par les affectés × taux d'arrivée", () => {
    const a = [versAffectation({ Rentree: "2026-2027", UAICollege: "0280001a", College: "X", Eleves: 80 }), versAffectation({ Rentree: "2026-2027", UAICollege: "0280001A", College: "X", Eleves: 20 }), versAffectation({ Rentree: "2027-2028", UAICollege: "0280001A", College: "X", Eleves: 5 })];
    const att = attendusSecto(a, 2026);
    expect([...att]).toEqual([["0280001A", 100]]);
    const ligne = (an: number) => ({ uai: "0280001A", an, nom: "Collège X", commune: "C", codeCommune: "28000", secteur: "Public" as const, rep: false, niveaux: { n6: 90, n5: 90, n4: 90, n3: 90 }, segpa: 0, ulis: 0 });
    const liste = collegesDe([2023, 2024, 2025].map(ligne) as never);
    const p = projeterColleges(liste, new Map(), () => null, 2027, { rentree: 2026, attendus: att }).get("0280001A")!;
    // Sans secteur, le taux d'arrivée est la moyenne des collèges, à défaut 0,9.
    expect(p.secto).toMatchObject({ rentree: 2026, affectes: 100, taux: 0.9, tauxPropre: false });
    expect(p.annees.get(2026)!.niveaux.n6).toBe(90);
    expect(p.annees.get(2027)!.niveaux.n5).toBe(90);
  });
});
