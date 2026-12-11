/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-45 — Tests de la version 0.45 : les données de la DRANE (circonscriptions, TER) et les EPCI.
 * Données fictives : communes carrées, noms inventés.
 */
import { describe, expect, it } from "vitest";
import { boiteDe, centreDe, circonscriptionsDesCommunes, partDominante, courtEpci, lireContoursCirconscriptions, lireTer, pointDans, propriete, zonesEpci, zonesTer } from "./academie";
import type { Fiche } from "./annuaire";
import type { ZoneCommune } from "./secteurs";

const carre = (x: number, y: number, c = 1): [number, number][][][] => [[[[x, y], [x + c, y], [x + c, y + c], [x, y + c], [x, y]]]];
const ecole = (uai: string, circonscription: string, lon: number, lat: number) => ({ uai, categorie: "ecole", statut: "Public", circonscription, lon, lat }) as unknown as Fiche;

describe("Données de la DRANE (§ACADEMIE-LECTURES)", () => {
  it("retrouve une propriété sans tenir compte des accents ni de la ponctuation", () => {
    expect(propriete({ "Code commune (INSEE)": "28085" }, "code commune insee")).toBe("28085");
    expect(propriete({ code_departement: "028" }, "Code département", "code_departement")).toBe("028");
    expect(propriete({}, "Nom")).toBe("");
  });

  it("ne garde que les circonscriptions de l'Eure-et-Loir", () => {
    const geo = {
      features: [
        { properties: { Nom: "Fictiveville 1", UAI: "0280001x", "Code département": "28" }, geometry: { type: "Polygon", coordinates: carre(0, 0)[0] } },
        { properties: { Nom: "Ailleurs", "Code département": "45" }, geometry: { type: "Polygon", coordinates: carre(5, 5)[0] } },
      ],
    };
    const c = lireContoursCirconscriptions(geo as never);
    expect(c.map((x) => [x.nom, x.uai])).toEqual([["Fictiveville 1", "0280001X"]]);
  });

  it("lit les communes des TER de l'Eure-et-Loir", () => {
    const geo = { features: [{ properties: { "Code commune (INSEE)": "28001", "Nom du TER": "Val fictif", "Code département": "28" } }, { properties: { "Code commune (INSEE)": "41001", "Nom du TER": "Autre", "Code département": "41" } }] };
    expect(lireTer(geo as never)).toEqual([["28001", "Val fictif"]]);
    expect(zonesTer([["28001", "Val fictif"]]).get("28001")).toEqual([{ cle: "Val fictif", libelle: "TER Val fictif", court: "Val fictif" }]);
  });

  it("situe un point dans un polygone, trou compris", () => {
    const troue: [number, number][][][] = [[carre(0, 0, 4)[0][0], carre(1, 1, 2)[0][0]]];
    expect(pointDans([0.5, 0.5], troue)).toBe(true);
    expect(pointDans([2, 2], troue)).toBe(false);
    expect(pointDans([5, 5], troue)).toBe(false);
    expect(centreDe({ polygones: carre(0, 0, 2) })).toEqual([0.8, 0.8]);
  });

  it("rattache les communes sans école publique au contour officiel, sous le nom de l'annuaire", () => {
    const deduites = new Map<string, ZoneCommune[]>([["28001", [{ cle: "Fictiveville I", libelle: "Fictiveville I", court: "Fictiveville I" }]]]);
    const contours = [{ nom: "Fictiveville 1", uai: "", polygones: carre(0, 0, 3) }];
    const communes = [
      { code: "28001", polygones: carre(0, 0) },
      { code: "28002", polygones: carre(1.5, 1.5) },
      { code: "28003", polygones: carre(10, 10) },
    ];
    const r = circonscriptionsDesCommunes(deduites, contours, communes, [ecole("0280001A", "Fictiveville I", 0.5, 0.5)]);
    expect(r.get("28001")?.[0].cle).toBe("Fictiveville I");
    expect(r.get("28002")?.[0].cle).toBe("Fictiveville I");
    expect(r.has("28003")).toBe(false);
    // Sans contours : la déduction seule.
    expect(circonscriptionsDesCommunes(deduites, [], communes, [])).toBe(deduites);
  });
});

describe("Intercommunalités (§ACADEMIE-EPCI)", () => {
  it("raccourcit le nom pour l'étiquette et fait une zone par EPCI", () => {
    expect(courtEpci("Communauté d'agglomération Fictive Métropole")).toBe("Fictive Métropole");
    expect(courtEpci("Communauté de communes du Val Fictif")).toBe("Val Fictif");
    const z = zonesEpci([{ code: "28001", epci: { code: "200000001", nom: "Communauté de communes des Plaines fictives" } }, { code: "28002", epci: null }]);
    expect(z.get("28001")?.[0]).toEqual({ cle: "200000001", libelle: "Communauté de communes des Plaines fictives", court: "Plaines fictives" });
    expect(z.has("28002")).toBe(false);
  });
});

describe("À-plat au zoom (§CARTE-COUVERTURE)", () => {
  const communes = [
    { code: "28001", polygones: carre(0, 0, 10) },
    { code: "28002", polygones: carre(10, 0, 10) },
  ].map((c) => ({ ...c, boite: boiteDe(c.polygones) }));
  const zones = new Map<string, ZoneCommune[]>([
    ["28001", [{ cle: "A", libelle: "A", court: "A" }]],
    ["28002", [{ cle: "B", libelle: "B", court: "B" }]],
  ]);
  it("mesure la part de la vue tenue par le territoire dominant", () => {
    expect(boiteDe(carre(1, 2, 3))).toEqual([1, 2, 4, 5]);
    expect(partDominante({ ouest: 1, sud: 1, est: 5, nord: 5 }, communes, zones)).toBe(1);
    expect(partDominante({ ouest: 5, sud: 1, est: 15, nord: 5 }, communes, zones)).toBe(0.5);
    // Moitié hors du département : la moitié seulement.
    expect(partDominante({ ouest: 5, sud: -4, est: 9, nord: 4 }, communes, zones)).toBe(0.5);
  });
});
