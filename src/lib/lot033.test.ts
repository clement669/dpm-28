/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-33 — Tests de la version 0.33.0 : la série historique des écoles.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Constat } from "./constat";
import { badgesEcole, compacter, decompacter, edDepartement, evolution, LigneOuverte, lireEnregistrement, pourcentage, rangs, series } from "./historique";

const fixture = JSON.parse(readFileSync(new URL("../../banc-essai/annuaire/effectifs.json", import.meta.url), "utf8")) as Record<string, unknown>[];
const ouvertes = fixture.map(lireEnregistrement).filter((l): l is LigneOuverte => l !== null);

const ligne = (uai: string, an: number, eleves: number, classes = 4): LigneOuverte => ({
  uai, an, commune: "28085", secteur: "Public", rep: "", classes, eleves, maternelle: 0, elementaire: eleves, ulis: 0, ueea: 0, cp: null, ce1: null, ce2: null, cm1: null, cm2: null,
});

describe("données publiées", () => {
  it("lit un enregistrement de l'API, rentrée en année ou en date", () => {
    const l = lireEnregistrement({ rentree_scolaire: "2025-01-01T00:00:00+00:00", numero_ecole: "0289901a", secteur: "PUBLIC", rep: "1", rep_plus: "SANS OBJET", nombre_total_classes: 9, nombre_total_eleves: 134, nombre_eleves_ulis: 10, nombre_eleves_ueea: 0 });
    expect(l).toMatchObject({ uai: "0289901A", an: 2025, secteur: "Public", rep: "REP", classes: 9, eleves: 134, ulis: 10 });
    expect(lireEnregistrement({ rentree_scolaire: "2025", numero_ecole: "pas un UAI", nombre_total_eleves: 3 })).toBeNull();
    expect(lireEnregistrement({ rentree_scolaire: "2025", numero_ecole: "0289901A", rep_plus: "1", nombre_total_eleves: 3 })?.rep).toBe("REP+");
  });
  it("se range et se relit à l'identique, en compact", () => {
    for (const l of ouvertes.slice(0, 20)) expect(decompacter(JSON.parse(JSON.stringify(compacter(l))))).toEqual(l);
    expect(ouvertes.length).toBe(fixture.length);
  });
});

describe("séries", () => {
  const constat = { uai: "0289901A", rentree: "2026-2027", effTotal: 132, clTotal: 10, moyEcole: 13.2, effMat: 0, effElem: 121, effULIS: 11, uema: 0, cp: 24, ce1: 22, ce2: 27, cm1: 25, cm2: 23, educationPrioritaire: "REP", milieu: "U", ruralEloigne: "", ter: "", rpi: "", rpiDetail: "" } as unknown as Constat;
  const s = series(ouvertes, [constat]);
  it("réunit les deux sources, le constat faisant foi pour sa rentrée", () => {
    const t = s.get("0289901A")!;
    expect(t[0].an).toBe(2009);
    expect(t[t.length - 1]).toMatchObject({ an: 2026, source: "constat", eleves: 132, ed: 13.2, rep: "REP" });
    expect(t.every((a, i) => i === 0 || a.an > t[i - 1].an)).toBe(true);
  });
  it("calcule E/D sans les élèves d'ULIS", () => {
    const a = series([{ ...ligne("0289999Z", 2025, 110, 4), ulis: 10 }], []).get("0289999Z")![0];
    expect(a.ed).toBe(25);
  });
  it("mesure l'évolution sur un an et sur trois ans", () => {
    const t = series([ligne("A", 2020, 100), ligne("A", 2022, 100), ligne("A", 2025, 90), ligne("A", 2024, 120)].map((l) => ({ ...l, uai: "0289998Y" })), []).get("0289998Y")!;
    expect(evolution(t, 1)).toMatchObject({ delta: -30, taux: -0.25 });
    expect(evolution(t, 3)).toMatchObject({ delta: -10 });
    expect(evolution(t, 2)).toBeNull();
    expect(pourcentage(-0.25)).toBe("−25 %");
    expect(pourcentage(0.042)).toBe("+4,2 %");
    expect(pourcentage(0)).toBe("=");
  });
  it("classe les 10 plus fortes hausses et baisses, parmi les écoles d'au moins 30 élèves", () => {
    const l: LigneOuverte[] = [];
    for (let i = 0; i < 25; i++) {
      const uai = `02890${String(i).padStart(2, "0")}A`;
      l.push(ligne(uai, 2022, 100), ligne(uai, 2025, 100 + (i - 12) * 3));
    }
    l.push(ligne("0289950A", 2022, 10), ligne("0289950A", 2025, 20)); // +100 %, mais trop petite
    l.push(ligne("0289951A", 2022, 100)); // fermée
    const r = rangs(series(l, []), 3);
    expect(r.get("0289024A")).toEqual({ sens: "hausse", rang: 1, sur: 25 });
    expect(r.get("0289000A")).toEqual({ sens: "baisse", rang: 1, sur: 25 });
    expect(r.has("0289950A")).toBe(false);
    expect([...r.values()].filter((x) => x.sens === "hausse")).toHaveLength(10);
    expect(r.has("0289012A")).toBe(false); // stable
  });
  it("fait la moyenne E/D du département sur les seules données publiées", () => {
    const d = edDepartement(s);
    expect(d.has(2026)).toBe(false);
    expect(d.get(2025)).toBeGreaterThan(10);
  });
  it("donne les badges d'une école", () => {
    const t = s.get("0289901A")!;
    expect(badgesEcole("", t[t.length - 1], constat).map((b) => b.libelle)).toEqual(["rep"]);
    const rural = { ...constat, educationPrioritaire: "", milieu: "R", ter: "A", rpi: "RPD101" } as Constat;
    expect(badgesEcole("", { ...t[0], rep: "", classes: 1 }, rural).map((b) => b.code)).toEqual(["ter", "r", "rpi", "unique"]);
    expect(badgesEcole("REP+", undefined, undefined).map((b) => b.libelle)).toEqual(["rep+"]);
  });
});
