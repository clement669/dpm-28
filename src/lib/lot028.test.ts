/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.28.0 (lot 17c) : les repères dans la messagerie (§ICI, §TCHAT).
 */
import { describe, expect, it } from "vitest";
import { cleRepere, lienRepere, repereDossier, reperePage } from "./reperes";
import { apercu, directVivant, estCache, MessageTchat, suiveurs } from "./tchat";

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
  it("dit si un partage en direct est vivant, et qui le suit", () => {
    const d = repereDossier({ id: 3, titre: "Carte scolaire 2027" });
    expect(directVivant({ t: "repere", repere: d, direct: { actif: true, depuis: 0, le: 1000 } }, 1100)).toBe(true);
    expect(directVivant({ t: "repere", repere: d, direct: { actif: true, depuis: 0, le: 1000 } }, 1200)).toBe(false);
    expect(directVivant({ t: "repere", repere: d, direct: { actif: false, depuis: 0, le: 1000 } }, 1001)).toBe(false);
    const msg = (id: number, auteur: string): MessageTchat => ({ id, conversation: 1, version: 1, auteur, quand: id, visibleLe: 0, contenu: "", supprime: false });
    const liste = [msg(2, "a@x.fr"), msg(3, "b@x.fr"), msg(4, "a@x.fr")];
    const contenus = new Map([
      [2, { t: "suivi" as const, cible: 1, actif: true }],
      [3, { t: "suivi" as const, cible: 1, actif: true }],
      [4, { t: "suivi" as const, cible: 1, actif: false }],
    ]);
    expect(suiveurs(1, liste, contenus)).toEqual(["b@x.fr"]);
  });
});
