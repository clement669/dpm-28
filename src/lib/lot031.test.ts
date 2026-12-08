/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-31 — Tests de la version 0.31.0 : la feuille de route.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLES } from "../grist/schema";
import {
  CHAPITRES, chapitres, comparerVersions, estNouvelle, etapesAVenir, lireBlocEtape, lireJournal, pointsLisibles, versEtape,
} from "./feuilleDeRoute";
import { lireParametres } from "./parametres";

const journal = readFileSync(new URL("../../CHANGELOG.md", import.meta.url), "utf8");

describe("feuille de route : le passé", () => {
  it("compare les versions comme des nombres", () => {
    expect(comparerVersions("0.9.0", "0.10.0")).toBeLessThan(0);
    expect(comparerVersions("0.29.14", "0.29.9")).toBeGreaterThan(0);
    expect(comparerVersions("", "0.1.0")).toBeLessThan(0);
    expect(estNouvelle("0.31.0", "0.30.1")).toBe(true);
    expect(estNouvelle("0.30.1", "0.30.1")).toBe(false);
    expect(estNouvelle("0.31.0", "")).toBe(false);
  });

  it("lit tout le journal des versions", () => {
    const v = lireJournal(journal);
    expect(v.length).toBeGreaterThan(70);
    expect(v.every((x) => /^\d+\.\d+\.\d+$/.test(x.numero) && x.titre && x.points.length > 0)).toBe(true);
    expect(v.every((x) => /\d{4}$/.test(x.date))).toBe(true);
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
    expect(v[0].numero).toBe(pkg.version);
  });

  it("joint les lignes suivantes d'un point, et garde ses sous-points", () => {
    const v = lireJournal("## 1.2.0 — essai (1 janvier 2027)\n\n- Un point\n  sur deux lignes.\n  - un sous-point\n- Banc d'essai : rien\n- Dans Grist : une table\n");
    expect(v[0].points[0]).toBe("Un point sur deux lignes.\n- un sous-point");
    expect(pointsLisibles(v[0], false)).toEqual([v[0].points[0]]);
    expect(pointsLisibles(v[0], true)).toHaveLength(2);
  });

  it("donne un résumé, une icône et un titre à chaque grande étape", () => {
    const c = chapitres(lireJournal(journal));
    expect(c[0].cle).toBe("0.1");
    for (const x of c) {
      expect(CHAPITRES[x.cle], `CHAPITRES["${x.cle}"] manque`).toBeDefined();
      expect(x.resume.length).toBeGreaterThan(20);
      expect(x.icone).toMatch(/^fr-icon-/);
    }
    expect(c.find((x) => x.cle === "0.29")?.versions.map((v) => v.numero).slice(0, 2)).toEqual(["0.29.0", "0.29.1"]);
  });

  it("n'utilise que des icônes du DSFR", () => {
    const css = readFileSync(new URL("../../node_modules/@gouvfr/dsfr/dist/utility/icons/icons.min.css", import.meta.url), "utf8");
    const source = readFileSync(new URL("./feuilleDeRoute.ts", import.meta.url), "utf8");
    for (const i of new Set(source.match(/fr-icon-[a-z0-9-]+-line/g))) expect(css, i).toContain(i);
  });
});

describe("feuille de route : l'avenir", () => {
  it("range les étapes par statut puis par ordre, sans les publiées", () => {
    const e = [
      versEtape({ id: 1, Titre: "B", Statut: "Plus tard", Ordre: 1 }),
      versEtape({ id: 2, Titre: "A", Statut: "À venir", Ordre: 5 }),
      versEtape({ id: 3, Titre: "C", Statut: "En cours", Ordre: 9 }),
      versEtape({ id: 4, Titre: "D", Statut: "Publiée", Ordre: 0 }),
      versEtape({ id: 5, Titre: "E", Statut: "À venir", Ordre: 2 }),
      versEtape({ id: 6, Titre: "F", Statut: "n'importe quoi", Icone: "<script>" }),
    ];
    expect(etapesAVenir(e).map((x) => x.titre)).toEqual(["C", "F", "E", "A", "B"]);
    expect(e[5].statut).toBe("À venir");
    expect(e[5].icone).toBe("");
  });

  it("lit une étape préparée, collée d'un coup", () => {
    const lu = lireBlocEtape("Étape : Section EILE\nperiode: Début 2027\nSTATUT : a venir\nThème : ecrits et courriers\nRésumé : Reprendre RECAP_EILE,\n  ses arrêtés et courriers.\nIcône : fr-icon-global-line\nAutre chose : ignoré");
    expect(lu).toEqual({ titre: "Section EILE", periode: "Début 2027", statut: "À venir", theme: "Écrits et courriers", resume: "Reprendre RECAP_EILE, ses arrêtés et courriers.", icone: "fr-icon-global-line" });
    expect(lireBlocEtape("Thème : La carte scolaire").theme).toBe("La carte scolaire");
    expect(lireBlocEtape("du texte sans clé")).toEqual({});
  });

  it("déclare ses tables, et retient la version vue", () => {
    const fr = TABLES.find((t) => t.id === "FeuilleDeRoute");
    const so = TABLES.find((t) => t.id === "Soutiens");
    expect(fr?.colonnes.map((c) => c.id)).toEqual(expect.arrayContaining(["Titre", "Resume", "Periode", "Statut", "Ordre", "Retour", "SuggereePar"]));
    expect(so?.colonnes.find((c) => c.id === "Auteur")?.formuleCreation).toBe("user.Email");
    expect(TABLES.find((t) => t.id === "Retours")?.colonnes.map((c) => c.id)).toEqual(expect.arrayContaining(["PageConcernee", "Theme", "Etape"]));
    expect(lireParametres('{"versionVue":"0.30.1"}').versionVue).toBe("0.30.1");
    expect(lireParametres('{"versionVue":"<b>"}').versionVue).toBe("");
  });
});
