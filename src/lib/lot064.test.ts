/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.64.0 (lot L) : dossiers voisins (§DOSSIERS-VOISINS) et interrupteur des suggestions.
 */
import { describe, expect, it } from "vitest";
import { citationsDe, dossiersVoisins } from "./voisins";
import { lireParametres } from "./parametres";

const dossier = (o: object) => ({ id: 1, titre: "", description: "", type: "", bureauPilote: "1D", responsable: 7, contributeurs: [], echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...o }) as never;
const fiches = [{ cle: "uai:0289901A", nom: "École des Tilleuls", codeCommune: "28085", commune: "Chartres" }];
const communes = [{ code: "28085", nom: "Chartres" }, { code: "28088", nom: "Châteaudun" }];
const reperes = [{ id: 5, type: "fiche", cible: { cle: "uai:0289901A" }, titre: "École des Tilleuls", detail: "", cle: "fiche:uai:0289901A", creePar: "", creeLe: null }] as never;
const placements = [{ id: 1, repere: 5, liste: 0, dossier: 2, tache: 0, jalon: 0, modele: 0, note: "", ordre: 1, ajoutePar: "", ajouteLe: null }] as never;

describe("0.64.0 — dossiers voisins", () => {
  const ctx = { reperes, placements, fiches, communes };
  it("reconnaît un établissement rangé dans le dossier, et sa commune ; une commune dans le titre", () => {
    const c = citationsDe({ id: 2, titre: "Travaux" }, ctx);
    expect([...c.fiches.keys()]).toEqual(["uai:0289901A"]);
    expect([...c.communes.keys()]).toEqual(["28085"]);
    expect([...citationsDe({ id: 3, titre: "Sectorisation Châteaudun" }, ctx).communes.values()]).toEqual(["Châteaudun"]);
  });
  it("liste les dossiers en cours qui citent la même chose, en disant pourquoi", () => {
    const d1 = dossier({ id: 1, titre: "Effectifs de Chartres" });
    const d2 = dossier({ id: 2, titre: "Travaux" });
    const d3 = dossier({ id: 3, titre: "Chartres : clos", avancement: "Terminé" });
    const d4 = dossier({ id: 4, titre: "Sectorisation Châteaudun" });
    const citer = (d: { id: number; titre: string }) => citationsDe(d, ctx);
    expect(dossiersVoisins(d1, [d1, d2, d3, d4], citer).map((v) => [v.dossier.id, v.pourquoi])).toEqual([[2, "Même commune : Chartres"]]);
    expect(dossiersVoisins(d4, [d1, d2, d4], citer)).toEqual([]);
  });
  it("garde les suggestions activées par défaut", () => {
    expect(lireParametres("{}").suggestions).toBe(true);
    expect(lireParametres('{"suggestions":false}').suggestions).toBe(false);
  });
});
