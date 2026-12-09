/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-38 — Tests de la version 0.38.1 : le fichier de présentation autonome, hors ligne.
 *
 * Le fichier « Emporter pour présenter » doit s'ouvrir sans réseau : sa feuille de style ne doit
 * donc appeler aucune ressource extérieure.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../styles/presentation.css", import.meta.url), "utf8");

describe("Présentation autonome", () => {
  it("n'appelle aucune ressource extérieure (ni url(), ni @import)", () => {
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/@import/);
  });
  it("pose ses propres couleurs, en thème clair, sans dépendre du DSFR", () => {
    expect(css).toMatch(/\.pres \{[^}]*color-scheme: light/);
    expect(css).not.toMatch(/var\(--(?!background|text|border)/);
  });
  it("garde le format 16/9 de 1280 × 720 points, y compris à l'impression", () => {
    expect(css.match(/width: 1280px; height: 720px/g)?.length).toBe(2);
  });
});
