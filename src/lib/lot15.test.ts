/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT15 — Tests du lot 15 : téléphone, géographie, fichier des secteurs, zones, outil Carte.
 *
 * Les fixtures sont celles du banc d'essai (banc-essai/annuaire) : des données publiques réduites,
 * et aucun fichier de travail réel.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLE_SECTEURS, TABLES } from "../grist/schema";
import { lireRoute, lienVers } from "../navigation";
import { lireCible, ressembleAUneAdresse } from "./carte";
import { depuisEducation, EnregistrementEducation, Fiche, lienAppel } from "./annuaire";
import { centreCommune, communeCitee, lireAdresses, lireCommunes, plusProches, simplifier, texteDistance, voisinages } from "./geo";
import {
  anneeDeFeuille, cleCollege, cleCommune, colorierZones, horsDepartement, joliCollege, lireFichierSecteurs, nettoyerCommune, rapprocherCollege, rapprocherCommune, Secteur, zonesDepuisAnnuaire,
  zonesSecteurs,
} from "./secteurs";

// Données fictives du banc d'essai (aucune donnée réelle).
const dossier = new URL("../../banc-essai/annuaire/", import.meta.url);
const edu = JSON.parse(readFileSync(new URL("education.json", dossier), "utf8")) as EnregistrementEducation[];
const fiches = edu.map(depuisEducation).filter((f): f is Fiche => f !== null);
const communes = lireCommunes(JSON.parse(readFileSync(new URL("communes.json", dossier), "utf8")));
const liste = [
  { code: "28001", nom: "Abondant" },
  { code: "28015", nom: "Auneau-Bleury-Saint-Symphorien" },
  { code: "28254", nom: "Mittainvilliers-Vérigny" },
  { code: "28091", nom: "Les Châtelliers-Notre-Dame" },
  { code: "28358", nom: "Saint-Prest" },
  { code: "28036", nom: "Berchères-sur-Vesgre" },
  { code: "28085", nom: "Chartres" },
];

describe("lot 15 : téléphone", () => {
  it("ajoute le préfixe de sortie aux numéros français, pas aux autres", () => {
    expect(lienAppel("02 37 45 17 08", "0")).toBe("tel:00237451708");
    expect(lienAppel("+33 2 37 45 17 08", "0")).toBe("tel:00237451708");
    expect(lienAppel("02 37 45 17 08", "")).toBe("tel:+33237451708");
    expect(lienAppel("+32 2 555 12 12", "0")).toBe("tel:+3225551212");
  });
});

