/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-108 — Version 0.108.0 (lot 23) : affecter les élèves d'après la sectorisation des rues
 * (§SECTO-ELEVES). Élèves, rues et collèges inventés.
 */
import { describe, expect, it } from "vitest";
import { RegleRue } from "./sectoRues";
import { affecterEleve, appliquerChoixEleves, bilan, casDouteux, choisirAdresse, cleAdresse, EleveLu, indexer, lireExtractionEleves, lireNiveau } from "./sectoEleves";

const regle = (o: Partial<RegleRue>): RegleRue => ({ id: 0, rentree: 2027, codeCommune: "28999", commune: "Valbourg", codePostal: "28999", voie: "", debut: "1", fin: "999", parite: "PI", ecole: "", college: "", uaiCollege: "", fichier: "", importeLe: 0, ...o });
const ROSTAND = { college: "JEAN ROSTAND", uaiCollege: "0289991A" };
const SABLES = { college: "LES SABLES", uaiCollege: "0289992B" };
const REGLES = [
  regle({ voie: "RUE DES TILLEULS", ...ROSTAND }),
  regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "1", fin: "35", parite: "I", ...SABLES }),
  regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "37", fin: "999", parite: "I", ...ROSTAND }),
  regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "2", fin: "998", parite: "P", ...ROSTAND }),
  regle({ voie: "RUE DES COQUELICOTS", ...SABLES }),
];
const SECTEURS = [
  { codeCommune: "28998", commune: "Hautbois", college: "JEAN ROSTAND", uai: "0289991A" },
  { codeCommune: "28997", commune: "Partage", college: "JEAN ROSTAND", uai: "0289991A" },
  { codeCommune: "28997", commune: "Partage", college: "LES SABLES", uai: "0289992B" },
];
const ix = (o: Partial<Parameters<typeof indexer>[0]> = {}) => indexer({ regles: REGLES, secteurs: SECTEURS, corrections: [], choix: [], ...o });
const eleve = (adresses: [string, string, string?, boolean?][], niveau: EleveLu["niveau"] = "CM2", cle = "INE 1"): EleveLu => ({
  cle, niveau, uaiEcole: "", ecole: "",
  adresses: adresses.map(([adresse, commune, codePostal = "28999", legal = true]) => ({ adresse, commune, codePostal, legal })),
});

