/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT9 — Tests du lot 9 : classeur Excel, export, archives, usage anonyme et erreurs.
 */
import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { Dossier } from "../donnees/modele";
import { Ligne } from "./colonnes";
import { actionsArchivage, contenuArchive, dossiersArchivables, lireArchive, nouveauFil, restaurer, Tables, valeursARecreer } from "../technique/archives";
import { dossiersDeLAnnee, feuillesExport } from "../technique/export";
import { cleErreur, pageGenerique } from "../technique/journal";
import { actionsRegroupement, carteDeChaleur, LigneUsage, operationDe, totauxParOperation } from "../technique/usage";
import { classeur, lettre, nomFeuille, serieDate } from "../technique/xlsx";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;
const L = (id: number, v: Record<string, unknown>): Ligne => ({ id, ...v });

describe("classeur Excel", () => {
  it("nomme les colonnes et les feuilles", () => {
    expect([lettre(0), lettre(25), lettre(26), lettre(701)]).toEqual(["A", "Z", "AA", "ZZ"]);
    const deja = new Set<string>();
    expect(nomFeuille("Dossiers", deja)).toBe("Dossiers");
    expect(nomFeuille("Dossiers", deja)).toBe("Dossiers 2");
    expect(nomFeuille("a/b:c", deja)).toBe("a b c");
    expect(serieDate(Date.UTC(2027, 0, 1) / 1000)).toBe(46388);
  });

  it("produit un fichier lisible, textes échappés", () => {
    const zip = unzipSync(classeur([{ nom: "Essai", colonnes: ["Nom", "Date", "Ok"], lignes: [["A & B <c>", { date: AUJ }, true], [null, 3, false]] }]));
    expect(Object.keys(zip).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
    const feuille = strFromU8(zip["xl/worksheets/sheet1.xml"]);
    expect(feuille).toContain("A &amp; B &lt;c&gt;");
    expect(feuille).toContain('<c r="B2" s="2"><v>');
    expect(feuille).toContain('<c r="C2" t="b"><v>1</v></c>');
    expect(feuille).toContain('<pane ySplit="1"');
  });
});

describe("export", () => {
  const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
    id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 1, contributeurs: [],
    echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: AUJ, etiquettes: [], meteo: "", ...p,
  });
  it("choisit les dossiers d'une année scolaire", () => {
    const ds = [dossier(1), dossier(2, { creeLe: Date.UTC(2025, 9, 1) / 1000, avancement: "Terminé", echeance: Date.UTC(2026, 1, 1) / 1000 }), dossier(3, { creeLe: Date.UTC(2025, 9, 1) / 1000 })];
    expect(dossiersDeLAnnee(ds, "2026-2027").map((d) => d.id)).toEqual([1, 3]);
    expect(dossiersDeLAnnee(ds, "2025-2026").map((d) => d.id)).toEqual([2, 3]);
  });
  it("n'exporte jamais les étiquettes personnelles", () => {
    const f = feuillesExport({
      agents: [], dossiers: [dossier(1, { etiquettes: [1, 2] })], taches: [], jalons: [], situations: [], messages: [], historique: [],
      etiquettes: [
        { id: 1, nom: "Officielle", nomNormalise: "", type: "Officielle", portee: "2D", couleur: "", auteur: "" },
        { id: 2, nom: "Secret", nomNormalise: "", type: "Personnelle", portee: "", couleur: "", auteur: "" },
      ],
    });
    expect(JSON.stringify(f)).not.toContain("Secret");
    expect(f[0].lignes[0][9]).toBe("Officielle");
  });
});

