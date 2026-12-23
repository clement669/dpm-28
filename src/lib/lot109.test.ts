/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-109 — Version 0.109.0 : « Rapprocher deux tableaux » (§RAPPROCHER). La colonne commune devinée,
 * les écritures voisines proposées et jamais retenues d'office, les formules RECHERCHEX (§FORMULES)
 * recalculées par le moteur (§CALCUL-CONTROLE) et le classeur relu avec ses natures (§CLASSEUR-TYPE).
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { formuleFichier, formuleFrancaise } from "./formules";
import { chercheur, cleCellule, colonneNumerique, devinerPaires, modeParDefaut, probable, Rapport, rapportsParDefaut, rapprocherTableaux } from "./rapprochement";
import { clesDirectes, Demande, feuillesRapprochement, planifier, valeurRapportee } from "./rapprochementClasseur";
import { ligneTitres, Tableau, tableauDe, texteValeur, typerTextes, Valeur } from "./tableauType";
import { controlerFormules } from "../technique/calcul";
import { lireClasseurType } from "../technique/classeurType";
import { classeur } from "../technique/xlsx";
import { outil, outilsPourFichiers } from "./boiteOutils";

const t = (nom: string, titres: string[], ...lignes: Valeur[][]): Tableau => ({ nom, titres, lignes });
const demande = (A: Tableau, B: Tableau, rapports: Rapport[], decisions = {}, siAbsent = "introuvable"): Demande => {
  const paires = devinerPaires(A, B);
  return { A, B, paires, r: rapprocherTableaux(A, B, paires, decisions), rapports, siAbsent };
};

const ECOLES = t("Annuaire", ["Code UAI", "Nom", "Ville", "Effectif", "Ouverture", "Taux"],
  ["0280001A", "Jules Ferry", "Dreux", 120, { n: 45901, format: "dd/mm/yyyy" }, { n: 0.5, format: "0%" }],
  ["0280002B", "Jules Ferry", "Lucé", 85, { n: 45902, format: "dd/mm/yyyy" }, null],
  ["0280003C", "La Vallée", "Châteaudun", 64, null, { n: 0.25, format: "0%" }],
  ["0280004D", "Le Prieuré", "Saint-Prest", null, null, null],
);

describe("0.109.0 — des tableaux qui gardent leurs natures", () => {
  it("trouve la ligne des titres sous un bandeau, même avec des années pour titres", () => {
    expect(ligneTitres([["Extraction du 12 octobre"], ["UAI", "Nom", 2025, 2026], ["0280001A", "A", 1, 2]])).toBe(1);
    expect(ligneTitres([["0280001A", 12], ["0280002B", 14]])).toBe(-1);
  });
  it("retire les colonnes vides et nomme celles sans titre", () => {
    const x = tableauDe({ nom: "F", lignes: [["UAI", null, null, "uai"], ["a", null, 3, "b"], [null, null, null, null]] }, 0);
    expect(x.titres).toEqual(["UAI", "Colonne C", "uai (2)"]);
    expect(x.lignes).toEqual([["a", 3, "b"]]);
  });
  it("rend leurs nombres et leurs dates à un CSV, sans toucher aux codes", () => {
    const l = typerTextes([["Extraction ONDE"], ["CP", "Effectif", "Le", "INE"], ["01000", "12,5", "03/09/2026", "1234567890123456"], ["28000", "7", "04/09/2026", "1234567890123457"]]);
    expect(l[2][0]).toBe("01000");
    expect(l[2][1]).toBe(12.5);
    expect(texteValeur(l[2][2])).toBe("03/09/2026");
    expect(l[2][3]).toBe("1234567890123456");
  });
});

