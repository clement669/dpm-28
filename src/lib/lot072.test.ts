/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * 0.72.0 : signature manuscrite (§SIGNATURE-POSTE), « Affaire suivie par » (§PAPIER-LIGNE-AGENT).
 */
import { describe, expect, it } from "vitest";
import { detourer, texteSignature } from "./signature";
import { ligneSuiviForte } from "./papierEnTete";
import { documentPourModele } from "../components/ModeleDocument";
import { docxDepuisDocument } from "./exportWord";
import { unzipSync, strFromU8 } from "fflate";

describe("signature manuscrite", () => {
  it("le papier devient transparent, l'image est recadrée sur le trait", () => {
    const l = 20, h = 10;
    const px = new Uint8ClampedArray(l * h * 4).fill(255);
    // Un trait sombre de x = 5 à 14, en y = 4 et 5.
    for (let y = 4; y <= 5; y++) for (let x = 5; x <= 14; x++) { const i = (y * l + x) * 4; px[i] = px[i + 1] = px[i + 2] = 20; }
    const d = detourer(px, l, h)!;
    expect(d.pixels[3]).toBe(0);
    expect(d.pixels[(4 * l + 5) * 4 + 3]).toBe(255);
    expect(d.x).toBeLessThanOrEqual(5);
    expect(d.x + d.largeur - 1).toBeGreaterThanOrEqual(14);
    expect(d.largeur).toBeLessThan(l);
    expect(detourer(new Uint8ClampedArray(l * h * 4).fill(255), l, h)).toBeNull();
    // 0.73.3 : une photo sur papier gris (190), encre gris foncé (70) : le papier part quand même.
    const gris = new Uint8ClampedArray(l * h * 4);
    for (let k = 0; k < l * h; k++) { const y = Math.floor(k / l), x = k % l; const c = y >= 4 && y <= 5 && x >= 5 && x <= 14 ? 70 : 190 + (k % 3); gris.set([c, c, c, 255], k * 4); }
    const g = detourer(gris, l, h)!;
    expect(g.pixels[3]).toBe(0);
    expect(g.pixels[(4 * l + 5) * 4 + 3]).toBe(255);
    expect(g.pixels[(4 * l + 5) * 4]).toBe(70);
  });
  it("chez les autres, une ligne de texte ; dans un modèle, la place seule", () => {
    expect(texteSignature({ nom: "Léa MARTIN", le: "2026-12-15" }, () => "15 décembre 2026")).toBe("Signé par Léa MARTIN le 15 décembre 2026");
    const doc = { type: "doc", content: [{ type: "paragraph" }, { type: "signature", attrs: { email: "a@b.fr", nom: "A", le: "2026-12-15", largeur: 4.5 } }] };
    // 0.76.0 : la place reste, sans personne (un emplacement « Signer ici »).
    const m = documentPourModele(doc).content!;
    expect(m.map((n) => n.type)).toEqual(["paragraph", "signature"]);
    expect(m[1].attrs).toMatchObject({ email: "", nom: "", le: "", largeur: 4.5 });
  });
  it("le Word : le texte sans l'image du poste", () => {
    const doc = { type: "doc", content: [{ type: "signature", attrs: { email: "a@b.fr", nom: "Léa MARTIN", le: "2026-12-15", largeur: 4.5 } }] };
    const xml = strFromU8(unzipSync(docxDepuisDocument(doc, "Essai", {}))["word/document.xml"]);
    expect(xml).toContain("Signé par Léa MARTIN le 15 décembre 2026");
  });
});

describe("« Affaire suivie par » en gras", () => {
  it("le bureau et la mention, pas les noms", () => {
    expect(ligneSuiviForte("Bureau des moyens", 0)).toBe(true);
    expect(ligneSuiviForte("Affaire suivie par :", 1)).toBe(true);
    expect(ligneSuiviForte("Léa MARTIN", 2)).toBe(false);
  });
});
