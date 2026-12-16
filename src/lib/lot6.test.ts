/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT6 — Tests du lot 6 : indicateurs.
 */
import { describe, expect, it } from "vitest";
import { Dossier, EntreeHistorique, Situation, Tache } from "../donnees/modele";
import { Agent } from "./agents";
import {
  bornes, charge, datesDeCloture, debutAnneeScolaire, delaiParEtiquette, dormants, echeancesTenues, enJours, interlocuteurs, joursDansPeriode,
  libelleAnneeScolaire, saisonnalite, tempsParFamille,
} from "./indicateurs";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;
const MAINTENANT = AUJ + 12 * 3600;

const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 1, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: AUJ - 60 * J, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 1, contributeurs: [], echeance: null, avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});
const situation = (id: number, p: Partial<Situation> = {}): Situation => ({
  id, dossier: 1, tache: 0, type: "À envoyer", debut: AUJ - 10 * J, fin: null, aupresAgent: 0, aupresExterne: "", demande: "", creePar: "", cloturePar: "", ...p,
});
const trace = (id: number, table: string, ligne: number, apres: string, quand: number): EntreeHistorique => ({
  id, table, ligne, champ: "Avancement", avant: "En cours", apres, quand, par: "", dossier: table === "Dossiers" ? ligne : 1,
});

describe("indicateurs", () => {
  it("connaissent l'année scolaire", () => {
    expect(new Date(debutAnneeScolaire(AUJ) * 1000).toISOString().slice(0, 10)).toBe("2026-09-01");
    expect(libelleAnneeScolaire(Date.UTC(2027, 2, 1) / 1000)).toBe("2026-2027");
    expect(bornes("tout", MAINTENANT, AUJ)).toEqual([0, MAINTENANT]);
  });

  it("comptent les échéances tenues à partir du journal", () => {
    const h = [trace(1, "Dossiers", 1, "Terminé", AUJ - 5 * J + 3600), trace(2, "Taches", 3, "Terminé", AUJ - J), trace(3, "Dossiers", 2, "Abandonné", AUJ - J)];
    const clos = datesDeCloture(h);
    const ds = [dossier(1, { avancement: "Terminé", echeance: AUJ - 5 * J }), dossier(2, { avancement: "Abandonné", echeance: AUJ - 10 * J })];
    const ts = [tache(3, 1, { avancement: "Terminé", echeance: AUJ - 3 * J })];
    expect(echeancesTenues(ds, ts, clos, [AUJ - 30 * J, MAINTENANT])).toEqual({ tenues: 1, total: 2, ouvertes: 0 });
  });

  it("répartissent le temps par famille, borné à la période", () => {
    const s = [situation(1), situation(2, { type: "En attente de réponse", aupresExterne: "Mairie", debut: AUJ - 40 * J, fin: AUJ - 20 * J }), situation(3, { type: "En attente de signature", debut: AUJ - 2 * J, fin: AUJ })];
    const p: [number, number] = [AUJ - 30 * J, AUJ];
    expect(joursDansPeriode(s[1], p)).toBe(10);
    expect(tempsParFamille(s, p)).toEqual({ travail: 10, interne: 2, externe: 10 });
    expect(interlocuteurs([...s, situation(4, { type: "En attente de réponse", aupresExterne: " mairie ", debut: AUJ - 3 * J })], p).map((l) => [l.libelle, l.valeur])).toEqual([["Mairie", 13]]);
  });

  it("calculent le délai par étiquette sans les étiquettes personnelles", () => {
    const etiquettes = [
      { id: 1, nom: "Carte", nomNormalise: "carte", type: "Officielle", portee: "2D", couleur: "", auteur: "" },
      { id: 2, nom: "Perso", nomNormalise: "perso", type: "Personnelle", portee: "", couleur: "", auteur: "" },
    ];
    const ds = [dossier(1, { avancement: "Terminé", etiquettes: [1, 2], creeLe: AUJ - 20 * J })];
    const clos = datesDeCloture([trace(1, "Dossiers", 1, "Terminé", AUJ)]);
    expect(delaiParEtiquette(ds, etiquettes, clos, [0, MAINTENANT]).map((l) => [l.libelle, l.valeur])).toEqual([["Carte", 20]]);
  });

  it("repèrent les dossiers sans mouvement", () => {
    const ds = [dossier(1), dossier(2, { creeLe: AUJ - 2 * J }), dossier(3, { type: "Permanent" })];
    const r = dormants(ds, [trace(1, "Dossiers", 1, "En cours", AUJ - 25 * J)], [], [], MAINTENANT);
    expect(r.map((x) => [x.dossier.id, x.jours])).toEqual([[1, 25]]);
  });

  it("placent les échéances sur les mois de l'année scolaire", () => {
    const s = saisonnalite([dossier(1, { echeance: AUJ }), dossier(2, { echeance: Date.UTC(2027, 5, 10) / 1000 })], [tache(1, 1, { echeance: AUJ + J })], [], AUJ);
    expect(s[3]).toEqual({ mois: "déc.", valeur: 2, courant: true });
    expect(s[9].valeur).toBe(1);
  });

  it("mesurent la charge d'une personne", () => {
    const a = { id: 1 } as Agent;
    const ds = [dossier(1, { echeance: AUJ - J }), dossier(2, { responsable: 2, contributeurs: [1] }), dossier(3, { avancement: "Terminé" })];
    const ts = [tache(1, 1, { echeance: AUJ - 2 * J }), tache(2, 2), tache(3, 1, { avancement: "Terminé" })];
    const s = [situation(1, { type: "En attente de réponse" }), situation(2, { type: "À envoyer" })];
    expect(charge(a, ds, ts, s, AUJ)).toMatchObject({ responsable: 1, appui: 1, taches: 2, retards: 2, attentes: 1 });
  });

  it("écrivent les durées lisiblement", () => {
    expect(enJours(0.4)).toBe("< 1 j");
    expect(enJours(3.25)).toBe("3,3 j");
    expect(enJours(12.6)).toBe("13 j");
  });
});
