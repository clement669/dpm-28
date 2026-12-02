import { describe, expect, it } from "vitest";
import { actionsInstallation, elementsManquants, TABLE_AGENTS, TABLE_CONNEXIONS, TABLES } from "./schema";

const toutPresent = Object.fromEntries(TABLES.map((t) => [t.id, ["manualSort", ...t.colonnes.map((c) => c.id)]]));

describe("installation des tables", () => {
  it("ne fait rien si tout est en place", () => {
    expect(elementsManquants(toutPresent)).toEqual([]);
    expect(actionsInstallation(toutPresent)).toEqual([]);
  });

  it("crée une table absente puis chacune de ses colonnes", () => {
    const actions = actionsInstallation({ ...toutPresent, Connexions: undefined });
    expect(actions[0]).toEqual(["AddTable", "Connexions", []]);
    expect(actions).toHaveLength(1 + TABLE_CONNEXIONS.colonnes.length);
    expect(actions).toContainEqual(["AddColumn", "Connexions", "Email", { type: "Text", isFormula: false, formula: "user.Email" }]);
  });

  it("n'ajoute que la colonne manquante d'une table existante", () => {
    const sansBureau = { ...toutPresent, Agents: toutPresent.Agents!.filter((c) => c !== "Bureau") };
    expect(elementsManquants(sansBureau)).toEqual(["Colonne « Bureau » de la table « Agents »"]);
    const actions = actionsInstallation(sansBureau);
    expect(actions).toHaveLength(1);
    expect(actions[0].slice(0, 3)).toEqual(["AddColumn", "Agents", "Bureau"]);
    expect(JSON.parse((actions[0][3] as { widgetOptions: string }).widgetOptions).choices).toEqual(["1D", "2D", "Division"]);
  });

  it("garde les formules de déclenchement de la table Connexions", () => {
    const formules = TABLE_CONNEXIONS.colonnes.filter((c) => c.formuleCreation).map((c) => [c.id, c.formuleCreation]);
    expect(formules).toEqual([
      ["Email", "user.Email"],
      ["Nom", "user.Name"],
    ]);
    expect(TABLE_AGENTS.colonnes.map((c) => c.id)).toContain("Email");
  });
});
