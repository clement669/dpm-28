/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.63.0 (lot K) : une recherche qui tient compte du contexte (§RECHERCHE-CONTEXTE).
 */
import { describe, expect, it } from "vitest";
import { ajouterRecherche, BONUS_MAX, bonusContexte, construireContexte } from "./contexteRecherche";
import { score } from "../components/RecherchePartout";
import { ajouterVisite } from "./reprendre";

const jour = Date.UTC(2026, 11, 14) / 1000;
const maintenant = (jour + 15 * 3600) * 1000;
const dossier = (o: object) => ({ id: 1, titre: "Sectorisation Châteaudun", description: "", type: "", bureauPilote: "2D", responsable: 7, contributeurs: [], echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...o });

describe("0.63.0 — recherche et contexte", () => {
  it("note les recherches sans doublon, en gardant la frappe aboutie", () => {
    let l = ajouterRecherche([], "Chart", maintenant);
    l = ajouterRecherche(l, "Chartres", maintenant + 2000);
    expect(l.map((r) => r.texte)).toEqual(["Chartres"]);
    l = ajouterRecherche(l, "ab", maintenant + 3000);
    expect(l).toHaveLength(1);
    expect(ajouterRecherche(l, "chartres", maintenant + 4000)).toHaveLength(1);
  });
  it("garde les huit derniers endroits visités, sans doublon", () => {
    let r = ajouterVisite(undefined, { lien: "#/a", titre: "A", icone: "", quand: 1 });
    r = ajouterVisite(r, { lien: "#/b", titre: "B", icone: "", quand: 2 });
    r = ajouterVisite(r, { lien: "#/a", titre: "A", icone: "", quand: 3 });
    expect(r.map((x) => x.lien)).toEqual(["#/a", "#/b"]);
  });
  it("favorise mes dossiers, la recherche de l'heure et les communes de mes dossiers", () => {
    const c = construireContexte({
      dossiers: [dossier({}), dossier({ id: 2, titre: "Autre", responsable: 9 })] as never,
      moi: 7,
      jour,
      recherches: [{ texte: "Chartres", quand: maintenant - 10 * 60_000 }, { texte: "Dreux", quand: maintenant - 2 * 3600_000 }],
      communes: [{ nom: "Châteaudun" }, { nom: "Chartres" }],
      maintenant,
    });
    expect(c.lieux).toEqual(["chateaudun"]);
    expect(c.recherches).toEqual(["chartres"]);
    expect(bonusContexte(c, { titre: "Sectorisation Châteaudun", dossier: 1 }, "secto")).toBeGreaterThan(0);
    expect(bonusContexte(c, { titre: "Autre", dossier: 2 }, "aut")).toBe(0);
    expect(bonusContexte(c, { titre: "École Jules Ferry", detail: "Chartres · 0280001A" }, "ecole")).toBe(1);
    expect(bonusContexte(c, { titre: "École Victor Hugo", detail: "Dreux" }, "ecole")).toBe(0);
    expect(bonusContexte(c, { titre: "Collège Anatole France", detail: "Châteaudun" }, "college")).toBe(0.75);
  });
  it("ne fait que départager : une meilleure correspondance, ou le titre exact, gagne toujours", () => {
    const c = construireContexte({ dossiers: [dossier({ titre: "Écoles de Chartres" })] as never, moi: 7, jour, recherches: [{ texte: "Chartres", quand: maintenant }], communes: [{ nom: "Chartres" }], maintenant });
    const favori = score(["ecol"], "Les écoles de Chartres") + bonusContexte(c, { titre: "Les écoles de Chartres", dossier: 1 }, "ecol");
    expect(favori).toBeLessThan(score(["ecol"], "École maternelle Lucé"));
    expect(bonusContexte(c, { titre: "Ecoles" }, "écoles")).toBeGreaterThan(BONUS_MAX);
  });
});
