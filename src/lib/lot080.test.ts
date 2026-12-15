/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-80 — Version 0.80.0 (lot 23) : la sectorisation des rues du Département (§SECTO-RUES).
 * Rues et collèges inventés.
 */
import { describe, expect, it } from "vitest";
import {
  RegleRue, bornes, changements, chercherCollege, cleVoie, couvre, decouperAdresse, developperType, lignesBase, lireFichierDepartement, lireNumero, numerosEnClair, reglesDuFichier,
} from "./sectoRues";

const ENTETES = ["Commune Insee", "Codepostal", "Lieu Dit Boite Postale", "Libelle Commune", "Type et Libelle de voie", "Num début voie", "Num fin voie", "Parité voie", "Code école", "Ecole de secteur", "code etablissement", "collège de secteur  rentrée 2026", "NOUVELLE SECTORISATION 2027"];
const l = (insee: string, com: string, voie: string, d: string, f: string, p: string, ecole: string, a: string, b: string) => [insee, insee ? "28999" : "", "", com, voie, d, f, p, "", ecole, "", a, b];
const FEUILLE = {
  nom: "Valbourg",
  lignes: [
    ENTETES,
    l("28999", "Valbourg", "R DES TILLEULS", "1", "999", "Les deux", "LES ORMES", "VALBOURG_JEAN ROSTAND", "VALBOURG_JEAN ROSTAND"),
    l("28999", "Valbourg", "AV DU GENERAL MARTIN", "1", "35", "Impair", "LES ORMES", "VALBOURG_JEAN ROSTAND", "VALBOURG_LES SABLES"),
    l("28999", "Valbourg", "AV DU GENERAL MARTIN", "37", "89", "impair", "LES ORMES", "VALBOURG_JEAN ROSTAND", "VALBOURG_JEAN ROSTAND"),
    l("28999", "Valbourg", "AV DU GENERAL MARTIN", "2", "998", "Pair", "LES ORMES", "VALBOURG_JEAN ROSTAND", "VALBOURG_JEAN ROSTAND"),
    l("28999", "Valbourg", "LA BOISSELLE", "1", "99", "Les deux", "LES ORMES", "VALBOURG_LES SABLES", "VALBOURG_LES SABLES"),
    l("28999", "Valbourg", "R DE LA PAIX", "1", "37 bis", "Les deux", "LES ORMES", "VALBOURG_LES SABLES", ""),
    l("", "", "R DES TILLEULS", "1", "999", "Les deux", "LES ORMES", "VALBOURG_JEAN ROSTAND", "VALBOURG_JEAN ROSTAND"),
    l("", "", "", "", "", "", "", "", ""),
  ],
};

const regle = (o: Partial<RegleRue>): RegleRue => ({ id: 0, rentree: 2027, codeCommune: "28999", commune: "Valbourg", codePostal: "28999", voie: "", debut: "1", fin: "999", parite: "PI", ecole: "", college: "", uaiCollege: "", fichier: "", importeLe: 0, ...o });

describe("0.80.0 — lecture du fichier du Département", () => {
  const f = lireFichierDepartement([{ nom: "Vide", lignes: [["rien"]] }, FEUILLE])!;
  it("reconnaît la feuille, ses colonnes et les rentrées des colonnes de collège", () => {
    expect(f.feuille).toBe("Valbourg");
    expect(f.roles).toMatchObject({ insee: 0, cp: 1, lieu: 2, commune: 3, voie: 4, debut: 5, fin: 6, parite: 7, ecole: 9 });
    expect(f.colonnes.map((c) => [c.index, c.rentree])).toEqual([[11, 2026], [12, 2027]]);
  });
  it("tire les portions d'une colonne : types développés, libellés sans commune, lignes sans commune ni collège", () => {
    const r = reglesDuFichier(f, 12);
    expect(r.regles.map((x) => x.voie)).toEqual(["RUE DES TILLEULS", "AVENUE DU GENERAL MARTIN", "AVENUE DU GENERAL MARTIN", "AVENUE DU GENERAL MARTIN", "LA BOISSELLE", "RUE DES TILLEULS"]);
    expect(r.regles[1]).toMatchObject({ college: "LES SABLES", parite: "I", debut: "1", fin: "35", ecole: "LES ORMES" });
    expect(r.sansCollege).toEqual([{ ligne: 7, voie: "RUE DE LA PAIX" }]);
    expect(r.communeDeduite).toEqual([8]);
    expect(r.regles[5]).toMatchObject({ commune: "Valbourg", codeCommune: "28999", codePostal: "28999" });
    expect([...r.libelles.keys()]).toEqual(["VALBOURG_JEAN ROSTAND", "VALBOURG_LES SABLES"]);
  });
  it("garde la commune dans le libellé quand deux communes ont un collège de même nom", () => {
    const g = { ...FEUILLE, lignes: [ENTETES, l("1", "A", "R X", "", "", "", "", "A_JEAN MOULIN", ""), l("2", "B", "R Y", "", "", "", "", "B_JEAN MOULIN", "")] };
    expect(reglesDuFichier(lireFichierDepartement([g])!, 11).regles.map((x) => x.college)).toEqual(["JEAN MOULIN (A)", "JEAN MOULIN (B)"]);
  });
});

