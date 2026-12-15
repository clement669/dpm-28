/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * 0.74.0 : le nettoyage d'une signature scannée (bord de feuille, poussières).
 */
import { describe, expect, it } from "vitest";
import { detourer } from "./signature";

/** Une feuille grise de 300 × 120, avec des rectangles d'encre. */
function feuille(encre: [number, number, number, number][]) {
  const l = 300, h = 120;
  const px = new Uint8ClampedArray(l * h * 4);
  for (let k = 0; k < l * h; k++) px.set([235, 235, 230, 255], k * 4);
  for (const [x0, y0, x1, y1] of encre) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px.set([20, 20, 60, 255], (y * l + x) * 4);
  return { px, l, h };
}

describe("0.74.0 — nettoyage d'une signature importée", () => {
  // Le trait (deux mots proches et un point), une bande au bord droit, une poussière lointaine.
  const traits: [number, number, number, number][] = [[40, 40, 120, 60], [130, 45, 180, 58], [150, 35, 152, 37]];
  const { px, l, h } = feuille([...traits, [296, 0, 299, 119], [60, 110, 61, 111]]);

  it("écarte le bord de la feuille et la poussière, garde les mots et le point", () => {
    const d = detourer(px, l, h, true)!;
    expect(d.x).toBeLessThanOrEqual(40);
    expect(d.x + d.largeur).toBeLessThan(200);
    expect(d.y).toBeLessThanOrEqual(35);
    expect(d.y + d.hauteur).toBeLessThan(80);
    // Le point au-dessus du second mot est resté.
    expect(d.pixels[(36 * l + 151) * 4 + 3]).toBeGreaterThan(200);
  });

  it("sans nettoyage (signature dessinée), rien n'est retiré", () => {
    const d = detourer(px, l, h)!;
    expect(d.x + d.largeur).toBe(l);
  });
});

describe("0.75.0 — horodatage de la signature", () => {
  it("le JJ/MM/AAAA à HHhMM, sans l'heure pour une ancienne signature", async () => {
    const { texteHorodatage } = await import("./signature");
    expect(texteHorodatage({ le: "2026-12-15", heure: "9:05" })).toBe("le 15/12/2026 à 09h05");
    expect(texteHorodatage({ le: "2026-12-15", heure: "" })).toBe("le 15/12/2026");
    expect(texteHorodatage({ le: "" })).toBe("");
  });
});
