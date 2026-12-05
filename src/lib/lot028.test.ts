/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.28.0 (lot 17c) : les repères dans la messagerie (§ICI, §TCHAT).
 */
import { describe, expect, it } from "vitest";
import { cleRepere, lienRepere, repereDossier, reperePage } from "./reperes";
import { apercu, estCache } from "./tchat";

describe("repères dans la messagerie", () => {
  it("désigne une page de l'outil", () => {
    const p = reperePage("#/calendrier", "Calendrier");
    expect(cleRepere(p)).toBe("page:#/calendrier");
    expect(lienRepere(p)).toBe("#/calendrier");
    expect(p.titre).toBe("Calendrier");
    expect(reperePage("", "").titre).toBe("Pilotage DPM");
  });
  it("résume un message et reconnaît les contenus de service", () => {
    const d = repereDossier({ id: 3, titre: "Carte scolaire 2027" });
    expect(apercu({ t: "repere", repere: d, ici: true })).toBe("Où j'en suis : Carte scolaire 2027");
    expect(apercu({ t: "repere", repere: d })).toBe("Repère : Carte scolaire 2027");
    expect(apercu({ t: "texte", texte: "Bonjour" })).toBe("Bonjour");
    expect(estCache({ t: "reaction", cible: 1, emoji: "👍" })).toBe(true);
    expect(estCache({ t: "repere", repere: d })).toBe(false);
  });
});
