/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.60.0 (lot G du logiciel pour Windows) : la consultation hors ligne (§POSTE-HORS-LIGNE).
 */
import { describe, expect, it } from "vitest";
import { copieUtilisable, DUREE_MAX_HORS_LIGNE_MS } from "../donnees/copieLocale";
import { dateDeLaCopie } from "../components/BandeauHorsLigne";

describe("0.60.0 — hors ligne", () => {
  const c = (quand: number) => ({ document: "doc", version: "v1", quand, session: { email: "a@b.fr" }, donnees: { agents: [] } }) as never;
  it("accepte, hors ligne seulement, une copie de plus de sept jours (jusqu'à un mois)", () => {
    const dixJours = 10 * 24 * 3600_000;
    expect(copieUtilisable(c(0), "doc", dixJours, "v1")).toBe(false);
    expect(copieUtilisable(c(0), "doc", dixJours, "v1", DUREE_MAX_HORS_LIGNE_MS)).toBe(true);
    expect(copieUtilisable(c(0), "doc", 40 * 24 * 3600_000, "v1", DUREE_MAX_HORS_LIGNE_MS)).toBe(false);
  });
  it("date la copie en mots", () => {
    const maintenant = new Date(2026, 11, 14, 20, 0);
    expect(dateDeLaCopie(new Date(2026, 11, 14, 15, 2).getTime(), maintenant)).toBe("aujourd'hui à 15 h 02");
    expect(dateDeLaCopie(new Date(2026, 11, 13, 9, 30).getTime(), maintenant)).toBe("hier à 9 h 30");
    expect(dateDeLaCopie(new Date(2026, 11, 1, 17, 10).getTime(), maintenant)).toBe("le 1er décembre à 17 h 10");
    expect(dateDeLaCopie(new Date(2025, 10, 3, 8, 5).getTime(), maintenant)).toBe("le 3 novembre 2025 à 8 h 05");
  });
});
