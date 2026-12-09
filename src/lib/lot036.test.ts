/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-36 — Tests de la version 0.36 : les séries des courbes en plein écran.
 */
import { describe, expect, it } from "vitest";
import type { EcoleCS } from "./carteScolaire";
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
    expect(COULEURS_SERIES).toHaveLength(6);
    expect(new Set(COULEURS_SERIES).size).toBe(6);
  });
});