describe("0.109.0 — la colonne commune", () => {
  it("ne se laisse arrêter ni par les accents, ni par Saint, ni par le cedex", () => {
    expect(cleCellule("ST-PREST")).toBe(cleCellule("Saint Prest"));
    expect(cleCellule("CHARTRES CEDEX 02")).toBe("chartres");
    expect(cleCellule(" 0280001a ")).toBe(cleCellule("0280001A"));
    expect(cleCellule({ n: 46000, format: "dd/mm/yyyy" })).toBe(cleCellule(texteValeur({ n: 46000, format: "dd/mm/yyyy" })));
  });
  it("devine l'UAI plutôt que le niveau ou un effectif, quels que soient les titres", () => {
    const A = t("Enquête", ["Niveau", "Établissement", "Réponse"], ["CM2", "0280003C", 64], ["CM2", "0280001A", 85]);
    expect(devinerPaires(A, ECOLES)).toEqual([{ a: 1, b: 0 }]);
  });
  it("ajoute une seconde colonne quand la première désigne plusieurs lignes", () => {
    const A = t("Liste", ["École", "Commune"], ["JULES FERRY", "LUCE"], ["Jules Ferry", "dreux"], ["LA VALLEE", "CHATEAUDUN"]);
    const B = { ...ECOLES, lignes: [...ECOLES.lignes, ["0280005E", "Prévert", "Dreux", 1, null, null], ["0280006F", "Pasteur", "Lucé", 1, null, null]] };
    const paires = devinerPaires(A, B);
    expect(paires).toEqual([{ a: 0, b: 1 }, { a: 1, b: 2 }]);
    const r = rapprocherTableaux(A, B, paires);
    expect(r.lignes).toEqual([[1], [0], [2]]);
    expect(r.autrementEcrites).toBe(3);
  });
  it("ne se contente pas de la commune quand le nom de l'école désigne aussi la ligne", () => {
    const A = t("Enquête", ["École", "Commune"], ["Les Tilleuls", "Chartres"], ["Les Coquelicots", "CHARTRES"], ["Le Bourgg", "Voves"], ["Prévert", "Dreux"]);
    const B = t("Effectifs", ["Ville", "Nom", "Niveau", "Élèves"], ...[["Chartres", "Les Tilleuls"], ["Chartres", "Les Coquelicots"], ["Voves", "Le Bourg"], ["Dreux", "Prévert"]].flatMap((e) => ["CP", "CE1"].map((n) => [...e, n, 12])));
    const paires = devinerPaires(A, B);
    expect(paires).toEqual([{ a: 0, b: 1 }, { a: 1, b: 0 }]);
    const r = rapprocherTableaux(A, B, paires);
    expect(r.lignes).toEqual([[0, 1], [2, 3], [], [6, 7]]);
    // Une clé faite de deux colonnes passe aussi par NB.SI.ENS et FILTRE.
    const d: Demande = { A, B, paires, r, rapports: [{ colonne: 3, mode: "somme" }, { colonne: 2, mode: "liste" }, { nombre: true }], siAbsent: "introuvable" };
    expect(controlerFormules(d).ecarts).toEqual([]);
  });
  it("retrouve un code postal qui a perdu son zéro", () => {
    const A = t("A", ["CP"], ["01000"], ["28000"]);
    const B = t("B", ["Code", "Ville"], [1000, "Bourg"], [28000, "Chartres"]);
    expect(rapprocherTableaux(A, B, devinerPaires(A, B)).lignes).toEqual([[0], [1]]);
  });
  it("ne rapproche jamais deux cases vides", () => {
    const A = t("A", ["Ville"], [null], ["Dreux"]);
    const B = t("B", ["Ville", "N"], [null, 1], ["Dreux", 2]);
    const r = rapprocherTableaux(A, B, [{ a: 0, b: 0 }]);
    expect(r.statuts).toEqual(["vide", "retrouvee"]);
    expect(r.jamaisCitees).toEqual([0]);
  });
});

describe("0.109.0 — les écritures voisines", () => {
  const index = new Map(["chateaudun", "chateauneuf en thymerais", "ecole elementaire jules ferry", "nogent le roi", "nogent le rotrou", "ecole 1", "dupont marie"].map((k, i) => [k, [i]]));
  const c = chercheur(index, ["texte"]);
  it("propose une faute de frappe, un nom retourné", () => {
    expect(probable(c.proches("chateaudin"))?.cle).toBe("chateaudun");
    expect(probable(c.proches("marie dupont"))?.cle).toBe("dupont marie");
  });
  it("une maternelle n'est pas une élémentaire, un numéro n'est pas un autre", () => {
    expect(probable(c.proches("ecole maternelle jules ferry"))).toBeNull();
    expect(c.proches("ecole 2")).toEqual([]);
  });
  it("ne devine jamais un code", () => {
    expect(chercheur(new Map([["0280001a", [0]]]), ["uai"]).proches("0280001b")).toEqual([]);
  });
  it("rien n'est retenu sans validation", () => {
    const A = t("A", ["Ville"], ["Chateaudin"], ["Dreux"]);
    const p = [{ a: 0, b: 2 }];
    expect(rapprocherTableaux(A, ECOLES, p).statuts).toEqual(["introuvable", "retrouvee"]);
    const r = rapprocherTableaux(A, ECOLES, p, { chateaudin: "chateaudun" });
    expect(r.statuts).toEqual(["validee", "retrouvee"]);
    expect(r.lignes[0]).toEqual([2]);
  });
});

