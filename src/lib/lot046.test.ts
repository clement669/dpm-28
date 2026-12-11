/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-46 — Version 0.46.0 (lot D « Fichiers ») : dossier déposé, documents à modifier.
 */
import { describe, expect, it } from "vitest";
import { applicationBureautique, fichierIgnore, nomAutreVersion } from "./documents";

describe("0.46.0 — fichiers", () => {
  it("écarte les fichiers cachés, de système et de verrou d'un dossier déposé", () => {
    expect(fichierIgnore("Thumbs.db")).toBe(true);
    expect(fichierIgnore("desktop.ini")).toBe(true);
    expect(fichierIgnore("~$Note au DASEN.docx")).toBe(true);
    expect(fichierIgnore(".DS_Store")).toBe(true);
    expect(fichierIgnore("Note au DASEN.docx")).toBe(false);
  });
  it("reconnaît l'application qui modifiera une pièce", () => {
    expect(applicationBureautique("Note.DOCX")).toBe("Word");
    expect(applicationBureautique("Effectifs 2027.xlsx")).toBe("Excel");
    expect(applicationBureautique("export.csv")).toBe("Excel");
    expect(applicationBureautique("Présentation.pptx")).toBe("PowerPoint");
    expect(applicationBureautique("compte rendu.odt")).toBe("l'application habituelle");
    expect(applicationBureautique("scan.pdf")).toBeNull();
    expect(applicationBureautique("sans extension")).toBeNull();
  });
  it("nomme une seconde version jointe à côté", () => {
    expect(nomAutreVersion("Rapport.docx", "Julie")).toBe("Rapport (version de Julie).docx");
    expect(nomAutreVersion("Rapport", "Julie")).toBe("Rapport (version de Julie)");
  });
});
