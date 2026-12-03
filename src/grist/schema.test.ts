/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-SCHEMA — Tests du schéma : installation des tables sur un document vide, et mises à niveau d'une version à l'autre.
 *
 * Ce sont les plus précieux de tous : une mise à niveau ratée, c'est un document de l'équipe abîmé.
 * Toute modification du schéma doit en ajouter un.
 */
import { describe, expect, it } from "vitest";
import {
  actionsFinitions, actionsInstallation, EtatDocument, elementsManquants, TABLE_AGENTS, TABLE_CONNEXIONS, TABLES,
} from "./schema";

/** État où tout existe, avec des numéros de colonnes fictifs. */
function toutPresent(): EtatDocument {
  let n = 1;
  return Object.fromEntries(
    TABLES.map((t) => [t.id, Object.fromEntries(["manualSort", ...t.colonnes.map((c) => c.id)].map((c) => [c, { ref: n++, visibleCol: 0 }]))]),
  );
}

describe("installation des tables", () => {
  it("ne fait rien si tout est en place", () => {
    expect(elementsManquants(toutPresent())).toEqual([]);
    expect(actionsInstallation(toutPresent())).toEqual([]);
  });

  it("crée une table absente puis chacune de ses colonnes", () => {
    const actions = actionsInstallation({ ...toutPresent(), Connexions: undefined });
    expect(actions[0]).toEqual(["AddTable", "Connexions", []]);
    expect(actions).toHaveLength(1 + TABLE_CONNEXIONS.colonnes.length);
    expect(actions).toContainEqual(["AddColumn", "Connexions", "Email", { type: "Text", isFormula: false, formula: "user.Email" }]);
  });

  it("met à niveau un document du lot 0 sans toucher à l'existant", () => {
    const etat = toutPresent();
    for (const t of ["Etiquettes", "Dossiers", "Taches", "Jalons", "Historique", "Signal", "Messages", "Lectures", "Configuration"]) etat[t] = undefined;
    for (const c of ["NomComplet", "Administrateur", "Genre", "Anniversaire"]) delete etat.Agents![c];
    const actions = actionsInstallation(etat);
    expect(actions.filter((a) => a[0] === "AddTable").map((a) => a[1])).toEqual(["Etiquettes", "Dossiers", "Taches", "Jalons", "Historique", "Signal", "Messages", "Lectures", "Configuration"]);
    expect(actions.filter((a) => a[1] === "Agents").map((a) => a[2])).toEqual(["NomComplet", "Administrateur", "Genre", "Anniversaire"]);
    expect(actions).toContainEqual([
      "AddColumn", "Agents", "NomComplet", { type: "Text", isFormula: true, formula: TABLE_AGENTS.colonnes.find((c) => c.id === "NomComplet")!.formule },
    ]);
    expect(actions.some((a) => a[0] !== "AddTable" && a[0] !== "AddColumn")).toBe(false);
  });

  it("met à niveau un document du lot 1 en n'ajoutant que les colonnes du lot 2", () => {
    const etat = toutPresent();
    for (const c of ["Administrateur", "Genre", "Anniversaire"]) delete etat.Agents![c];
    expect(actionsInstallation(etat).map((a) => `${a[0]} ${a[1]}.${a[2]}`)).toEqual([
      "AddColumn Agents.Administrateur", "AddColumn Agents.Genre", "AddColumn Agents.Anniversaire",
    ]);
  });

  it("met à niveau un document du lot 2 : nouvelles tables et deux colonnes, rien d'autre", () => {
    const etat = toutPresent();
    for (const t of ["Etiquettes", "Jalons", "Messages", "Lectures"]) etat[t] = undefined;
    delete etat.Dossiers!.Etiquettes;
    delete etat.Historique!.Dossier;
    const actions = actionsInstallation(etat);
    expect(actions.filter((a) => a[0] === "AddTable").map((a) => a[1])).toEqual(["Etiquettes", "Jalons", "Messages", "Lectures"]);
    // La table Etiquettes est créée avant la colonne qui y fait référence.
    const iTable = actions.findIndex((a) => a[0] === "AddTable" && a[1] === "Etiquettes");
    const iColonne = actions.findIndex((a) => a[1] === "Dossiers" && a[2] === "Etiquettes");
    expect(iTable).toBeLessThan(iColonne);
    expect(actions.filter((a) => a[0] === "AddColumn" && ["Dossiers", "Historique"].includes(a[1] as string)).map((a) => `${a[1]}.${a[2]}`)).toEqual([
      "Dossiers.Etiquettes", "Historique.Dossier",
    ]);
  });

  it("n'ajoute que la colonne manquante d'une table existante", () => {
    const etat = toutPresent();
    delete etat.Agents!.Bureau;
    expect(elementsManquants(etat)).toEqual(["Colonne « Bureau » de la table « Agents »"]);
    const actions = actionsInstallation(etat);
    expect(actions).toHaveLength(1);
    expect(actions[0].slice(0, 3)).toEqual(["AddColumn", "Agents", "Bureau"]);
    expect((actions[0][3] as { type: string }).type).toBe("ChoiceList");
  });

  it("garde les formules de déclenchement de la table Connexions", () => {
    const formules = TABLE_CONNEXIONS.colonnes.filter((c) => c.formuleCreation).map((c) => [c.id, c.formuleCreation]);
    expect(formules).toEqual([
      ["Email", "user.Email"],
      ["Nom", "user.Name"],
    ]);
  });

  it("prépare l'affichage des noms dans les colonnes de référence, une seule fois", () => {
    const etat = toutPresent();
    const actions = actionsFinitions(etat);
    const refNomComplet = etat.Agents!.NomComplet.ref;
    expect(actions).toContainEqual(["ModifyColumn", "Dossiers", "Responsable", { visibleCol: refNomComplet }]);
    expect(actions).toContainEqual(["SetDisplayFormula", "Taches", null, etat.Taches!.Dossier.ref, "$Dossier.Titre"]);
    etat.Dossiers!.Responsable.visibleCol = refNomComplet;
    expect(actionsFinitions(etat).some((a) => a[1] === "Dossiers" && a[2] === "Responsable")).toBe(false);
  });
});

describe("mise à niveau vers le lot 4", () => {
  it("ajoute la colonne Parametres et la table Configuration, rien d'autre", () => {
    let n = 1;
    const etat: EtatDocument = Object.fromEntries(
      TABLES.map((t) => [t.id, Object.fromEntries(t.colonnes.map((c) => [c.id, { ref: n++, visibleCol: 1 }]))]),
    );
    delete etat.Agents!.Parametres;
    etat.Configuration = undefined;
    expect(actionsInstallation(etat)).toEqual([
      ["AddColumn", "Agents", "Parametres", { type: "Text", isFormula: false }],
      ["AddTable", "Configuration", []],
      ["AddColumn", "Configuration", "Cle", { type: "Text", isFormula: false }],
      ["AddColumn", "Configuration", "Valeur", { type: "Text", isFormula: false }],
    ]);
  });
});
