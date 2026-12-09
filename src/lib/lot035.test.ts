/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-35 — Tests des versions 0.35 : les projections de la carte scolaire, les seuils, les RPI.
 */
import { describe, expect, it } from "vitest";
import { Constat } from "./constat";
import { Annee, NiveauHistorique } from "./historique";
import { mouvements } from "./carteScolaire";
import type { EcoleCS } from "./carteScolaire";
import { lireFermee, nomFermee } from "./historique";
import { calculerEnveloppe } from "../components/EnveloppeCS";
import { courbeEnsemble, courbeLigne } from "../components/ProjectionsCS";
import { biaisMoyen, changerMesure, construireLigne, lignesProjection, mesuresDesSeuils, contexte, controler, corriger, edDe, elevesDe, etatDepuisAnnee, marge, originesCP, projeter, tauxDepartement } from "./projections";
import { ecartNotable, lireFeuillePrevisions, nettoyerIntitule, nomComparable } from "./previsions";
import { aDesSeuils, diagnostic, incoherent, lireSeuils, seuilDe, SEUILS_VIDES, texteDiagnostic } from "./seuils";

/** Une rentrée détaillée par niveau (comme celles des constats). */
const annee = (an: number, niveaux: Partial<Record<NiveauHistorique, number>>, divisions = 4): Annee => {
  const eleves = Object.values(niveaux).reduce((s, x) => s + (x ?? 0), 0);
  return { an, source: "constat", eleves, classes: divisions, divisions, ed: eleves / divisions, maternelle: null, elementaire: null, ulis: 0, niveaux, rep: "", secteur: "Public" };
};
const constat = (uai: string, an: number, alimente = "") => ({ uai, rentree: `${an}-${an + 1}`, alimente, uema: 0 }) as unknown as Constat;

// Une maternelle (0289901A) qui alimente une élémentaire (0289902B), sur trois rentrées.
const series = new Map<string, Annee[]>([
  ["0289901A", [annee(2023, { ps: 20, ms: 20, gs: 20 }, 3), annee(2024, { ps: 22, ms: 20, gs: 20 }, 3), annee(2025, { ps: 24, ms: 22, gs: 30 }, 3)]],
  ["0289902B", [annee(2023, { cp: 20, ce1: 20, ce2: 20, cm1: 20, cm2: 20 }), annee(2024, { cp: 20, ce1: 18, ce2: 20, cm1: 20, cm2: 20 }), annee(2025, { cp: 20, ce1: 18, ce2: 18, cm1: 20, cm2: 20 })]],
]);
const constats = [constat("0289901A", 2025, "0289902B"), constat("0289902B", 2025), constat("0289901A", 2024, "0289902B"), constat("0289902B", 2024)];

describe("projections", () => {
  const ctx = contexte(series, constats);
  const p = projeter(ctx, 2027);
  const e = p.get("0289902B")!;
  it("fait glisser les cohortes avec le taux de passage de l'école", () => {
    // 20 CP deviennent 18 CE1 deux années de suite : taux 0,9.
    expect(e.taux["cp>ce1"]).toMatchObject({ valeur: 0.9, source: "école", depart: 40, arrivee: 36 });
    expect(e.annees.get(2026)!.niveaux.ce1).toBe(18);
    expect(e.annees.get(2026)!.projete).toBe(true);
  });
  it("forme le CP avec les grandes sections des maternelles qui alimentent l'école", () => {
    expect(e.taux["gs>cp"]).toMatchObject({ valeur: 1, source: "école" });
    expect(e.annees.get(2026)!.niveaux.cp).toBe(30);
    expect(originesCP(ctx, p, "0289902B", 2026)).toEqual([{ uai: "0289901A", gs: 30, part: 1 }]);
  });
  it("prolonge la tendance de la maternelle pour la petite section", () => {
    const m = p.get("0289901A")!;
    expect(m.tendance.base).toBe("maternelle");
    expect(m.tendance.valeur).toBeCloseTo(Math.pow(76 / 60, 1 / 2) - 1, 5);
    expect(m.annees.get(2026)!.niveaux.ps).toBe(Math.round(24 * (1 + m.tendance.valeur)));
    // Une maternelle n'a pas d'élémentaire.
    expect(m.annees.get(2026)!.niveaux.cp).toBe(0);
  });
  it("garde les classes et calcule les élèves par classe", () => {
    const fin = e.annees.get(2027)!;
    expect(fin.divisions).toBe(4);
    expect(edDe(fin)).toBe(Math.round((elevesDe(fin) / 4) * 100) / 100);
    expect(edDe(fin, 5)).toBe(Math.round((elevesDe(fin) / 5) * 100) / 100);
  });
  it("prend le taux du département quand l'école a trop peu d'élèves", () => {
    const petite = new Map(series).set("0289903C", [annee(2024, { cp: 3, ce1: 2 }, 1), annee(2025, { cp: 2, ce1: 3 }, 1)]);
    const c = contexte(petite, constats);
    const t = projeter(c, 2026).get("0289903C")!.taux["cp>ce1"];
    expect(t.source).toBe("département");
    expect(t.valeur).toBe(tauxDepartement(c)["cp>ce1"].valeur);
  });
  it("répartit une maternelle non détaillée et le signale", () => {
    const a = { ...annee(2025, { cp: 10 }), maternelle: 31 };
    expect(etatDepuisAnnee(a)).toMatchObject({ niveaux: { ps: 10, ms: 10, gs: 11, cp: 10 }, estime: true });
  });
  it("écarte une école fermée", () => {
    const avec = new Map(series).set("0289909J", [annee(2020, { cp: 20 })]);
    expect(projeter(contexte(avec, constats), 2026).has("0289909J")).toBe(false);
  });
});

