/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-MARQUE — Le nom et l'icône propres à un document.
 */
import { describe, expect, it } from "vitest";
import { ecrireMarque, lireMarque, MARQUE_ORIGINE } from "./marque";

describe("marque de l'outil", () => {
  it("garde l'origine sans réglage ou si la valeur est abîmée", () => {
    expect(lireMarque(undefined)).toBe(MARQUE_ORIGINE);
    expect(lireMarque("{pas du json")).toBe(MARQUE_ORIGINE);
  });

  it("relit ce qu'elle a écrit, nom vide remplacé, longueurs bornées", () => {
    const m = { nom: "  Outil du 45  ", sousTitre: "DSDEN du Loiret", icone: { nom: "rocket-line", dessin: "<path d='M0 0'/>" } };
    expect(lireMarque(ecrireMarque(m))).toEqual({ nom: "Outil du 45", sousTitre: "DSDEN du Loiret", icone: m.icone });
    expect(lireMarque(ecrireMarque({ ...m, nom: " " })).nom).toBe("Pilotage DPM");
    expect(lireMarque(JSON.stringify({ nom: "x".repeat(80) })).nom.length).toBe(40);
  });

  it("refuse une icône mal formée", () => {
    expect(lireMarque(JSON.stringify({ nom: "A", icone: { nom: 3 } })).icone).toBeNull();
  });
});
