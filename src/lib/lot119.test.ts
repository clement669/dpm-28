/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-119 — Version 0.119.0 : les graphiques. Ce que l'outil propose seul, les chiffres dessinés, le suivi des
 * lignes et des colonnes, et le fichier Excel. Données fictives.
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Atelier } from "./classeur/atelier";
import { ecrireXlsx } from "./classeur/ecrireXlsx";
import { donneesGraphique, graduer } from "./classeur/graphique";
import { lireXlsx } from "./classeur/lireXlsx";
import { classeurVide } from "./classeur/modele";
import { lirePlage } from "./classeur/refs";
import { deserialiserFeuille, serialiserFeuille } from "./classeur/serie";
import { Session } from "./classeur/session";

const LIGNES = [["N° UAI", "Commune", "École", "Élèves", "Classes"], ["0280001A", "Dreux", "Les Tilleuls", "100", "4"], ["0280002B", "Anet", "Le Bourg", "60", "3"], ["0280003C", "Dreux", "Jules-Ferry", "200", "8"]];
const remplir = (lignes: string[][], tableau = false) => {
  const s = new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
  lignes.forEach((x, l) => x.forEach((t, c) => t && (s.choisir({ l, c }), s.ecrire(t))));
  s.choisir({ l: 1, c: 3 });
  if (tableau) s.creerTableau();
  return s;
};
const choisir = (s: Session, a: string) => s.choisirPlage(lirePlage(a)!);
const g = (s: Session) => s.f.graphiques![0];
const d = (s: Session) => donneesGraphique(s.f, g(s));

describe("0.119.0 — les graphiques", () => {
  it("choisit seul les étiquettes, les valeurs et le genre", () => {
    const s = remplir(LIGNES);
    expect(s.creerGraphique()).toBe(true);
    expect(g(s)).toMatchObject({ genre: "colonnes", cat: 2, series: [{ c: 3, t: 0 }], l1: 1, l2: 3, tete: 0 });
    expect(d(s)).toMatchObject({ titre: "Élèves par école", etiquettes: ["Les Tilleuls", "Le Bourg", "Jules-Ferry"], direct: true });
    s.annuler();
    expect(s.f.graphiques).toBeUndefined();
    // Sur la commune, qui se répète : une barre par commune.
    s.choisir({ l: 1, c: 1 });
    s.creerGraphique();
    expect(g(s)).toMatchObject({ cat: 1, grouper: "somme" });
    expect(d(s)).toMatchObject({ etiquettes: ["Dreux", "Anet"], series: [{ v: [300, 60] }], direct: false });
  });
  it("prend une courbe pour des années, et se tait sans données", () => {
    const s = remplir([["Rentrée", "Élèves"], ["2024", "900"], ["2025", "880"], ["2026", "850"]]);
    s.choisir({ l: 1, c: 1 });
    s.creerGraphique();
    expect(g(s)).toMatchObject({ genre: "courbe", cat: 0, series: [{ c: 1 }] });
    choisir(s, "H20");
    expect(s.creerGraphique()).toBe(false);
  });
  it("suit les lignes, les colonnes, le filtre et le tableau qui grandit", () => {
    const s = remplir(LIGNES, true);
    s.creerGraphique();
    s.choisir({ l: 0, c: 0 });
    s.inserer("l");
    s.inserer("c");
    expect(g(s)).toMatchObject({ cat: 3, series: [{ c: 4 }], l1: 2, l2: 4, tete: 1 });
    s.annuler();
    s.annuler();
    expect(g(s)).toMatchObject({ cat: 2, l1: 1, tete: 0 });
    choisir(s, "C5");
    s.ecrire("Les Prés");
    choisir(s, "D5");
    s.ecrire("40");
    expect(d(s).series[0].v).toEqual([100, 60, 200, 40]);
    s.f.ligs.set(2, { cache: true });
    expect(d(s).series[0].v).toEqual([100, 200, 40]);
    choisir(s, "D1");
    s.choisirEntier("c", 3);
    s.supprimer("c");
    expect(s.f.graphiques ?? []).toEqual([]);
    s.annuler();
    expect(s.f.graphiques).toHaveLength(1);
  });
  it("compte, trie et rassemble les petites parts", () => {
    const s = remplir([["Commune"], ...Array.from({ length: 30 }, (_, i) => [`Commune ${"ABCDEFGHIJ"[i % 10 < 3 ? 0 : i % 10]}`])]);
    s.choisir({ l: 1, c: 0 });
    s.creerGraphique();
    expect(g(s)).toMatchObject({ grouper: "nombre", series: [] });
    s.reglerGraphique(g(s).id, { genre: "secteurs", tri: "desc" });
    const x = d(s);
    expect(x.etiquettes).toHaveLength(6);
    expect(x.etiquettes[5]).toBe("Autres (3)");
    expect(x.series[0].v.reduce<number>((a, v) => a + (v ?? 0), 0)).toBe(30);
  });
  it("gradue en nombres ronds", () => {
    expect(graduer(0, 203, 5)).toEqual([0, 50, 100, 150, 200, 250]);
    expect(graduer(-3, 8, 4)).toEqual([-5, 0, 5, 10]);
    expect(graduer(0, 0, 4)[0]).toBe(0);
  });
  it("se garde dans le classeur et part en vrai graphique dans Excel", () => {
    const s = remplir(LIGNES);
    s.creerGraphique();
    expect(deserialiserFeuille(JSON.parse(JSON.stringify(serialiserFeuille(s.f)))).graphiques).toEqual(s.f.graphiques);
    choisir(s, "B2");
    s.creerGraphique();
    const octets = ecrireXlsx(s.a.cl);
    const z = unzipSync(octets);
    expect(Object.keys(z).filter((n) => /charts\//.test(n))).toHaveLength(2);
    const un = strFromU8(z["xl/charts/chartDpm1.xml"]);
    expect(un).toContain("$D$2:$D$4</c:f>");
    expect(strFromU8(z["xl/charts/chartDpm2.xml"])).toContain("<c:numLit>");
    // Rouvert puis réécrit, le fichier garde ses graphiques et en accepte un de plus.
    const lu = lireXlsx(octets).classeur;
    lu.feuilles[0].graphiques = [{ ...s.f.graphiques![0], id: "neuf" }];
    const z2 = unzipSync(ecrireXlsx(lu, { origine: octets }));
    expect((strFromU8(z2[Object.keys(z2).find((n) => /drawings\/dessinDpm\d+\.xml$/.test(n))!]).match(/<xdr:graphicFrame/g) ?? []).length).toBe(3);
    expect(Object.keys(z2).filter((n) => /charts\//.test(n))).toHaveLength(3);
    expect(z2["xl/charts/chartDpm1.xml"]).toEqual(z["xl/charts/chartDpm1.xml"]);
  });
});
