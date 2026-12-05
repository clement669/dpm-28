/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.29.0 (lot 19) : le classement de Rechercher partout (§RECHERCHE-CLASSEMENT).
 */
import { describe, expect, it } from "vitest";
import { score } from "../components/RecherchePartout";

describe("Rechercher partout", () => {
  it("classe les résultats", () => {
    expect(score(["luce"], "Lucé")).toBeGreaterThan(score(["luce"], "Mairie de Lucé"));
    expect(score(["luce"], "Mairie de Lucé")).toBeGreaterThan(score(["luce"], "Lycée du Val", "Lucé"));
    expect(score(["luce"], "Lycée du Val", "Lucé")).toBeGreaterThan(0);
    expect(score(["carte", "2027"], "Carte scolaire 2027")).toBeGreaterThan(0);
    expect(score(["carte", "2028"], "Carte scolaire 2027")).toBe(0);
    expect(score([], "Accueil")).toBe(0);
    expect(score(["l'eure"], "Val de l'Eure")).toBeGreaterThan(0);
  });
});
