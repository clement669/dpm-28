/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-33 — Tests de la version 0.33.0 : la série historique des écoles.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Constat } from "./constat";
import { badgesEcole, compacter, decompacter, edDepartement, evolution, LigneOuverte, lireEnregistrement, pourcentage, rangs, series } from "./historique";

const fixture = JSON.parse(readFileSync(new URL("../../banc-essai/annuaire/effectifs.json", import.meta.url), "utf8")) as Record<string, unknown>[];
const ouvertes = fixture.map(lireEnregistrement).filter((l): l is LigneOuverte => l !== null);

const ligne = (uai: string, an: number, eleves: number, classes = 4): LigneOuverte => ({
  uai, an, commune: "28085", secteur: "Public", rep: "", classes, eleves, maternelle: 0, elementaire: eleves, ulis: 0, ueea: 0, cp: null, ce1: null, ce2: null, cm1: null, cm2: null,
});

describe("données publiées", () => {
  it("lit un enregistrement de l'API, rentrée en année ou en date", () => {
    const l = lireEnregistrement({ rentree_scolaire: "2025-01-01T00:00:00+00:00", numero_ecole: "0289901a", secteur: "PUBLIC", rep: "1", rep_plus: "SANS OBJET", nombre_total_classes: 9, nombre_total_eleves: 134, nombre_eleves_ulis: 10, nombre_eleves_ueea: 0 });
    expect(l).toMatchObject({ uai: "0289901A", an: 2025, secteur: "Public", rep: "REP", classes: 9, eleves: 134, ulis: 10 });
    expect(lireEnregistrement({ rentree_scolaire: "2025", numero_ecole: "pas un UAI", nombre_total_eleves: 3 })).toBeNull();
    expect(lireEnregistrement({ rentree_scolaire: "2025", numero_ecole: "0289901A", rep_plus: "1", nombre_total_eleves: 3 })?.rep).toBe("REP+");
  });
  it("se range et se relit à l'identique, en compact", () => {
    for (const l of ouvertes.slice(0, 20)) expect(decompacter(JSON.parse(JSON.stringify(compacter(l))))).toEqual(l);
    expect(ouvertes.length).toBe(fixture.length);
  });
});

describe("séries", () => {
  const constat = { uai: "0289901A", rentree: "2026-2027", effTotal: 132, clTotal: 10, moyEcole: 13.2, effMat: 0, effElem: 121, clMat: 0, clElem: 9, effULIS: 11, rgtULIS: 1, uema: 0, cp: 24, ce1: 22, ce2: 27, cm1: 25, cm2: 23, educationPrioritaire: "REP", milieu: "U", ruralEloigne: "", ter: "", rpi: "", rpiDetail: "" } as unknown as Constat;
  const s = series(ouvertes, [constat]);
  it("réunit les deux sources, le constat faisant foi pour sa rentrée", () => {
    const t = s.get("0289901A")!;
    expect(t[0].an).toBe(2009);
    expect(t[t.length - 1]).toMatchObject({ an: 2026, source: "constat", eleves: 132, classes: 10, divisions: 9, ed: 13.44, rep: "REP" });
    expect(t.every((a, i) => i === 0 || a.an > t[i - 1].an)).toBe(true);
  });
  it("calcule E/D sans les élèves d'ULIS ni le regroupement lui-même", () => {
    // 4 classes dont le regroupement ULIS : 3 divisions ordinaires pour 100 élèves.
    const a = series([{ ...ligne("0289999Z", 2025, 110, 4), ulis: 10 }], []).get("0289999Z")![0];
    expect(a).toMatchObject({ classes: 4, divisions: 3, ed: 33.33 });
    const b = series([{ ...ligne("0289999Z", 2025, 100, 4), ulis: 0 }], []).get("0289999Z")![0];
    expect(b).toMatchObject({ divisions: 4, ed: 25 });
  });
  it("mesure l'évolution sur un an et sur trois ans", () => {
    const t = series([ligne("A", 2020, 100), ligne("A", 2022, 100), ligne("A", 2025, 90), ligne("A", 2024, 120)].map((l) => ({ ...l, uai: "0289998Y" })), []).get("0289998Y")!;
    expect(evolution(t, 1)).toMatchObject({ delta: -30, taux: -0.25 });
    expect(evolution(t, 3)).toMatchObject({ delta: -10 });
    expect(evolution(t, 2)).toBeNull();
    expect(pourcentage(-0.25)).toBe("−25 %");
    expect(pourcentage(0.042)).toBe("+4,2 %");
    expect(pourcentage(0)).toBe("=");
  });
  it("classe les 10 plus fortes hausses et baisses, parmi les écoles d'au moins 30 élèves", () => {
    const l: LigneOuverte[] = [];
    for (let i = 0; i < 25; i++) {
      const uai = `02890${String(i).padStart(2, "0")}A`;
      l.push(ligne(uai, 2022, 100), ligne(uai, 2025, 100 + (i - 12) * 3));
    }
    l.push(ligne("0289950A", 2022, 10), ligne("0289950A", 2025, 20)); // +100 %, mais trop petite
    l.push(ligne("0289951A", 2022, 100)); // fermée
    const r = rangs(series(l, []), 3);
    expect(r.get("0289024A")).toEqual({ sens: "hausse", rang: 1, sur: 25 });
    expect(r.get("0289000A")).toEqual({ sens: "baisse", rang: 1, sur: 25 });
    expect(r.has("0289950A")).toBe(false);
    expect([...r.values()].filter((x) => x.sens === "hausse")).toHaveLength(10);
    expect(r.has("0289012A")).toBe(false); // stable
  });
  it("fait la moyenne E/D du département sur les seules données publiées", () => {
    const d = edDepartement(s);
    expect(d.has(2026)).toBe(false);
    expect(d.get(2025)).toBeGreaterThan(10);
  });
  it("donne les badges d'une école", () => {
    const t = s.get("0289901A")!;
    expect(badgesEcole("", t[t.length - 1], constat).map((b) => b.libelle)).toEqual(["rep"]);
    const rural = { ...constat, educationPrioritaire: "", milieu: "R", ter: "A", rpi: "RPD101" } as Constat;
    expect(badgesEcole("", { ...t[0], rep: "", classes: 1 }, rural).map((b) => b.code)).toEqual(["ter", "r", "rpi", "unique"]);
    expect(badgesEcole("REP+", undefined, undefined).map((b) => b.libelle)).toEqual(["rep+"]);
  });
});

