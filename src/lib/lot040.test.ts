/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-40 — Tests des versions 0.40 : la liste des mesures et les scénarios partagés.
 */
import { describe, expect, it } from "vitest";
import { bilanMesures, feuillesMesures, lignesMesures, texteMesure, tsvMesures } from "./listeMesures";
import type { LigneProj } from "./projections";
import { bilanScenario, champsScenario, lireMesures, memesMesures, uaisDifferentes, versScenario } from "./scenarios";

const ligne = (cle: string, circo: string, mesure: number, diag: LigneProj["diag"] = null) =>
  ({
    cle, nom: `École ${cle}`, commune: "Chartres", rpi: "", type: "elementaire", mesure, projete: 120, divisionsAvant: 5, divisions: 5 + mesure, edAvant: 24, ed: 120 / (5 + mesure),
    ecoles: [{ uai: cle, circonscription: circo }], diag, fragilite: { criteres: [], tolerance: 0 }, structure: null,
  }) as unknown as LigneProj;

describe("Liste des mesures (§LISTE-MESURES)", () => {
  const ls = [ligne("0280001A", "Dreux 2", 1), ligne("0280002B", "Chartres 1", -1), ligne("0280003C", "Chartres 1", 0, { signal: "fermeture", eleves: 2, seuil: 19 }), ligne("0280004D", "Chartres 1", 0)];
  it("garde les mesures, et à la demande les écoles à un seuil, par circonscription", () => {
    expect(lignesMesures(ls, () => null, false).map((x) => x.uai)).toEqual(["0280002B", "0280001A"]);
    const avec = lignesMesures(ls, () => 118, true);
    expect(avec.map((x) => [x.circonscription, x.uai, x.mesure])).toEqual([["Chartres 1", "0280002B", -1], ["Chartres 1", "0280003C", 0], ["Dreux 2", "0280001A", 1]]);
    expect(avec[0]).toMatchObject({ classesAvant: 5, classesApres: 4, prevision: 118, structure: "impossible en 4 classes" });
    expect(bilanMesures(avec)).toEqual({ ouvertures: 1, fermetures: 1, ecoles: 2 });
  });
  it("écrit la mesure en mots, le classeur et le texte à coller", () => {
    expect([texteMesure(1), texteMesure(-2), texteMesure(0)]).toEqual(["Ouverture", "Fermeture de 2", "Pour mémoire"]);
    const l = lignesMesures(ls, () => null, false);
    const f = feuillesMesures(l, { rentree: 2027, reserve: 2, mention: "Document de travail", ensemble: "Eure-et-Loir" });
    expect(f[0].lignes).toHaveLength(2);
    expect(f[1].lignes).toContainEqual(["Solde", 2]);
    const t = tsvMesures(l).split("\r\n");
    expect(t[0].split("\t")[0]).toBe("Circonscription");
    expect(t[1]).toContain("\t24\t");
  });
});

describe("Scénarios (§SCENARIOS)", () => {
  it("relit les mesures et ignore ce qui n'en est pas", () => {
    expect(lireMesures('{"0280001A": 1, "0280002B": "-2", "XX": 1, "0280003C": 0, "0280004D": 40}')).toEqual({ "0280001A": 1, "0280002B": -2 });
    expect(lireMesures("pas du json")).toEqual({});
  });
  it("lit et écrit une ligne Grist", () => {
    const s = versScenario({ id: 4, Nom: " Hypothèse ", Rentree: "2027-2028", Mesures: '{"0280001A":1}', Reserve: 3, ModifieLe: 10 });
    expect(s).toMatchObject({ id: 4, nom: "Hypothèse", rentree: 2027, mesures: { "0280001A": 1 }, reserve: 3 });
    const c = champsScenario({ ...s, commentaire: "" }, "a@b.fr", true);
    expect(c).toMatchObject({ Nom: "Hypothèse", Rentree: "2027-2028", Mesures: '{"0280001A":1}', Reserve: 3, CreePar: "a@b.fr", ModifiePar: "a@b.fr" });
    expect("CreePar" in champsScenario({ ...s, commentaire: "" }, "a@b.fr", false)).toBe(false);
  });
  it("fait le bilan et compare", () => {
    expect(bilanScenario({ A: 1, B: -2 }, 1)).toEqual({ ouvertures: 1, fermetures: 2, solde: 0, ecoles: 2 });
    expect(memesMesures({ A: 1 }, 0, { A: 1, B: 0 }, 0)).toBe(true);
    expect(memesMesures({ A: 1 }, 0, { A: 1 }, 1)).toBe(false);
    expect(uaisDifferentes([{ A: 1, B: -1 }, { A: 1 }, { C: 1 }])).toEqual(["A", "B", "C"]);
    expect(uaisDifferentes([{ A: 1 }, { A: 1 }])).toEqual([]);
  });
});