describe("contrôle a posteriori", () => {
  it("compare la projection de chaque rentrée passée au réel", () => {
    const c = controler(series, constats, 2025, 2);
    expect(c.map((x) => x.an)).toEqual([2025, 2024]);
    expect(c[0].reel).toBe(96 + 76);
    expect(c[0].parEcole.has("0289902B")).toBe(true);
  });
  it("corrige du biais et chiffre la marge", () => {
    expect(corriger(103, 0.03)).toBe(100);
    expect(biaisMoyen([])).toBe(0);
    expect(marge([], "X", 200)).toBe(10);
    const c = controler(series, constats, 2025, 2);
    // 0.39.1 : l'écart propre de l'école, tempéré par l'écart d'une école de cette taille (§PROJECTIONS-MARGE-ECOLE).
    const ecarts = c.map((x) => x.parEcole.get("0289902B")).filter((x): x is number => x !== undefined);
    const propre = ecarts.reduce((t, x) => t + Math.abs(x), 0) / ecarts.length;
    const commune = Math.max(1, Math.round(100 * (c.reduce((t, x) => t + x.erreurRelative, 0) / c.length)));
    const w = ecarts.length / (ecarts.length + 2);
    expect(marge(c, "0289902B", 100)).toBe(Math.max(1, Math.round(w * propre + (1 - w) * commune)));
  });
});

describe("seuils (0.35.1)", () => {
  const s = lireSeuils({ elementaire: { ouverture: "26", fermeture: "20,5" }, rep: { ouverture: 24 }, primaire: { ouverture: 99, fermeture: "abc" } });
  it("relit les seuils saisis et ignore les valeurs illisibles", () => {
    expect(s.elementaire).toEqual({ ouverture: 26, fermeture: 20.5 });
    expect(s.primaire).toEqual({ ouverture: null, fermeture: null });
    expect(aDesSeuils(s)).toBe(true);
    expect(aDesSeuils(SEUILS_VIDES)).toBe(false);
    expect(incoherent({ ouverture: 20, fermeture: 21 })).toBe(true);
  });
  it("prend le seuil de l'éducation prioritaire s'il est rempli, celui du genre sinon", () => {
    expect(seuilDe(s, "elementaire", "")).toEqual({ seuil: { ouverture: 26, fermeture: 20.5 }, categorie: "elementaire" });
    expect(seuilDe(s, "elementaire", "REP")).toEqual({ seuil: { ouverture: 24, fermeture: 20.5 }, categorie: "rep" });
    expect(seuilDe(s, "elementaire", "REP+")?.categorie).toBe("elementaire");
    expect(seuilDe(s, "maternelle", "")).toBeNull();
  });
  it("dit où en est une école face à ses seuils", () => {
    const e = s.elementaire;
    // 4 classes : ouverture au-delà de 104 élèves, fermeture en deçà de 82.
    expect(diagnostic(105, 4, e)).toEqual({ signal: "ouverture", eleves: 1, seuil: 26 });
    expect(diagnostic(104, 4, e)).toEqual({ signal: "procheOuverture", eleves: 1, seuil: 26 });
    expect(diagnostic(101, 4, e)).toEqual({ signal: "procheOuverture", eleves: 4, seuil: 26 });
    expect(diagnostic(100, 4, e)).toBeNull();
    expect(diagnostic(81, 4, e)).toEqual({ signal: "fermeture", eleves: 1, seuil: 20.5 });
    expect(diagnostic(82, 4, e)).toEqual({ signal: "procheFermeture", eleves: 1, seuil: 20.5 });
    expect(diagnostic(90, 4, e, 0)).toBeNull();
    expect(texteDiagnostic({ signal: "procheFermeture", eleves: 2, seuil: 20.5 }).court).toBe("Fermeture à 2");
  });
});

