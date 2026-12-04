/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.25.0 : les niveaux d'expérience (§EXPERIENCE).
 */
import { describe, expect, it } from "vitest";
import { EXPERIENCE_VIDE, gagner, gainDe, gestesDesEcritures, lireExperience, niveauDe, seuilNiveau } from "./experience";
import { lireParametres } from "./parametres";

describe("expérience", () => {
  it("rapporte de moins en moins dans la journée, et repart chaque jour", () => {
    expect(gainDe("clic", 0)).toBe(1);
    expect(gainDe("clic", 25)).toBeCloseTo(0.5);
    let e = EXPERIENCE_VIDE;
    for (let i = 0; i < 1000; i++) e = gagner(e, "clic", "2026-12-05").experience;
    // Mille clics dans la journée : à peine plus de trente-six points (25 / ln 2).
    expect(e.xp).toBeGreaterThan(35);
    expect(e.xp).toBeLessThan(37);
    const lendemain = gagner(e, "clic", "2026-12-06");
    expect(lendemain.gain).toBe(1);
    expect(lendemain.experience.compteurs).toEqual({ clic: 1 });
    expect(gagner(EXPERIENCE_VIDE, "dossier-clos", "2026-12-05").gain).toBe(80);
  });
  it("calcule les niveaux", () => {
    expect(seuilNiveau(1)).toBe(0);
    expect(seuilNiveau(2)).toBe(60);
    expect(niveauDe(0)).toMatchObject({ niveau: 1, debut: 0, fin: 60, part: 0 });
    expect(niveauDe(59.9).niveau).toBe(1);
    expect(niveauDe(60)).toMatchObject({ niveau: 2, points: 60, part: 0 });
    expect(niveauDe(seuilNiveau(10) + 1).niveau).toBe(10);
  });
  it("traduit les écritures en gestes", () => {
    expect(
      gestesDesEcritures([
        ["AddRecord", "Taches", null, { Titre: "x" }],
        ["UpdateRecord", "Taches", 3, { Avancement: "Terminé" }],
        ["UpdateRecord", "Dossiers", 3, { Avancement: "Terminé" }],
        ["UpdateRecord", "Dossiers", 3, { Echeance: 1 }],
        ["AddRecord", "Messages", null, {}],
        ["UpdateRecord", "Situations", 2, {}],
        ["UpdateRecord", "Agents", 1, { Parametres: "{}" }],
        ["AddRecord", "Usage", null, {}],
        ["AddRecord", "Signal", null, {}],
      ]),
    ).toEqual(["tache-creee", "tache-terminee", "dossier-clos", "modification", "message", "entraide"]);
  });
  it("se lit prudemment depuis les réglages", () => {
    expect(lireExperience({ xp: "12.5", jour: "2026-12-05", compteurs: { clic: 3, inconnu: 9, page: -1 } })).toEqual({ xp: 12.5, jour: "2026-12-05", compteurs: { clic: 3 } });
    expect(lireParametres(JSON.stringify({ experience: { xp: 70 } })).experience.xp).toBe(70);
    expect(lireParametres("").experience).toEqual(EXPERIENCE_VIDE);
  });
});
