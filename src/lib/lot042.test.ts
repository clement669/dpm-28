/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-42 — Tests de la version 0.42 : le zoom des courbes, l'extraction ONDE des prévisions.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fenetreAnnees, versZoom } from "../components/CurseurAnnees";
import { lireCsv } from "./naissances";
import { lireFeuillePrevisions } from "./previsions";

const ans = [2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029];

describe("Zoom des courbes (§ZOOM-FENETRE)", () => {
  it("sans zoom, montre tout et ne propose rien au-delà", () => {
    expect(fenetreAnnees(ans, { debut: null, fin: null })).toEqual({ debut: 2009, fin: 2029, avant: null, apres: null, complete: true });
  });
  it("donne la première rentrée de part et d'autre de l'intervalle choisi", () => {
    expect(fenetreAnnees(ans, { debut: 2018, fin: 2027 })).toEqual({ debut: 2018, fin: 2027, avant: 2017, apres: 2028, complete: false });
    expect(fenetreAnnees(ans, { debut: 2018, fin: null })).toMatchObject({ avant: 2017, apres: null });
  });
  it("garde trois rentrées au moins et reste dans les données", () => {
    expect(fenetreAnnees(ans, { debut: 2028, fin: 2028 })).toMatchObject({ debut: 2027, fin: 2029 });
    expect(fenetreAnnees(ans, { debut: 2000, fin: 2050 })).toMatchObject({ debut: 2009, fin: 2029, complete: true });
    expect(fenetreAnnees([2026, 2027], { debut: 2027, fin: 2027 })).toMatchObject({ debut: 2026, fin: 2027 });
  });
  it("une borne au bout des données suit l'horizon (null)", () => {
    expect(versZoom(ans, 2009, 2029)).toEqual({ debut: null, fin: null });
    expect(versZoom(ans, 2015, 2029)).toEqual({ debut: 2015, fin: null });
    // Projeter plus loin : la fin suit.
    expect(fenetreAnnees([...ans, 2030], versZoom(ans, 2015, 2029))).toMatchObject({ debut: 2015, fin: 2030 });
  });
});

describe("Extraction ONDE des prévisions (§PREVISIONS-ONDE)", () => {
  const f = lireFeuillePrevisions(lireCsv(readFileSync("banc-essai/previsions/Extraction ONDE fictive.csv", "utf8").replace(/^﻿/, "")), [])!;
  it("reconnaît le format, la rentrée suivant la période de traitement", () => {
    expect(f.format).toBe("onde");
    expect(f.rentree).toBe(2027);
  });
  it("lit trois lignes par école : hors ULIS par niveau, ULIS additionnée, dispositifs et total", () => {
    const t = f.lignes.find((l) => l.uai === "0289901A")!;
    expect(t.niveaux).toMatchObject({ cp: 25, ce1: 23, ce2: 22, cm1: 27, cm2: 24 });
    expect(t.ulis).toBe(11);
    expect(t.total).toBe(132);
    const c = f.lignes.find((l) => l.uai === "0289907G")!;
    expect(c.uema).toBe(6);
    expect(c.total).toBe(122);
  });
  it("écarte les écoles sans saisie et compte les validations", () => {
    expect(f.lignes.map((l) => l.uai)).not.toContain("0289950X");
    expect(f.nonSaisies).toEqual(["ECOLE PRIMAIRE PRIVEE, Chartres (0289950X)"]);
    expect(f.validations).toEqual({ directeur: 3, ien: 4, dasen: 0, ecoles: 4 });
  });
  it("signale des élèves de maternelle sur la ligne ULIS", () => {
    const l = lireCsv(readFileSync("banc-essai/previsions/Extraction ONDE fictive.csv", "utf8").replace(/^﻿/, ""));
    const i = l.findIndex((x) => x[0] === "0289907G" && x[8] === "ULIS");
    l[i][10] = "2";
    expect(lireFeuillePrevisions(l, [])!.alertes).toEqual([expect.stringContaining("2 élèves de maternelle sur la ligne ULIS")]);
  });
  it("un tableau ordinaire n'est pas pris pour l'extraction ONDE", () => {
    const g = lireFeuillePrevisions([["UAI", "CP", "CE1", "Total"], ["0289901A", "20", "22", "42"]], [])!;
    expect(g.format).toBeUndefined();
    expect(g.lignes[0].total).toBe(42);
  });
});
