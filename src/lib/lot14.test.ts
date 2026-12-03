/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT14 — Tests du lot 14 : l'annuaire (sources, formules d'appel, corrections, recherche, import).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLE_ANNUAIRE, TABLES } from "../grist/schema";
import {
  actionsImport, adressePostale, assembler, categorieDe, CorrectionAnnuaire, depuisEducation, depuisRne, depuisServicePublic, EnregistrementEducation, EnregistrementMairie,
  etablissementsDe, Fiche, formaterTelephone, formuleAppel, joliNom, lienAppel, lireCivilite, lireImport, mairieDe, rechercher,
} from "./annuaire";

// Données fictives du banc d'essai (aucune donnée réelle).
const dossier = new URL("../../banc-essai/annuaire/", import.meta.url);
const edu = JSON.parse(readFileSync(new URL("education.json", dossier), "utf8")) as EnregistrementEducation[];
const mai = JSON.parse(readFileSync(new URL("mairies.json", dossier), "utf8")) as EnregistrementMairie[];
const elus = JSON.parse(readFileSync(new URL("maires.json", dossier), "utf8")).data;
const base = [...edu.map(depuisEducation), ...mai.map(depuisServicePublic)].filter((f): f is Fiche => f !== null);
const maires = elus.map(depuisRne);
const corr = (id: number, cle: string, champ: string, valeur: string, majLe = id): CorrectionAnnuaire => ({ id, cle, champ, valeur, majLe, majPar: "helene.morin@ac-orleans-tours.fr" });

describe("annuaire : mise en forme", () => {
  it("retouche les noms sans casser les sigles", () => {
    expect(joliNom("Ecole élémentaire HENRI IV")).toBe("École élémentaire Henri IV");
    expect(joliNom("Collège LES TROIS PONTS")).toBe("Collège Les Trois Ponts");
    expect(joliNom("Lycée SAINT-EXUPÉRY")).toBe("Lycée Saint-Exupéry");
    expect(joliNom("SEGPA du collège")).toBe("SEGPA du collège");
  });

  it("formate les numéros et prépare l'appel (MiCollab, téléphone)", () => {
    expect(formaterTelephone("0237451708")).toBe("02 37 45 17 08");
    expect(formaterTelephone("+33 2 37 45 17 08")).toBe("02 37 45 17 08");
    expect(lienAppel("02 37 45 17 08")).toBe("tel:+33237451708");
  });

  it("range les établissements par catégorie", () => {
    expect(categorieDe("Ecole", "ECOLE MATERNELLE")).toBe("ecole");
    expect(categorieDe("Collège", "COLLEGE")).toBe("college");
    expect(categorieDe("Lycée", "LYCEE PROFESSIONNEL")).toBe("lycee");
    expect(categorieDe("Service Administratif", "CIRCONSCRIPTIONS INSPECTION EDUC NAT")).toBe("autre");
  });
});

describe("annuaire : formules d'appel", () => {
  const ecole = { categorie: "ecole" as const, nature: "École élémentaire" };
  const mairie = { categorie: "mairie" as const, nature: "Mairie" };
  it("accorde la fonction et l'article", () => {
    expect(formuleAppel(ecole, "Madame")).toBe("Madame la Directrice");
    expect(formuleAppel(ecole, "Monsieur")).toBe("Monsieur le Directeur");
    expect(formuleAppel({ categorie: "college", nature: "Collège" }, "Madame")).toBe("Madame la Principale");
    expect(formuleAppel({ categorie: "lycee", nature: "Lycée" }, "Madame")).toBe("Madame la Proviseure");
    expect(formuleAppel({ categorie: "autre", nature: "Circonscription du premier degré" }, "Monsieur")).toBe("Monsieur l'Inspecteur");
    expect(formuleAppel(ecole, "")).toBe("Madame, Monsieur");
  });
  it("écrit « Madame la Maire » par défaut, « Madame le Maire » sur demande", () => {
    expect(formuleAppel(mairie, "Madame")).toBe("Madame la Maire");
    expect(formuleAppel(mairie, "Madame", { maireAuMasculin: true })).toBe("Madame le Maire");
    expect(formuleAppel(mairie, "Monsieur")).toBe("Monsieur le Maire");
    expect(formuleAppel({ categorie: "mairie", nature: "Mairie déléguée" }, "Madame", { maireAuMasculin: true })).toBe("Madame le Maire délégué");
  });
});