describe("carte scolaire (0.34.0)", async () => {
  const { construireEcoles, filtrer, FILTRES_VIDES, ligne: ligneCS, rentreesDisponibles, rpis, statistiques, totaux, enTexteTabule } = await import("./carteScolaire");
  const fiche = (uai: string, nom: string, circo: string, ep = "") => ({ cle: `uai:${uai}`, categorie: "ecole", nom, nature: "École élémentaire", statut: "Public", uai, commune: "Chartres", codeCommune: "28085", circonscription: circo, educationPrioritaire: ep }) as never;
  const s2 = series(
    [ligne("0289901A", 2022, 100), ligne("0289901A", 2025, 90), ligne("0289902B", 2022, 50), ligne("0289902B", 2025, 60, 2), ligne("0289909J", 2022, 15, 1)],
    [{ uai: "0289901A", rentree: "2026-2027", effTotal: 88, clTotal: 4, moyEcole: 22, effULIS: 0, uema: 0, educationPrioritaire: "", milieu: "R", ruralEloigne: "", ter: "A", rpi: "RPD1", rpiDetail: "", type: "E.E.PU", nom: "A", commune: "CHARTRES", circo: "CH 1", ips: 101 } as unknown as Constat],
  );
  const constats = new Map([["0289901A", { uai: "0289901A", rentree: "2026-2027", milieu: "R", ruralEloigne: "", ter: "A", rpi: "RPD1", rpiDetail: "", type: "E.E.PU", nom: "A", commune: "CHARTRES", circo: "CH 1", ips: 101, educationPrioritaire: "" } as unknown as Constat]]);
  const ecoles = construireEcoles([fiche("0289901A", "École A", "Chartres 1"), fiche("0289902B", "École B", "Chartres 2", "REP")], s2, constats, new Map([["28085", ["Collège X"]]]), 2026);
  it("garde les écoles fermées à part et nomme celles de l'annuaire", () => {
    expect(ecoles.map((e) => [e.uai, e.ouverte])).toEqual([["0289901A", true], ["0289902B", true], ["0289909J", false]]);
    expect(ecoles[0]).toMatchObject({ type: "elementaire", rural: true, ter: true, rpi: "RPD1", ips: 101, secteurs: ["Collège X"] });
    expect(ecoles[1].ep).toBe("REP");
  });
  it("tient une rentrée de constat seul pour partielle", () => {
    expect(rentreesDisponibles(ecoles).map((r) => [r.an, r.complete])).toEqual([[2026, false], [2025, true], [2022, true]]);
  });
  it("compare chaque école à elle-même, filtre en cumulant, additionne", () => {
    const lignes = ecoles.map((e) => ligneCS(e, 2025, 2022));
    expect(lignes[0]).toMatchObject({ delta: -10, tendance: "baisse" });
    expect(lignes[1]).toMatchObject({ delta: 10, tendance: "hausse" });
    expect(filtrer(lignes, FILTRES_VIDES).map((l) => l.ecole.uai)).toEqual(["0289901A", "0289902B"]);
    expect(filtrer(lignes, { ...FILTRES_VIDES, fermees: true })).toHaveLength(3);
    expect(filtrer(lignes, { ...FILTRES_VIDES, ep: ["REP"], tendances: ["hausse"] }).map((l) => l.ecole.uai)).toEqual(["0289902B"]);
    expect(filtrer(lignes, { ...FILTRES_VIDES, ep: ["REP"], tendances: ["baisse"] })).toHaveLength(0);
    expect(filtrer(lignes, { ...FILTRES_VIDES, territoires: ["rural", "ter"], recherche: "ecole a" })).toHaveLength(1);
    expect(totaux(ecoles, 2022)).toMatchObject({ ecoles: 3, eleves: 165, classes: 9 });
    const st = statistiques(lignes, 2025, 2022);
    expect(st).toMatchObject({ ecoles: 2, hausses: 1, baisses: 1, rep: 1, fermetures: 1, rurales: 1, avecMilieu: 1 });
  });
  it("additionne les RPI d'un constat et copie un tableau", () => {
    const c = (uai: string, eff: number) => ({ uai, rentree: "2026-2027", rpi: "RPD7", rpiDetail: "", nom: uai, commune: "X", type: "E.P.PU", effTotal: eff, clTotal: 2, effULIS: 0, uema: 0, effMat: 0, effElem: eff, cp: eff, ce1: 0, ce2: 0, cm1: 0, cm2: 0, tps: 0, ps: 0, ms: 0, gs: 0 }) as unknown as Constat;
    const r = rpis([c("0289901A", 30), c("0289902B", 20)], "2026-2027");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ code: "RPD7", eleves: 50, classes: 4, ed: 12.5 });
    expect(r[0].niveaux.cp).toBe(50);
    expect(enTexteTabule(["a", "b"], [[1.5, "x\ty"]])).toBe("a\tb\n1,5\tx y");
  });
});
