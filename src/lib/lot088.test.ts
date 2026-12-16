/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-88 — Version 0.88.0 : le statut automatique (§STATUT-AUTO) et la présence (§PRESENCE).
 */
import { describe, expect, it } from "vitest";
import { adressesEnLigne } from "../donnees/presence";
import { lireParametres } from "./parametres";
import { ContexteStatutAuto, lireStatutAuto, STATUT_AUTO_PAR_DEFAUT, statutAffiche, statutAutomatique } from "./statut";

const contexte = (maintenant: Date, x: Partial<ContexteStatutAuto> = {}): ContexteStatutAuto => ({
  maintenant,
  reglage: STATUT_AUTO_PAR_DEFAUT,
  arrivee: 8 * 60,
  sortie: 17 * 60,
  sortieVendredi: 16 * 60 + 30,
  jourFerme: (d) => (d.getDay() === 0 || d.getDay() === 6 ? "Week-end" : d.getMonth() === 11 && d.getDate() === 25 ? "Noël" : null),
  absence: null,
  enLigne: true,
  ...x,
});
const s = (d: Date) => Math.floor(d.getTime() / 1000);

describe("0.88.0 — statut automatique", () => {
  it("dit « Pas joignable » le week-end, jusqu'à lundi à l'arrivée, même outil ouvert", () => {
    const r = statutAutomatique(contexte(new Date(2026, 11, 19, 10, 0)))!; // samedi
    expect([r.etat, r.mot, r.auto]).toEqual(["pasJoignable", "Week-end", true]);
    expect(r.jusqua).toBe(s(new Date(2026, 11, 21, 8, 0)));
  });

  it("saute les jours fériés pour dire quand on revient", () => {
    const r = statutAutomatique(contexte(new Date(2026, 11, 24, 18, 0)))!; // jeudi soir, Noël vendredi
    expect([r.etat, r.mot]).toEqual(["pasJoignable", "En dehors des horaires"]);
    expect(r.jusqua).toBe(s(new Date(2026, 11, 28, 8, 0)));
    expect(statutAutomatique(contexte(new Date(2026, 11, 25, 11, 0)))!.mot).toBe("Noël");
  });

  it("suit les horaires de la division, le vendredi aussi, ou ceux de la personne", () => {
    expect(statutAutomatique(contexte(new Date(2026, 11, 16, 7, 45)))!.etat).toBe("pasJoignable");
    expect(statutAutomatique(contexte(new Date(2026, 11, 16, 10, 0)))!.def.libelle).toBe("En ligne");
    expect(statutAutomatique(contexte(new Date(2026, 11, 18, 16, 45)))!.etat).toBe("pasJoignable"); // vendredi
    const perso = { ...STATUT_AUTO_PAR_DEFAUT, arrivee: 7 * 60 };
    expect(statutAutomatique(contexte(new Date(2026, 11, 16, 7, 45), { reglage: perso }))!.def.libelle).toBe("En ligne");
  });

  it("n'affiche rien pendant les horaires si l'outil est fermé (jamais « déconnecté »)", () => {
    expect(statutAutomatique(contexte(new Date(2026, 11, 16, 10, 0), { enLigne: false }))).toBeNull();
  });

  it("dit « Absence » sans motif, à la demi-journée", () => {
    const matin = { matin: true, apresMidi: false };
    const r = statutAutomatique(contexte(new Date(2026, 11, 16, 10, 0), { absence: matin }))!;
    expect([r.etat, r.mot]).toEqual(["absence", ""]);
    expect(r.jusqua).toBe(s(new Date(2026, 11, 16, 13, 30)));
    expect(statutAutomatique(contexte(new Date(2026, 11, 16, 14, 0), { absence: matin }))!.def.libelle).toBe("En ligne");
  });

  it("se règle, se coupe, et cède toujours au statut choisi", () => {
    const sansWeekEnd = { ...STATUT_AUTO_PAR_DEFAUT, joursNonOuvres: false, enLigne: false };
    expect(statutAutomatique(contexte(new Date(2026, 11, 19, 10, 0), { reglage: sansWeekEnd }))).toBeNull();
    expect(statutAutomatique(contexte(new Date(2026, 11, 19, 10, 0), { reglage: { ...STATUT_AUTO_PAR_DEFAUT, actif: false } }))).toBeNull();
    const choisi = JSON.stringify({ etat: "disponible", mot: "Joignable ce samedi", jusqua: 0 });
    const r = statutAffiche(choisi, () => statutAutomatique(contexte(new Date(2026, 11, 19, 10, 0))))!;
    expect([r.etat, r.auto, r.mot]).toEqual(["disponible", false, "Joignable ce samedi"]);
  });

  it("lit le réglage prudemment (tout activé par défaut)", () => {
    expect(lireParametres("{}").statutAuto).toEqual(STATUT_AUTO_PAR_DEFAUT);
    expect(lireStatutAuto({ enLigne: false, arrivee: 450, sortie: 99999 })).toEqual({ ...STATUT_AUTO_PAR_DEFAUT, enLigne: false, arrivee: 450 });
  });

  it("ne retient que les connexions au signal récent", () => {
    const maintenant = 1_800_000_000;
    const lignes = [
      { id: 1, Email: "Helene.Morin@ac-orleans-tours.fr", DernierSignal: maintenant - 60 },
      { id: 2, Email: "marc@ac-orleans-tours.fr", DernierSignal: maintenant - 3600 },
      { id: 3, Email: "", DernierSignal: maintenant },
    ];
    expect([...adressesEnLigne(lignes, maintenant)]).toEqual(["helene.morin@ac-orleans-tours.fr"]);
  });
});
