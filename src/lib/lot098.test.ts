/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-98 — Version 0.98.0 : le drapeau du bloc-marque, repéré et teinté (§DRAPEAU). Les pages
 * sont fabriquées ici : un drapeau fictif (une bande foncée découpée d'un profil, du blanc, une
 * bande plus claire), du texte autour, du grain de scan.
 */
import { describe, expect, it } from "vitest";
import { BLEU_FRANCE, enPoints, grisDe, ROUGE_MARIANNE, teinter, trouverDrapeau } from "./drapeau";
import { outilsApres, outilsEnSerie, OUTILS_SANS_ECRAN } from "./boiteOutils";

const L = 900;
const H = 1273;

/** Une page en gris (un octet par point), blanc cassé avec un peu de grain. */
function page(graine = 7) {
  const g = new Uint8Array(L * H);
  let s = graine;
  const hasard = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < g.length; i++) g[i] = 238 + Math.round(hasard() * 10);
  return g;
}
function rect(g: Uint8Array, x: number, y: number, l: number, h: number, v: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + l; i++) g[j * L + i] = v;
}
/** Le drapeau fictif : bande de gauche (foncée) avec un profil découpé, blanc, bande de droite. */
function drapeau(g: Uint8Array, x: number, y: number, h: number, gauche = 45, droite = 110, ecart = 14) {
  const lg = Math.round(h * 0.75);
  rect(g, x, y, lg, h, gauche);
  // Le profil : une encoche arrondie dans le bord droit de la bande de gauche.
  for (let j = 0; j < h; j++) {
    const creux = Math.round(Math.sin((j / h) * Math.PI) * lg * 0.3);
    rect(g, x + lg - creux, y + j, creux, 1, 245);
  }
  rect(g, x + lg + ecart, y, Math.round(h * 0.55), h, droite);
  return { x, y, l: lg + ecart + Math.round(h * 0.55), h };
}
/** Des lignes de « texte » : de petits pavés noirs, comme des lettres. */
function texte(g: Uint8Array, x: number, y: number, lignes: number, taille = 14) {
  for (let k = 0; k < lignes; k++) for (let m = 0; m < 30; m++) rect(g, x + m * (taille * 0.8), y + k * taille * 1.6, Math.round(taille * 0.55), taille, 25);
}
function enRvba(g: Uint8Array) {
  const d = new Uint8ClampedArray(g.length * 4);
  for (let i = 0; i < g.length; i++) d.set([g[i], g[i], g[i], 255], i * 4);
  return d;
}

