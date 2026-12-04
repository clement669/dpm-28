/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.20.1 : les documents numérisés (tableaux, dates, PDF cherchable, reconnaissance de texte).
 */
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { echeancesDuTexte, enTsv, Mot, nombreFrancais, tableauDepuisMots } from "./extraction";
import { assemblerPdfCherchable } from "./pdfCherchable";

const NOTE = `Le calendrier de la campagne est fixé comme suit :
- lundi 11 janvier 2027 : ouverture de la saisie des demandes ;
- vendredi 5 février 2027 : clôture de la saisie ;
- du 8 au 19 mars 2027 : commissions départementales ;
- avant le 2 avril 2027 : transmission des arrêtés aux familles.
Réunion de bilan le 3/06/2027.`;

describe("dates d'une note", () => {
  it("trouve les dates, les périodes et les échéances, avec un titre tiré de la ligne", () => {
    const e = echeancesDuTexte(NOTE, new Date(2026, 11, 4));
    expect(e.map((x) => [x.date, x.fin, x.nature, x.titre])).toEqual([
      ["2027-01-11", "", "date", "Ouverture de la saisie des demandes"],
      ["2027-02-05", "", "date", "Clôture de la saisie"],
      ["2027-03-08", "2027-03-19", "période", "Commissions départementales"],
      ["2027-04-02", "", "échéance", "Transmission des arrêtés aux familles"],
      ["2027-06-03", "", "date", "Réunion de bilan"],
    ]);
  });
  it("devine l'année manquante d'après la date du jour, et ignore les dates impossibles", () => {
    const e = echeancesDuTexte("Retour attendu le 15 janvier.\nDate fantaisiste : 31 février 2027.\nRentrée le 1er septembre.", new Date(2026, 11, 4));
    expect(e.map((x) => x.date)).toEqual(["2027-01-15", "2027-09-01"]);
  });
});

describe("tableau depuis des mots positionnés", () => {
  const ligne = (y: number, cellules: [number, string][]): Mot[] =>
    cellules.flatMap(([x, t]) => {
      let cx = x;
      return t.split(" ").map((w) => {
        const m = { texte: w, x0: cx, y0: y, x1: cx + w.length * 18, y1: y + 36 };
        cx = m.x1 + 12;
        return m;
      });
    });
  it("range les cellules en colonnes et garde le plus grand tableau de la page", () => {
    const mots = [
      ...ligne(100, [[200, "Le calendrier de la campagne est fixé comme suit"]]),
      ...ligne(300, [[200, "Département"], [900, "Écoles"], [1250, "Élèves"]]),
      ...ligne(370, [[200, "Cher"], [900, "42"], [1250, "1 215"]]),
      ...ligne(440, [[200, "Eure-et-Loir"], [905, "58"], [1248, "1 874"]]),
      ...ligne(510, [[200, "Indre"], [900, "27"]]),
    ];
    const t = tableauDepuisMots(mots);
    expect(t).toEqual([
      ["Département", "Écoles", "Élèves"],
      ["Cher", "42", "1 215"],
      ["Eure-et-Loir", "58", "1 874"],
      ["Indre", "27", ""],
    ]);
    expect(enTsv(t).split("\n")[1]).toBe("Cher\t42\t1 215");
  });
  it("lit les nombres à la française", () => {
    expect([nombreFrancais("1 874"), nombreFrancais("12,5"), nombreFrancais("-3"), nombreFrancais("Cher"), nombreFrancais("1 87")]).toEqual([1874, 12.5, -3, null, null]);
  });
});

describe("PDF cherchable", () => {
  // Une image JPEG d'un pixel blanc.
  const JPEG = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k="), (c) => c.charCodeAt(0));
  it("pose le texte reconnu, invisible, à sa place, et l'extraction le retrouve", async () => {
    const octets = await assemblerPdfCherchable(
      [{ largeurPt: 595, hauteurPt: 842, jpeg: JPEG, largeurPx: 2480, hauteurPx: 3508, mots: [{ texte: "Calendrier", x0: 200, y0: 300, x1: 600, y1: 350 }, { texte: "œuvre≥", x0: 650, y0: 300, x1: 900, y1: 350 }] }],
      "Note fictive",
    );
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: octets.slice(), useSystemFonts: false }).promise;
    const page = await doc.getPage(1);
    const contenu = await page.getTextContent();
    const textes = contenu.items.map((i) => ("str" in i ? i.str : "")).join(" ");
    expect(textes).toContain("Calendrier");
    expect(textes).toContain("œuvre?");
    expect(new TextDecoder("latin1").decode(octets.slice(0, 8))).toBe("%PDF-1.7");
  });
});

describe("reconnaissance de texte (Tesseract, sur une note fictive numérisée)", () => {
  it("lit la note, en tire le tableau et les dates", async () => {
    const { createWorker } = await import("tesseract.js");
    const racine = fileURLToPath(new URL("../../", import.meta.url));
    const w = await createWorker("fra", 1, { langPath: `${racine}node_modules/@tesseract.js-data/fra/4.0.0_best_int`, cachePath: tmpdir(), gzip: true });
    const r = await w.recognize(readFileSync(`${racine}banc-essai/ocr/note-numerisee.png`), {}, { text: true, blocks: true });
    await w.terminate();
    const mots: Mot[] = (r.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ texte: x.text, ...x.bbox })))));
    expect(r.data.text).toContain("commissions départementales");
    const dates = echeancesDuTexte(r.data.text, new Date(2026, 11, 4)).map((e) => e.date);
    expect(dates).toEqual(expect.arrayContaining(["2027-01-11", "2027-02-05", "2027-03-08", "2027-04-02"]));
    const t = tableauDepuisMots(mots);
    expect(t[0]).toEqual(["Département", "Écoles", "Élèves", "Heures"]);
    // L'espace fine des milliers se perd parfois à la lecture : « 1 874 » ou « 1874 », le nombre est le même.
    const ligne = t.find((l) => l[0] === "Eure-et-Loir")!;
    expect([ligne[0], ligne[1], nombreFrancais(ligne[2]) ?? nombreFrancais(ligne[2].replace(/\s/g, "")), ligne[3]]).toEqual(["Eure-et-Loir", "58", 1874, "132"]);
  }, 120000);
});
