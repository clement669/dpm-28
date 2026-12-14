/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-50 — Les champs dans « Rédiger » (§CHAMP-NOEUD, §CHAMP-REMPLIR).
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { docxDepuisDocument } from "./exportWord";
import { schemaProcedure } from "./editeurProcedure";

const doc = {
  type: "doc",
  attrs: { destinataire: { cle: "uai:0280000A", nom: "École Les Tilleuls" } },
  content: [
    { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "Formule d'appel" } }, { type: "text", text: "," }] },
    { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "Adresse postale" }, marks: [{ type: "bold" }] }] },
  ],
};

describe("les champs dans Rédiger", () => {
  it("font partie du schéma des écrits, avec l'établissement choisi dans les réglages du document", () => {
    const n = schemaProcedure().nodeFromJSON(doc);
    expect(n.attrs.destinataire).toEqual({ cle: "uai:0280000A", nom: "École Les Tilleuls" });
    expect(n.textContent).toBe(",");
    expect(n.child(0).child(0).type.name).toBe("champ");
  });

  it("prennent leur valeur dans le Word, sur plusieurs lignes au besoin, mise en forme comprise", () => {
    const valeurs: Record<string, string> = { "Formule d'appel": "Madame la Directrice", "Adresse postale": "École Les Tilleuls\n2 rue des Écoles\n28260 ANET" };
    const x = strFromU8(unzipSync(docxDepuisDocument(doc, "Essai", { champ: (j) => valeurs[j] ?? `«${j}»` }))["word/document.xml"]);
    expect(x).toContain(">Madame la Directrice</w:t>");
    expect(x).toContain("<w:b/></w:rPr><w:br/><w:t xml:space=\"preserve\">2 rue des Écoles</w:t>");
  });

  it("restent « «Nom» » sans établissement choisi", () => {
    const x = strFromU8(unzipSync(docxDepuisDocument(doc, "Essai"))["word/document.xml"]);
    expect(x).toContain("«Formule d&apos;appel»".replace("&apos;", "'"));
  });
});