describe("0.109.0 — les formules", () => {
  it("la même formule pour le fichier et pour la personne", () => {
    const f = `XLOOKUP($B2,'Annuaire'!$A:$A,'Annuaire'!$F:$F,"IF, rien",0,-1)`;
    expect(formuleFichier(f)).toBe(`_xlfn.XLOOKUP($B2,'Annuaire'!$A:$A,'Annuaire'!$F:$F,"IF, rien",0,-1)`);
    expect(formuleFrancaise(f)).toBe(`=RECHERCHEX($B2;Annuaire!$A:$A;Annuaire!$F:$F;"IF, rien";0;-1)`);
    expect(formuleFrancaise("SUM('Mes écoles'!$A:$A)")).toContain("'Mes écoles'!");
  });
  it("s'appuie sur les colonnes d'origine quand Excel sait les comparer", () => {
    const A = t("A", ["UAI"], ["0280003C"], ["0280009Z"]);
    const d = demande(A, ECOLES, [{ colonne: 1, mode: "premiere" }]);
    expect(clesDirectes(d)).toBe(true);
    expect(planifier(d).formule(d.rapports[0], 2)).toBe(`XLOOKUP($A2,'Annuaire'!$A:$A,'Annuaire'!$B:$B,"introuvable")`);
  });
  it("pose une clé de rapprochement quand les écritures diffèrent", () => {
    const d = demande(t("A", ["Ville"], ["CHATEAUDUN"], ["ST PREST"]), ECOLES, [{ colonne: 3, mode: "premiere" }]);
    expect(clesDirectes(d)).toBe(false);
    const [res, ref] = feuillesRapprochement(d, true);
    expect(res.colonnes[1]).toBe("Clé de rapprochement");
    expect(ref.colonnes[0]).toBe("Clé de rapprochement");
    // Pas d'effectif pour Saint-Prest : la case reste vide, elle n'affiche pas 0.
    expect(valeurRapportee(ECOLES, d.rapports[0], d.r.lignes[1], "introuvable")).toBe("");
  });

  const ELEVES = t("Élèves ONDE", ["Commune", "Poids", "École", "Rang"], ["DREUX", 1.5, "Ferry", "3"], ["dreux", 2, "Prévert", "4"], ["Lucé", 4, "ferry", "10"], ["LUCE", null, "FERRY", "2"], [null, 9, "x", "1"], ["3", 7, "y", "5"], ["*", 8, "z", "6"]);
  const VILLES = t("Villes", ["Ville"], ["Dreux"], ["Luce"], ["Chartres"], [null], ["03"], ["Lucée"], ["*"]);
  const TOUS: Rapport[] = [{ colonne: 1, mode: "premiere" }, { colonne: 1, mode: "derniere" }, { colonne: 1, mode: "somme" }, { colonne: 3, mode: "somme" }, { colonne: 2, mode: "liste" }, { nombre: true }];
  it("somme, dernière, liste et nombre donnent ce que l'outil annonce, recalculés par le moteur", () => {
    for (const absent of ["introuvable", "", "0"]) {
      const d = { ...demande(VILLES, ELEVES, TOUS, { lucee: "luce" }, absent) };
      expect(d.paires).toEqual([{ a: 0, b: 0 }]);
      const c = controlerFormules(d);
      expect(c.ecarts).toEqual([]);
      expect(c.verifiees).toBe(VILLES.lignes.length * TOUS.length);
    }
    const d = demande(VILLES, ELEVES, TOUS, { lucee: "luce" });
    const ligne = (i: number) => d.rapports.map((x) => valeurRapportee(ELEVES, x, d.r.lignes[i], "introuvable"));
    expect(ligne(0)).toEqual([1.5, 2, 3.5, 7, "Ferry ; Prévert", 2]);
    expect(ligne(5)).toEqual([4, "", 4, 12, "ferry", 2]);
    expect(ligne(2)[0]).toBe("introuvable");
  });
  it("de même quand les colonnes d'origine suffisent", () => {
    const A = t("A", ["UAI"], ["0280003C"], ["0280001a"], ["0280009Z"]);
    const d = demande(A, ECOLES, [{ colonne: 3, mode: "premiere" }, { colonne: 4, mode: "premiere" }, { colonne: 5, mode: "derniere" }, { nombre: true }, { colonne: 3, mode: "somme" }, { colonne: 1, mode: "liste" }]);
    expect(clesDirectes(d)).toBe(true);
    expect(controlerFormules(d).ecarts).toEqual([]);
  });
  it("le contrôle voit une formule fausse", () => {
    const d = demande(t("A", ["UAI"], ["0280003C"]), ECOLES, [{ colonne: 3, mode: "premiere" }]);
    d.r.lignes[0] = [0];
    expect(controlerFormules(d).ecarts).toHaveLength(1);
  });
});

