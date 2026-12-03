/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT4 — Tests du lot 4 : agenda, calendrier, frise, réglages, filtres, installation, mises à jour.
 */
import { describe, expect, it } from "vitest";
import { Dossier, Etiquette, Tache } from "../donnees/modele";
import { debutSemaine, elementsAgenda, grilleMois, parJour, placerSurPistes } from "./agenda";
import { etiquettesDuFiltre, filtrerParEtiquettes } from "./filtres";
import { affichageInitial, ecrireParametres, lireParametres, PARAMETRES_PAR_DEFAUT } from "./parametres";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000; // mercredi 2 décembre 2026

const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 0, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 0, contributeurs: [], echeance: null,
  avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});

describe("éléments datés", () => {
  const dossiers = [dossier(1, { echeance: AUJ + 10 * J }), dossier(2, { echeance: AUJ + J })];
  const taches = [tache(1, 1, { echeance: AUJ + 2 * J }), tache(2, 1, { echeance: AUJ - J, avancement: "Terminé" }), tache(3, 2, { echeance: AUJ })];
  const jalons = [{ id: 1, dossier: 1, titre: "CTSD", date: AUJ + 2 * J, note: "" }, { id: 2, dossier: 1, titre: "Passé", date: AUJ - 3 * J, note: "" }];

  it("rassemble échéances, tâches et jalons, dans l'ordre des dates", () => {
    const e = elementsAgenda(dossiers, taches, jalons, () => true, AUJ);
    expect(e.map((x) => x.cle)).toEqual(["j2", "t2", "t3", "d2", "j1", "t1", "d1"]);
    expect(e.find((x) => x.cle === "t2")!.fait).toBe(true);
    expect(e.find((x) => x.cle === "j2")!.fait).toBe(true);
    expect(e.find((x) => x.cle === "t1")!.contexte).toBe("D1");
  });

  it("ne montre que l'échéance d'un dossier vu en résumé", () => {
    const e = elementsAgenda(dossiers, taches, jalons, (d) => d.id === 2, AUJ);
    expect(e.map((x) => x.cle)).toEqual(["t3", "d2", "d1"]);
  });

  it("regroupe par jour", () => {
    const g = parJour(elementsAgenda(dossiers, taches, jalons, () => true, AUJ));
    expect(g.get(AUJ + 2 * J)!.map((x) => x.cle)).toEqual(["j1", "t1"]);
  });
});

describe("calendrier", () => {
  it("commence les semaines le lundi", () => {
    expect(new Date(debutSemaine(AUJ) * 1000).toISOString().slice(0, 10)).toBe("2026-11-30");
    expect(debutSemaine(Date.UTC(2026, 10, 30) / 1000)).toBe(Date.UTC(2026, 10, 30) / 1000);
    expect(new Date(debutSemaine(Date.UTC(2026, 11, 6) / 1000) * 1000).toISOString().slice(0, 10)).toBe("2026-11-30");
  });
  it("couvre le mois entier par semaines complètes", () => {
    const g = grilleMois(2026, 11); // décembre 2026
    expect(g).toHaveLength(5);
    expect(new Date(g[0][0] * 1000).toISOString().slice(0, 10)).toBe("2026-11-30");
    expect(new Date(g[4][6] * 1000).toISOString().slice(0, 10)).toBe("2027-01-03");
    expect(grilleMois(2027, 1)).toHaveLength(4); // février 2027 commence un lundi et compte 28 jours
    expect(grilleMois(2026, 1)).toHaveLength(5); // février 2026 commence un dimanche
  });
});

describe("frise", () => {
  it("empile les étiquettes qui se chevaucheraient", () => {
    expect(placerSurPistes([{ debut: 0, fin: 100 }, { debut: 50, fin: 150 }, { debut: 120, fin: 200 }, { debut: 160, fin: 300 }])).toEqual([0, 1, 0, 1]);
    expect(placerSurPistes([])).toEqual([]);
  });
});

