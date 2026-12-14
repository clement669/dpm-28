/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Lot H, suite (0.67) : le lien « Ouvrir dans le logiciel » (§LOGICIEL-LIEN) et la forme d'une clé Grist (§POSTE-CLE-FORME).
 */
import { describe, expect, it } from "vitest";
import { lienLogiciel } from "./logiciel";
import { lireCleGrist } from "./poste";

describe("lien « Ouvrir dans le logiciel »", () => {
  it("porte la page et l'adresse du document, encodées", () => {
    const l = lienLogiciel("#/dossier/12", "https://grist.numerique.gouv.fr/api/docs/abcDEF12345");
    expect(l.startsWith("pilotage-dpm://ouvrir?")).toBe(true);
    const p = new URLSearchParams(l.split("?")[1]);
    expect(p.get("page")).toBe("#/dossier/12");
    expect(p.get("doc")).toBe("https://grist.numerique.gouv.fr/api/docs/abcDEF12345");
  });
  it("ramène une page étrange à l'accueil, et se passe du document", () => {
    const p = new URLSearchParams(lienLogiciel("javascript:alert(1)").split("?")[1]);
    expect(p.get("page")).toBe("#/");
    expect(p.has("doc")).toBe(false);
  });
});

describe("forme d'une clé Grist", () => {
  it("reconnaît 40 caractères hexadécimaux, espaces autour compris", () => {
    expect(lireCleGrist(` ${"a1".repeat(20)}\n`)).toBe("ok");
  });
  it("signale une clé coupée, ignore le reste", () => {
    expect(lireCleGrist("a1b2c3")).toBe("incomplete");
    expect(lireCleGrist("https://grist.numerique.gouv.fr")).toBeNull();
  });
});