describe("lignes des projections (0.35.1)", () => {
  const ctx = contexte(series, constats);
  const p = projeter(ctx, 2026);
  const ecole = (uai: string, type: "maternelle" | "elementaire", ep: "" | "REP" = "") => ({ uai, nom: uai, commune: "Chartres", type, ep, rpi: "RPI1" }) as unknown as EcoleCS;
  const reglages = { seuils: lireSeuils({ primaire: { ouverture: 20 } }), vigilance: 1 };
  it("additionne les écoles d'un RPI et lui applique le seuil des écoles primaires", () => {
    const es = [ecole("0289901A", "maternelle"), ecole("0289902B", "elementaire")];
    const l = construireLigne(es, es.map((e) => p.get(e.uai)!), { cible: 2026, controles: [] }, 0, { corriger: false }, reglages, "RPI1")!;
    const seules = es.map((e) => construireLigne([e], [p.get(e.uai)!], { cible: 2026, controles: [] }, 0, { corriger: false }, reglages)!);
    expect(l).toMatchObject({ cle: "rpi:RPI1", nom: "RPI RPI1", type: "primaire", divisions: 7, depart: 76 + 96 });
    expect(l.projete).toBe(seules[0].projete + seules[1].projete);
    expect(l.diag?.signal).toBe(l.ed! > 20 ? "ouverture" : l.ed! > 19 ? "procheOuverture" : undefined);
    expect(seules[1].diag).toBeNull();
  });
  it("corrige du biais passé les élèves projetés", () => {
    const e = ecole("0289902B", "elementaire");
    const brut = construireLigne([e], [p.get(e.uai)!], { cible: 2026, controles: [] }, 0.1, { corriger: false }, reglages)!;
    const corr = construireLigne([e], [p.get(e.uai)!], { cible: 2026, controles: [] }, 0.1, { corriger: true }, reglages)!;
    expect(corr.projete).toBe(Math.round(brut.projete / 1.1));
    expect(corr.brut).toBe(brut.projete);
  });
});

describe("prévisions des directeurs (0.35.2)", () => {
  const ecoles = [
    { uai: "0289901A", nom: "École élémentaire des Tilleuls", commune: "Chartres" },
    { uai: "0289902B", nom: "École maternelle Les Coquelicots", commune: "Chartres" },
    { uai: "0289903C", nom: "École primaire Les Tilleuls", commune: "Lucé" },
  ];
  it("ramène un intitulé à sa donnée", () => {
    expect(nettoyerIntitule("Prév. CP RS2027")).toBe("cp");
    expect(nettoyerIntitule("Nombre de classes")).toBe("classes");
    expect(nettoyerIntitule("Effectif total 2027")).toBe("total");
    expect(nomComparable("E.E.PU DES TILLEULS")).toBe("des tilleuls");
  });
  it("lit un tableau simple, avec l'UAI et la rentrée dans le titre", () => {
    const f = lireFeuillePrevisions([
      ["Prévisions des directeurs - rentrée 2027", "", ""],
      [],
      ["UAI", "École", "Commune", "TPS", "PS", "MS", "GS", "CP", "CE1", "CE2", "CM1", "CM2", "ULIS", "Total", "Nb classes"],
      ["0289901a", "Tilleuls", "Chartres", "", "", "", "", "25", "24", "22", "27", "25", "12", "135", "10"],
      ["0289902B", "Coquelicots", "Chartres", "10", "25", "24", "26", "", "", "", "", "", "", "", "4"],
      ["", "Total circonscription", "", "10", "25", "24", "26", "25", "24", "22", "27", "25", "12", "220", "14"],
    ], ecoles)!;
    expect(f.rentree).toBe(2027);
    expect(f.lignes).toHaveLength(2);
    expect(f.lignes[0]).toMatchObject({ uai: "0289901A", total: 135, classes: 10, ulis: 12, niveaux: { cp: 25, cm2: 25 } });
    // Sans total donné : la somme des niveaux.
    expect(f.lignes[1]).toMatchObject({ uai: "0289902B", total: 85, classes: 4 });
    expect(f.orphelines).toEqual([]);
  });
  it("préfère les colonnes de prévision à celles du constat, sous un intitulé fusionné", () => {
    const f = lireFeuillePrevisions([
      ["", "", "Constat 2026", "", "", "Prévisions 2027", "", ""],
      ["École", "Commune", "CP", "CE1", "Total", "CP", "CE1", "Total"],
      ["E.E.PU DES TILLEULS", "CHARTRES", "24", "22", "46", "30", "24", "54"],
      ["École primaire Les Tilleuls", "Lucé", "5", "6", "11", "7", "5", "12"],
      ["École des Mimosas", "Dreux", "5", "6", "11", "7", "5", "12"],
    ], ecoles, "Feuil1")!;
    expect(f.rentree).toBe(2027);
    expect(f.lignes.map((l) => [l.uai, l.total, l.niveaux.cp])).toEqual([["0289901A", 54, 30], ["0289903C", 12, 7]]);
    expect(f.orphelines).toEqual(["École des Mimosas, Dreux"]);
    expect(f.ignorees).toEqual(["CP", "CE1", "Total"]);
  });
  it("trouve un UAI écrit dans une autre colonne, et refuse une feuille sans effectifs", () => {
    const f = lireFeuillePrevisions([["Établissement", "Effectif 2027"], ["Tilleuls (0289901A)", "131"]], [])!;
    expect(f.lignes[0]).toMatchObject({ uai: "0289901A", total: 131 });
    expect(lireFeuillePrevisions([["Nom", "Adresse"], ["Tilleuls", "rue"]], ecoles)).toBeNull();
  });
  it("juge un écart notable en élèves et en part", () => {
    expect(ecartNotable(105, 100)).toBe(true);
    expect(ecartNotable(104, 100)).toBe(false);
    expect(ecartNotable(306, 300)).toBe(false);
    expect(ecartNotable(10, 0)).toBe(true);
  });
});