describe("annuaire : sources officielles", () => {
  it("lit l'annuaire de l'éducation", () => {
    const f = base.find((x) => x.uai === "0289901A")!;
    expect(f).toMatchObject({ cle: "uai:0289901A", categorie: "ecole", nom: "École élémentaire des Tilleuls", nature: "École élémentaire", telephone: "02 37 00 01 01", circonscription: "Chartres 1", educationPrioritaire: "REP" });
    expect(f.options).toEqual(["ULIS", "Restauration"]);
  });

  it("lit l'annuaire de Service-Public (adresse, horaires, mairies déléguées)", () => {
    const f = base.find((x) => x.cle === "mairie:banc-mairie-1")!;
    expect(f).toMatchObject({ nom: "Mairie de Chartres", nature: "Mairie", codeCommune: "28085", adresse: ["1 place des Halles"], lat: 48.4436 });
    expect(f.horaires).toEqual([{ jours: "Lundi au vendredi", heures: "9 h – 12 h, 14 h – 17 h 30", commentaire: "" }]);
    expect(base.find((x) => x.cle === "mairie:banc-mairie-4")!.nature).toBe("Mairie déléguée");
  });

  it("lit le Répertoire des élus sans autre donnée que la civilité et le nom", () => {
    expect(maires[0]).toEqual({ codeCommune: "28085", civilite: "Madame", nom: "Claire FONTAINE" });
  });
});

describe("annuaire : corrections de l'équipe", () => {
  it("donne le maire à la mairie principale, pas à la mairie déléguée", () => {
    const fiches = assembler(base, maires, []);
    expect(fiches.find((f) => f.cle === "mairie:banc-mairie-1")!.responsable).toEqual({ fonction: "Maire", civilite: "Madame", nom: "Claire FONTAINE" });
    expect(fiches.find((f) => f.cle === "mairie:banc-mairie-4")!.responsable).toBeNull();
  });

  it("applique la dernière correction de chaque champ, avec qui et quand", () => {
    const fiches = assembler(base, maires, [
      corr(1, "uai:0289901A", "civilite", "Monsieur", 10),
      corr(2, "uai:0289901A", "civilite", "Madame", 20),
      corr(3, "uai:0289901A", "nom", "DUPRÉ Alice"),
      corr(4, "uai:0289901A", "telephone", "0237999999"),
      corr(5, "mairie:banc-mairie-1", "civilite", "Monsieur"),
    ], () => "Hélène Morin");
    const e = fiches.find((f) => f.cle === "uai:0289901A")!;
    expect(e.responsable).toEqual({ fonction: "Directrice", civilite: "Madame", nom: "DUPRÉ Alice" });
    expect(e.telephone).toBe("02 37 99 99 99");
    expect(e.corrections.civilite).toEqual({ par: "Hélène Morin", le: 20 });
    expect(fiches.find((f) => f.cle === "mairie:banc-mairie-1")!.responsable?.civilite).toBe("Monsieur");
  });

  it("prépare une adresse postale complète", () => {
    const fiches = assembler(base, maires, []);
    expect(adressePostale(fiches.find((f) => f.cle === "mairie:banc-mairie-1")!)).toBe("Madame la Maire\nMairie de Chartres\n1 place des Halles\n28000 CHARTRES");
  });
});

describe("annuaire : recherche", () => {
  const fiches = assembler(base, maires, [corr(1, "uai:0289904D", "nom", "MARTEAU Jeanne")]);
  it("trouve sans accents ni majuscules, mot par mot", () => {
    expect(rechercher(fiches, "luce")[0].commune).toBe("Lucé");
    expect(rechercher(fiches, "tilleuls chartres").map((f) => f.uai)).toEqual(["0289901A"]);
    expect(rechercher(fiches, "maternelle")[0].uai).toBe("0289902B");
  });
  it("trouve par UAI, par nom de directrice ou de maire", () => {
    expect(rechercher(fiches, "0289905e")[0].uai).toBe("0289905E");
    expect(rechercher(fiches, "marteau")[0].uai).toBe("0289904D");
    expect(rechercher(fiches, "claire fontaine")[0].cle).toBe("mairie:banc-mairie-1");
  });
  it("filtre par catégorie", () => {
    expect(rechercher(fiches, "", new Set(["mairie"])).every((f) => f.categorie === "mairie")).toBe(true);
  });
  it("relie une commune à sa mairie et à ses établissements", () => {
    expect(mairieDe(fiches, "28098")!.cle).toBe("mairie:banc-mairie-3");
    expect(etablissementsDe(fiches, "28085").map((f) => f.categorie)).toEqual(["ecole", "ecole", "ecole", "college", "autre"]);
  });
});

