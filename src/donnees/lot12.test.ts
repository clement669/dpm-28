/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT12 — Tests du lot 12 : la résilience hors ligne (file d'attente comprise), les modèles annuels et les documents.
 */
import { afterEach, describe, expect, it } from "vitest";
import { Ligne } from "../lib/colonnes";
import { appliquerSurTable, BASE_TEMPORAIRE, Envoi, erreurReseau, idsTemporaires, remplacerIds } from "./resilience";
import type { Action, Transport } from "./transport";
import { TransportResilient } from "./transportResilient";
import { dateDecalee, decalageAnnees, editionSuivante, structureDepuisDossier, structureDepuisModele, titreDecale, titreModele } from "../lib/modeles";
import { genreLien, iconeFichier, tailleLisible } from "../lib/documents";
import { Dossier, Etiquette, Jalon, Modele, Tache } from "./modele";

/** Faux Grist en mémoire, pour éprouver la file d'attente. */
class FauxGrist implements Transport {
  tables = new Map<string, Map<number, Record<string, unknown>>>([["Dossiers", new Map()], ["Taches", new Map()], ["Envois", new Map()], ["Usage", new Map()], ["Signal", new Map([[1, {}]])]]);
  prochain = 1;
  appels = 0;
  panne: Error | null = null;
  connecter = async () => undefined;
  listerTables = async () => [...this.tables.keys()];
  lireTable = async (t: string): Promise<Ligne[]> => [...(this.tables.get(t) ?? new Map()).entries()].map(([id, l]) => ({ id, ...l }) as Ligne);
  surChangement = () => () => undefined;
  tableRattachee = () => "Signal";
  envoyerFichier = async () => 1;
  lireFichier = async () => new Blob();
  lireDepuis = async (t: string, c: string, v: number, apres: number): Promise<Ligne[]> => (await this.lireTable(t)).filter((l) => Number(l[c]) === v && l.id > apres);
  testerFichiers = async () => 0;
  adresseDocument = async () => "https://grist.exemple/api/docs/banc";
  async appliquer(actions: Action[]) {
    this.appels++;
    if (this.panne) throw this.panne;
    const ret: unknown[] = [];
    for (const a of actions) {
      const [type, table, id, v] = a as [string, string, number, Record<string, unknown>];
      const t = this.tables.get(table)!;
      if (type === "AddRecord") {
        if (Number(Object.values(v).find((x) => typeof x === "number" && x < 0)) < 0) throw new Error("Invalid row id");
        const n = this.prochain++;
        t.set(n, { ...v });
        ret.push(n);
      } else if (type === "UpdateRecord") {
        if (!t.has(id)) throw new Error(`KeyError: ${id}`);
        t.set(id, { ...t.get(id), ...v });
        ret.push(null);
      } else if (type === "RemoveRecord") {
        t.delete(id);
        ret.push(null);
      }
    }
    return { retValues: ret };
  }
}

const reseau = (enLigne: boolean) => Object.defineProperty(globalThis, "navigator", { value: { onLine: enLigne }, configurable: true });
afterEach(() => reseau(true));

describe("résilience hors ligne : fonctions de base", () => {
  it("donne des numéros provisoires aux créations et les remplace partout", () => {
    let n = BASE_TEMPORAIRE;
    const actions: Action[] = [["AddRecord", "Dossiers", null, {}], ["UpdateRecord", "Signal", 1, {}], ["AddRecord", "Taches", null, {}]];
    const t = idsTemporaires(actions, () => n--);
    expect(t).toEqual([BASE_TEMPORAIRE, null, BASE_TEMPORAIRE - 1]);
    const corr = new Map([[BASE_TEMPORAIRE, 12]]);
    expect(remplacerIds([["AddRecord", "Taches", null, { Dossier: BASE_TEMPORAIRE, Lien: `#/dossiers/${BASE_TEMPORAIRE}`, Liste: ["L", BASE_TEMPORAIRE, 3] }]], corr)).toEqual([
      ["AddRecord", "Taches", null, { Dossier: 12, Lien: "#/dossiers/12", Liste: ["L", 12, 3] }],
    ]);
  });

  it("affiche tout de suite ce qui attend, sur les bonnes lignes", () => {
    const lignes = [{ id: 1, Titre: "A", Avancement: "En cours" }, { id: 2, Titre: "B" }] as Ligne[];
    const envois: Envoi[] = [
      { cle: "a", creeLe: 0, temporaires: [null, null], actions: [["UpdateRecord", "Dossiers", 1, { Avancement: "Terminé" }], ["RemoveRecord", "Dossiers", 2]] },
      { cle: "b", creeLe: 0, temporaires: [BASE_TEMPORAIRE], actions: [["AddRecord", "Dossiers", null, { Titre: "C" }]] },
    ];
    expect(appliquerSurTable("Dossiers", lignes, envois, { CreePar: "moi@x.fr" })).toEqual([
      { id: 1, Titre: "A", Avancement: "Terminé" },
      { id: BASE_TEMPORAIRE, Titre: "C", CreePar: "moi@x.fr" },
    ]);
    expect(appliquerSurTable("Taches", [], envois)).toEqual([]);
  });

  it("distingue une coupure d'un refus de Grist", () => {
    expect(erreurReseau(new Error("KeyError: 12"), true)).toBe(false);
    expect(erreurReseau(new Error("GristWSConnection disconnected"), true)).toBe(true);
    expect(erreurReseau(new Error("quoi que ce soit"), false)).toBe(true);
  });
});

describe("résilience hors ligne : file d'attente", () => {
  it("garde les modifications, les affiche, puis les envoie dans l'ordre au retour du réseau", async () => {
    const base = new FauxGrist();
    base.tables.get("Dossiers")!.set(1, { Titre: "Existant" });
    base.prochain = 2;
    const t = new TransportResilient(base);
    await t.connecter();
    await t.lireTable("Dossiers");
    reseau(false);
    const r = await t.appliquer([["AddRecord", "Dossiers", null, { Titre: "Hors ligne" }], ["UpdateRecord", "Signal", 1, { Quand: 1 }]]);
    const temp = Number(r.retValues[0]);
    expect(temp).toBeLessThanOrEqual(BASE_TEMPORAIRE);
    await t.appliquer([["AddRecord", "Taches", null, { Dossier: temp, Titre: "Tâche" }]]);
    await t.appliquer([["UpdateRecord", "Dossiers", 1, { Titre: "Renommé" }]]);
    expect(base.appels).toBe(0);
    expect(t.etatActuel()).toMatchObject({ phase: "hors ligne", attente: 3 });
    expect((await t.lireTable("Dossiers")).map((l) => l.Titre)).toEqual(["Renommé", "Hors ligne"]);
    // Les statistiques ne s'accumulent pas hors ligne.
    expect(await t.appliquer([["AddRecord", "Usage", null, {}]])).toEqual({ retValues: [] });

    reseau(true);
    await t.vider();
    expect(t.etatActuel()).toMatchObject({ phase: "en ligne", attente: 0, rejets: [] });
    const dossiers = await base.lireTable("Dossiers");
    expect(dossiers.map((l) => [l.id, l.Titre])).toEqual([[1, "Renommé"], [2, "Hors ligne"]]);
    // La tâche pointe vers le vrai numéro du dossier créé hors ligne.
    expect((await base.lireTable("Taches"))[0]).toMatchObject({ Dossier: 2, Titre: "Tâche" });
    expect((await base.lireTable("Envois")).length).toBe(3);
    expect(t.numeroDefinitif(temp)).toBe(2);
  });

  it("ne renvoie jamais une modification déjà enregistrée (réponse perdue)", async () => {
    const base = new FauxGrist();
    const t = new TransportResilient(base);
    await t.connecter();
    reseau(false);
    await t.appliquer([["AddRecord", "Dossiers", null, { Titre: "Une seule fois" }]]);
    // La modification est arrivée dans Grist, mais l'outil ne l'a pas su : sa clé est dans « Envois ».
    const cle = (t as unknown as { file: Envoi[] }).file[0].cle;
    base.tables.get("Dossiers")!.set(base.prochain++, { Titre: "Une seule fois" });
    base.tables.get("Envois")!.set(base.prochain++, { Cle: cle });
    reseau(true);
    await t.vider();
    expect((await base.lireTable("Dossiers")).length).toBe(1);
  });

  it("met de côté, en le signalant, une modification que Grist refuse au retour", async () => {
    const base = new FauxGrist();
    const t = new TransportResilient(base);
    await t.connecter();
    reseau(false);
    await t.appliquer([["UpdateRecord", "Dossiers", 99, { Titre: "Supprimé entre-temps" }]]);
    await t.appliquer([["AddRecord", "Dossiers", null, { Titre: "Suivante" }]]);
    reseau(true);
    await t.vider();
    expect(t.etatActuel().rejets.length).toBe(1);
    expect((await base.lireTable("Dossiers")).map((l) => l.Titre)).toEqual(["Suivante"]);
  });

  it("s'arrête et réessaiera si le réseau recoupe pendant l'envoi", async () => {
    const base = new FauxGrist();
    const t = new TransportResilient(base);
    await t.connecter();
    reseau(false);
    await t.appliquer([["AddRecord", "Dossiers", null, { Titre: "A" }]]);
    reseau(true);
    base.panne = new Error("Failed to fetch");
    await t.vider();
    expect(t.etatActuel().attente).toBe(1);
    base.panne = null;
    await t.vider();
    expect(t.etatActuel().attente).toBe(0);
  });

  it("n'ajoute aucune clé tant que la table « Envois » n'existe pas (document à mettre à niveau)", async () => {
    const base = new FauxGrist();
    base.tables.delete("Envois");
    const t = new TransportResilient(base);
    await t.connecter();
    await t.appliquer([["AddRecord", "Dossiers", null, { Titre: "X" }]]);
    expect((await base.lireTable("Dossiers")).length).toBe(1);
  });
});

const J = (a: number, m: number, j: number) => Date.UTC(a, m - 1, j) / 1000;
const dossier = (p: Partial<Dossier> = {}): Dossier => ({
  id: 1, titre: "Carte scolaire 2027", description: "", type: "Annuel", bureauPilote: "2D", responsable: 1, contributeurs: [], echeance: J(2027, 1, 15),
  avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [1, 2], meteo: "", ...p,
});

describe("modèles annuels", () => {
  it("décale les titres et les dates d'un an, en évitant les jours non travaillés", () => {
    expect(titreDecale("Carte scolaire 2027")).toBe("Carte scolaire 2028");
    expect(titreDecale("Enquête de rentrée 2026-2027")).toBe("Enquête de rentrée 2027-2028");
    expect(titreModele("Carte scolaire 2027")).toBe("Carte scolaire");
    expect(titreModele("Enquête 2026-2027")).toBe("Enquête");
    expect(dateDecalee(J(2026, 1, 9), 1)).toBe(J(2027, 1, 8)); // le 9 janvier 2027 est un samedi : vendredi 8
    expect(dateDecalee(J(2026, 7, 13), 1)).toBe(J(2027, 7, 13));
    expect(dateDecalee(J(2026, 12, 24), 1)).toBe(J(2027, 12, 24));
    expect(dateDecalee(J(2026, 12, 25), 1)).toBe(J(2027, 12, 24)); // Noël 2027 : un samedi férié
    expect(dateDecalee(J(2028, 2, 29), 1)).toBe(J(2029, 2, 28));
    expect(dateDecalee(J(2026, 5, 6), 1, [{ id: 1, jour: J(2027, 5, 6), libelle: "Pont" }])).toBe(J(2027, 5, 5));
  });

  it("reprend la structure d'un dossier, sans étiquette personnelle", () => {
    const etiquettes: Etiquette[] = [
      { id: 1, nom: "Officielle", nomNormalise: "", type: "Officielle", portee: "2D", couleur: "", auteur: "" },
      { id: 2, nom: "Perso", nomNormalise: "", type: "Personnelle", portee: "", couleur: "", auteur: "" },
    ];
    const taches = [{ id: 1, dossier: 1, titre: "Note", responsable: 1, contributeurs: [], echeance: J(2026, 12, 7), avancement: "Terminé", ordre: 2, creePar: "", creeLe: null }, { id: 2, dossier: 1, titre: "Collecte", responsable: 1, contributeurs: [], echeance: null, avancement: "En cours", ordre: 1, creePar: "", creeLe: null }] as Tache[];
    const jalons = [{ id: 1, dossier: 1, titre: "CTSD", date: J(2027, 2, 2), note: "salle 3" }] as Jalon[];
    const s = structureDepuisDossier(dossier(), taches, jalons, etiquettes);
    expect(s.etiquettes).toEqual([1]);
    expect(s.taches.map((t) => t.titre)).toEqual(["Collecte", "Note"]);
    const suivante = editionSuivante(s, decalageAnnees(s, J(2026, 12, 3)));
    expect([suivante.titre, suivante.echeance, suivante.taches[1].date, suivante.jalons[0]]).toEqual(["Carte scolaire 2028", J(2028, 1, 14), J(2027, 12, 7), { titre: "CTSD", date: J(2028, 2, 2), note: "salle 3" }]);
    // Une édition de référence ancienne : décalage de plusieurs années.
    expect(decalageAnnees({ ...s, echeance: J(2024, 1, 15) }, J(2026, 12, 3))).toBe(3);
  });

  it("prend les dates de la dernière édition quand le modèle en a une", () => {
    const mod: Modele = { id: 1, titre: "Carte scolaire", description: "", type: "Annuel", bureauPilote: "2D", etiquettes: [], echeance: J(2025, 1, 15), dossierSource: 1, creePar: "", creeLe: null };
    const mt = [{ id: 1, modele: 1, titre: "Note", ordre: 1, echeance: J(2024, 12, 6) }, { id: 2, modele: 1, titre: "Nouvelle étape", ordre: 2, echeance: null }];
    const derniere = { titre: "Carte scolaire 2027", description: "", type: "Annuel", bureauPilote: "2D", etiquettes: [], echeance: J(2027, 1, 15), taches: [{ titre: "note", date: J(2026, 12, 7) }], jalons: [] };
    const s = structureDepuisModele(mod, mt, [], derniere);
    expect([s.titre, s.echeance, s.taches]).toEqual(["Carte scolaire 2027", J(2027, 1, 15), [{ titre: "Note", date: J(2026, 12, 7) }, { titre: "Nouvelle étape", date: null }]]);
  });
});

describe("documents", () => {
  it("reconnaît les outils de la Suite numérique", () => {
    expect(genreLien("https://docs.numerique.gouv.fr/docs/abc/")).toMatchObject({ nom: "Docs", titre: "Document Docs" });
    expect(genreLien("https://tchap.gouv.fr/#/room/!x:agent.education.tchap.gouv.fr").nom).toBe("Tchap");
    expect(genreLien("https://www.exemple.fr/page").nom).toBe("exemple.fr");
    expect(iconeFichier("note.PDF")).toBe("fr-icon-file-pdf-line");
    expect(iconeFichier("photo", "image/png")).toBe("fr-icon-image-line");
    expect([tailleLisible(500), tailleLisible(48213), tailleLisible(1572864)]).toEqual(["500 o", "47 Ko", "1,5 Mo"]);
  });
});
