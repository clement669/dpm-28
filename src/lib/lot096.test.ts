/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-96 — Version 0.96.0 : les formulaires PDF à remplir (§FORMULAIRE-PDF, §BOITE-FORMULAIRE),
 * sur le PDF fictif du banc (banc-essai/formulaires/demande-fictive.pdf).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFTextField } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { couperMot, MotFormulaire, nomDepuisLibelle, nomUnique, nomsUniques, problemes, reperer, traitsHorizontaux, typeDeTrace, typeDepuisLibelle } from "./formulairePdf";
import { cadreTourne, ecrireFormulaire, rectangleDansPage } from "../technique/formulairePdf";

const racine = fileURLToPath(new URL("../../", import.meta.url));
const FICTIF = new Uint8Array(readFileSync(`${racine}banc-essai/formulaires/demande-fictive.pdf`));

/** Les mots d'une page, comme les donne motsDePage pour un PDF numérique, en fractions. */
async function motsDuFictif(): Promise<MotFormulaire[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: FICTIF.slice(), useSystemFonts: false }).promise;
  const page = await doc.getPage(1);
  const vue = page.getViewport({ scale: 1 });
  const mots: MotFormulaire[] = [];
  for (const i of (await page.getTextContent()).items) {
    if (!("str" in i) || !i.str.trim()) continue;
    const t = pdfjs.Util.transform(vue.transform, i.transform);
    const h = Math.hypot(t[2], t[3]);
    let pos = 0;
    for (const p of i.str.split(/(\s+)/)) {
      if (p.trim()) mots.push({ texte: p, x0: (t[4] + (pos / i.str.length) * i.width) / vue.width, x1: (t[4] + ((pos + p.length) / i.str.length) * i.width) / vue.width, y0: (t[5] - h) / vue.height, y1: t[5] / vue.height });
      pos += p.length;
    }
  }
  return mots;
}

describe("0.96.0 — repérer les champs d'un formulaire", () => {
  it("coupe un mot autour de sa ligne à remplir", () => {
    const m = couperMot({ texte: "Nom:______", x0: 0, x1: 1, y0: 0, y1: 0.1 });
    expect(m.map((x) => [x.texte, x.blanc])).toEqual([["Nom:", false], ["______", true]]);
    expect(m[1].x0).toBeCloseTo(0.4);
  });

  it("nomme et devine le genre d'après le libellé", () => {
    expect(nomDepuisLibelle("Nom de l'école : ")).toBe("Nom de l'école");
    expect(typeDepuisLibelle("Date de la sortie")).toBe("date");
    expect(typeDepuisLibelle("Né(e) le")).toBe("date");
    expect(typeDepuisLibelle("Effectif")).toBe("nombre");
    expect(typeDepuisLibelle("Commune")).toBe("texte");
  });

  it("donne des noms uniques, sans point", () => {
    expect(nomUnique("Nom", ["nom"])).toBe("Nom 2");
    expect(nomUnique("", [])).toBe("Champ 1");
    expect(nomUnique("N° U.A.I", [])).toBe("N° U A I");
    expect(nomsUniques([{ nom: "A" }, { nom: "A" }] as never).map((c: { nom: string }) => c.nom)).toEqual(["A", "A 2"]);
  });

  it("repère les lignes, les cases, les libellés suivis d'un blanc et les paragraphes du PDF fictif", async () => {
    const champs = reperer(1, await motsDuFictif());
    const vus = champs.map((c) => `${c.nom}:${c.type}`);
    expect(vus).toEqual(
      expect.arrayContaining(["Nom de l'école:texte", "Commune:texte", "N° UAI:texte", "Date de la sortie:date", "Effectif:nombre", "Destination:texte", "Avec nuitée:case", "Sans nuitée:case", "Observations:multiligne"]),
    );
    // Les deux lignes vides sous « Observations : » font un seul paragraphe.
    expect(champs.filter((c) => c.type === "multiligne")).toHaveLength(1);
    // Le titre et l'en-tête ne sont pas des champs.
    expect(vus.join(" ")).not.toMatch(/DEMANDE|Direction/);
    for (const c of champs) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.l).toBeLessThanOrEqual(1);
      expect(c.h).toBeGreaterThan(0);
    }
  });

  it("repère un trait à remplir sur une image, mais pas les filets d'un tableau", () => {
    const L = 400;
    const H = 200;
    const g = new Uint8Array(L * H).fill(255);
    // Une ligne à remplir, seule.
    for (let x = 100; x < 300; x++) g[50 * L + x] = 0;
    // Un tableau : deux filets horizontaux reliés par des filets verticaux.
    for (let x = 50; x < 350; x++) g[120 * L + x] = g[180 * L + x] = 0;
    for (let y = 120; y <= 180; y++) g[y * L + 50] = g[y * L + 349] = 0;
    // Un tableau sans filets verticaux : deux traits pareils, du texte (de l'encre) entre eux.
    for (let x = 40; x < 300; x++) g[14 * L + x] = g[40 * L + x] = 0;
    for (let x = 50; x < 290; x++) if (x % 9 < 5) for (let y = 24; y < 32; y++) g[y * L + x] = 0;
    // Une ligne de texte (des jambages au-dessus et au-dessous) n'est pas un trait.
    for (let x = 60; x < 340; x++) if (x % 7 < 4) for (let y = 86; y < 96; y++) g[y * L + x] = 0;
    const t = traitsHorizontaux(g, L, H);
    expect(t).toHaveLength(1);
    expect(t[0].x0).toBeCloseTo(0.25);
    expect(t[0].y).toBeCloseTo(51 / 200);
  });

  it("devine le genre d'un rectangle tracé", () => {
    expect(typeDeTrace(0.02, 0.014, 0.707)).toBe("case");
    expect(typeDeTrace(0.4, 0.02, 0.707)).toBe("texte");
    expect(typeDeTrace(0.6, 0.1, 0.707)).toBe("multiligne");
  });

  it("signale les noms en double et les listes sans choix", () => {
    const p = problemes([
      { id: "a", page: 1, x: 0, y: 0, l: 0.1, h: 0.1, nom: "Nom", type: "texte" },
      { id: "b", page: 1, x: 0, y: 0, l: 0.1, h: 0.1, nom: "nom", type: "texte" },
      { id: "c", page: 1, x: 0, y: 0, l: 0.1, h: 0.1, nom: "Avis", type: "liste", options: ["Oui"] },
    ]);
    expect(p).toHaveLength(2);
  });
});

