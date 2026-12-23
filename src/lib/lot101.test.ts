/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-101 — Version 0.101.0 : les outils image. Annoter (§IMAGE-ANNOTER) : tailles, pointe des
 * flèches, numéros qui se suivent, choix d'une forme. Planche (§IMAGE-PLANCHE) : grille, cases,
 * image ajustée. Recadrer un lot (§IMAGE-RECADRER).
 */
import { describe, expect, it } from "vitest";
import { assezGrande, encreSur, Forme, formeSous, numeroSuivant, pointe, rect, tailles } from "./annotation";
import { A4, ajuster, cases, grille, legendeDe, MARGE } from "./planche";
import { cadreCentre } from "./retouche";
import { outil, outilsPourFichiers } from "./boiteOutils";

const f = (m: Partial<Forme>): Forme => ({ id: 1, trace: "fleche", x1: 0, y1: 0, x2: 100, y2: 0, couleur: "#e1000f", epaisseur: 2, ...m });

describe("0.101.0 — annoter une image", () => {
  it("des tailles proportionnelles à l'image, plus épaisses d'un cran à l'autre", () => {
    const petit = tailles(800, 600, 2);
    const grand = tailles(3840, 2160, 2);
    expect(grand.trait).toBeGreaterThan(petit.trait * 2);
    expect(tailles(800, 600, 1).trait).toBeLessThan(petit.trait);
    expect(tailles(800, 600, 3).trait).toBeGreaterThan(petit.trait);
  });
  it("la pointe de la flèche est au bout, le trait s'arrête dessous", () => {
    const p = pointe(f({}), 4);
    expect(p.coins[0]).toEqual([100, 0]);
    expect(p.fin[0]).toBeLessThan(100);
    expect(p.fin[1]).toBeCloseTo(0);
    expect(p.coins[1][1]).toBeCloseTo(-p.coins[2][1]);
  });
  it("un rectangle tiré dans n'importe quel sens", () => {
    expect(rect({ x1: 50, y1: 80, x2: 10, y2: 20 })).toEqual({ x: 10, y: 20, l: 40, h: 60 });
  });
  it("les numéros se suivent, même après en avoir effacé un", () => {
    expect(numeroSuivant([])).toBe(1);
    expect(numeroSuivant([f({ trace: "numero", numero: 1 }), f({ trace: "numero", numero: 3 })])).toBe(4);
  });
  it("un clic sans glisser ne laisse pas de flèche, mais pose un numéro", () => {
    expect(assezGrande(f({ x2: 2, y2: 1 }), 4)).toBe(false);
    expect(assezGrande(f({ trace: "numero", x2: 0 }), 4)).toBe(true);
  });
  it("on attrape une flèche près de son trait, un encadré par son bord, un flou partout", () => {
    const formes = [f({ id: 1 }), f({ id: 2, trace: "cadre", x1: 200, y1: 200, x2: 400, y2: 300 }), f({ id: 3, trace: "flou", x1: 500, y1: 500, x2: 600, y2: 600 })];
    expect(formeSous(formes, 50, 5, 1000, 800)?.id).toBe(1);
    expect(formeSous(formes, 50, 60, 1000, 800)).toBeUndefined();
    expect(formeSous(formes, 201, 250, 1000, 800)?.id).toBe(2);
    expect(formeSous(formes, 300, 250, 1000, 800)).toBeUndefined();
    expect(formeSous(formes, 550, 550, 1000, 800)?.id).toBe(3);
  });
  it("un numéro lisible sur chaque couleur", () => {
    expect(encreSur("#e1000f")).toBe("#ffffff");
    expect(encreSur("#ffca00")).toBe("#161616");
  });
});

describe("0.101.0 — planche d'images", () => {
  it("la grille suit l'orientation", () => {
    expect(grille(6, "portrait")).toEqual({ colonnes: 2, lignes: 3 });
    expect(grille(6, "paysage")).toEqual({ colonnes: 3, lignes: 2 });
  });
  it("les cases tiennent dans la page, marges comprises", () => {
    const g = cases(4, "portrait", true, true);
    expect(g.cases).toHaveLength(4);
    for (const c of g.cases) {
      expect(c.x).toBeGreaterThanOrEqual(MARGE - 0.01);
      expect(c.x + c.l).toBeLessThanOrEqual(A4.l - MARGE + 0.01);
      expect(c.y).toBeGreaterThanOrEqual(MARGE - 0.01);
    }
    expect(g.image).toBeLessThan(g.cases[0].h);
  });
  it("une image ajustée sans déformation, calée en haut de sa case", () => {
    const c = { x: 0, y: 0, l: 200, h: 220 };
    const r = ajuster(c, 200, 1600, 900);
    expect(r.l).toBeCloseTo(200);
    expect(r.h).toBeCloseTo(112.5);
    expect(r.y + r.h).toBeCloseTo(220);
    expect(r.legende).toBeLessThan(r.y);
  });
  it("la légende vient du nom du fichier", () => {
    expect(legendeDe("cour_de_recreation.jpg")).toBe("cour de recreation");
  });
  it("proposée quand on dépose plusieurs images, l'annotation pour une seule", () => {
    const photo = new File(["x"], "a.jpg", { type: "image/jpeg" });
    expect(outilsPourFichiers([photo, photo]).map((o) => o.id)).toContain("image-planche");
    expect(outilsPourFichiers([photo]).map((o) => o.id)).toContain("image-annoter");
    expect(outil("image-annoter")?.titre).toBe("Annoter une image");
  });
});

describe("0.101.0 — recadrer un lot", () => {
  it("le cadre centré aux bonnes proportions", () => {
    expect(cadreCentre(4000, 3000, 1)).toEqual({ x: 500, y: 0, l: 3000, h: 3000 });
    expect(cadreCentre(1600, 1200, 16 / 9)).toEqual({ x: 0, y: 150, l: 1600, h: 900 });
    expect(cadreCentre(1000, 800, 0)).toEqual({ x: 0, y: 0, l: 1000, h: 800 });
  });
});
