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

describe("0.47.0 — versions des pièces jointes", () => {
  it("met la nouvelle version en tête et garde les précédentes, dans la limite", async () => {
    const { celluleVersions, celluleRetablie } = await import("./documents");
    expect(celluleVersions(9, { fichier: 5, versions: [4, 3, 2] }, 3)).toEqual(["L", 9, 5, 4, 3]);
    expect(celluleVersions(9, { fichier: 5, versions: [] }, 0)).toEqual(["L", 9]);
    expect(celluleVersions(9, { fichier: 0, versions: [] }, 3)).toEqual(["L", 9]);
    expect(celluleRetablie(4, { fichier: 5, versions: [4, 3] })).toEqual(["L", 4, 5, 3]);
  });
});

describe("0.47.1 — import des civilités", () => {
  it("lit PRENOM et NOM séparés, sans prendre les prénoms pour les noms", async () => {
    const { lireImport } = await import("./annuaire");
    const r = lireImport([
      ["RNE", "CIVILITE", "PRENOM", "NOM"],
      ["0289901A", "Madame", "Alice", "DUPRÉ"],
      ["0289902B", "Monsieur", "", "MARTIN"],
    ])!;
    expect(r.colonnes.nom).toBe("PRENOM + NOM");
    expect(r.lignes.map((l) => l.nom)).toEqual(["Alice DUPRÉ", "MARTIN"]);
  });
});