describe("0.96.0 — un formulaire numérisé", () => {
  it("cale les champs sur les lignes du scan quand la lecture a omis les soulignés", () => {
    // Ce que lit un scan : les libellés, sans les soulignés ; et les traits dessinés sous la ligne.
    const h = 0.012;
    const mot = (texte: string, x0: number, x1: number, y: number) => ({ texte, x0, x1, y0: y - h, y1: y });
    const mots = [
      mot("Date", 0.09, 0.14, 0.3), mot("de", 0.145, 0.17, 0.3), mot("la", 0.175, 0.19, 0.3), mot("sortie", 0.195, 0.24, 0.3), mot(":", 0.242, 0.246, 0.3),
      mot("Effectif", 0.41, 0.47, 0.3), mot(":", 0.472, 0.476, 0.3),
      mot("Observations", 0.09, 0.2, 0.36), mot(":", 0.202, 0.206, 0.36),
      mot("Direction", 0.09, 0.2, 0.1), mot("départementale", 0.21, 0.6, 0.1),
    ];
    const traits = [{ x0: 0.25, x1: 0.4, y: 0.302 }, { x0: 0.48, x1: 0.57, y: 0.302 }, { x0: 0.09, x1: 0.81, y: 0.39 }, { x0: 0.09, x1: 0.81, y: 0.415 }];
    const champs = reperer(1, mots, traits);
    expect(champs.map((c) => `${c.nom}:${c.type}`)).toEqual(["Date de la sortie:date", "Effectif:nombre", "Observations:multiligne"]);
    expect(champs[0].x).toBeCloseTo(0.25);
    expect(champs[0].x + champs[0].l).toBeCloseTo(0.4);
    expect(champs[2].y).toBeGreaterThan(0.36);
  });
});

