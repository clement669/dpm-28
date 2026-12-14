/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-49 — Les couches superposées de la vue en courbes (§COURBES-COUCHES).
 */
import { describe, expect, it } from "vitest";
import { axesDesMesures, enAvant, MESURES_MAX, reprendreReglages, titreAxe, TRAITS_MESURES } from "./couches";

const mesures = [
  { cle: "eleves", unite: "élèves" },
  { cle: "ed", unite: "élèves par classe" },
  { cle: "cp", unite: "élèves" },
  { cle: "classes", unite: "classes" },
];

describe("couches superposées", () => {
  it("met à gauche l'unité de la première mesure, le reste à droite ; tout à gauche en base 100", () => {
    const a = axesDesMesures(mesures, false);
    expect([...a.values()]).toEqual(["g", "d", "g", "d"]);
    expect(titreAxe(mesures, a, "g")).toBe("élèves");
    expect(titreAxe(mesures, a, "d")).toBe("élèves par classe · classes");
    expect([...axesDesMesures(mesures, true).values()]).toEqual(["g", "g", "g", "g"]);
  });

  it("reprend les réglages d'avant (une mesure, un contexte) sans rien perdre", () => {
    expect(reprendreReglages({ mesure: "classes", mesureCollege: "6e", superposer: "naissances", base100: true })).toEqual({ mesures: ["classes"], mesuresColleges: ["6e"], contextes: ["naissances"], base100: true });
    expect(reprendreReglages({ superposer: "" })).toEqual({ contextes: [] });
    expect(reprendreReglages({ mesures: ["eleves", "cp"], contextes: ["autorises"] })).toEqual({ mesures: ["eleves", "cp"], contextes: ["autorises"] });
  });

  it("met en avant le territoire, la mesure ou le contexte survolé", () => {
    const c = { territoire: "Dreux 1", mesure: "eleves" };
    expect(enAvant(null, c)).toBe(true);
    expect(enAvant("t:Dreux 1", c)).toBe(true);
    expect(enAvant("t:Chartres", c)).toBe(false);
    expect(enAvant("m:cp", c)).toBe(false);
    expect(enAvant("c:naissances", { territoire: "x", contexte: "naissances" })).toBe(true);
  });

  it("a un trait distinct par mesure", () => {
    expect(new Set(TRAITS_MESURES).size).toBe(MESURES_MAX);
  });
});