describe("mesures et enveloppe de classes (0.35.3)", () => {
  const ctx = contexte(series, constats);
  const p = projeter(ctx, 2026);
  const pr = { cible: 2026, controles: [], projections: p };
  const ecole = (uai: string, type: "maternelle" | "elementaire", rpi = "") => ({ uai, nom: uai, commune: "Chartres", type, ep: "", rpi, serie: series.get(uai) }) as unknown as EcoleCS;
  const es = [ecole("0289901A", "maternelle", "RPI1"), ecole("0289902B", "elementaire", "RPI1")];
  const reglages = { seuils: lireSeuils({ elementaire: { ouverture: 20 }, maternelle: { fermeture: 30 } }), vigilance: 0 };
  it("applique une mesure aux classes, aux élèves par classe et au seuil", () => {
    const [m0, e0] = lignesProjection(es, pr, 0, { corriger: false, rpi: false }, reglages, {});
    const [, e1] = lignesProjection(es, pr, 0, { corriger: false, rpi: false }, reglages, { "0289902B": 1 });
    expect(e1).toMatchObject({ mesure: 1, divisions: 5, divisionsAvant: 4, edAvant: e0.ed });
    expect(e1.ed).toBe(Math.round((e1.ordinaires / 5) * 100) / 100);
    expect(e1.annees.get(2026)!.divisions).toBe(5);
    expect(e1.annees.get(2025)!.divisions).toBe(4);
    expect(e0.diag?.signal).toBe("ouverture");
    // 0.39.0 : la maternelle (79 élèves, 3 classes) est sous son seuil fictif de fermeture (30), mais
    // 79 élèves en 2 classes ne tiennent pas (§STRUCTURES) : la fermeture n'est plus suggérée.
    expect(m0.diag?.structure).toBe("fermetureImpossible");
    expect(mesuresDesSeuils([m0, e0])).toEqual({ "0289902B": 1 });
    expect(mesuresDesSeuils([e1])).toEqual({});
  });
  it("porte la mesure d'un RPI sur l'école qui a le plus de classes", () => {
    const [rpi] = lignesProjection(es, pr, 0, { corriger: false, rpi: true }, reglages, { "0289901A": 1 });
    expect(rpi).toMatchObject({ rpi: "RPI1", mesure: 1, porteur: "0289902B", divisions: 8 });
    expect(changerMesure({ "0289901A": 1 }, rpi, 1)).toEqual({ "0289902B": 2 });
    expect(changerMesure({ "0289902B": 1 }, rpi, -1)).toEqual({});
  });
  it("additionne l'enveloppe : publiée, connue, projetée avec les mesures et l'ajustement", () => {
    const lignes = lignesProjection(es, pr, 0, { corriger: false, rpi: false }, reglages, { "0289902B": 1, "0289901A": -2 });
    const env = calculerEnveloppe(es, [2023, 2024], lignes, 2026, 3);
    expect(env.historique).toEqual([{ an: 2023, classes: 7, nature: "publiee" }, { an: 2024, classes: 7, nature: "publiee" }]);
    expect(env).toMatchObject({ connues: 7, annee: 2025, sansMesures: 7, mesures: -1, ouvertures: 1, fermetures: 2, projetees: 9 });
    expect(env.points.map((x) => [x.an, x.classes, x.nature])).toEqual([[2023, 7, "publiee"], [2024, 7, "publiee"], [2025, 7, "connue"], [2026, 9, "projetee"]]);
  });
});

