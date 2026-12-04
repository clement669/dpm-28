/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.21.8 : les tableaux à filets (§EXTRACTION-GRILLE). Données fictives.
 */
import { describe, expect, it } from "vitest";
import { enTsv, Grille, Mot, tableauDepuisGrille, tableauDeZones, zonesDeGrille } from "./extraction";

// Trois rangées, trois colonnes ; le titre de la première rangée couvre les colonnes 2 et 3.
const g: Grille = {
  h: [0, 100, 200, 300],
  v: [0, 300, 400, 500],
  murV: [
    [true, true, false, true],
    [true, true, true, true],
    [true, true, true, true],
  ],
  murH: [
    [true, true, true],
    [true, true, true],
    [true, true, true],
    [true, true, true],
  ],
};
const mot = (texte: string, x: number, y: number): Mot => ({ texte, x0: x, y0: y, x1: x + 8 * texte.length, y1: y + 20 });

describe("tableau à filets", () => {
  it("cases fusionnées : une seule zone, texte dans la première case", () => {
    const z = zonesDeGrille(g);
    expect(z).toHaveLength(8);
    expect(z[1]).toEqual({ i: 0, j: 1, i2: 0, j2: 2 });
  });
  it("une case garde ses lignes ; rangées et colonnes vides retirées", () => {
    const t = tableauDepuisGrille(
      [mot("École", 10, 20), mot("Effectifs", 320, 20), mot("Les", 10, 120), mot("Tilleuls", 50, 120), mot("1", 10, 150), mot("rue", 30, 150), mot("Haute", 70, 150), mot("12", 320, 120), mot("3", 420, 120)],
      g,
    );
    expect(t).toEqual([
      ["École", "Effectifs", ""],
      ["Les Tilleuls\n1 rue Haute", "12", "3"],
    ]);
  });
  it("cases lues une à une (scan)", () => {
    const z = zonesDeGrille(g);
    expect(tableauDeZones(g, z, (_, k) => (k === 0 ? "A" : k === 3 ? "B" : ""))).toEqual([["A", ""], ["", "B"]]);
  });
  it("copie pour Excel : une case sur plusieurs lignes est entre guillemets", () => {
    expect(enTsv([["a\nb", 'c"d']])).toBe('"a\nb"\tc"d');
  });
});
