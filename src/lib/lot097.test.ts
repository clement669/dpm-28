/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-97 — Version 0.97.0 : améliorer un scan ou une photo (§AMELIORER, §BOITE-AMELIORER).
 * Images fabriquées ici : une feuille éclairée de travers, avec des traits d'encre pâle.
 */
import { describe, expect, it } from "vitest";
import { coteA4, courbe, decrireReglages, fondDuPapier, lireReglages, REGLAGES_NEUTRES, reglagesAuto, regler } from "./amelioration";
import { outilsEnSerie, recetteEnSerie } from "./boiteOutils";

/** Une feuille de L × H : papier de 170 (à gauche) à 230 (à droite), encre pâle de 110, un tampon bleu. */
function feuille(L = 120, H = 80) {
  const d = new Uint8ClampedArray(L * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const o = (y * L + x) * 4;
      const papier = 170 + (60 * x) / L;
      const encre = y % 10 === 5 && x % 12 < 8;
      const tampon = x > 90 && x < 100 && y > 60 && y < 70;
      d[o] = tampon ? 60 : encre ? 110 : papier;
      d[o + 1] = tampon ? 80 : encre ? 110 : papier;
      d[o + 2] = tampon ? 200 : encre ? 110 : papier * 0.95;
      d[o + 3] = 255;
    }
  return { d, L, H };
}
const lum = (d: Uint8ClampedArray, L: number, x: number, y: number) => {
  const o = (y * L + x) * 4;
  return d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114;
};

describe("0.97.0 — améliorer un scan", () => {
  it("des réglages neutres ne changent rien", () => {
    const { d, L, H } = feuille();
    const avant = d.slice();
    regler(d, L, H, REGLAGES_NEUTRES);
    expect([...d]).toEqual([...avant]);
  });

  it("le fond blanc efface l'éclairage de travers et garde l'encre, et le bleu du tampon", () => {
    const { d, L, H } = feuille();
    regler(d, L, H, { ...REGLAGES_NEUTRES, fond: 100 });
    // Le papier : blanc à gauche comme à droite.
    expect(lum(d, L, 5, 2)).toBeGreaterThan(245);
    expect(lum(d, L, 110, 2)).toBeGreaterThan(245);
    // L'encre reste nettement plus sombre que le papier.
    expect(lum(d, L, 2, 5)).toBeLessThan(200);
    // Le tampon reste bleu.
    const o = (65 * L + 95) * 4;
    expect(d[o + 2]).toBeGreaterThan(d[o] + 60);
  });

  it("estime le papier et son écart d'éclairage", () => {
    const { d, L, H } = feuille();
    const p = fondDuPapier(d, L, H);
    expect(p.ecart).toBeGreaterThan(30);
    expect(p.en(5, 40, 0)).toBeLessThan(p.en(115, 40, 0));
  });

  it("la courbe : au maximum du fond blanc, celle de « Redresser » ; luminosité et contraste dans le bon sens", () => {
    const c = courbe({ fond: 100, luminosite: 0, contraste: 0 });
    expect(c[238]).toBe(255);
    expect(c[30]).toBe(0);
    expect(courbe({ fond: 0, luminosite: 25, contraste: 0 })[128]).toBeGreaterThan(128);
    expect(courbe({ fond: 0, luminosite: -25, contraste: 0 })[128]).toBeLessThan(128);
    expect(courbe({ fond: 0, luminosite: 0, contraste: 40 })[60]).toBeLessThan(60);
    expect(courbe({ fond: 0, luminosite: 0, contraste: 40 })[200]).toBeGreaterThan(200);
  });

  it("le noir et blanc ne garde que deux valeurs, l'encre en noir", () => {
    const { d, L, H } = feuille();
    regler(d, L, H, { ...REGLAGES_NEUTRES, rendu: "noir-et-blanc", fond: 100 });
    const valeurs = new Set<number>();
    for (let o = 0; o < d.length; o += 4) valeurs.add(d[o]);
    expect([...valeurs].sort()).toEqual([0, 255]);
    expect(lum(d, L, 2, 5)).toBe(0);
    expect(lum(d, L, 2, 2)).toBe(255);
  });

  it("l'automatique : fond blanc à fond sur un éclairage inégal, contraste pour une encre pâle, gris sans couleur", () => {
    const { d, L, H } = feuille();
    const r = reglagesAuto(d, L, H);
    expect(r.fond).toBe(100);
    expect(r.contraste).toBeGreaterThan(0);
    expect(r.rendu).toBe("gris");
  });

  it("relit des réglages mémorisés en les bornant, et les dit en clair", () => {
    expect(lireReglages({ rendu: "gris", fond: 180, luminosite: -80, nettete: 50, poids: "?" })).toEqual({ rendu: "gris", fond: 100, luminosite: -50, contraste: 0, nettete: 50, poids: "standard" });
    expect(lireReglages("n'importe quoi")).toBeNull();
    expect(decrireReglages({ rendu: "gris", fond: 100, luminosite: 0, contraste: 15, nettete: 75, poids: "leger" })).toBe("niveaux de gris, fond blanc 100 %, contraste +15, netteté 75, léger");
    expect(coteA4(200)).toBe(2339);
  });

  it("passe en série sur plusieurs fichiers, images comprises", () => {
    const deux = [{ name: "a.jpg", type: "image/jpeg" }, { name: "b.png", type: "image/png" }];
    expect(outilsEnSerie(deux).map((o) => o.id)).toContain("ameliorer");
    expect(recetteEnSerie({ id: "r", nom: "Scan propre", outils: ["ameliorer", "cherchable"] })).toBe(true);
  });
});