describe("0.109.0 — le classeur produit", () => {
  const A = t("A", ["UAI", "Le"], ["0280003C", { n: 46000, format: "dd/mm/yyyy" }], ["0280009Z", null]);
  const d = demande(A, ECOLES, [{ colonne: 1, mode: "premiere" }, { colonne: 5, mode: "premiere" }]);
  it("se relit avec ses natures et ses résultats, sans attendre un recalcul", () => {
    const f = lireClasseurType(classeur(feuillesRapprochement(d, true)));
    expect(f.map((x) => x.nom)).toEqual(["Résultat", "Annuaire", "Introuvables", "Jamais citées"]);
    expect(f[0].lignes[1]).toEqual(["0280003C", { n: 46000, format: "dd/mm/yyyy" }, "La Vallée", { n: 0.25, format: "0%" }, "Retrouvé"]);
    expect(f[0].lignes[2].slice(2)).toEqual(["introuvable", "introuvable", "Introuvable"]);
    expect(f[1].lignes).toHaveLength(5);
  });
  it("porte de vraies formules, au nom qu'Excel attend dans un fichier", () => {
    const xml = strFromU8(unzipSync(classeur(feuillesRapprochement(d, true)))["xl/worksheets/sheet1.xml"]);
    expect(xml).toContain("<f>_xlfn.XLOOKUP($A2,'Annuaire'!$A:$A,'Annuaire'!$B:$B,\"introuvable\")</f>".replace(/"/g, "&quot;"));
    expect(strFromU8(unzipSync(classeur(feuillesRapprochement(d, false)))["xl/worksheets/sheet1.xml"])).not.toContain("<f");
  });
});

describe("0.109.0 — dans la boîte à outils", () => {
  const f = (name: string) => ({ name, type: "" });
  it("se propose pour un ou deux tableaux, pas pour trois", () => {
    expect(outil("rapprocher")?.famille).toBe("listes");
    const ids = (n: number) => outilsPourFichiers(Array.from({ length: n }, (_, i) => f(`${i}.xlsx`))).map((o) => o.id);
    expect(ids(1)).toContain("rapprocher");
    expect(ids(2)[0]).toBe("rapprocher");
    expect(ids(3)).not.toContain("rapprocher");
  });
  it("propose d'office les colonnes que le tableau n'a pas", () => {
    const A = t("A", ["UAI", "Nom"], ["0280003C", "x"]);
    expect(rapportsParDefaut(A, ECOLES, [{ a: 0, b: 0 }]).map((x) => ("colonne" in x ? x.colonne : -1))).toEqual([2, 3, 4, 5]);
    expect(modeParDefaut(ECOLES, 3)).toBe("somme");
    expect(modeParDefaut(t("B", ["INSEE"], [28085], [28218]), 0)).toBe("premiere");
    expect(colonneNumerique(ECOLES, 3)).toBe(true);
    expect(colonneNumerique(ECOLES, 0)).toBe(false);
  });
});
