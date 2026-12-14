/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-51 — Publiposter un document de « Rédiger » (§CHAMP-PUBLIPOSTAGE), les colonnes d'un
 * tableur comme champs (§CHAMP-TABLEUR) et « En faire une variable ? » (§CHAMP-EN-DUR).
 * Données fictives.
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Fiche } from "./annuaire";
import { docxDepuisDocument } from "./exportWord";
import { Destinataire, fusionner, OptionsFusion } from "./publipostage";
import { jetonsDuDocument, texteDuDocument } from "./publipostageEcrit";
import { avecTableur, colonnesChamps, fichesDuTableur, lireTableurDocument, reconnaitreColonnes, TableurDocument } from "./tableurDocument";

const fiche = (x: Partial<Fiche>): Fiche => ({
  cle: "uai:0289901A", categorie: "ecole", nom: "École des Essais", nature: "École élémentaire", statut: "Public", uai: "0289901A", commune: "Villefictive", codeCommune: "28999",
  codePostal: "28000", adresse: ["1 rue de l'Essai"], telephone: "", courriel: "", site: "", lat: null, lon: null, circonscription: "Essai", bassin: "Essai", educationPrioritaire: "",
  options: [], horaires: [], lienOfficiel: "", responsable: { fonction: "Directrice", civilite: "Madame", nom: "Claire Exemple" }, note: "", corrections: {}, recherche: "", ...x,
});
const a = fiche({});
const b = fiche({ cle: "uai:0289902B", uai: "0289902B", nom: "École du Test", commune: "Saint-Exemple", codeCommune: "28998" });
const mairie = fiche({ cle: "mairie:9", categorie: "mairie", uai: "", nom: "Mairie de Saint-Exemple", commune: "Saint-Exemple", codeCommune: "28998", responsable: { fonction: "Maire", civilite: "Monsieur", nom: "Luc Essai" } });
const o: OptionsFusion = { maireAuMasculin: false, date: new Date(2026, 11, 14) };
const dest = (f: Fiche): Destinataire => ({ cle: f.cle, fiche: f, etablissements: f.categorie === "mairie" ? [] : [f] });

const lu = lireTableurDocument("Effectifs", [["RNE", "Effectif", "Nombre de classes", "Commune", ""], ["0289901A", "124", "5", "Villefictive", "x"], ["0289902b", "48", "2", "Saint-Exemple", ""], ["0289999Z", "10", "1", "Ailleurs", ""]]);
const t = (lu as { tableur: TableurDocument }).tableur;

describe("un tableur dans un document", () => {
  it("trouve la colonne d'UAI, garde les colonnes titrées, et laisse à l'annuaire les champs qu'il connaît", () => {
    expect("erreur" in lu).toBe(false);
    expect(t.mode).toBe("uai");
    expect(t.colonnes).toEqual(["RNE", "Effectif", "Nombre de classes", "Commune"]);
    expect(colonnesChamps(t)).toEqual(["RNE", "Effectif", "Nombre de classes"]);
    expect((lu as { dejaConnues: string[] }).dejaConnues).toContain("Commune");
  });

  it("se rattache par la commune faute d'UAI, et refuse un tableau sans clé", () => {
    const c = lireTableurDocument("Communes", [["Commune", "Dotation"], ["saint exemple", "1 200 €"]]);
    expect("tableur" in c && c.tableur.mode).toBe("commune");
    expect("tableur" in c && fichesDuTableur(c.tableur, [a, b, mairie]).fiches.map((f) => f.cle)).toEqual(["mairie:9"]);
    expect("erreur" in lireTableurDocument("X", [["Nom", "Note"], ["Untel", "3"]])).toBe(true);
  });

  it("donne à chaque destinataire les valeurs de sa ligne, UAI en minuscules compris", () => {
    expect(fusionner("«Effectif» élèves, «Nombre de classes» classes", avecTableur(t, dest(a)), o)).toBe("124 élèves, 5 classes");
    expect(fusionner("«Effectif»", avecTableur(t, dest(b)), o)).toBe("48");
    // Sans ligne : le champ reste tel quel, comme un champ inconnu.
    expect(fusionner("«Effectif»", avecTableur(t, dest(fiche({ cle: "uai:0289903C", uai: "0289903C" }))), o)).toBe("«Effectif»");
    const r = fichesDuTableur(t, [a, b, mairie]);
    expect(r.fiches.map((f) => f.cle)).toEqual(["uai:0289901A", "uai:0289902B"]);
    expect(r.introuvables).toEqual(["0289999Z"]);
  });

  it("repère une valeur du tableur écrite en toutes lettres (« En faire une variable ? »)", () => {
    const d = avecTableur(t, dest(a));
    const r = reconnaitreColonnes(["L'école compte 124 élèves.", "Soit 1240 au total."], d.colonnes!, colonnesChamps(t));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ champ: "Effectif", valeur: "124", occurrences: [{ paragraphe: 0, debut: 15, fin: 18 }] });
  });
});

describe("publiposter un document", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "Formule d'appel" } }, { type: "text", text: "," }] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Effectif : " }, { type: "champ", attrs: { jeton: "Effectif" } }] }] }] },
    ],
  };

  it("lit le texte du document, champs compris, pour le courriel et les contrôles", () => {
    expect(texteDuDocument(doc)).toBe("«Formule d'appel»,\n- Effectif : «Effectif»");
    expect(jetonsDuDocument(doc)).toEqual(["Formule d'appel", "Effectif"]);
    const d = avecTableur(t, dest(b));
    expect(texteDuDocument(doc, (j) => fusionner(`«${j}»`, d, o))).toBe("Madame la Directrice,\n- Effectif : 48");
  });

  it("fait un Word d'une lettre par page, chacune avec ses valeurs", () => {
    const lettres = [a, b].map((f) => avecTableur(t, dest(f))).map((d) => (j: string) => fusionner(`«${j}»`, d, o));
    const x = strFromU8(unzipSync(docxDepuisDocument(doc, "Essai", { lettres }))["word/document.xml"]);
    expect(x.match(/<w:br w:type="page"\/>/g)).toHaveLength(1);
    expect(x).toContain(">124</w:t>");
    expect(x).toContain(">48</w:t>");
    expect(x.indexOf(">124<")).toBeLessThan(x.indexOf('w:type="page"'));
  });
});
