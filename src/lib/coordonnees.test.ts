/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.22.0 : la boîte à outils (§BOITE-COORDONNEES, §BOITE-PAGES, §BOITE-PROPOSER,
 * §BOITE-PERSPECTIVE). Données fictives.
 */
import { describe, expect, it } from "vitest";
import { releverCoordonnees, telephoneLisible } from "./coordonnees";
import { ecrirePages, lirePages, nomDerive, parLots } from "./pages";
import { outilsPourFichiers } from "./boiteOutils";
import { appliquer, homographie, proportions } from "./perspective";

describe("coordonnées d'un texte", () => {
  it("courriels, téléphones et UAI, dédoublonnés et mis au propre", () => {
    const r = releverCoordonnees("École des Tilleuls (0289999Z) : ce.0289999z@exemple.fr\nTél. 02.37.00.11.22 — Mél : Ce.0289999Z@exemple.fr\nPortable +33 6 12 34 56 78, fax 0237001123");
    expect(r.map((c) => `${c.genre}:${c.valeur}`)).toEqual(["courriel:ce.0289999z@exemple.fr", "telephone:02 37 00 11 22", "telephone:06 12 34 56 78", "telephone:02 37 00 11 23", "uai:0289999Z"]);
  });
  it("un numéro dans une adresse électronique n'est pas un téléphone", () => {
    expect(releverCoordonnees("agent0237001122@exemple.fr").map((c) => c.genre)).toEqual(["courriel"]);
  });
  it("téléphone lisible", () => {
    expect(telephoneLisible("+33 (0)2 37 00 11 22")).toBe("02 37 00 11 22");
  });
});

describe("pages", () => {
  it("lit « 1-3, 5, 8- »", () => {
    expect(lirePages("1-3, 5, 8-", 10)).toEqual([1, 2, 3, 5, 8, 9, 10]);
    expect(lirePages("–2", 10)).toEqual([1, 2]);
  });
  it("refuse ce qui sort du document ou n'est pas compris", () => {
    expect(lirePages("12", 10)).toMatch(/10 pages/);
    expect(lirePages("a-b", 10)).toMatch(/pas compris/);
    expect(lirePages("", 10)).toMatch(/au moins une page/);
  });
  it("lots, écriture, noms", () => {
    expect(parLots(7, 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(ecrirePages([5, 1, 2, 3, 8, 9])).toBe("1-3, 5, 8-9");
    expect(nomDerive("Note DGESCO.pdf", "pages 1-3")).toBe("Note DGESCO (pages 1-3).pdf");
  });
});

describe("boîte à outils", () => {
  const pdf = { name: "a.pdf", type: "application/pdf" };
  const photo = { name: "b.jpg", type: "image/jpeg" };
  it("propose les outils qui conviennent", () => {
    const un = outilsPourFichiers([pdf]).map((o) => o.id);
    expect(un).toContain("decouper");
    expect(un.indexOf("assembler")).toBeGreaterThan(un.indexOf("decouper"));
    expect(outilsPourFichiers([pdf, photo]).map((o) => o.id)).toEqual(["assembler", "photos", "zip"]);
    expect(outilsPourFichiers([photo, photo]).map((o) => o.id)).toEqual(["assembler", "photos", "convertir", "image-reduire", "image-planche", "zip"]);
    // 0.99.0 : un Word se convertit (§BOITE-CONVERTIR).
    expect(outilsPourFichiers([{ name: "c.docx", type: "" }]).map((o) => o.id)).toEqual(["convertir", "zip"]);
  });
});

describe("perspective", () => {
  it("l'homographie envoie les coins sur le rectangle", () => {
    const coins = [{ x: 10, y: 20 }, { x: 210, y: 5 }, { x: 230, y: 300 }, { x: 0, y: 290 }];
    const rect = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 141 }, { x: 0, y: 141 }];
    const H = homographie(rect, coins);
    rect.forEach((p, i) => {
      const q = appliquer(H, p);
      expect(q.x).toBeCloseTo(coins[i].x, 6);
      expect(q.y).toBeCloseTo(coins[i].y, 6);
    });
  });
  it("une feuille presque A4 devient A4", () => {
    const p = proportions([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 138 }, { x: 0, y: 138 }]);
    expect(p.hauteur / p.largeur).toBeCloseTo(Math.SQRT2, 6);
  });
});
