/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-86 — Version 0.86.0 : le menu au clavier (§MENU-CLAVIER-CALCUL) et le geste qui range un
 * panneau (§GLISSER-FERMER-CALCUL).
 */
import { describe, expect, it } from "vitest";
import { Boite, parSaisie, simplifier, voisin } from "./navigationMenu";
import { doitFermer, gesteHorizontal, seuilGlisse, suivreGeste } from "./glisser";

// Un menu type : la recherche sur toute la largeur, puis deux familles de vignettes (4 + 2, puis 3).
const b = (x: number, y: number, l = 90, h = 64): Boite => ({ x, y, l, h });
const MENU: Boite[] = [
  b(0, 0, 380, 36), // 0 Rechercher partout
  b(0, 50), b(95, 50), b(190, 50), b(285, 50), // 1-4
  b(0, 118), b(95, 118), // 5-6
  b(0, 210), b(95, 210), b(190, 210), // 7-9 (famille suivante)
];

describe("le menu aux flèches", () => {
  it("gauche et droite suivent l'ordre de lecture et bouclent", () => {
    expect(voisin(MENU, 4, "droite")).toBe(5);
    expect(voisin(MENU, 9, "droite")).toBe(0);
    expect(voisin(MENU, 0, "gauche")).toBe(9);
  });
  it("bas va à la ligne suivante, à la même place en largeur", () => {
    expect(voisin(MENU, 2, "bas")).toBe(6);
    expect(voisin(MENU, 3, "bas")).toBe(6); // la ligne d'en dessous est plus courte : la plus proche
    expect(voisin(MENU, 6, "bas")).toBe(8); // d'une famille à la suivante
  });
  it("haut remonte, jusqu'à la recherche", () => {
    expect(voisin(MENU, 8, "haut")).toBe(6);
    expect(voisin(MENU, 2, "haut")).toBe(0);
  });
  it("au bord, boucle vers la ligne opposée", () => {
    expect(voisin(MENU, 9, "bas")).toBe(0);
    expect(voisin(MENU, 0, "haut")).toBe(9); // la plus proche du centre de la recherche
  });
  it("sans entrée choisie, part de la première", () => {
    expect(voisin(MENU, -1, "bas")).toBe(0);
    expect(voisin([], 0, "bas")).toBe(-1);
  });
});

describe("le menu à la première lettre", () => {
  const L = ["Rechercher partout", "Accueil", "Dossiers", "Demandes", "Équipe", "Annuaire", "Documents"];
  it("saute à la prochaine entrée qui commence par la lettre, en bouclant", () => {
    expect(parSaisie(L, 0, "d")).toBe(2);
    expect(parSaisie(L, 2, "d")).toBe(3);
    expect(parSaisie(L, 6, "d")).toBe(2);
  });
  it("ignore accents et majuscules", () => {
    expect(simplifier("Équipe")).toBe("equipe");
    expect(parSaisie(L, 0, "E")).toBe(4);
  });
  it("plusieurs lettres tapées vite : le début du nom", () => {
    expect(parSaisie(L, 2, "do")).toBe(2);
    expect(parSaisie(L, 2, "doc")).toBe(6);
  });
  it("une lettre répétée passe d'une entrée à la suivante", () => {
    expect(parSaisie(L, 2, "dd")).toBe(3);
  });
  it("rien ne correspond : -1", () => {
    expect(parSaisie(L, 0, "z")).toBe(-1);
    expect(parSaisie([], 0, "a")).toBe(-1);
  });
});

describe("pousser un panneau pour le ranger", () => {
  it("le seuil : un tiers du panneau, entre 60 et 160 px", () => {
    expect(seuilGlisse(480)).toBe(160);
    expect(seuilGlisse(300)).toBe(100);
    expect(seuilGlisse(120)).toBe(60);
  });
  it("part au-delà du seuil, ou lancé vite", () => {
    expect(doitFermer(170, 480)).toBe(true);
    expect(doitFermer(100, 480)).toBe(false);
    expect(doitFermer(50, 480, 1.2)).toBe(true);
    expect(doitFermer(30, 480, 2)).toBe(false); // trop court, même vite
    expect(doitFermer(-50, 480, 2)).toBe(false);
  });
  it("suit vers la droite, résiste vers la gauche", () => {
    expect(suivreGeste(80)).toBe(80);
    expect(suivreGeste(-400)).toBe(-12);
    expect(suivreGeste(-4)).toBe(-2);
  });
  it("ne prend que les gestes franchement horizontaux", () => {
    expect(gesteHorizontal(30, 10)).toBe(true);
    expect(gesteHorizontal(30, 20)).toBe(false);
  });
});