describe("réglages personnels", () => {
  it("prend les valeurs par défaut si rien n'est enregistré ou si c'est illisible", () => {
    expect(lireParametres("")).toEqual(PARAMETRES_PAR_DEFAUT);
    expect(lireParametres("{pas du json")).toEqual(PARAMETRES_PAR_DEFAUT);
    expect(lireParametres('{"affichage":{"parDefaut":"inconnu"}}').affichage.parDefaut).toBe("liste");
  });
  it("rouvre le dernier affichage seulement si demandé", () => {
    const p = lireParametres('{"affichage":{"parDefaut":"calendrier","memoriser":false,"derniers":{"mes-dossiers":"frise"}}}');
    expect(affichageInitial(p, "mes-dossiers")).toBe("calendrier");
    p.affichage.memoriser = true;
    expect(affichageInitial(p, "mes-dossiers")).toBe("frise");
    expect(affichageInitial(p, "bureau-1D")).toBe("calendrier");
  });
  it("conserve les réglages inconnus (ajoutés par une version plus récente)", () => {
    const p = lireParametres('{"theme":"sombre","affichage":{"parDefaut":"frise"}}');
    expect(JSON.parse(ecrireParametres(p)).theme).toBe("sombre");
  });
});

describe("filtre par étiquette", () => {
  const e = (id: number, nom: string, type: string): Etiquette => ({ id, nom, nomNormalise: nom, type, portee: "", couleur: "", auteur: "" });
  const liste = [{ dossier: dossier(1, { etiquettes: [1, 2] }) }, { dossier: dossier(2, { etiquettes: [3] }) }, { dossier: dossier(3) }];
  it("garde les dossiers qui portent au moins une étiquette choisie", () => {
    expect(filtrerParEtiquettes(liste, []).length).toBe(3);
    expect(filtrerParEtiquettes(liste, [2, 3]).map((x) => x.dossier.id)).toEqual([1, 2]);
  });
  it("propose les étiquettes présentes, officielles d'abord", () => {
    const toutes = [e(1, "Zèbre", "Équipe"), e(2, "Alpha", "Personnelle"), e(3, "Carte", "Officielle")];
    const visibles = (d: Dossier) => toutes.filter((x) => d.etiquettes.includes(x.id));
    expect(etiquettesDuFiltre(liste.map((x) => x.dossier), visibles).map((x) => x.id)).toEqual([3, 1, 2]);
  });
});

import { adresseApplication, detecterPlateforme } from "./application";

describe("installation comme application", () => {
  it("reconnaît la plateforme", () => {
    expect(detecterPlateforme("Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)")).toBe("ios");
    expect(detecterPlateforme("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(detecterPlateforme("Mozilla/5.0 (Linux; Android 15)")).toBe("android");
    expect(detecterPlateforme("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140")).toBe("windows");
  });
  it("ajoute style=singlePage à l'adresse copiée", () => {
    expect(adresseApplication(" https://grist.numerique.gouv.fr/o/dpm/abc/Pilotage/p/2 ")).toBe("https://grist.numerique.gouv.fr/o/dpm/abc/Pilotage/p/2?style=singlePage");
    expect(adresseApplication("https://grist.numerique.gouv.fr/o/dpm/abc/p/2?style=singlePage#a1")).toBe("https://grist.numerique.gouv.fr/o/dpm/abc/p/2?style=singlePage");
    expect(adresseApplication("pas une adresse")).toBeNull();
    expect(adresseApplication("http://exemple.fr")).toBeNull();
  });
});

import { estPlusRecente } from "./miseAJour";

describe("mises à jour", () => {
  it("détecte une nouvelle version publiée, jamais en local", () => {
    expect(estPlusRecente({ version: "0.5.1", commit: "abc1234", date: "" }, "ac6a8b7")).toBe(true);
    expect(estPlusRecente({ version: "0.5.0", commit: "ac6a8b7", date: "" }, "ac6a8b7")).toBe(false);
    expect(estPlusRecente(null, "ac6a8b7")).toBe(false);
    expect(estPlusRecente({ version: "0.5.1", commit: "abc1234", date: "" }, "local")).toBe(false);
  });
});
