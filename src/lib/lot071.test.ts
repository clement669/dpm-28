/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.71.0 : un document de Rédiger devient un modèle pour l'équipe (§ECRITS-MODELES-DOCUMENT).
 */
import { describe, expect, it } from "vitest";
import { documentPourModele, lireModeleDocument } from "../components/ModeleDocument";
import { versModeleCourrier } from "../donnees/modele";

describe("modèle de document", () => {
  it("garde le document, sans ce qui n'appartient qu'à lui", () => {
    const d = documentPourModele({
      type: "doc",
      attrs: { tableur: "x", publipostage: "y", modeleDocument: 3, marges: 2 },
      content: [{ type: "enTete", attrs: { suivis: ["a@b.fr"], objet: "Objet" } }, { type: "paragraph", content: [{ type: "text", text: "Bonjour" }] }],
    });
    expect(d.attrs).toEqual({ marges: 2 });
    expect(d.content?.[0].attrs).toEqual({ suivis: [], objet: "Objet" });
    expect(d.content?.[1].content?.[0].text).toBe("Bonjour");
  });
  it("relit un modèle, et refuse ce qui n'en est pas un", () => {
    expect(lireModeleDocument('{"type":"doc","content":[]}')?.type).toBe("doc");
    expect(lireModeleDocument("Bonjour «Commune»")).toBeNull();
  });
  it("reconnaît la source « Document » dans la table des modèles", () => {
    expect(versModeleCourrier({ id: 4, Source: "Document", Titre: "Convocation" } as never).source).toBe("Document");
  });
});
