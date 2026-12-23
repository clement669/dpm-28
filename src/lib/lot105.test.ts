/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOT105 — Version 0.105.0 : les filtres de la boîte mail et les réponses attendues.
 */
import { describe, expect, it } from "vitest";
import type { Resume } from "./mail";
import { Attente, complete, conditionsPour, correspond, echeanceDans, phraseRegle, Regle, repondues, trier } from "./mailRegles";

const m = (de: string, objet: string, plus: Partial<Resume> = {}) => ({ uid: 1, de: { nom: "Léa Été", adresse: de }, a: [{ nom: "", adresse: "moi@x.fr" }], cc: [], objet, references: [], ...plus }) as unknown as Resume;
const r = (id: string, champ: "de" | "a" | "objet", texte: string, plus: Partial<Regle> = {}): Regle => ({ id, compte: "c1", active: true, si: [{ champ, texte }], vers: "EILE", lu: false, suivi: false, ...plus });

describe("§MAIL-REGLES", () => {
  it("compare sans accents ni majuscules, mais garde les crochets", () => {
    expect(correspond(r("1", "de", "lea ete"), m("lea@x.fr", ""))).toBe(true);
    expect(correspond(r("1", "objet", "[eile]"), m("a@x.fr", "RE: [EILE] Liste"))).toBe(true);
    expect(correspond(r("1", "objet", "[eile]"), m("a@x.fr", "Liste EILE"))).toBe(false);
    expect(correspond({ si: [] }, m("a@x.fr", ""))).toBe(false);
  });
  it("exige toutes les conditions, et donne le message au premier filtre", () => {
    const deux = { ...r("1", "de", "lea@"), si: [{ champ: "de" as const, texte: "lea@" }, { champ: "objet" as const, texte: "point" }] };
    const l = [m("lea@x.fr", "Le point", { uid: 1 }), m("lea@x.fr", "Autre", { uid: 2 }), m("b@x.fr", "x", { uid: 3 })];
    expect(trier([deux, r("2", "de", "lea@")], "c1", l).map((g) => [g.regle.id, g.messages.map((x) => x.uid)])).toEqual([["1", [1]], ["2", [2]]]);
    expect(trier([r("2", "de", "lea@", { active: false })], "c1", l)).toEqual([]);
    expect(trier([r("2", "de", "lea@")], "c2", l)).toEqual([]);
  });
  it("refuse un filtre vide, qui rangerait tout", () => {
    expect(complete(r("1", "de", " "))).toBe(false);
    expect(complete(r("1", "de", "lea", { vers: "" }))).toBe(false);
    expect(complete(r("1", "de", "lea"))).toBe(true);
  });
  it("propose la balise, sinon l'expéditeur, et se lit comme une phrase", () => {
    expect(conditionsPour(m("a@x.fr", "[EILE] Liste"))).toEqual([{ champ: "objet", texte: "[EILE]" }]);
    expect(phraseRegle({ si: conditionsPour(m("a@x.fr", "Liste")) })).toBe("Si l'expéditeur contient « a@x.fr »");
  });
});

describe("§MAIL-ATTENTES", () => {
  it("reconnaît la réponse, pas mon propre message", () => {
    const l = [{ id: "<1@x>" }, { id: "<2@x>" }] as Attente[];
    expect([...repondues(l, [m("a@x.fr", "", { references: ["<1@x>"] }), m("MOI@x.fr", "", { references: ["<2@x>"] })], ["moi@x.fr"])]).toEqual(["<1@x>"]);
  });
  it("reporte au lundi une échéance de week-end", () => {
    expect(new Date(echeanceDans(3, new Date(2026, 11, 23, 10).getTime())).getDate()).toBe(28);
  });
});
