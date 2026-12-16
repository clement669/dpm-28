/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-MESURES-DECIDEES — Les mesures décidées, leurs phases et les conditionnelles (données fictives).
 */
import { describe, expect, it } from "vitest";
import { champsMesure, conditionnellesATrancher, moyensConditionnels, ligneArreteRentree, MesureDecidee, observationProposee, partieArrete, propositionConstat, versMesure } from "./mesuresDecidees";

const mesure = (p: Partial<MesureDecidee> = {}): MesureDecidee => ({
  ...versMesure({ id: 1, Rentree: "2026-2027", UAI: "0289999A", Libelle: "VILLE-SUR-EURE - École maternelle Les Tilleuls", Nature: "poste-pre", Quantite: 1, Rang: 6, ClassesApres: 6, Phase: "ph2", Statut: "votee" }),
  ...p,
});

describe("mesures décidées", () => {
  it("relit une ligne Grist et la réécrit à l'identique", () => {
    const m = mesure({ conditionnelle: true, seuil: 150, condition: "si 150 élèves" });
    const c = champsMesure(m, "a@b.fr", true);
    const r = versMesure({ id: 1, ...c });
    expect({ ...r, modifieLe: 0, modifiePar: "", creePar: "" }).toEqual({ ...m, modifieLe: 0, modifiePar: "", creePar: "" });
    expect(c.Rentree).toBe("2026-2027");
  });

  it("met chaque mesure dans la bonne partie de l'arrêté", () => {
    expect(partieArrete({ nature: "poste-pre", quantite: 1 })).toBe(1);
    expect(partieArrete({ nature: "poste-pre", quantite: -1 })).toBe(2);
    expect(partieArrete({ nature: "poste-ele", quantite: -1 })).toBe(4);
    expect(partieArrete({ nature: "decharge-direction", quantite: -0.08 })).toBe(5);
    expect(partieArrete({ nature: "decharge-ter", quantite: 0.25 })).toBe(7);
  });

  it("propose l'observation au format de l'arrêté", () => {
    expect(observationProposee(mesure({ phase: "ph1", conditionnelle: false, rang: 8, classesApres: 8 }))).toBe("8e poste - école à 8 classes");
    expect(observationProposee(mesure({ conditionnelle: true, statut: "levee" }))).toBe("6e poste (ouverture conditionnelle Ph2) - école à 6 classes");
    expect(observationProposee(mesure({ phase: "ph1", conditionnelle: true, statut: "annulee" }))).toBe("6e poste (ouverture conditionnelle Ph1 annulée) - école à 5 classes");
    expect(observationProposee(mesure({ phase: "ph1", conditionnelle: true, rang: 0, classesApres: 0 }))).toBe("Ouverture conditionnelle Ph1");
    expect(observationProposee(mesure({ nature: "decharge-exceptionnelle", quantite: 0.25, dechargeApres: 0.5 }))).toBe("décharge exceptionnelle de 0,25 - décharge à 0,5");
    expect(observationProposee(mesure({ nature: "decharge-direction", quantite: 0.5, dechargeApres: 1 }))).toBe("décharge totale");
  });

  it("dit la ligne qu'une conditionnelle tranchée met dans l'arrêté de rentrée", () => {
    // Phase 2 levée, pas encore arrêtée : la mesure entre (+1).
    expect(ligneArreteRentree(mesure({ conditionnelle: true, statut: "levee", dejaArretee: false }))).toMatchObject({ quantite: 1, partie: 1 });
    // Phase 1 annulée, déjà arrêtée en février : un retrait (−1), dans les retraits.
    expect(ligneArreteRentree(mesure({ phase: "ph1", conditionnelle: true, statut: "annulee", dejaArretee: true }))).toMatchObject({ quantite: -1, partie: 2 });
    expect(ligneArreteRentree(mesure({ conditionnelle: true, statut: "annulee", dejaArretee: false }))).toBeNull();
    expect(ligneArreteRentree(mesure({ conditionnelle: true, statut: "votee" }))).toBeNull();
    expect(ligneArreteRentree(mesure({ conditionnelle: false, statut: "levee" }))).toBeNull();
  });

  it("propose la levée ou l'annulation d'après le constat", () => {
    const o = mesure({ conditionnelle: true, seuil: 150 });
    expect(propositionConstat(o, 152)).toMatchObject({ decision: "levee", raison: "152 élèves au constat pour un seuil de 150 : la condition est remplie." });
    expect(propositionConstat(o, 147).decision).toBe("annulee");
    expect(propositionConstat(o, null).decision).toBeNull();
    expect(propositionConstat({ ...o, seuil: 0 }, 140).decision).toBeNull();
    const f = mesure({ quantite: -1, conditionnelle: true, seuil: 120 });
    expect(propositionConstat(f, 125).decision).toBe("annulee");
    expect(propositionConstat(f, 110).decision).toBe("levee");
  });

  it("compte les postes bloqués par les conditionnelles et ceux que les annulations libèrent", () => {
    const l = [mesure({ id: 1, conditionnelle: true }), mesure({ id: 2, conditionnelle: true, statut: "annulee" }), mesure({ id: 3, conditionnelle: true, statut: "levee" }), mesure({ id: 4, conditionnelle: true, quantite: -1 }), mesure({ id: 5 })];
    expect(moyensConditionnels(l, 2026)).toEqual({ bloques: 1, liberes: 1 });
    expect(observationProposee(mesure({ phase: "rentree", conditionnelle: true }))).toBe("6e poste (ouverture conditionnelle Ph3) - école à 6 classes");
  });

  it("ne garde à trancher que les conditionnelles en attente de la rentrée", () => {
    const l = [mesure({ id: 1, conditionnelle: true, seuil: 150 }), mesure({ id: 2, conditionnelle: true, statut: "levee" }), mesure({ id: 3 }), mesure({ id: 4, conditionnelle: true, rentree: 2027 })];
    expect(conditionnellesATrancher(l, 2026, () => 151).map((p) => p.mesure.id)).toEqual([1]);
  });
});