describe("0.108.0 — l'extraction des élèves", () => {
  const ENTETE = ["INE", "Nom", "Prénom", "Date naissance", "Niveau", "Code UAI", "Appellations officielles", "Code postal", "Commune", "Niveau responsabilité", "Ligne 2", "Ligne 3", "Ligne 4", "Ligne 5", "Code postal", "Commune responsable"];
  const lignes = [
    ["Extraction des élèves"], [], [],
    ENTETE,
    ["111", "MARTIN", "Léa", "01/02/2016", "CM2", "0289000X", "ECOLE DES ORMES", "28999", "VALBOURG", "Représentant légal", "", "", "12 rue des Tilleuls", "", "28999", "VALBOURG"],
    ["111", "MARTIN", "Léa", "01/02/2016", "CM2", "0289000X", "ECOLE DES ORMES", "28999", "VALBOURG", "Personne à contacter", "", "", "3 rue de Paris", "", "75000", "PARIS"],
    ["222", "DURAND", "Léo", "03/04/2016", "CM1 - Cours moyen 1re année", "0289000X", "ECOLE DES ORMES", "28999", "VALBOURG", "Représentant légal", "Bat. B", "4 av du gal Martin", "Appt 12", "", "28999", "VALBOURG"],
    ["333", "PETIT", "Ana", "05/06/2017", "CE1", "0289000X", "ECOLE DES ORMES", "28999", "VALBOURG", "Représentant légal", "", "", "1 rue des Tilleuls", "", "28999", "VALBOURG"],
    ["", "NOEL", "Tom", "07/08/2016", "CM2", "0289000X", "ECOLE DES ORMES", "28999", "VALBOURG", "Représentant légal", "", "", "inconnu", "", "28999", "VALBOURG"],
  ];
  const x = lireExtractionEleves([{ nom: "Feuille1", lignes }])!;

  it("reconnaît les colonnes, garde CM2, CM1, CE2 et regroupe les responsables d'un même élève", () => {
    expect(x.communeEcole).toBe(false);
    expect(x.eleves.map((e) => [e.cle, e.niveau])).toEqual([["INE 111", "CM2"], ["INE 222", "CM1"], ["NPD NOEL|TOM|07 08 2016", "CM2"]]);
    expect(x.autresNiveaux).toBe(1);
    // Le code postal de l'élève est celui qui précède « Commune responsable », pas celui de l'école.
    expect(x.eleves[0].adresses).toEqual([
      { adresse: "12 rue des Tilleuls", codePostal: "28999", commune: "VALBOURG", legal: true },
      { adresse: "3 rue de Paris", codePostal: "75000", commune: "PARIS", legal: false },
    ]);
    // Ligne 4 n'est qu'un complément : la voie est prise en ligne 3 ; « inconnu » ne compte pas.
    expect(x.eleves[1].adresses[0].adresse).toBe("4 av du gal Martin");
    expect(x.eleves[2].adresses).toEqual([]);
  });

  it("lit les niveaux et choisit l'adresse entre les lignes 2 à 5", () => {
    expect(["CM2", "cm 2", "Cours moyen 2", "CM1", "CE2 ", "CE1", "CP"].map(lireNiveau)).toEqual(["CM2", "CM2", "CM2", "CM1", "CE2", null, null]);
    expect(choisirAdresse("", "", "12 rue des Lilas", "")).toBe("12 rue des Lilas");
    expect(choisirAdresse("Résidence les Pins", "", "12", "")).toBe("12 Résidence les Pins");
    expect(choisirAdresse("", "", "Appt 3", "La Boisselle")).toBe("Appt 3");
    expect(choisirAdresse("", "chez M. X", "Appt 3", "8 chemin vert")).toBe("8 chemin vert");
  });
});

describe("0.108.0 — le collège d'un élève", () => {
  it("par la rue, par une voie rapprochée, par la commune, ou hors sectorisation", () => {
    const i = ix();
    expect(affecterEleve(i, eleve([["12 rue des Tilleuls", "VALBOURG"]]))).toMatchObject({ issue: "rue", college: { uai: "0289991A" } });
    expect(affecterEleve(i, eleve([["15 av du general martin", "Valbourg"]]))).toMatchObject({ issue: "rue", college: { uai: "0289992B" } });
    expect(affecterEleve(i, eleve([["3 rue des Coquelicot", "Valbourg"]]))).toMatchObject({ issue: "approche", college: { uai: "0289992B" } });
    expect(affecterEleve(i, eleve([["1 place du Marché", "HAUTBOIS"]]))).toMatchObject({ issue: "commune", college: { uai: "0289991A" } });
    expect(affecterEleve(i, eleve([["1 place du Marché", "PARTAGE"]])).issue).toBe("hors");
    expect(affecterEleve(i, eleve([["avenue du général Martin", "Valbourg"]])).issue).toBe("ambigu");
    expect(affecterEleve(i, eleve([["9 impasse Perdue", "Valbourg"]])).issue).toBe("introuvable");
    expect(affecterEleve(i, eleve([])).issue).toBe("sansAdresse");
  });

  it("plusieurs adresses : représentants légaux d'abord, la seule trouvée, la seule d'Eure-et-Loir, sinon un cas douteux", () => {
    const i = ix();
    expect(affecterEleve(i, eleve([["12 rue des Tilleuls", "Valbourg"], ["3 rue des Coquelicots", "Valbourg", "28999", false]]))).toMatchObject({ issue: "rue", college: { uai: "0289991A" } });
    expect(affecterEleve(i, eleve([["12 rue des Tilleuls", "Valbourg"], ["9 impasse Perdue", "Valbourg"]]))).toMatchObject({ issue: "rue", college: { uai: "0289991A" } });
    expect(affecterEleve(i, eleve([["12 rue des Tilleuls", "Valbourg"], ["12 R. DES TILLEULS", "VALBOURG"]]))).toMatchObject({ issue: "rue" });
    expect(affecterEleve(i, eleve([["12 rue des Tilleuls", "Valbourg"], ["3 rue de Paris", "Paris", "75000"]]))).toMatchObject({ issue: "rue", college: { uai: "0289991A" } });
    const deux = affecterEleve(i, eleve([["12 rue des Tilleuls", "Valbourg"], ["3 rue des Coquelicots", "Valbourg"]]));
    expect(deux.issue).toBe("plusieurs");
    const tranche = appliquerChoixEleves([deux], new Map([["E:INE 1", { college: "LES SABLES", uai: "0289992B" }]]));
    expect(tranche[0]).toMatchObject({ issue: "choix", college: { uai: "0289992B" } });
  });

  it("applique les corrections de voie (partagées) et les choix d'adresse (du poste)", () => {
    const i = ix({
      corrections: [{ id: 1, commune: "VALBOURG", saisie: "IMPASSE PERDUE", voie: "RUE DES COQUELICOTS" }],
      choix: [{ cle: cleAdresse("Valbourg", "avenue du général Martin"), college: "JEAN ROSTAND", uai: "0289991A", rentree: 2027 }],
    });
    expect(affecterEleve(i, eleve([["9 imp perdue", "Valbourg"]]))).toMatchObject({ issue: "choix", college: { uai: "0289992B" } });
    expect(affecterEleve(i, eleve([["Avenue du General Martin", "VALBOURG"]]))).toMatchObject({ issue: "choix", college: { uai: "0289991A" } });
  });
});