describe("0.80.0 — voies, numéros, parité", () => {
  it("développe les abréviations et reconnaît une voie quelle que soit son écriture", () => {
    expect(developperType("HAM. DE LA FORGE")).toBe("HAMEAU DE LA FORGE");
    expect(cleVoie("R D'ALSACE")).toBe(cleVoie("ALSACE (rue d')"));
    expect(cleVoie("AVENUE DU GENERAL MARTIN")).toBe(cleVoie("AV DU GAL MARTIN"));
    expect(cleVoie("LIEU LA BOISSELLE", true)).toBe(cleVoie("LA BOISSELLE", true));
    expect(cleVoie("LIEU LA BOISSELLE")).not.toBe(cleVoie("LA BOISSELLE"));
  });
  it("lit les numéros, les bornes et la parité", () => {
    expect(lireNumero("37 bis")).toEqual({ n: 37, suffixe: "B" });
    expect(bornes({ debut: "1", fin: "9999" }).touteLaVoie).toBe(true);
    expect(couvre({ debut: "1", fin: "35", parite: "I" }, 13)).toBe(true);
    expect(couvre({ debut: "1", fin: "35", parite: "I" }, 14)).toBe(false);
    expect(numerosEnClair({ debut: "37", fin: "999", parite: "I" })).toBe("à partir du 37, impairs");
    expect(numerosEnClair({ debut: "1", fin: "998", parite: "P" })).toBe("pairs");
    expect(decouperAdresse("12 bis r des Tilleuls")).toEqual({ numero: 12, voie: "RUE DES TILLEULS" });
    expect(decouperAdresse("4B R DES TILLEULS")).toEqual({ numero: 4, voie: "RUE DES TILLEULS" });
  });
});

describe("0.80.0 — le collège d'une adresse", () => {
  const rs = [
    regle({ voie: "RUE DES TILLEULS", college: "JEAN ROSTAND", uaiCollege: "0289901A" }),
    regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "1", fin: "35", parite: "I", college: "LES SABLES", uaiCollege: "0289902B" }),
    regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "37", fin: "89", parite: "I", college: "JEAN ROSTAND", uaiCollege: "0289901A" }),
    regle({ voie: "AVENUE DU GENERAL MARTIN", debut: "2", fin: "998", parite: "P", college: "JEAN ROSTAND", uaiCollege: "0289901A" }),
    regle({ voie: "LA BOISSELLE", debut: "1", fin: "99", college: "LES SABLES", uaiCollege: "0289902B" }),
  ];
  it("trouve la portion qui couvre le numéro et sa parité", () => {
    expect(chercherCollege(rs, "VALBOURG", "15 av du General Martin")).toMatchObject({ statut: "trouve", colleges: [{ uai: "0289902B" }] });
    expect(chercherCollege(rs, "Valbourg", "16 avenue du général Martin").colleges).toEqual([{ college: "JEAN ROSTAND", uai: "0289901A" }]);
    expect(chercherCollege(rs, "Valbourg", "rue des Tilleuls").statut).toBe("trouve");
  });
  it("dit ambiguë une adresse sans numéro sur une voie partagée", () => {
    expect(chercherCollege(rs, "Valbourg", "avenue du General Martin")).toMatchObject({ statut: "ambigu" });
  });
  it("rapproche une autre écriture ou une faute de frappe, sans la donner pour sûre", () => {
    expect(chercherCollege(rs, "Valbourg", "Lieu-dit la Boisselle")).toMatchObject({ statut: "approche", voieRapprochee: "LA BOISSELLE" });
    expect(chercherCollege(rs, "Valbourg", "3 rue des Tileuls")).toMatchObject({ statut: "approche", colleges: [{ uai: "0289901A" }] });
    expect(chercherCollege(rs, "Valbourg", "3 rue Inconnue").statut).toBe("introuvable");
    expect(chercherCollege(rs, "Ailleurs", "3 rue des Tilleuls").statut).toBe("hors");
  });
});

describe("0.80.0 — changements et Base de Secto", () => {
  const a = [regle({ voie: "RUE DES TILLEULS", college: "JEAN ROSTAND" }), regle({ voie: "RUE BASSE", college: "JEAN ROSTAND" })];
  const b = [regle({ voie: "R DES TILLEULS", college: "LES SABLES" }), regle({ voie: "RUE BASSE", college: "JEAN ROSTAND" }), regle({ commune: "Autre", voie: "RUE HAUTE", college: "X" })];
  it("liste les voies qui changent de collège, dans les communes présentes des deux côtés", () => {
    expect(changements(a, b)).toEqual([{ commune: "Valbourg", voie: "R DES TILLEULS", avant: ["JEAN ROSTAND"], apres: ["LES SABLES"] }]);
  });
  it("écrit la Base : une ligne par voie entière, une par portion sinon", () => {
    const rs = [
      regle({ voie: "RUE BASSE", debut: "1", fin: "13", college: "LES SABLES" }),
      regle({ voie: "RUE BASSE", debut: "14", fin: "999", college: "LES SABLES" }),
      regle({ voie: "RUE DE LA PAIX", debut: "1", fin: "37 bis", parite: "I", college: "LES SABLES" }),
      regle({ voie: "RUE DE LA PAIX", debut: "2", fin: "998", parite: "P", college: "JEAN ROSTAND" }),
      regle({ voie: "RUE DE LA PAIX", debut: "39", fin: "999", parite: "PI", college: "JEAN ROSTAND" }),
    ];
    expect(lignesBase(rs)).toEqual([
      ["LES SABLES", "Valbourg", "28999", "RUE BASSE"],
      ["LES SABLES", "Valbourg", "28999", "RUE DE LA PAIX (du 1 au 37B I)"],
      ["JEAN ROSTAND", "Valbourg", "28999", "RUE DE LA PAIX (Pairs)"],
      ["JEAN ROSTAND", "Valbourg", "28999", "RUE DE LA PAIX (du 39 au 999 PI)"],
    ]);
  });
});
