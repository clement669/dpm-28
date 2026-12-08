/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-32 — Tests de la version 0.32.0 : couche de texte et rendu des photos de documents.
 */
import { describe, expect, it } from "vitest";
import { ameliorer } from "../technique/pdfOutils";
import { pointSurPage } from "./pdfCherchable";

describe("couche de texte : du mot lu à la page d'origine", () => {
  const page = { largeurPx: 100, hauteurPx: 200, angle: 0 };
  it("défait les quarts de tour", () => {
    expect(pointSurPage({ ...page, quart: 0 }, 10, 20)).toEqual([10, 20]);
    // Lue après un quart de tour horaire : le haut gauche lu est le bas gauche de la page.
    expect(pointSurPage({ ...page, quart: 1 }, 0, 0)).toEqual([0, 200]);
    expect(pointSurPage({ ...page, quart: 2 }, 0, 0)).toEqual([100, 200]);
    expect(pointSurPage({ ...page, quart: 3 }, 0, 0)).toEqual([100, 0]);
  });
  it("défait l'inclinaison autour du centre", () => {
    const [x, y] = pointSurPage({ ...page, quart: 0, angle: 2 }, 50, 100);
    expect(x).toBeCloseTo(50);
    expect(y).toBeCloseTo(100);
    const [x2] = pointSurPage({ ...page, quart: 0, angle: 2 }, 100, 100);
    expect(Math.abs(x2 - 100)).toBeLessThan(0.1);
  });
});

describe("couleur fidèle d'une photo de document", () => {
  it("blanchit le papier sous un éclairage inégal, garde l'encre et sa couleur", () => {
    const L = 240;
    const H = 320;
    const d = new Uint8ClampedArray(L * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < L; x++) {
        const o = (y * L + x) * 4;
        const lumiere = 0.6 + 0.35 * (x / L); // une ombre à gauche
        let r = 235, v = 228, b = 210; // papier un peu jaune
        if (y % 20 < 3 && x > 20 && x < 120) [r, v, b] = [30, 30, 35]; // lignes de texte noires
        if (y > 250 && y < 256 && x > 150 && x < 220) [r, v, b] = [40, 60, 170]; // tampon bleu
        d[o] = r * lumiere;
        d[o + 1] = v * lumiere;
        d[o + 2] = b * lumiere;
        d[o + 3] = 255;
      }
    ameliorer(d, L, H);
    const px = (x: number, y: number) => [...d.slice((y * L + x) * 4, (y * L + x) * 4 + 3)];
    // Papier : blanc à gauche (dans l'ombre) comme à droite.
    for (const [x, y] of [[10, 10], [200, 10], [10, 300], [230, 150]]) for (const c of px(x, y)) expect(c).toBeGreaterThan(228);
    // Encre : noire.
    expect(Math.max(...px(60, 41))).toBeLessThan(90);
    // Tampon : reste bleu.
    const [r, , b] = px(180, 253);
    expect(b - r).toBeGreaterThan(60);
  });
});
