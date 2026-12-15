/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-82 — Version 0.82.0 (passe qualité) : l'aimant des boutons d'icône (§MATIERE-GESTES) et le chemin
 * réseau du logiciel (§POSTE-NAVIGATEUR).
 */
import { describe, expect, it } from "vitest";
import { penche } from "./matiere";
import { gesteDuLien } from "../poste/navigateur";

describe("l'aimant des boutons d'icône", () => {
  it("ne bouge pas au centre", () => {
    expect(penche(20, 20, 40, 40)).toEqual({ dx: 0, dy: 0 });
  });
  it("se penche vers le pointeur, sans dépasser le maximum", () => {
    expect(penche(40, 20, 40, 40)).toEqual({ dx: 3, dy: 0 });
    expect(penche(0, 0, 40, 40)).toEqual({ dx: -3, dy: -3 });
    expect(penche(400, -400, 40, 40)).toEqual({ dx: 3, dy: -3 });
    expect(penche(30, 30, 40, 40, 4)).toEqual({ dx: 2, dy: 2 });
  });
  it("reste immobile pour un bouton sans taille", () => {
    expect(penche(5, 5, 0, 0)).toEqual({ dx: 0, dy: 0 });
  });
});

describe("les liens dans le logiciel", () => {
  it("un blob reste un fichier local, une adresse du document passe par la clé", () => {
    expect(gesteDuLien("blob:http://x/1", "", "http://x").type).toBe("fichier-local");
    expect(gesteDuLien("https://g.fr/api/docs/D/download?x", "https://g.fr/api/docs/D", "http://x")).toEqual({ type: "document-grist", chemin: "download?x" });
    expect(gesteDuLien("mailto:a@b.fr", "", "http://x").type).toBe("lien");
  });
});
