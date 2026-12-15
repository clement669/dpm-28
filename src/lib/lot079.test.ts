import { describe, expect, it } from "vitest";
import { accordPropose, champAuteurPour, changerCasse, estUnMot, jetonAccord, jetonARemplir, selectionConvertible } from "./actionsSelection";
import { lireJeton, type Auteur } from "./publipostage";

const claire: Auteur = { prenom: "Claire", nom: "Martin", fonction: "Cheffe de bureau", telephone: "02 36 15 11 00", courriel: "claire.martin@exemple.fr", bureau: "1D", genre: "Féminin" };

describe("0.79.0 : le clic droit sur une sélection", () => {
  it("fait un champ à remplir des mots choisis", () => {
    expect(jetonARemplir("  date de  naissance ")).toBe("?date de naissance");
    expect(jetonARemplir("[lieu]")).toBe("?lieu");
    const j = lireJeton(jetonARemplir("lieu de naissance"));
    expect(j.sorte).toBe("aRemplir");
    expect(selectionConvertible("un texte\navec deux lignes")).toBe(false);
    expect(selectionConvertible("x".repeat(61))).toBe(false);
  });
  it("rend un mot accordable, depuis le masculin comme depuis le féminin", () => {
    expect(accordPropose("soussigné")).toEqual({ masculin: "soussigné", feminin: "soussignée" });
    expect(accordPropose("Soussignée")).toEqual({ masculin: "Soussigné", feminin: "Soussignée" });
    expect(accordPropose("heureux")).toEqual({ masculin: "heureux", feminin: "heureuse" });
    const j = lireJeton(jetonAccord(accordPropose("né")));
    expect(j.sorte).toBe("accord");
    expect(estUnMot("né")).toBe(true);
    expect(estUnMot("je soussigné")).toBe(false);
  });
  it("reconnaît une coordonnée de l'auteur", () => {
    expect(champAuteurPour("Claire MARTIN", claire)).toBe("Mon nom complet");
    expect(champAuteurPour("MARTIN Claire", claire)).toBe("Mon nom complet");
    expect(champAuteurPour("claire.martin@exemple.fr", claire)).toBe("Mon courriel");
    expect(champAuteurPour("Jean", claire)).toBeNull();
  });
  it("change la casse", () => {
    expect(changerCasse("Martin", "majuscules")).toBe("MARTIN");
    expect(changerCasse("ÉCOLE DE CHARTRES", "phrase")).toBe("École de chartres");
  });
});

import { traitsDuModele } from "../components/GestionModeles";
describe("0.81.0 : la carte d'un modèle", () => {
  it("dit ce que le modèle contient", () => {
    const doc = { type: "doc", content: [{ type: "enTete" }, { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "?date" } }, { type: "champ", attrs: { jeton: "?date" } }, { type: "champ", attrs: { jeton: "@née|né" } }] }, { type: "signature", attrs: { email: "" } }] };
    expect(traitsDuModele(doc)).toEqual({ aRemplir: 1, accords: 1, zoneSignature: true, enTete: true });
  });
});
