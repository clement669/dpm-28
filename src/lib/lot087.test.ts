/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-87 — Version 0.87.0 : des indicateurs qui disent vrai, et l'heure de Paris pour « aujourd'hui ».
 */
import { describe, expect, it } from "vitest";
import { Dossier, Tache } from "../donnees/modele";
import { jourLocalIso } from "./dates";
import { origineEcheance } from "./dossiers";
import { echeancesTenues } from "./indicateurs";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 15) / 1000;

const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 1, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: AUJ - 60 * J, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 1, contributeurs: [], echeance: null, avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});

describe("0.87.0", () => {
  it("donne la date du jour à l'heure du poste, pas de Greenwich", () => {
    // 0 h 30 le 16 décembre à Paris vaut encore le 15 à Greenwich : il faut le 16.
    expect(jourLocalIso(new Date(2026, 11, 16, 0, 30))).toBe("2026-12-16");
    expect(jourLocalIso(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });

  it("compte comme non tenues les échéances passées d'éléments encore ouverts", () => {
    const clos = new Map([["Dossiers:1", AUJ - 10 * J]]);
    const ds = [
      dossier(1, { avancement: "Terminé", echeance: AUJ - 9 * J }), // tenue
      dossier(2, { echeance: AUJ - 2 * J }), // ouverte, en retard
      dossier(3, { echeance: AUJ }), // échéance aujourd'hui : pas encore en retard
      dossier(4, { echeance: AUJ - 3 * J, archive: true }), // archivé : ignoré
    ];
    const ts = [tache(5, 2, { echeance: AUJ - J }), tache(6, 4, { echeance: AUJ - J })];
    expect(echeancesTenues(ds, ts, clos, [AUJ - 30 * J, AUJ + J], AUJ)).toEqual({ tenues: 1, total: 3, ouvertes: 2 });
    // Sans « jour », l'ancien calcul (terminés seulement).
    expect(echeancesTenues(ds, ts, clos, [AUJ - 30 * J, AUJ + J])).toEqual({ tenues: 1, total: 1, ouvertes: 0 });
  });

  it("dit quand la prochaine échéance d'un dossier vient d'une tâche", () => {
    const d = dossier(1, { echeance: AUJ + 40 * J });
    const ts = [tache(2, 1, { echeance: AUJ + 6 * J, titre: "Préparer la note" }), tache(3, 1, { echeance: AUJ + 2 * J, avancement: "Terminé" })];
    expect(origineEcheance(d, ts, AUJ + 6 * J)?.titre).toBe("Préparer la note");
    expect(origineEcheance(d, ts, AUJ + 40 * J)).toBeNull();
    expect(origineEcheance(dossier(9, { echeance: AUJ }), [tache(4, 9, { echeance: AUJ })], AUJ)).toBeNull();
  });
});
