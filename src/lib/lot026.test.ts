/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.26.0 (lot 17a) : les repères et les listes (§REPERES).
 */
import { describe, expect, it } from "vitest";
import { lireRoute } from "../navigation";
import { lireCible } from "./carte";
import {
  actionsReordonner, cleRepere, ContexteRepere, decoderVue, encoderVue, lienRepere, listesVisibles, Liste, peutGererListe, peutModifierListe, Placement, placementsDe,
  repereFiche, reperePoint, repereVue, resoudre,
} from "./reperes";

const ctx = (): ContexteRepere => ({
  fiches: new Map([["uai:0289901A", { nom: "École des Tilleuls", commune: "Chartres", uai: "0289901A", categorie: "ecole" }]]),
  communes: new Map([["28085", "Chartres"]]),
  dossiers: new Map([[3, { titre: "Carte scolaire", avancement: "En cours" }]]),
  taches: new Map([[7, { titre: "Relancer", dossier: 3 }]]),
  jalons: new Map(),
  ecrits: new Map([[2, { titre: "Note", nature: "Document", retire: false }]]),
});
const placement = (x: Partial<Placement>): Placement => ({ id: 0, repere: 0, liste: 0, dossier: 0, tache: 0, jalon: 0, modele: 0, note: "", ordre: 0, ajoutePar: "", ajouteLe: null, ...x });
const liste = (x: Partial<Liste>): Liste => ({ id: 0, nom: "", proprietaire: "", partagee: false, favoris: false, ordre: 0, description: "", creeLe: null, ...x });

describe("repères", () => {
  it("ont une clé stable", () => {
    expect(cleRepere(repereFiche({ cle: "uai:0289901A", nom: "x", commune: "y", uai: "0289901A" }))).toBe("fiche:uai:0289901A");
    expect(cleRepere(reperePoint(48.4469123, 1.4891234, "ici"))).toBe("point:48.44691,1.48912");
    const v = { lat: 48.44, lon: 1.48, zoom: 12, couche: "secteurs" as const, categories: ["college", "ecole"] };
    expect(cleRepere(repereVue(v, "", ""))).toBe(cleRepere(repereVue({ ...v, categories: ["ecole", "college"] }, "autre", "")));
  });
  it("mènent au bon endroit, vue de la carte comprise", () => {
    const v = { lat: 48.4469, lon: 1.4891, zoom: 12.5, couche: "secteurs" as const, categories: ["ecole"], selection: { type: "zone" as const, cle: "college:0281234X / Chartres" } };
    expect(decoderVue(encoderVue(v))).toEqual(v);
    const route = lireRoute(lienRepere(repereVue(v, "", "")));
    expect(route.page).toBe("carte");
    const c = lireCible(route.page === "carte" ? route.cible : "");
    expect(c.vue).toEqual(v);
    expect(c.selection).toEqual({ type: "zone", cle: "college:0281234X / Chartres" });
    const pt = lireRoute(lienRepere(reperePoint(48.1, 1.2, "Gymnase / salle")));
    const cp = lireCible(pt.page === "carte" ? pt.cible : "");
    expect(cp.selection).toMatchObject({ type: "adresse", adresse: { lat: 48.1, lon: 1.2, libelle: "Gymnase / salle" } });
    expect(lireRoute(lienRepere({ type: "fiche", cible: { cle: "uai:0289901A" } }))).toEqual({ page: "annuaire", cle: "uai:0289901A" });
    expect(lienRepere({ type: "tache", cible: { id: 7, dossier: 3 } })).toBe("#/dossiers/3");
  });
  it("s'affichent à jour, ou tels qu'ils étaient quand la cible a disparu", () => {
    expect(resoudre({ type: "fiche", cible: { cle: "uai:0289901A" }, titre: "Ancien nom", detail: "" }, ctx())).toMatchObject({ titre: "École des Tilleuls", detail: "Chartres · 0289901A", disparu: false });
    expect(resoudre({ type: "fiche", cible: { cle: "uai:0289977X" }, titre: "École fermée", detail: "Bonneval" }, ctx())).toMatchObject({ titre: "École fermée", disparu: true });
    // Annuaire pas encore lu : rien n'est déclaré disparu.
    expect(resoudre({ type: "fiche", cible: { cle: "uai:0289977X" }, titre: "x", detail: "" }, { ...ctx(), fiches: null }).disparu).toBe(false);
    expect(resoudre({ type: "tache", cible: { id: 7, dossier: 3 }, titre: "", detail: "" }, ctx())).toMatchObject({ titre: "Relancer", detail: "Tâche · Carte scolaire", lien: "#/dossiers/3" });
    expect(resoudre({ type: "dossier", cible: { id: 9 }, titre: "Supprimé", detail: "" }, ctx()).disparu).toBe(true);
    expect(resoudre({ type: "ecrit", cible: { id: 2 }, titre: "", detail: "" }, ctx()).lien).toBe("#/documents/2");
  });
});