describe("lot 15 : géographie", () => {
  it("lit les contours, simplifie sans perdre les extrémités", () => {
    expect(communes.map((c) => c.code)).toEqual(["28085", "28218", "28229", "28098"]);
    const carre: [number, number][] = [[0, 0], [1, 0.00001], [2, 0], [2, 1], [2, 2], [0, 2], [0, 0]];
    expect(simplifier(carre, 0.001)).toEqual([[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]);
  });

  it("trouve les communes voisines (contours qui se touchent)", () => {
    const v = voisinages(communes);
    expect([...v.get("28085")!].sort()).toEqual(["28218", "28229"]);
    expect([...v.get("28218")!].sort()).toEqual(["28085", "28229"]);
    expect(v.get("28098")!.size).toBe(0);
  });

  it("place le centre d'une commune dans son contour", () => {
    const c = centreCommune(communes.find((x) => x.code === "28098")!)!;
    expect(c.lat).toBeCloseTo(48.45, 2);
    expect(c.lon).toBeCloseTo(1.24, 2);
  });

  it("reconnaît la commune d'une adresse tapée, et garde les adresses du département", () => {
    expect(communeCitee("12 rue de chartres luce", [...liste, { code: "28218", nom: "Lucé" }])).toEqual({ code: "28218", nom: "Lucé", reste: "12 rue de chartres" });
    const r = lireAdresses({ features: [
      { geometry: { coordinates: [1.45, 48.44] }, properties: { label: "12 Rue des Lilas 28110 Lucé", type: "housenumber", citycode: "28218" } },
      { geometry: { coordinates: [2.3, 48.8] }, properties: { label: "Paris", type: "municipality", citycode: "75056" } },
    ] });
    expect(r.map((a) => a.codeCommune)).toEqual(["28218"]);
  });

  it("donne les établissements les plus proches et une distance lisible", () => {
    const p = plusProches(fiches, 48.4469, 1.4892, ["ecole"], 2);
    expect(p[0].fiche.uai).toBe("0289901A");
    expect(p[0].km).toBeLessThan(0.01);
    expect(texteDistance(0.004)).toBe("10 m");
    expect(texteDistance(1.26)).toBe("1,3 km");
  });
});

describe("lot 15 : fichier des secteurs", () => {
  const feuille = [
    ["PREVISIONS (texte libre)", "", ""],
    ["", "", ""],
    ["COLLEGES", "COMMUNES DU SECTEUR ", "CM2  avec ULIS compris"],
    ["ABONDANT", "ABONDANT", "25"],
    ["", "BERCHERES S/ VESGRE", "12"],
    ["TOTAL ABONDANT", "", "37"],
    ["CHARTRES LES TROIS PONTS", "CHARTRES (écoles de secteur)", "40"],
    ["", "CHARTRES (écoles hors secteur mais adresse du secteur du collège)", "6"],
    ["", "AUTRES COMMUNES AGGLO recevant des élèves du secteur du collège", "3"],
    ["", "MUZY (Eure - 27)", "2"],
    ["ARTENAY  J. MOULIN  (Loiret)", "ST-PREST", "4"],
    ["ARTENAY J. MOULIN", "MITTAINVILLIERS - VERIGNY (2016)", ""],
  ];

  it("lit les colonnes, reporte le collège, saute les totaux, unifie les libellés", () => {
    const r = lireFichierSecteurs(feuille)!;
    expect(r.colonnes.effectif).toBe("CM2  avec ULIS compris");
    expect(r.lignes).toHaveLength(8);
    expect(r.lignes[1]).toEqual({ college: "ABONDANT", commune: "BERCHERES S/ VESGRE", effectif: 12, origine: "secteur" });
    expect(r.lignes.filter((l) => l.origine === "hors-secteur").map((l) => l.effectif)).toEqual([6, 3]);
    expect(new Set(r.lignes.slice(6).map((l) => l.college))).toEqual(new Set(["ARTENAY J. MOULIN (Loiret)"]));
    expect(r.lignes[7].effectif).toBeNull();
    expect(lireFichierSecteurs([["Nom", "Prénom"]])).toBeNull();
  });

  it("reconnaît les communes : abréviations, parties, anciennes communes, début de nom, faute d'une lettre", () => {
    expect(cleCommune("ST-PREST")).toBe(cleCommune("Saint-Prest"));
    expect(nettoyerCommune("COMMUNE NOUVELLE DE DANGEAU - BULLOU (2018)")).toBe("DANGEAU - BULLOU");
    expect(horsDepartement("MUZY (Eure - 27)")).toBe(true);
    expect(horsDepartement("VILLEBOUT (LOIR ET CHER 41)")).toBe(true);
    expect(horsDepartement("CHARTRES (écoles de secteur)")).toBe(false);
    const anciennes = [{ nom: "Bleury-Saint-Symphorien", chefLieu: "28015" }];
    expect(rapprocherCommune("BERCHERES S/ VESGRE", liste)).toBe("28036");
    expect(rapprocherCommune("AUNEAU-BLEURY ST SYMPHORIEN - BLEURY (2016)", liste)).toBe("28015");
    expect(rapprocherCommune("BLEURY-ST-SYMPHORIEN", liste, anciennes)).toBe("28015");
    expect(rapprocherCommune("MITTAINVILLIERS - VERIGNY (2016)", liste)).toBe("28254");
    expect(rapprocherCommune("MITTAINVILLIERS", liste)).toBe("28254");
    expect(rapprocherCommune("LES CHATELIERS-NOTRE-DAME", liste)).toBe("28091");
    expect(rapprocherCommune("MUZY (Eure - 27)", liste)).toBe("");
    expect(rapprocherCommune("CHARTRES Henri Matisse", liste)).toBe("");
  });

  it("reconnaît les collèges publics de l'annuaire, pas ceux d'ailleurs", () => {
    expect(rapprocherCollege("CHARTRES LES TROIS PONTS", fiches)).toBe("0289904D");
    expect(rapprocherCollege("CHARTRES", fiches)).toBe("0289904D");
    expect(rapprocherCollege("ARTENAY J. MOULIN (Loiret)", fiches)).toBe("");
    expect(rapprocherCollege("LUCE E. HERRIOT", fiches)).toBe("");
    // Seul collège de la commune dans l'annuaire, mais pas le même nom : pas de rapprochement.
    expect(rapprocherCollege("CHARTRES V. HUGO", fiches)).toBe("");
    expect(cleCollege("NONANCOURT  J.C. DAUPHIN (Eure)")).toBe(cleCollege("NONANCOURT J.C.DAUPHIN"));
    expect(joliCollege("NONANCOURT J.C. DAUPHIN (Eure)", fiches, "")).toBe("Nonancourt J.C. Dauphin (Eure)");
    expect(joliCollege("COURVILLE-SUR-EURE", fiches, "")).toBe("Courville-sur-Eure");
  });

  it("lit l'année dans le nom de la feuille", () => {
    expect(anneeDeFeuille("RS 2026 1er degré public")).toBe("2026");
    expect(anneeDeFeuille("RS2019 1ER DEGRE PUBLIC")).toBe("2019");
    expect(anneeDeFeuille("Feuil1")).toBe("");
  });

  it("déclare la table Secteurs", () => {
    expect(TABLES).toContain(TABLE_SECTEURS);
    expect(TABLE_SECTEURS.colonnes.map((c) => c.id)).toEqual(["Annee", "CodeCommune", "Commune", "College", "UAI", "Effectif", "Origine"]);
  });
});

describe("lot 15 : zones de la carte", () => {
  const s = (id: number, codeCommune: string, college: string, uai: string, origine: Secteur["origine"] = "secteur", annee = "2026"): Secteur =>
    ({ id, annee, codeCommune, commune: "", college, uai, effectif: 10, origine });
  const secteurs = [
    s(1, "28085", "CHARTRES LES TROIS PONTS", "0289904D"),
    s(2, "28218", "CHARTRES LES TROIS PONTS", "0289904D"),
    s(3, "28085", "CHARTRES V. HUGO", ""),
    s(4, "28229", "CHARTRES V. HUGO", "", "hors-secteur"),
    s(5, "28098", "COURVILLE", "", "secteur", "2025"),
  ];

  it("rattache chaque commune à ses collèges de secteur, pour une rentrée", () => {
    const z = zonesSecteurs(secteurs, "2026", fiches);
    expect(z.get("28085")!.map((x) => x.cle)).toEqual(["0289904D", cleCollege("CHARTRES V. HUGO")]);
    expect(z.get("28085")![0]).toMatchObject({ libelle: "Collège Les Trois Ponts (Chartres)", court: "Les Trois Ponts" });
    expect(z.get("28085")![1].libelle).toBe("Chartres V. Hugo");
    expect(z.has("28229")).toBe(false); // hors secteur
    expect(z.has("28098")).toBe(false); // autre rentrée
  });

  it("déduit circonscriptions et bassins des écoles publiques", () => {
    const c = zonesDepuisAnnuaire(fiches, "circonscription");
    expect(c.get("28085")!.map((x) => x.cle)).toEqual(["Chartres 1"]);
    expect(c.get("28218")!.map((x) => x.cle)).toEqual(["Chartres 2"]);
    expect(zonesDepuisAnnuaire(fiches, "bassin").get("28098")!.map((x) => x.cle)).toEqual(["COURVILLE"]);
  });

  it("colore différemment deux zones voisines", () => {
    const zones = new Map([
      ["28085", [{ cle: "A", libelle: "A", court: "A" }]],
      ["28218", [{ cle: "B", libelle: "B", court: "B" }]],
      ["28229", [{ cle: "C", libelle: "C", court: "C" }]],
      ["28098", [{ cle: "D", libelle: "D", court: "D" }]],
    ]);
    const c = colorierZones(zones, voisinages(communes), 10);
    expect(new Set([c.get("A"), c.get("B"), c.get("C")]).size).toBe(3);
    expect(c.get("D")).toBe(0);
    // Palette de deux couleurs pour trois zones qui se touchent : on réutilise, sans planter.
    expect(colorierZones(zones, voisinages(communes), 2).size).toBe(4);
  });
});

describe("lot 15 bis : l'outil Carte", () => {
  it("ouvre la carte sur une fiche, une commune ou une zone, par un lien", () => {
    expect(lireRoute("#/carte")).toEqual({ page: "carte", cible: undefined });
    for (const cible of ["fiche/uai:0289904D", "commune/28218", "commune/28085/secteurs", "zone/secteurs/chartres v hugo"]) {
      expect(lireRoute(lienVers({ page: "carte", cible }))).toEqual({ page: "carte", cible });
    }
    expect(lireCible("fiche/uai:0289904D").selection).toMatchObject({ type: "fiche", cle: "uai:0289904D" });
    expect(lireCible("commune/28085/secteurs")).toMatchObject({ selection: { type: "commune", code: "28085" }, couche: "secteurs" });
    expect(lireCible("zone/circonscriptions/Chartres 1")).toMatchObject({ selection: { type: "zone", cle: "Chartres 1" }, couche: "circonscriptions" });
    expect(lireCible("zone/inconnue/x").selection).toBeNull();
    expect(lireCible(undefined).selection).toBeNull();
  });

  it("n'envoie à la Base Adresse Nationale que ce qui ressemble à une adresse", () => {
    for (const t of ["12 rue des Lilas Lucé", "rue Jean Moulin", "allée des Tilleuls", "Cité des Fleurs", "place du marché"]) expect(ressembleAUneAdresse(t), t).toBe(true);
    for (const t of ["Lucé", "collège Les Trois Ponts", "Jean Moulin", "Rueil-la-Gadelière", "Placé"]) expect(ressembleAUneAdresse(t), t).toBe(false);
  });
});
