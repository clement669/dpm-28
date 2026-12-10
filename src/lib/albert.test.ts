/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-ALBERT — Tests d'Albert dans le logiciel du poste : modèle, consigne, lecture de la réponse.
 */
import { describe, expect, it } from "vitest";
import { choisirModele, LONGUEUR_MAX, lireResume, messagesResume, resumeEnTexte } from "./albert";

describe("choisirModele", () => {
  it("prend le préféré parmi ceux qu'Albert propose, jamais la transcription", () => {
    const liste = { data: [{ id: "whisper-large-v3" }, { id: "gpt-oss-120b" }, { id: "gemma-4-31b-it" }, { id: "bge-m3" }] };
    expect(choisirModele(liste)).toBe("gemma-4-31b-it");
    expect(choisirModele({ data: [{ id: "whisper-large-v3" }, { id: "modele-inconnu" }] })).toBe("modele-inconnu");
    expect(choisirModele({ data: [{ id: "whisper-large-v3", type: "automatic-speech-recognition" }] })).toBeNull();
    expect(choisirModele(null)).toBeNull();
  });
});

describe("messagesResume", () => {
  it("donne la consigne puis le document, et coupe un texte trop long", () => {
    const court = messagesResume("Note.pdf", "Texte   court.\n\n\n\nFin.");
    expect(court.coupe).toBe(false);
    expect(court.messages[0].role).toBe("system");
    expect(court.messages[1].content).toContain("« Note.pdf »");
    expect(court.messages[1].content).toContain("Texte court.\n\nFin.");
    const long = messagesResume("Long.pdf", "a".repeat(LONGUEUR_MAX + 10));
    expect(long.coupe).toBe(true);
    expect(long.messages[1].content).toContain("seul le début");
  });
});

describe("lireResume", () => {
  it("lit le JSON, même entouré de texte, de ```json ou d'une réflexion", () => {
    const r = lireResume('<think>je réfléchis {</think>Voici :\n```json\n{"resume":"Une note.","points":["A"],"demandes":[],"cites":["Collège fictif"]}\n```');
    expect(r).toEqual({ resume: "Une note.", points: ["A"], demandes: [], cites: ["Collège fictif"], brut: false });
  });
  it("montre le texte tel quel s'il n'y a pas de JSON", () => {
    const r = lireResume("Le document parle des effectifs.");
    expect(r.brut).toBe(true);
    expect(r.resume).toBe("Le document parle des effectifs.");
  });
  it("met le résumé en texte simple", () => {
    const t = resumeEnTexte("Note.pdf", { resume: "Une note.", points: ["A"], demandes: [], cites: [], brut: false });
    expect(t).toBe("Résumé de « Note.pdf »\n\nUne note.\n\nPoints essentiels\n- A");
  });
});
