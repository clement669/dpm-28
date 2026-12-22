/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-95 — Version 0.95.0 : enchaîner les outils (§BOITE-ENSUITE) et les recettes (§BOITE-RECETTES).
 * Données fictives uniquement.
 */
import { describe, expect, it } from "vitest";
import { lireRecettes, MAX_RECETTES, outilsApres, recettesPourFichiers } from "./boiteOutils";
import { ecrireParametres, lireParametres, PARAMETRES_PAR_DEFAUT } from "./parametres";

const pdf = { name: "note.pdf", type: "application/pdf" };
const image = { name: "photo.jpg", type: "image/jpeg" };

describe("ensuite, sans télécharger (§BOITE-ENSUITE)", () => {
  it("après un outil PDF : les outils qui prennent un PDF, sauf lui, les enchaînements courants d'abord", () => {
    const ids = outilsApres(pdf, "photos").map((o) => o.id);
    // 0.97.0 : « Améliorer un scan » passe en tête (§BOITE-AMELIORER).
    // 0.98.0 : puis « Remettre le drapeau en couleurs » (§BOITE-DRAPEAU).
    expect(ids.slice(0, 5)).toEqual(["ameliorer", "drapeau", "cherchable", "alleger", "annoter"]);
    expect(ids).not.toContain("photos");
    expect(ids.length).toBeLessThanOrEqual(8);
    expect(outilsApres(pdf, "alleger").map((o) => o.id)).not.toContain("alleger");
  });
  it("après une image : les outils d'image", () => {
    const ids = outilsApres(image, "signature").map((o) => o.id);
    expect(ids).toContain("image-reduire");
    expect(ids).not.toContain("alleger");
  });
});

describe("les recettes (§BOITE-RECETTES)", () => {
  it("lues prudemment : des outils connus, deux au moins, douze au plus", () => {
    const r = lireRecettes([
      { id: "a", nom: "  Scan pour envoi ", outils: ["photos", "cherchable", "alleger"] },
      { id: "b", nom: "Une seule", outils: ["alleger"] },
      { id: "c", nom: "", outils: ["alleger", "inconnu", "annoter"] },
      "n'importe quoi",
    ]);
    expect(r).toEqual([
      { id: "a", nom: "Scan pour envoi", outils: ["photos", "cherchable", "alleger"] },
      { id: "c", nom: "Recette", outils: ["alleger", "annoter"] },
    ]);
    expect(lireRecettes(Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, nom: "x", outils: ["alleger", "annoter"] })))).toHaveLength(MAX_RECETTES);
  });
  it("proposées pour un fichier quand leur premier outil le prend", () => {
    const recettes = lireRecettes([{ id: "a", nom: "PDF", outils: ["alleger", "annoter"] }, { id: "b", nom: "Image", outils: ["image-reduire", "zip"] }]);
    expect(recettesPourFichiers(recettes, [pdf]).map((r) => r.id)).toEqual(["a"]);
    expect(recettesPourFichiers(recettes, [image]).map((r) => r.id)).toEqual(["b"]);
    expect(recettesPourFichiers(recettes, [])).toEqual([]);
  });
  it("retenues dans mes réglages", () => {
    expect(PARAMETRES_PAR_DEFAUT.recettes).toEqual([]);
    const p = { ...PARAMETRES_PAR_DEFAUT, recettes: [{ id: "a", nom: "Copie allégée", outils: ["alleger", "annoter"] }] };
    expect(lireParametres(ecrireParametres(p)).recettes).toEqual(p.recettes);
  });
});
