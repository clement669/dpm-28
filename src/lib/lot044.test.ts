/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-44 — Tests de la version 0.44 : le rognage d'un PDF (cadres, pivotement, marges blanches).
 */
import { describe, expect, it } from "vitest";
import { outilsPourFichiers } from "./boiteOutils";
import { boiteRognee, cadreValide, defairePivotement, deplacerCadre, deplacerCoin, estPageEntiere, margesBlanches, PAGE_ENTIERE, union } from "./rognage";

const proche = (a: Record<string, number>, b: Record<string, number>) => Object.keys(b).forEach((k) => expect(a[k]).toBeCloseTo(b[k], 6));

describe("Rognage (§ROGNAGE)", () => {
  const A4 = { x: 0, y: 0, width: 595, height: 842 };

  it("pose le cadre vu à l'écran dans la page, origine en bas à gauche", () => {
    // Le quart haut gauche d'une page droite.
    proche(boiteRognee({ g: 0, h: 0, d: 0.5, b: 0.5 }, A4, 0) as never, { x: 0, y: 421, width: 297.5, height: 421 });
  });

  it("tient compte d'une page déjà rognée (zone visible décalée)", () => {
    proche(boiteRognee({ g: 0.5, h: 0.5, d: 1, b: 1 }, { x: 100, y: 50, width: 200, height: 400 }, 0) as never, { x: 200, y: 50, width: 100, height: 200 });
  });

  it("défait la rotation d'affichage d'une page pivotée", () => {
    const c = { g: 0.1, h: 0.2, d: 0.6, b: 0.9 };
    // Quatre quarts de tour ramènent au point de départ, dans un sens comme dans l'autre.
    expect(defairePivotement(c, 360)).toEqual(c);
    proche(defairePivotement(defairePivotement(c, 180), 180) as never, c);
    // Page pivotée d'un quart de tour à droite : le haut de l'écran est le bord gauche de la page.
    proche(defairePivotement({ g: 0, h: 0, d: 1, b: 0.25 }, 90) as never, { g: 0, h: 0, d: 0.25, b: 1 });
    proche(defairePivotement({ g: 0, h: 0, d: 1, b: 0.25 }, 270) as never, { g: 0.75, h: 0, d: 1, b: 1 });
    proche(defairePivotement({ g: 0, h: 0, d: 1, b: 0.25 }, -90) as never, { g: 0.75, h: 0, d: 1, b: 1 });
  });

  it("ne vide jamais la page et remet un cadre à l'endroit", () => {
    const c = cadreValide({ g: 0.8, h: 0.5, d: 0.2, b: 0.5 });
    expect(c.g).toBe(0.2);
    expect(c.d).toBe(0.8);
    expect(c.b - c.h).toBeCloseTo(0.05, 6);
    expect(cadreValide({ g: -1, h: Number.NaN, d: 2, b: 1 })).toEqual(PAGE_ENTIERE);
  });

  it("déplace un coin ou le cadre entier sans sortir de la page", () => {
    expect(deplacerCoin(PAGE_ENTIERE, 2, 0.7, 0.6)).toEqual({ g: 0, h: 0, d: 0.7, b: 0.6 });
    expect(deplacerCoin({ g: 0.5, h: 0, d: 1, b: 1 }, 0, 0.99, 0).g).toBeCloseTo(0.95, 6);
    proche(deplacerCadre({ g: 0.2, h: 0.2, d: 0.6, b: 0.6 }, 0.6, -0.5) as never, { g: 0.6, h: 0, d: 1, b: 0.4 });
  });

  it("trouve les marges blanches, sans se laisser retenir par une poussière", () => {
    const l = 100;
    const h = 200;
    const gris = new Uint8Array(l * h).fill(255);
    for (let y = 50; y < 150; y++) for (let x = 20; x < 80; x++) gris[y * l + x] = 0;
    gris[2 * l + 97] = 0; // une poussière dans le coin
    const c = margesBlanches(gris, l, h, 0);
    proche(c as never, { g: 0.2, h: 0.25, d: 0.8, b: 0.75 });
    expect(margesBlanches(new Uint8Array(l * h).fill(255), l, h)).toEqual(PAGE_ENTIERE);
  });

  it("réunit des cadres et reconnaît la page entière", () => {
    expect(union([{ g: 0.1, h: 0.2, d: 0.5, b: 0.9 }, { g: 0.2, h: 0.1, d: 0.7, b: 0.8 }])).toEqual({ g: 0.1, h: 0.1, d: 0.7, b: 0.9 });
    expect(estPageEntiere(PAGE_ENTIERE)).toBe(true);
    expect(estPageEntiere({ g: 0.01, h: 0, d: 1, b: 1 })).toBe(false);
  });

  it("propose « Rogner un PDF » et « Redresser » pour un PDF", () => {
    const ids = outilsPourFichiers([{ name: "scan.pdf", type: "application/pdf" }]).map((o) => o.id);
    expect(ids).toContain("rogner");
    expect(ids).toContain("photos");
  });
});