describe("listes", () => {
  it("rangent et réordonnent", () => {
    const ps = [placement({ id: 1, liste: 5, ordre: 1 }), placement({ id: 2, liste: 5, ordre: 2 }), placement({ id: 3, liste: 5, ordre: 3 }), placement({ id: 4, dossier: 3, ordre: 1 }), placement({ id: 5, dossier: 3, tache: 7, ordre: 1 })];
    expect(placementsDe(ps, { liste: 5 }).map((p) => p.id)).toEqual([1, 2, 3]);
    expect(placementsDe(ps, { dossier: 3 }).map((p) => p.id)).toEqual([4]);
    expect(placementsDe(ps, { dossier: 3, tache: 7 }).map((p) => p.id)).toEqual([5]);
    expect(actionsReordonner(placementsDe(ps, { liste: 5 }), 3, 0)).toEqual([
      ["UpdateRecord", "Placements", 3, { Ordre: 1 }],
      ["UpdateRecord", "Placements", 1, { Ordre: 2 }],
      ["UpdateRecord", "Placements", 2, { Ordre: 3 }],
    ]);
    expect(actionsReordonner(placementsDe(ps, { liste: 5 }), 2, 1)).toEqual([]);
  });
  it("se montrent selon leur auteur et leur partage", () => {
    const ls = [liste({ id: 1, favoris: true, proprietaire: "moi@x.fr" }), liste({ id: 2, nom: "B", proprietaire: "Moi@x.fr", ordre: 2 }), liste({ id: 3, nom: "A", proprietaire: "moi@x.fr", ordre: 1 }), liste({ id: 4, nom: "Équipe", proprietaire: "autre@x.fr", partagee: true }), liste({ id: 5, nom: "Privée", proprietaire: "autre@x.fr" }), liste({ id: 6, favoris: true, proprietaire: "autre@x.fr" })];
    const v = listesVisibles(ls, "moi@x.fr");
    expect(v.favoris?.id).toBe(1);
    expect(v.miennes.map((l) => l.id)).toEqual([3, 2]);
    expect(v.equipe.map((l) => l.id)).toEqual([4]);
    expect(peutModifierListe(ls[3], "moi@x.fr")).toBe(true);
    expect(peutGererListe(ls[3], "moi@x.fr", false)).toBe(false);
    expect(peutGererListe(ls[3], "moi@x.fr", true)).toBe(true);
  });
});

describe("contexte (0.26.1)", () => {
  it("se reprend dans l'édition suivante", async () => {
    const { actionsReprendreContexte, actionsContexteModele } = await import("./reperes");
    const g = [placement({ id: 1, repere: 10, dossier: 3, note: "à appeler" }), placement({ id: 2, repere: 11, dossier: 3 })];
    const l = [placement({ id: 3, repere: 12, dossier: 3, tache: 7, ordre: 1 }), placement({ id: 4, repere: 13, dossier: 3, tache: 8, ordre: 1 }), placement({ id: 5, repere: 10, dossier: 3, jalon: 2, ordre: 2 })];
    const a = actionsReprendreContexte(g, l, 50, { taches: new Map([[7, "Relancer les écoles"], [8, "Tâche écartée"]]), jalons: new Map([[2, "CTSD"]]) }, { taches: new Map([["relancer les écoles", 101]]), jalons: new Map([["ctsd", 201]]) }, 1000);
    expect(a).toEqual([
      ["AddRecord", "Placements", null, { Repere: 10, Dossier: 50, Tache: 0, Jalon: 0, Note: "à appeler", Ordre: 1, AjouteLe: 1000 }],
      ["AddRecord", "Placements", null, { Repere: 11, Dossier: 50, Tache: 0, Jalon: 0, Note: "", Ordre: 2, AjouteLe: 1000 }],
      ["AddRecord", "Placements", null, { Repere: 12, Dossier: 50, Tache: 101, Jalon: 0, Note: "", Ordre: 1, AjouteLe: 1000 }],
      ["AddRecord", "Placements", null, { Repere: 10, Dossier: 50, Tache: 0, Jalon: 201, Note: "", Ordre: 2, AjouteLe: 1000 }],
    ]);
    expect(actionsContexteModele(9, [placement({ id: 30, modele: 9 })], g, 5)).toEqual([
      ["RemoveRecord", "Placements", 30],
      ["AddRecord", "Placements", null, { Repere: 10, Modele: 9, Note: "à appeler", Ordre: 1, AjouteLe: 5 }],
      ["AddRecord", "Placements", null, { Repere: 11, Modele: 9, Note: "", Ordre: 2, AjouteLe: 5 }],
    ]);
  });
});