describe("écoles fermées et mouvements (0.35.4)", () => {
  it("lit une école fermée et lui donne un nom", () => {
    const f = lireFermee({ numero_uai: "0289909j", nature_uai_libe: "ECOLE MATERNELLE", date_fermeture: "2013-08-31", code_commune: "28085", libelle_commune: "Chartres" })!;
    expect(f).toMatchObject({ uai: "0289909J", fermeture: 2013, codeCommune: "28085" });
    expect(nomFermee(f)).toBe("École maternelle (fermée), Chartres");
    expect(lireFermee({ numero_uai: "0289950Z", nature_uai_libe: "COLLEGE" })).toBeNull();
  });
  const ecole = (uai: string, codeCommune: string, effectifs: Record<number, number>) =>
    ({ uai, nom: uai, commune: "C", codeCommune, serie: Object.entries(effectifs).map(([an, eleves]) => ({ an: Number(an), eleves, source: "ouvert" })) }) as unknown as EcoleCS;
  // Une maternelle fermée en 2021 dont les élèves passent à l'élémentaire voisine ; une école fermée sans repreneur ; une école ouverte.
  const mat = ecole("A", "1", { 2018: 60, 2019: 60, 2020: 58 });
  const elem = ecole("B", "1", { 2018: 100, 2019: 100, 2020: 101, 2021: 160, 2022: 158 });
  const seule = ecole("C", "2", { 2018: 12, 2019: 11, 2020: 10, 2021: 9 });
  const nouvelle = ecole("D", "3", { 2021: 40, 2022: 45 });
  const toutes = [mat, elem, seule, nouvelle];
  const completes = [2018, 2019, 2020, 2021, 2022];
  it("repère école par école les fermetures, les ouvertures et les regroupements", () => {
    const m = mouvements(toutes, toutes, completes, 2018, 2022);
    expect(m.map((x) => [x.ecole.uai, x.sens, x.an, x.eleves, x.partenaire?.uai ?? null])).toEqual([
      ["C", "fermeture", 2022, 9, null],
      ["A", "fermeture", 2021, 58, "B"],
      ["D", "ouverture", 2021, 40, null],
    ]);
    // Seulement la période demandée.
    expect(mouvements(toutes, toutes, completes, 2021, 2022).map((x) => x.ecole.uai)).toEqual(["C"]);
  });
});

describe("courbes des projections (0.35.4)", () => {
  const ctx = contexte(series, constats);
  const p = projeter(ctx, 2027);
  const e = { uai: "0289902B", nom: "B", commune: "C", type: "elementaire", ep: "", rpi: "", serie: series.get("0289902B") } as unknown as EcoleCS;
  const pr = { cible: 2027, controles: [], projections: p };
  const [l] = lignesProjection([e], pr, 0, { corriger: false, rpi: false }, { seuils: SEUILS_VIDES, vigilance: 1 }, {});
  it("prolonge le passé d'une école par ses rentrées projetées, avec la fourchette", () => {
    const c = courbeLigne(l, pr, { fourchette: true, corriger: false }, 0);
    expect(c.map((x) => [x.an, x.nature])).toEqual([[2023, "connue"], [2024, "connue"], [2025, "connue"], [2026, "projetee"], [2027, "projetee"]]);
    const fin = c[c.length - 1];
    expect(fin.valeur).toBe(l.projete);
    expect(fin.haut! - fin.valeur).toBe(Math.round(l.marge));
    expect(courbeLigne(l, pr, { fourchette: false, corriger: false }, 0)[4].bas).toBeUndefined();
  });
  it("additionne l'ensemble : rentrées publiées, dernière connue, projections", () => {
    const c = courbeEnsemble([l], [2023, 2024], pr, { fourchette: false, corriger: false }, 0);
    expect(c.map((x) => [x.an, x.valeur, x.nature])).toEqual([[2023, 100, "publiee"], [2024, 98, "publiee"], [2025, 96, "connue"], [2026, elevesDe(l.annees.get(2026)!), "projetee"], [2027, l.projete, "projetee"]]);
  });
});
