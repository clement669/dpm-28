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
    for (const t of ["Dossiers", "Taches", "Historique", "Signal"]) etat[t] = undefined;
    delete etat.Agents!.NomComplet;
    const actions = actionsInstallation(etat);
    expect(actions.filter((a) => a[0] === "AddTable").map((a) => a[1])).toEqual(["Dossiers", "Taches", "Historique", "Signal"]);
    expect(actions.filter((a) => a[1] === "Agents")).toEqual([
      ["AddColumn", "Agents", "NomComplet", { type: "Text", isFormula: true, formula: TABLE_AGENTS.colonnes.at(-1)!.formule }],
    ]);
    expect(actions.some((a) => a[0] !== "AddTable" && a[0] !== "AddColumn")).toBe(false);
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
