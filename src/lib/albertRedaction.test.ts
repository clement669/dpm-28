/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Albert dans Rédiger (§ALBERT-REDACTION) : les demandes, la lecture des réponses, les champs et les écarts.
 */
import { describe, expect, it } from "vitest";
import { champsPerdus, ecarts, lireProposition, messagesRedaction } from "./albertRedaction";

describe("demandes à Albert", () => {
  it("envoie la consigne et le passage, avec la règle des champs", () => {
    const m = messagesRedaction("corriger", "Bonjour «Formule d'appel»");
    expect(m[0].content).toContain("chevrons");
    expect(m[1].content).toContain("orthographe");
    expect(m[1].content).toContain("Texte :\nBonjour «Formule d'appel»");
  });
  it("écrit à partir de notes, avec le début du document pour le ton", () => {
    const m = messagesRedaction("ecrire", "", "relance mairies, 15 janvier", "Objet : effectifs");
    expect(m[1].content).toContain("relance mairies");
    expect(m[1].content).toContain("Objet : effectifs");
  });
});

describe("lecture de la proposition", () => {
  it("retire ce qu'un modèle ajoute autour", () => {
    expect(lireProposition("<think>hmm</think>Voici le texte corrigé :\n\nLigne un.\n\nLigne deux.")).toBe("Ligne un.\nLigne deux.");
    expect(lireProposition("```\nTexte.\n```")).toBe("Texte.");
    expect(lireProposition("« Une phrase. »")).toBe("Une phrase.");
  });
  it("garde des guillemets qui entourent un champ", () => {
    expect(lireProposition("«Commune» est concernée.")).toBe("«Commune» est concernée.");
  });
});

describe("champs et écarts", () => {
  it("repère un champ perdu", () => {
    expect(champsPerdus("À «Commune», le «Maire»", "À la commune, le «Maire»")).toEqual(["Commune"]);
    expect(champsPerdus("«A» «A»", "«A» «A»")).toEqual([]);
  });
  it("marque les mots ajoutés et retirés", () => {
    const e = ecarts("merci de répondre", "je vous remercie de répondre")!;
    expect(e.filter((m) => m.sorte === "retrait").map((m) => m.texte.trim())).toContain("merci");
    expect(e.filter((m) => m.sorte === "pareil").map((m) => m.texte).join("")).toContain("de répondre");
  });
});