describe("0.96.0 — écrire le formulaire", () => {
  it("place un champ au bon endroit, page droite ou tournée", () => {
    const page = (angle: number) => ({ getCropBox: () => ({ x: 0, y: 0, width: 600, height: 800 }), getRotation: () => ({ angle }) });
    expect(rectangleDansPage(page(0), { x: 0.1, y: 0.1, l: 0.5, h: 0.05 })).toMatchObject({ x: 60, y: 680, width: 300, height: 40 });
    // Tournée d'un quart : la page vue fait 800 de large ; le haut gauche vu est le bas gauche réel.
    const r = rectangleDansPage(page(90), { x: 0, y: 0, l: 0.5, h: 0.1 });
    expect(r).toMatchObject({ x: 0, y: 0, width: 60, height: 400 });
    // pdf-lib, en tournant le cadre (rotateRectangle), retombe sur ce rectangle.
    const c = cadreTourne(r);
    expect({ x: c.x - c.height, y: c.y, width: c.height, height: c.width }).toEqual({ x: 0, y: 0, width: 60, height: 400 });
  });

  it("écrit des champs que le PDF garde : texte, date, paragraphe, case, liste, avec leur info-bulle", async () => {
    const sortie = await ecrireFormulaire(FICTIF, [
      { id: "1", page: 1, x: 0.25, y: 0.12, l: 0.5, h: 0.025, nom: "Nom de l'école", type: "texte" },
      { id: "2", page: 1, x: 0.25, y: 0.2, l: 0.2, h: 0.025, nom: "Date de la sortie", type: "date" },
      { id: "3", page: 1, x: 0.1, y: 0.4, l: 0.8, h: 0.08, nom: "Observations", type: "multiligne" },
      { id: "4", page: 1, x: 0.27, y: 0.3, l: 0.02, h: 0.014, nom: "Avec nuitée", type: "case", imprime: true },
      { id: "5", page: 1, x: 0.25, y: 0.5, l: 0.3, h: 0.025, nom: "Avis", type: "liste", options: ["Favorable", "Défavorable"] },
      { id: "6", page: 1, x: 0.25, y: 0.55, l: 0.3, h: 0.025, nom: "Avis", type: "texte" },
    ]);
    const doc = await PDFDocument.load(sortie);
    const f = doc.getForm();
    expect(f.getFields().map((x) => x.getName())).toEqual(["Nom de l'école", "Date de la sortie", "Observations", "Avec nuitée", "Avis", "Avis 2"]);
    expect(f.getField("Observations")).toBeInstanceOf(PDFTextField);
    expect((f.getField("Observations") as PDFTextField).isMultiline()).toBe(true);
    expect(f.getField("Avec nuitée")).toBeInstanceOf(PDFCheckBox);
    expect((f.getField("Avis") as PDFDropdown).getOptions()).toEqual(["Favorable", "Défavorable"]);
    expect(f.getField("Date de la sortie").acroField.dict.get(PDFName.of("AA"))).toBeTruthy();
    expect(f.getField("Nom de l'école").acroField.dict.get(PDFName.of("TU"))).toBeTruthy();
    // Le formulaire se remplit et s'enregistre, accents compris.
    (f.getField("Nom de l'école") as PDFTextField).setText("École élémentaire des Tilleuls");
    const relu = await PDFDocument.load(await doc.save());
    expect((relu.getForm().getField("Nom de l'école") as PDFTextField).getText()).toBe("École élémentaire des Tilleuls");
    // La page n'est pas redessinée : le texte d'origine est toujours là.
    expect(relu.getPageCount()).toBe(1);
  });
});

describe("0.96.0 — plusieurs fichiers d'un coup", () => {
  it("propose les outils sans réglage pour un lot, et les recettes qui n'en ont pas d'autres", async () => {
    const { outilsApres, outilsEnSerie, recetteEnSerie, recettesPourFichiers } = await import("./boiteOutils");
    const deux = [{ name: "a.pdf", type: "application/pdf" }, { name: "b.pdf", type: "application/pdf" }];
    expect(outilsEnSerie(deux).map((o) => o.id)).toEqual(expect.arrayContaining(["alleger", "cherchable", "formulaire"]));
    expect(outilsEnSerie([deux[0]])).toEqual([]);
    const scan = { id: "r1", nom: "Scan pour envoi", outils: ["cherchable", "alleger"] };
    const filigrane = { id: "r2", nom: "Copie", outils: ["alleger", "annoter"] };
    expect(recetteEnSerie(scan)).toBe(true);
    expect(recetteEnSerie(filigrane)).toBe(false);
    expect(recettesPourFichiers([scan, filigrane], deux).map((r) => r.id)).toEqual(["r1"]);
    expect(recettesPourFichiers([scan, filigrane], [deux[0]]).map((r) => r.id)).toEqual(["r1", "r2"]);
    // Après un formulaire, rien qui refasse les pages en image.
    expect(outilsApres(deux[0], "formulaire").map((o) => o.id)).not.toContain("alleger");
  });
});
