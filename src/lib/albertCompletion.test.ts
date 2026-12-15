/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * La suite au fil de la saisie (§ALBERT-COMPLETION).
 */
import { describe, expect, it } from "vitest";
import { completionPossible, lireCompletion, premierMot } from "./albertCompletion";

describe("complétion au fil de la saisie", () => {
  it("ne propose qu'au milieu d'une phrase commencée", () => {
    expect(completionPossible("Nous vous prions de bien")).toBe(true);
    expect(completionPossible("Nous vous prions.")).toBe(false);
    expect(completionPossible("Phrase finie. Deux mots")).toBe(false);
    expect(completionPossible("Ligne\n")).toBe(false);
  });
  it("retire la répétition du texte et pose la bonne espace", () => {
    expect(lireCompletion("de bien vouloir transmettre les effectifs.", "Nous vous prions de bien")).toBe(" vouloir transmettre les effectifs.");
    expect(lireCompletion("« vouloir répondre »", "Nous vous prions de bien ")).toBe("vouloir répondre");
    expect(lireCompletion(", avant le vendredi.", "Merci de répondre")).toBe(", avant le vendredi.");
    expect(lireCompletion("Texte vide", "Merci de répondre")).toBe("");
  });
  it("prend un mot à la fois", () => {
    expect(premierMot(" vouloir transmettre")).toBe(" vouloir ");
  });
});