describe("0.108.0 — bilan et cas douteux", () => {
  const i = ix();
  const affectations = [
    eleve([["12 rue des Tilleuls", "Valbourg"]], "CM2", "a"),
    eleve([["14 rue des Tilleuls", "Valbourg"]], "CM1", "b"),
    eleve([["1 place du Marché", "Hautbois"]], "CM2", "c"),
    eleve([["1 place du Marché", "Partage"]], "CM2", "d"),
    eleve([["avenue du général Martin", "Valbourg"]], "CM2", "e"),
    eleve([["Avenue du General Martin", "VALBOURG"]], "CE2", "f"),
    eleve([["9 impasse Perdue", "Valbourg"]], "CM2", "g"),
  ].map((e) => affecterEleve(i, e));

  it("compte par collège et par rentrée des 6e, signale un compte incomplet et ce qui reste à trancher", () => {
    const b = bilan(affectations, 2027, i);
    const rostand = b.find((x) => x.uai === "0289991A")!;
    expect([...rostand.parRentree]).toEqual([[2027, 2], [2028, 1]]);
    // « Partage » (secteur partagé, sans sectorisation des rues) a un élève non placé : Jean Rostand est incomplet.
    expect(rostand.incomplet).toEqual(["Partage"]);
    expect(rostand.aTrancher).toBe(2);
    expect(b.find((x) => x.uai === "0289992B")).toMatchObject({ incomplet: ["Partage"], aTrancher: 2 });
  });

  it("regroupe les cas douteux par adresse et propose des voies proches", () => {
    const c = casDouteux(affectations, i);
    expect(c.map((x) => [x.issue, x.eleves])).toEqual([["ambigu", 2], ["introuvable", 1]]);
    expect(c[0].colleges.map((x) => x.college).sort()).toEqual(["JEAN ROSTAND", "LES SABLES"]);
    expect(casDouteux([affecterEleve(i, eleve([["9 rue des Coquelicotiers", "Valbourg"]]))], i)[0].voiesProches).toEqual([]);
    expect(casDouteux([affecterEleve(i, eleve([["9 sentier des Coquelicots fanés", "Valbourg"]]))], i)[0].voiesProches).toEqual(["RUE DES COQUELICOTS"]);
  });
});
