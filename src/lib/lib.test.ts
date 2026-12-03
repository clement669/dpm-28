/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-SOCLE — Tests du socle : sessions, connexions périmées, agents, absence de ressources extérieures.
 */
import { describe, expect, it } from "vitest";
import { decouperNom, initiales, trouverAgent, versAgent } from "./agents";
import { enLignes } from "./colonnes";
import { ressourcesExternes } from "./diagnostic";
import { connexionsPerimees, DUREE_VIE_SESSION_S } from "./session";

describe("enLignes", () => {
  it("transforme une table en colonnes en lignes", () => {
    expect(enLignes({ id: [1, 2], Email: ["a@x.fr", "b@x.fr"] })).toEqual([
      { id: 1, Email: "a@x.fr" },
      { id: 2, Email: "b@x.fr" },
    ]);
  });
  it("supporte une table vide ou absente", () => {
    expect(enLignes({ id: [], Email: [] })).toEqual([]);
    expect(enLignes(null)).toEqual([]);
  });
});

describe("connexionsPerimees", () => {
  const maintenant = 1_000_000;
  it("garde les connexions récentes et retire les anciennes ou sans signal", () => {
    const lignes = [
      { id: 1, DernierSignal: maintenant - 60 },
      { id: 2, DernierSignal: maintenant - DUREE_VIE_SESSION_S - 1 },
      { id: 3, DernierSignal: null },
      { id: 4, DernierSignal: maintenant - DUREE_VIE_SESSION_S },
    ];
    expect(connexionsPerimees(lignes, maintenant)).toEqual([2, 3]);
  });
});

describe("agents", () => {
  const agents = [
    versAgent({ id: 1, Email: "Clement.Gagnot@ac-orleans-tours.fr", Prenom: "Clément", Nom: "Gagnot", Role: "Agent", Bureau: ["L", "2D"], Actif: true }),
  ];
  it("trouve un agent sans tenir compte de la casse ni des espaces", () => {
    expect(trouverAgent(agents, " clement.gagnot@ac-orleans-tours.fr ")?.id).toBe(1);
    expect(trouverAgent(agents, "autre@ac-orleans-tours.fr")).toBeUndefined();
    expect(trouverAgent(agents, "")).toBeUndefined();
  });
  it("calcule des initiales lisibles", () => {
    expect(initiales("Clément Gagnot")).toBe("CG");
    expect(initiales("Marie-Anne de La Tour")).toBe("MT");
    expect(initiales("", "jean.dupont@x.fr")).toBe("JD");
    expect(initiales("", "")).toBe("?");
  });
  it("lit les bureaux en choix multiple", () => {
    expect(agents[0].bureaux).toEqual(["2D"]);
  });
  it("découpe un nom complet", () => {
    expect(decouperNom("Clément Gagnot")).toEqual({ prenom: "Clément", nom: "Gagnot" });
    expect(decouperNom("Jean de La Fontaine")).toEqual({ prenom: "Jean", nom: "de La Fontaine" });
    expect(decouperNom("")).toEqual({ prenom: "", nom: "" });
  });
});

describe("ressourcesExternes", () => {
  it("ne signale que les ressources d'une autre origine", () => {
    const origine = "https://clement669.github.io";
    expect(
      ressourcesExternes(
        [
          "https://clement669.github.io/dpm-28/assets/Marianne-Regular.woff2",
          "data:image/svg+xml;base64,AAA",
          "https://cdn.exemple.fr/police.woff2",
        ],
        origine,
      ),
    ).toEqual(["https://cdn.exemple.fr/police.woff2"]);
  });
});
