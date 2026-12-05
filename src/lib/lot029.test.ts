/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.29.0 (lot 19) : le classement de Rechercher partout (§RECHERCHE-CLASSEMENT).
 */
import { describe, expect, it } from "vitest";
import { score } from "../components/RecherchePartout";

describe("Rechercher partout", () => {
  it("classe les résultats", () => {
    expect(score(["luce"], "Lucé")).toBeGreaterThan(score(["luce"], "Mairie de Lucé"));
    expect(score(["luce"], "Mairie de Lucé")).toBeGreaterThan(score(["luce"], "Lycée du Val", "Lucé"));
    expect(score(["luce"], "Lycée du Val", "Lucé")).toBeGreaterThan(0);
    expect(score(["carte", "2027"], "Carte scolaire 2027")).toBeGreaterThan(0);
    expect(score(["carte", "2028"], "Carte scolaire 2027")).toBe(0);
    expect(score([], "Accueil")).toBe(0);
    expect(score(["l'eure"], "Val de l'Eure")).toBeGreaterThan(0);
  });
});

import { finLisible, finsProposees, statutEnCours, statutLisible } from "./statut";

describe("statut choisi", () => {
  it("s'efface à sa fin, et se lit", () => {
    const maintenant = new Date(2026, 11, 7, 10, 0).getTime() / 1000; // lundi 7 décembre, 10 h
    const brut = JSON.stringify({ etat: "reunion", mot: "Commission", jusqua: maintenant + 3600 });
    const s = statutEnCours(brut, maintenant)!;
    expect(s.def.libelle).toBe("En réunion");
    expect(statutLisible(s, new Date(maintenant * 1000))).toBe("En réunion jusqu'à 11 h · Commission");
    expect(statutEnCours(brut, maintenant + 3601)).toBeNull();
    expect(statutEnCours(JSON.stringify({ etat: "absence", mot: "", jusqua: 0 }), maintenant)?.def.libelle).toBe("Absence");
    expect(statutEnCours("n'importe quoi")).toBeNull();
    expect(statutEnCours("")).toBeNull();
  });
  it("propose des fins selon l'heure", () => {
    const lundi = new Date(2026, 11, 7, 10, 0);
    const fins = finsProposees(lundi, 17 * 60).map((f) => f.libelle);
    expect(fins).toContain("Jusqu'à ce soir");
    expect(fins).toContain("Jusqu'à la fin de la semaine");
    expect(fins[fins.length - 1]).toBe("Jusqu'à ce que je le change");
    const vendredi = new Date(2026, 11, 11, 16, 0);
    const v = finsProposees(vendredi, 17 * 60);
    expect(v.map((f) => f.libelle)).not.toContain("Jusqu'à ce soir");
    const ouvre = v.find((f) => f.libelle === "Jusqu'au prochain jour ouvré")!;
    expect(new Date(ouvre.jusqua * 1000).getDay()).toBe(1);
    expect(finLisible(ouvre.jusqua, vendredi)).toBe("jusqu'à lundi 8 h");
  });
});

import { apercu } from "./tchat";
describe("mise en forme", () => {
  it("disparaît des aperçus", () => {
    expect(apercu({ t: "texte", texte: "Le **tableau** est *urgent*, ~~pas~~ demain" })).toBe("Le tableau est urgent, pas demain");
  });
});
