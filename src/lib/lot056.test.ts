/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.56.0 : fin de la réunion de Courriers et Rédiger : un modèle de courrier va et revient.
 */
import { describe, expect, it } from "vitest";
import { courrierDepuisDocument } from "../components/PaletteEcrit";
import { documentDepuisCourrier } from "./courrierVersEcrit";

describe("0.56.0 — modèle de courrier ⇄ document de Rédiger", () => {
  const modele = {
    objet: "Ouverture de classe à «Établissement»",
    texte: "«Formule d'appel»,\n\nJ'ai l'honneur de vous informer de l'ouverture d'une classe à **«Établissement»**.\n\n- rentrée 2027\n- «Commune»",
    signature: "Le directeur académique",
    filtres: undefined,
    modele: 7,
  };
  it("revient à l'identique", () => {
    const doc = documentDepuisCourrier(modele);
    expect(doc.attrs?.modeleCourrier).toBe(7);
    const c = courrierDepuisDocument(doc);
    expect(c.objet).toBe(modele.objet);
    expect(c.texte).toBe(modele.texte);
    expect(c.signature).toBe(modele.signature);
  });
  it("un document sans objet ni signature", () => {
    const c = courrierDepuisDocument({ type: "doc", content: [{ type: "enTete" }, { type: "paragraph", content: [{ type: "text", text: "Bonjour" }] }] });
    expect(c).toEqual({ objet: "", texte: "Bonjour", signature: "" });
  });
});
