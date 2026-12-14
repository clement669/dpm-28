/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-52 — Courriers rejoint Rédiger : un courrier devient un document (§COURRIER-VERS-ECRIT),
 * l'adresse du destinataire dans l'en-tête (§ENTETE-ADRESSE), le bloc de signature (§ECRITS-RETRAIT).
 * Données fictives.
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { documentDepuisCourrier } from "./courrierVersEcrit";
import { schemaProcedure } from "./editeurProcedure";
import { docxDepuisDocument } from "./exportWord";
import { MODELES_DOCUMENT } from "./procedures";
import { texteDuDocument } from "./publipostageEcrit";

const resoudreEnTete = () => ({ service: "Service fictif", suivi: ["Affaire suivie par : Agent Fictif"], date: "Villefictive, le 14 décembre 2026", blocMarque: null, mention: "" });

describe("un courrier de Courriers devient un document de Rédiger", () => {
  const doc = documentDepuisCourrier({
    objet: "Rentrée **2027**",
    texte: "«Formule d'appel»,\n\nVotre école «Établissement» accueille **«Effectif»** élèves.\n- premier point\n- second point\n\n«Formule de politesse»",
    signature: "Le directeur académique\nAgent Fictif",
    correspondances: { effectif: "" },
    maireAuMasculin: true,
    choisis: ["uai:0289901A"],
    parCommune: true,
    registre: 12,
  });

  it("garde l'en-tête avec l'adresse, l'objet, les champs, la mise en forme et la signature décalée", () => {
    const n = schemaProcedure().nodeFromJSON(doc);
    expect(n.firstChild?.type.name).toBe("enTete");
    expect(n.firstChild?.attrs.adresse).toBe(true);
    const texte = texteDuDocument(doc as never);
    expect(texte).toContain("Objet : Rentrée 2027");
    expect(texte).toContain("Votre école «Établissement» accueille «Effectif» élèves.");
    expect(texte).toContain("- premier point");
    const signature = (doc.content ?? []).filter((x) => x.attrs?.retrait === 9);
    expect(signature).toHaveLength(2);
  });

  it("reprend les réglages : correspondances, « Madame le Maire », destinataires, courrier par commune, registre", () => {
    expect(doc.attrs?.correspondances).toEqual({ effectif: "" });
    expect(doc.attrs?.publipostage).toMatchObject({ choisis: ["uai:0289901A"], parCommune: true, maireAuMasculin: true, registre: 12 });
  });

  it("écrit l'adresse de chaque destinataire sous la date, et la signature en retrait, dans le Word", () => {
    const adresses: Record<string, string> = { a: "École A\n1 rue Fictive\n28000 VILLEFICTIVE", b: "École B\n2 rue Fictive\n28999 AILLEURS" };
    const lettres = ["a", "b"].map((k) => (j: string) => (j === "Adresse postale" ? adresses[k] : `«${j}»`));
    const x = strFromU8(unzipSync(docxDepuisDocument(doc, "Essai", { lettres, enTete: resoudreEnTete }))["word/document.xml"]);
    expect(x).toContain(">1 rue Fictive</w:t>");
    expect(x).toContain(">28999 AILLEURS</w:t>");
    expect(x).toContain('<w:ind w:left="5102"/>');
  });

  it("propose un modèle « Courrier » valide parmi les documents de départ", () => {
    const m = MODELES_DOCUMENT.find((x) => x.id === "courrier");
    expect(m).toBeDefined();
    expect(() => schemaProcedure().nodeFromJSON(m!.doc)).not.toThrow();
  });
});
