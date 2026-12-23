/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-99 — Version 0.99.0 : « Convertir un document » (§CONVERSIONS). Ce que chaque fichier
 * peut devenir, le Markdown en document, le texte d'un Word, le texte en ANSI pour Windows.
 * La conversion par Word ou Excel (§POSTE-BUREAUTIQUE-COM) ne s'essaie que sur un poste.
 */
import { describe, expect, it } from "vitest";
import { conversionsPour, genreConversion, lireTexte, markdownEnNoeud, nomConverti, texteDocx, texteWindows, titreDe } from "./conversions";
import { docxDepuisDocument } from "./exportWord";
import { outil, outilsPourFichiers } from "./boiteOutils";

const f = (name: string, type = "") => ({ name, type });

describe("0.99.0 — ce que chaque fichier peut devenir", () => {
  it("reconnaît les genres, même sans type", () => {
    expect(genreConversion(f("note.PDF"))).toBe("pdf");
    expect(genreConversion(f("photo.jpeg"))).toBe("image");
    expect(genreConversion(f("courrier.docx"))).toBe("word");
    expect(genreConversion(f("vieux.doc"))).toBe("word");
    expect(genreConversion(f("partenaire.odt"))).toBe("word");
    expect(genreConversion(f("effectifs.xlsx"))).toBe("classeur");
    expect(genreConversion(f("notes.md"))).toBe("texte");
    expect(genreConversion(f("archive.zip"))).toBeNull();
  });
  it("un PDF : d'abord Word modifiable (par Word), puis les images (navigateur)", () => {
    const c = conversionsPour("pdf");
    expect(c.map((x) => [x.vers, x.par])).toEqual([["docx", "word"], ["png", "navigateur"], ["jpg", "navigateur"]]);
  });
  it("un Word : PDF d'abord, sans proposer son propre format", () => {
    expect(conversionsPour("word", "a.docx").map((x) => x.vers)).toEqual(["pdf", "odt", "txt"]);
    expect(conversionsPour("word", "a.odt").map((x) => x.vers)).toEqual(["pdf", "docx"]);
    expect(conversionsPour("classeur", "a.xlsx")).toEqual([expect.objectContaining({ vers: "pdf", par: "excel" }), expect.objectContaining({ vers: "ods", par: "navigateur" })]);
    expect(conversionsPour("texte", "a.md").every((x) => x.par === "navigateur")).toBe(true);
  });
  it("nomme le résultat d'après l'original", () => {
    expect(nomConverti("Note de service.docx", "pdf")).toBe("Note de service.pdf");
    expect(nomConverti("sans-extension", "txt")).toBe("sans-extension.txt");
  });
  it("l'outil est dans la boîte, et proposé pour un document Word déposé", () => {
    expect(outil("convertir")?.titre).toBe("Convertir un document");
    expect(outilsPourFichiers([f("courrier.docx")]).map((o) => o.id)).toContain("convertir");
  });
});

describe("0.99.0 — un texte ou un Markdown en document", () => {
  const md = "# Calendrier fictif\n\nLa campagne **ouvre** le *lundi*\net ferme le vendredi.\n\n## Étapes\n\n- saisie des **demandes _urgentes_**\n- commissions\n  (deux jours)\n1. premier\n2. second\n\n> À retenir\n\n---\n\nFin `code`.";
  const doc = markdownEnNoeud(md);
  const types = doc.content!.map((n) => n.type);
  it("titres, paragraphes, listes, citation, filet", () => {
    expect(types).toEqual(["heading", "paragraph", "heading", "bulletList", "orderedList", "blockquote", "horizontalRule", "paragraph"]);
    expect(doc.content![0].attrs).toEqual({ level: 1 });
    expect(titreDe(doc, "x.md")).toBe("Calendrier fictif");
  });
  it("les lignes d'un paragraphe se rejoignent ; gras et italique deviennent des marques", () => {
    const p = doc.content![1].content!;
    expect(p.map((n) => n.text).join("")).toBe("La campagne ouvre le lundi et ferme le vendredi.");
    expect(p.find((n) => n.text === "ouvre")!.marks).toEqual([{ type: "bold" }]);
    expect(p.find((n) => n.text === "lundi")!.marks).toEqual([{ type: "italic" }]);
  });
  it("l'italique dans le gras garde les deux ; une ligne en retrait suit l'élément de liste", () => {
    const items = doc.content![3].content!;
    const urgentes = items[0].content![0].content!.find((n) => n.text === "urgentes")!;
    expect(urgentes.marks!.map((m) => m.type).sort()).toEqual(["bold", "italic"]);
    expect(items[1].content![0].content!.map((n) => n.text).join("")).toBe("commissions (deux jours)");
  });
  it("un texte brut garde une ligne par paragraphe, sans lire d'astérisques", () => {
    const t = markdownEnNoeud("Ligne *un*\nLigne deux\n\n", false);
    expect(t.content!.map((n) => n.content?.[0]?.text)).toEqual(["Ligne *un*", "Ligne deux"]);
  });
  it("le document s'exporte en Word, et le texte d'un Word se relit", () => {
    const octets = docxDepuisDocument(doc, "Calendrier fictif");
    const texte = texteDocx(octets);
    expect(texte).toContain("Calendrier fictif\r\n");
    expect(texte).toContain("La campagne ouvre le lundi et ferme le vendredi.");
    expect(texte).toContain("commissions (deux jours)");
    expect(() => texteDocx(new Uint8Array([1, 2, 3]))).toThrow(/pas un document Word/);
  });
});

describe("0.99.0 — le texte pour Windows (ANSI)", () => {
  it("accents, euro, œ et guillemets en Windows-1252", () => {
    const r = texteWindows("Élève « cœur » 12 € – fin");
    expect(r.ansi).toBe(true);
    expect(Array.from(r.octets.slice(0, 5))).toEqual([0xc9, 0x6c, 0xe8, 0x76, 0x65]);
    expect(r.octets).toContain(0x80); // €
    expect(r.octets).toContain(0x9c); // œ
    expect(r.octets).toContain(0x96); // tiret demi-cadratin
    expect(lireTexte(r.octets)).toBe("Élève « cœur » 12 € – fin");
  });
  it("une espace fine devient insécable ; un signe hors ANSI garde l'UTF-8 avec sa marque", () => {
    expect(texteWindows("Note\u202f:").octets).toEqual(new Uint8Array([0x4e, 0x6f, 0x74, 0x65, 0xa0, 0x3a]));
    const r = texteWindows("étape → suite");
    expect(r.ansi).toBe(false);
    expect(Array.from(r.octets.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(lireTexte(new TextEncoder().encode("déjà"))).toBe("déjà");
  });
});