describe("archives", () => {
  const tables: Tables = {
    Dossiers: [L(1, { Titre: "Carte 2025", BureauPilote: "2D", Avancement: "Terminé", Responsable: 3 }), L(2, { Titre: "Autre" })],
    Taches: [L(10, { Dossier: 1, Titre: "T" }), L(11, { Dossier: 2, Titre: "U" })],
    Jalons: [L(20, { Dossier: 1, Titre: "CTSD" })],
    Situations: [L(30, { Dossier: 1, Tache: 10, Type: "À envoyer" })],
    Messages: [L(40, { Fil: "Taches:10", Dossier: 1, Texte: "Bonjour" }), L(41, { Fil: "Dossiers:2", Dossier: 2, Texte: "Autre" })],
    Lectures: [L(50, { Fil: "Jalons:20", Lecteur: "a@x.fr" })],
    Historique: [L(60, { TableCible: "Taches", Ligne: 10, Champ: "Avancement" }), L(61, { TableCible: "Dossiers", Ligne: 2, Champ: "Titre" }), L(62, { TableCible: "Situations", Ligne: 30, Champ: "situation" })],
  };

  it("rassemble tout le contenu d'un dossier, et seulement lui", () => {
    const c = contenuArchive(1, tables)!;
    expect([c.taches, c.jalons, c.situations, c.messages, c.lectures, c.historique].map((x) => x.map((l) => l.id))).toEqual([[10], [20], [30], [40], [50], [60, 62]]);
    const a = actionsArchivage(c, "Paul Petit", AUJ, "2025-2026");
    expect(a[0][1]).toBe("Archives");
    expect(a.at(-1)).toEqual(["RemoveRecord", "Dossiers", 1]);
    expect(lireArchive(String((a[0][3] as Record<string, unknown>).Donnees))?.taches[0].Titre).toBe("T");
  });

  it("ne propose que les dossiers clos d'une année passée", () => {
    const d = (id: number, avancement: string, creeLe: number): Dossier => ({ id, titre: "", description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 0, contributeurs: [], echeance: null, avancement, archive: false, creePar: "", creeLe, etiquettes: [], meteo: "" });
    const clos = new Map([["Dossiers:1", Date.UTC(2026, 2, 1) / 1000]]);
    const ds = [d(1, "Terminé", Date.UTC(2025, 9, 1) / 1000), d(2, "En cours", Date.UTC(2025, 9, 1) / 1000), d(3, "Abandonné", Date.UTC(2025, 10, 1) / 1000)];
    expect(dossiersArchivables(ds, clos, "2025-2026", "2026-2027").map((x) => x.id)).toEqual([1, 3]);
    expect(dossiersArchivables(ds, clos, "2026-2027", "2026-2027")).toEqual([]);
  });

  it("restaure avec de nouveaux numéros, références et fils compris", async () => {
    const c = contenuArchive(1, tables)!;
    let prochain = 100;
    const appels: unknown[][][] = [];
    const n = await restaurer(c, 7, async (actions) => {
      appels.push(actions);
      return { retValues: actions.map((a) => (a[0] === "AddRecord" ? prochain++ : null)) };
    });
    expect(n).toBe(100);
    const tout = appels.flat();
    const message = tout.find((a) => a[1] === "Messages")!;
    expect((message[3] as Record<string, unknown>).Fil).toBe("Taches:101");
    const situation = tout.find((a) => a[1] === "Situations")!;
    expect(situation[3]).toMatchObject({ Dossier: 100, Tache: 101 });
    expect(tout.find((a) => a[1] === "Lectures")![3]).toMatchObject({ Fil: "Jalons:102" });
    expect(tout.at(-1)).toEqual(["RemoveRecord", "Archives", 7]);
    expect(valeursARecreer(L(5, { manualSort: 3, gristHelper_X: 1, Titre: "x" }))).toEqual({ Titre: "x" });
    expect(nouveauFil("Dossiers:9", { Dossiers: new Map(), Taches: new Map(), Jalons: new Map() })).toBe("Dossiers:9");
  });
});

describe("usage anonyme et erreurs", () => {
  const u = (id: number, jour: string, session: string, operation: string, nombre: number, heures = new Array(24).fill(0)): LigneUsage => ({ id, jour, session, operation, nombre, dureeTotale: nombre * 100, dureeMax: 150, heures });

  it("nomme les opérations", () => {
    expect(operationDe([["UpdateRecord", "Dossiers", 3, { Avancement: "x" }]])).toBe("Modifier Dossiers.Avancement");
    expect(operationDe([["AddRecord", "Taches", null, {}]])).toBe("Créer Taches");
  });

  it("regroupe les jours passés sans identifiant de session", () => {
    const h = new Array(24).fill(0);
    h[9] = 2;
    const lignes = [u(1, "2026-12-01", "abc", "Créer Taches", 2, h), u(2, "2026-12-01", "def", "Créer Taches", 3, h), u(3, "2026-12-02", "abc", "Créer Taches", 1), u(4, "2025-01-01", "", "Créer Taches", 1)];
    const a = actionsRegroupement(lignes, "2026-12-02", "2025-11-01");
    expect(a[0]).toEqual(["RemoveRecord", "Usage", 4]);
    expect(a[1]).toMatchObject(["AddRecord", "Usage", null, { Jour: "2026-12-01", Session: "", Nombre: 5, DureeTotale: 500 }]);
    expect(JSON.parse(String((a[1][3] as Record<string, unknown>).Heures))[9]).toBe(4);
    expect(a.slice(2)).toEqual([["RemoveRecord", "Usage", 1], ["RemoveRecord", "Usage", 2]]);
  });

  it("calcule les totaux et la carte de chaleur", () => {
    const h = new Array(24).fill(0);
    h[14] = 3;
    const lignes = [u(1, "2026-11-30", "", "Créer Taches", 3, h), u(2, "2026-11-30", "", "Temps accueil", 1, h)];
    expect(totauxParOperation(lignes, "2026-11-01")[0]).toMatchObject({ operation: "Créer Taches", nombre: 3, moyenne: 100 });
    expect(carteDeChaleur(lignes, "2026-11-01")[0][14]).toBe(3); // lundi 30 novembre, 14 h
  });

  it("regroupe les erreurs semblables", () => {
    expect(pageGenerique("#/dossiers/12")).toBe("#/dossiers/…");
    expect(pageGenerique("#/pilotage/3/x")).toBe("#/pilotage/…/x");
    expect(cleErreur("a", "#/", "1")).toBe(cleErreur("a", "#/", "1"));
    expect(cleErreur("a", "#/", "1")).not.toBe(cleErreur("b", "#/", "1"));
  });
});
