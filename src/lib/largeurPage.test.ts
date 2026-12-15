/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LARGEUR-PAGE — Version 0.83.1 : la largeur des pages sur grand écran (§LARGEUR-PAGE).
 */
import { describe, expect, it } from "vitest";
import { largeurPage } from "./largeurPage";
import { lireRoute } from "../navigation";

const largeur = (hash: string) => largeurPage(lireRoute(hash));

describe("la largeur des pages sur grand écran", () => {
  it("élargit les pages de listes et de tableaux", () => {
    for (const h of ["#/annuaire", "#/equipe", "#/registre", "#/procedures", "#/documents", "#/mes-dossiers", "#/calendrier", "#/carte-scolaire"]) {
      expect(largeur(h), h).toBe("large");
    }
  });
  it("garde la largeur de lecture pour les textes", () => {
    for (const h of ["#/dossiers/1", "#/reglages", "#/profil", "#/feuille-de-route", "#/correcteur", "#/diagnostic"]) {
      expect(largeur(h), h).toBe("lecture");
    }
  });
  it("une procédure ou un document ouvert se lit, un courrier ouvert reste dans la liste", () => {
    expect(largeur("#/procedures/3")).toBe("lecture");
    expect(largeur("#/documents/3")).toBe("lecture");
    expect(largeur("#/registre/3")).toBe("large");
    expect(largeur("#/registre/3/papillon")).toBe("lecture");
  });
});
