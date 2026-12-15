/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-85 — Version 0.85.0 : la perle des groupes de choix (§MATIERE-PISTES).
 */
import { describe, expect, it } from "vitest";
import { PISTES, placePerle } from "./matiere";

describe("la perle des groupes de choix", () => {
  it("prend la place du bouton actif, arrondie au pixel", () => {
    expect(placePerle({ offsetLeft: 4.4, offsetTop: 4, offsetWidth: 80.6, offsetHeight: 32 })).toEqual({ x: 4, y: 4, l: 81, h: 32 });
  });
  it("se cache sans choix actif, ou si le bouton est masqué", () => {
    expect(placePerle(null)).toBeNull();
    expect(placePerle({ offsetLeft: 0, offsetTop: 0, offsetWidth: 0, offsetHeight: 0 })).toBeNull();
  });
  it("suit les groupes historiques et la classe générique", () => {
    for (const c of [".m-piste", ".filtres", ".bascule", ".cs-barre__periode", ".segments"]) expect(PISTES).toContain(c);
  });
});