describe("0.98.0 — repérer le drapeau", () => {
  it("le trouve en haut à gauche, au bon endroit, malgré le texte autour", () => {
    const g = page();
    const vrai = drapeau(g, 70, 60, 64);
    texte(g, 70, 140, 3, 12); // « RÉPUBLIQUE FRANÇAISE », dessous
    texte(g, 520, 70, 2, 14); // le service, à droite
    texte(g, 90, 400, 20, 14); // le corps du courrier
    const c = trouverDrapeau(g, L, H)!;
    expect(c).not.toBeNull();
    expect(Math.abs(c.x * L - vrai.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(c.y * H - vrai.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(c.l * L - vrai.l)).toBeLessThanOrEqual(3);
    expect(Math.abs(c.h * H - vrai.h)).toBeLessThanOrEqual(3);
  });
  it("le trouve aussi sur un scan tranché en noir et blanc (deux bandes aussi noires)", () => {
    const g = page();
    const vrai = drapeau(g, 60, 50, 70, 20, 20);
    texte(g, 60, 135, 3, 12);
    const c = trouverDrapeau(g, L, H)!;
    expect(Math.abs(c.x * L - vrai.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(c.l * L - vrai.l)).toBeLessThanOrEqual(3);
  });
  it("le trouve quand les deux bandes se touchent (scan baveux)", () => {
    const g = page();
    const vrai = drapeau(g, 80, 70, 60, 45, 110, 0);
    // Un fin liseré blanc au milieu, comme le visage réduit à un trait.
    rect(g, vrai.x + 45 - 1, 70, 2, 60, 240);
    const c = trouverDrapeau(g, L, H);
    expect(c).not.toBeNull();
  });
  it("ne voit rien sur une page sans drapeau : du texte seul ne suffit pas", () => {
    const g = page();
    texte(g, 70, 60, 4, 14);
    texte(g, 90, 400, 25, 14);
    expect(trouverDrapeau(g, L, H)).toBeNull();
  });
  it("ne cherche pas ailleurs qu'en haut à gauche (un tableau en bas de page n'est pas un drapeau)", () => {
    const g = page();
    drapeau(g, 600, 900, 64);
    expect(trouverDrapeau(g, L, H)).toBeNull();
  });
});

describe("0.98.0 — teinter le drapeau (chroma key)", () => {
  const g = page();
  const vrai = drapeau(g, 70, 60, 64);
  texte(g, 70, 140, 3, 12);
  const d = enRvba(g);
  const avant = d.slice();
  const c = trouverDrapeau(g, L, H)!;
  const n = teinter(d, L, H, enPoints(c, L, H, 2));
  const pt = (x: number, y: number) => Array.from(d.slice((y * L + x) * 4, (y * L + x) * 4 + 3));
  it("la bande de gauche devient bleu France, celle de droite rouge Marianne", () => {
    expect(n).toBeGreaterThan(1000);
    const bleu = pt(vrai.x + 5, vrai.y + 5);
    const rouge = pt(vrai.x + vrai.l - 5, vrai.y + 30);
    bleu.forEach((v, k) => expect(Math.abs(v - BLEU_FRANCE[k])).toBeLessThanOrEqual(8));
    rouge.forEach((v, k) => expect(Math.abs(v - ROUGE_MARIANNE[k])).toBeLessThanOrEqual(8));
  });
  it("le blanc du milieu (le visage) et le texte voisin ne bougent pas", () => {
    const milieu = (vrai.y + 32) * L + vrai.x + 50;
    expect(Array.from(d.slice(milieu * 4, milieu * 4 + 3))).toEqual(Array.from(avant.slice(milieu * 4, milieu * 4 + 3)));
    const lettre = (150 * L + 75) * 4;
    expect(Array.from(d.slice(lettre, lettre + 3))).toEqual(Array.from(avant.slice(lettre, lettre + 3)));
  });
  it("garde le grain : deux points voisins d'un gris différent restent différents", () => {
    const g2 = page(3);
    const v2 = drapeau(g2, 70, 60, 64);
    // Un peu de grain dans la bande de gauche.
    g2[(v2.y + 10) * L + v2.x + 10] = 35;
    g2[(v2.y + 10) * L + v2.x + 11] = 55;
    const d2 = enRvba(g2);
    teinter(d2, L, H, enPoints(trouverDrapeau(g2, L, H)!, L, H, 2));
    const a = (v2.y + 10) * L + v2.x + 10;
    expect(d2[a * 4 + 2]).not.toBe(d2[(a + 1) * 4 + 2]);
    // Un bord adouci (à mi-chemin du blanc) reçoit à peu près la moitié de la couleur.
    const g3 = page(5);
    const v3 = drapeau(g3, 70, 60, 64);
    rect(g3, v3.x - 1, v3.y + 20, 1, 1, 140);
    const d3 = enRvba(g3);
    teinter(d3, L, H, enPoints(trouverDrapeau(g3, L, H)!, L, H, 2));
    const bord = ((v3.y + 20) * L + v3.x - 1) * 4;
    expect(d3[bord + 2]).toBeGreaterThan(d3[bord]);
    expect(grisDe(d3[bord], d3[bord + 1], d3[bord + 2])).toBeGreaterThan(40);
  });
});

describe("0.98.0 — dans la boîte à outils", () => {
  it("l'outil se lance en série et se propose après « Améliorer »", () => {
    expect(OUTILS_SANS_ECRAN.has("drapeau")).toBe(true);
    const pdf = { name: "courrier.pdf", type: "application/pdf" };
    expect(outilsEnSerie([pdf, pdf]).map((o) => o.id)).toContain("drapeau");
    expect(outilsApres(pdf, "ameliorer").map((o) => o.id)[0]).toBe("drapeau");
  });
});
