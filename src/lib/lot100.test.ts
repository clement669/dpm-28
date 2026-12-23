/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-100 — Version 0.100.0 : retoucher un PDF (§RETOUCHE-PDF). La police proche d'après son
 * nom, le choix des mots, le papier et l'encre d'une zone, la taille d'un texte de scan.
 */
import { describe, expect, it } from "vitest";
import { depassement, ligneDe, MotRetouche, motsEntre, ordreDeLecture, papierEtEncre, selection, styleDePolice, tailleDeLigne } from "./retouchePdf";
import { outil } from "./boiteOutils";

const sans = { famille: "sans" as const, gras: false, italique: false };
const mot = (texte: string, x0: number, y0: number, x1: number, taille = 11): MotRetouche => ({ texte, x0, y0, x1, y1: y0 + 0.012, base: y0 + 0.01, taille, style: sans });

describe("0.100.0 — la police la plus proche", () => {
  it("d'après le nom de la police du PDF", () => {
    expect(styleDePolice("ABCDEF+TimesNewRomanPS-BoldMT")).toEqual({ famille: "serif", gras: true, italique: false });
    expect(styleDePolice("Arial-ItalicMT")).toEqual({ famille: "sans", gras: false, italique: true });
    expect(styleDePolice("LiberationSans-Bold-1275")).toEqual({ famille: "sans", gras: true, italique: false });
    expect(styleDePolice("CourierNewPSMT")).toEqual({ famille: "mono", gras: false, italique: false });
    expect(styleDePolice("Marianne-Regular")).toEqual(sans);
  });
  it("à défaut, d'après la famille que donne le lecteur", () => {
    expect(styleDePolice("", "serif").famille).toBe("serif");
    expect(styleDePolice("", "monospace").famille).toBe("mono");
    expect(styleDePolice("Calibri", "serif").famille).toBe("sans");
  });
});

describe("0.100.0 — choisir les mots", () => {
  const a = mot("Le", 0.1, 0.2, 0.13);
  const b = mot("15", 0.14, 0.2005, 0.17);
  const c = mot("mars", 0.18, 0.1998, 0.24);
  const d = mot("Suite", 0.1, 0.23, 0.16);
  const mots = [d, c, a, b];
  it("dans l'ordre de lecture, ligne par ligne", () => {
    expect(ordreDeLecture(mots).map((m) => m.texte)).toEqual(["Le", "15", "mars", "Suite"]);
  });
  it("de l'un à l'autre, sans déborder sur la ligne suivante ; toute une ligne", () => {
    expect(motsEntre(mots, c, b).map((m) => m.texte)).toEqual(["15", "mars"]);
    expect(motsEntre(mots, a, d).map((m) => m.texte)).toEqual(["Le", "15", "mars"]);
    expect(ligneDe(mots, b).map((m) => m.texte)).toEqual(["Le", "15", "mars"]);
  });
  it("une sélection : son texte, son cadre, sa taille", () => {
    const s = selection([c, b]);
    expect(s.texte).toBe("15 mars");
    expect(s.x0).toBe(0.14);
    expect(s.x1).toBe(0.24);
    expect(s.taille).toBe(11);
  });
});

describe("0.100.0 — le papier et l'encre", () => {
  it("un scan crème, une encre bleue : on les retrouve", () => {
    const L = 40;
    const H = 20;
    const d = new Uint8ClampedArray(L * H * 4);
    for (let i = 0; i < L * H; i++) d.set([246, 241, 228, 255], i * 4);
    // Des « lettres » bleu foncé au milieu.
    for (let y = 6; y < 14; y++) for (let x = 8; x < 32; x += 3) d.set([20, 30, 120, 255], (y * L + x) * 4);
    const r = papierEtEncre(d, L, H, { x: 0, y: 0, l: L - 1, h: H - 1 });
    expect(r.fond).toEqual([246, 241, 228]);
    expect(r.encre).toEqual([20, 30, 120]);
  });
  it("une zone vide : encre noire par défaut", () => {
    const d = new Uint8ClampedArray(10 * 10 * 4).fill(255);
    expect(papierEtEncre(d, 10, 10, { x: 0, y: 0, l: 9, h: 9 }).encre).toEqual([0, 0, 0]);
  });
});

describe("0.100.0 — tailles et dépassement", () => {
  it("la taille d'un texte de scan d'après sa ligne, au demi-point", () => {
    expect(tailleDeLigne(11.5)).toBe(11);
    expect(tailleDeLigne(10.4)).toBe(10);
  });
  it("le dépassement en millimètres, nul s'il tient", () => {
    expect(depassement(100, 100)).toBe(0);
    expect(depassement(100 + 72 / 25.4 * 12, 100)).toBe(12);
  });
  it("l'outil est dans la boîte", () => {
    expect(outil("retoucher")?.accepte).toEqual(["pdf"]);
  });
});