describe("annuaire : import des civilités", () => {
  it("reconnaît les civilités, y compris les cas indécis", () => {
    expect(lireCivilite("Madame la Directrice")).toBe("Madame");
    expect(lireCivilite("Monsieur le Directeur")).toBe("Monsieur");
    expect(lireCivilite("Monsieur le Directeur / Madame la Directrice")).toBe("");
  });

  it("trouve les colonnes UAI, civilité de la direction et nom (jamais celles des enseignants)", () => {
    const r = lireImport([
      ["", "", ""],
      ["RNE", "Nouveaux Directeurs 2026-2027", "Anciens DIRECTEURS", "Civilité Direction", "CIVILITÉ ENSEIGNANT"],
      ["0289901A", "DUPRÉ ALICE", "DUPRÉ ALICE", "Madame la Directrice", "Monsieur"],
      ["0289903C", "Non renseigné / Stable", "Non renseigné / Stable", "Monsieur le Directeur / Madame la Directrice", "Madame"],
      ["total", "", "", "", ""],
    ])!;
    expect(r.colonnes).toEqual({ uai: "RNE", civilite: "Civilité Direction", nom: "Nouveaux Directeurs 2026-2027" });
    expect(r.lignes).toEqual([{ uai: "0289901A", civilite: "Madame", nom: "DUPRÉ ALICE" }, { uai: "0289903C", civilite: "", nom: "" }]);
    expect(lireImport([["UAI", "CIVILITÉ ENSEIGNANT", "NOM ENSEIGNANT"], ["0289901A", "Monsieur", "X"]])).toBeNull();
  });

  it("n'écrit que ce qui change, et garde l'existant sauf demande contraire", () => {
    const fiches = assembler(base, maires, []);
    const lignes = [{ uai: "0289901A", civilite: "Madame" as const, nom: "DUPRÉ ALICE" }, { uai: "0289999Z", civilite: "Monsieur" as const, nom: "" }];
    const a = actionsImport(lignes, fiches, [], 5, "c@x.fr");
    expect(a).toMatchObject({ nouvelles: 2, modifiees: 0, conservees: 0, inconnus: ["0289999Z"] });
    expect(a.actions[0]).toEqual(["AddRecord", "Annuaire", null, { Cle: "uai:0289901A", Champ: "civilite", Valeur: "Madame", MajLe: 5, MajPar: "c@x.fr" }]);
    const existantes = [corr(1, "uai:0289901A", "civilite", "Monsieur")];
    expect(actionsImport(lignes, fiches, existantes, 5, "c@x.fr")).toMatchObject({ nouvelles: 1, conservees: 1 });
    expect(actionsImport(lignes, fiches, existantes, 5, "c@x.fr", true)).toMatchObject({ nouvelles: 1, modifiees: 1 });
  });

  it("ajoute la table Annuaire au document", () => {
    expect(TABLES).toContain(TABLE_ANNUAIRE);
  });
});

describe("annuaire : noms des mairies", async () => {
  const { deDevant } = await import("./annuaire");
  it("élide et contracte comme il faut", () => {
    expect(deDevant("Chartres")).toBe("de Chartres");
    expect(deDevant("Anet")).toBe("d'Anet");
    expect(deDevant("Le Thieulin")).toBe("du Thieulin");
    expect(deDevant("Les Autels-Villevillon")).toBe("des Autels-Villevillon");
    expect(deDevant("La Loupe")).toBe("de La Loupe");
    expect(deDevant("Épernon")).toBe("d'Épernon");
  });
});

describe("annuaire : écoles sans nom propre", () => {
  it("prennent le nom de leur commune", () => {
    expect(depuisEducation({ identifiant_de_l_etablissement: "0289990A", nom_etablissement: "Ecole primaire", nom_commune: "Ymonville", type_etablissement: "Ecole" })!.nom).toBe("École primaire d'Ymonville");
    expect(depuisEducation({ identifiant_de_l_etablissement: "0289990B", nom_etablissement: "Ecole maternelle publique", nom_commune: "Le Thieulin", type_etablissement: "Ecole" })!.nom).toBe("École maternelle publique du Thieulin");
    expect(depuisEducation({ identifiant_de_l_etablissement: "0289990C", nom_etablissement: "Ecole primaire Jules Verne", nom_commune: "Dreux", type_etablissement: "Ecole" })!.nom).toBe("École primaire Jules Verne");
  });
});
