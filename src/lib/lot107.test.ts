/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-107 — Version 0.107.0 : le logiciel par défaut. Les liens mailto: (§MAILTO) et la page d'un
 * fichier ouvert depuis Windows (§FICHIER-OUVERT).
 */
import { describe, expect, it } from "vitest";
import { corpsEnHtml, lireMailto } from "./mailto";
import { lienVers, lireRoute } from "../navigation";
import { largeurPage } from "./largeurPage";

describe("0.107.0 — un lien mailto: devient un message à écrire", () => {
  it("adresses, copie, objet et corps encodés", () => {
    expect(lireMailto("mailto:ecole@exemple.fr,mairie@exemple.fr?cc=ien@exemple.fr&subject=Effectifs%20de%20rentr%C3%A9e&body=Bonjour%2C%0A%0AMerci.")).toEqual({
      a: ["ecole@exemple.fr", "mairie@exemple.fr"],
      cc: ["ien@exemple.fr"],
      cci: [],
      objet: "Effectifs de rentrée",
      corps: "Bonjour,\n\nMerci.",
    });
  });
  it("les adresses mal formées sont écartées, un + reste un +", () => {
    const l = lireMailto("MAILTO:pas-une-adresse?to=prenom+service@exemple.fr&bcc=x@y.fr");
    expect(l?.a).toEqual(["prenom+service@exemple.fr"]);
    expect(l?.cci).toEqual(["x@y.fr"]);
  });
  it("ce qui n'est pas un mailto est refusé", () => {
    expect(lireMailto("https://exemple.fr")).toBeNull();
  });
  it("le corps en paragraphes, échappé", () => {
    expect(corpsEnHtml("Bonjour,\n\n<b>Merci</b>\nà vous")).toBe("<p>Bonjour,</p><p>&lt;b&gt;Merci&lt;/b&gt;<br>à vous</p>");
  });
});

describe("0.107.0 — la page d'un fichier ouvert", () => {
  it("une adresse par jeton, rien d'autre", () => {
    expect(lireRoute("#/ouvert/o12")).toEqual({ page: "ouvert", jeton: "o12" });
    expect(lireRoute("#/ouvert/..%2Fetc").page).toBe("accueil");
    expect(lienVers({ page: "ouvert", jeton: "o3" })).toBe("#/ouvert/o3");
  });
  it("en pleine largeur, pour la visionneuse", () => {
    expect(largeurPage({ page: "ouvert", jeton: "o1" })).toBe("large");
  });
});
