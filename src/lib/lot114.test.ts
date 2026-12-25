/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-114 — Version 0.114.0 : les tableaux (noms, formules, extension, total, colonnes déplacées) et les
 * rabats de colonnes, à l'écran comme dans un fichier Excel.
 */
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { Atelier } from "./classeur/atelier";
import { ecrireOds } from "./classeur/ecrireOds";
import { ecrireXlsx } from "./classeur/ecrireXlsx";
import { versFrancais } from "./classeur/jetons";
import { lireXlsx } from "./classeur/lireXlsx";
import { classeurVide } from "./classeur/modele";
import { allureTableau, renommerDans, titresAuDessus } from "./classeur/objetTableau";
import { cle, lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";

const ouvrir = () => new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
const a1 = (a: string) => lirePlage(a)!;
const choisir = (s: Session, a: string) => s.choisirPlage(a1(a));
const ecrire = (s: Session, a: string, t: string) => (choisir(s, a), s.ecrire(t));
const lire = (s: Session, a: string) => s.f.cel.get(cle(a1(a).l1, a1(a).c1))?.v;
const formule = (s: Session, a: string) => {
  const f = s.f.cel.get(cle(a1(a).l1, a1(a).c1))?.f;
  return f === undefined ? undefined : versFrancais(f);
};
/** Quatre écoles fictives : école, élèves, classes. */
const ecoles = (enTableau = true) => {
  const s = ouvrir();
  [["École", "Élèves", "Classes"], ["Les Tilleuls", "120", "5"], ["Jules-Ferry", "80", "4"], ["Le Bourg", "60", "3"]].forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
  choisir(s, "A1");
  if (enTableau) s.creerTableau();
  return s;
};

describe("0.114.0 — créer un tableau", () => {
  it("se propose quand un titre surmonte des valeurs, et se laisse écarter", () => {
    const s = ecoles(false);
    choisir(s, "B3");
    expect(s.proposition).toEqual(a1("A1:C4"));
    s.ecarterProposition(s.proposition!);
    expect(s.proposition).toBeNull();
    choisir(s, "F9");
    expect(s.proposition).toBeNull();
    const une = ouvrir();
    ["Élèves", "12", "15", "18"].forEach((t, l) => (une.choisir({ l, c: 1 }), une.ecrire(t)));
    choisir(une, "B2");
    expect(une.proposition).toEqual(a1("B1:B4"));
  });
  it("nomme les colonnes, évite les doublons et les titres vides", () => {
    const s = ecoles();
    expect(s.objet?.colonnes.map((x) => x.nom)).toEqual(["École", "Élèves", "Classes"]);
    expect(allureTableau(s.f.tableaux, 0, 0)).toMatchObject({ fond: "000091", coul: "FFFFFF" });
    ecrire(s, "C1", "Élèves");
    expect(lire(s, "C1")).toBe("Élèves2");
    choisir(s, "C1");
    s.effacer();
    expect(lire(s, "C1")).toBe("Colonne1");
    s.annuler();
    expect(s.objet?.colonnes[2].nom).toBe("Élèves2");
  });
  it("reprend le total déjà écrit sous les données", () => {
    const s = ecoles(false);
    ecrire(s, "A5", "Total");
    ecrire(s, "B5", "=SOMME(B2:B4)");
    choisir(s, "B2");
    s.creerTableau(s.proposition!);
    expect([s.objet?.plage, s.objet?.totaux, formule(s, "B5"), lire(s, "B5")]).toEqual([a1("A1:C5"), true, "=SOUS.TOTAL(109;[Élèves])", 260]);
  });
  it("ajoute une ligne de titres quand il n'y en a pas", () => {
    const s = ouvrir();
    ["12", "15", "18"].forEach((t, l) => (s.choisir({ l, c: 0 }), s.ecrire(t)));
    choisir(s, "A1:A3");
    s.creerTableau();
    expect([lire(s, "A1"), lire(s, "A2"), s.f.tableaux[0].plage]).toEqual(["Colonne1", 12, a1("A1:A4")]);
  });
});

describe("0.114.0 — formules par nom de colonne", () => {
  it("se recopient dans toute la colonne, et suivent un titre renommé", () => {
    const s = ecoles();
    ecrire(s, "D1", "Par classe");
    expect(s.objet?.plage).toEqual(a1("A1:D4"));
    ecrire(s, "D2", "=[@Élèves]/[@Classes]");
    expect([lire(s, "D2"), lire(s, "D3"), lire(s, "D4")]).toEqual([24, 20, 20]);
    ecrire(s, "F1", "=SOMME(Tableau[Élèves])");
    expect(lire(s, "F1")).toBe(260);
    ecrire(s, "B1", "Élèves attendus [2026]");
    expect(formule(s, "F1")).toBe("=SOMME(Tableau[Élèves attendus '[2026']])");
    expect(formule(s, "D3")).toBe("=[@[Élèves attendus '[2026']]]/[@Classes]");
    expect([lire(s, "F1"), lire(s, "D2")]).toEqual([260, 24]);
    s.choisir({ l: 1, c: 0 });
    s.renommerTableau("Effectifs de rentrée");
    expect(formule(s, "F1")).toBe("=SOMME(Effectifs_de_rentrée[Élèves attendus '[2026']])");
    expect(lire(s, "F1")).toBe(260);
  });
  it("s'écrivent toutes seules quand on montre une case ou une colonne", () => {
    const s = ecoles();
    choisir(s, "D2");
    s.commencer("=");
    s.pointer({ l: 1, c: 1 }, { l: 1, c: 1 });
    expect(s.saisie?.texte).toBe("=B2");
    s.abandonner();
    ecrire(s, "D1", "Taux");
    choisir(s, "D2");
    s.commencer("=");
    s.pointer({ l: 1, c: 1 }, { l: 1, c: 1 });
    expect(s.saisie?.texte).toBe("=[@Élèves]");
    s.abandonner();
    choisir(s, "G1");
    s.commencer("=SOMME(");
    s.pointer({ l: 1, c: 1 }, { l: 3, c: 1 });
    expect(s.saisie?.texte).toBe("=SOMME(Tableau[Élèves]");
    expect(s.guide?.refs[0].p).toEqual(a1("B2:B4"));
  });
  it("renomme dans les écritures à plusieurs crochets, sans toucher aux autres tableaux", () => {
    const m = new Map([["élèves", "Effectif"]]);
    expect(renommerDans("SUM(T[[#Data],[Élèves]:[Classes]])+U[Élèves]", "T", false, m)).toBe("SUM(T[[#Data],[Effectif]:[Classes]])+U[Élèves]");
    expect(renommerDans("SUM(T[#Data])", "T", false, m)).toBe("SUM(T[#Data])");
  });
});

describe("0.114.0 — le tableau s'étend", () => {
  it("prend la ligne écrite dessous, avec ses formules et ses cases à cocher", () => {
    const s = ecoles();
    ecrire(s, "D1", "Suivi");
    choisir(s, "D2:D4");
    s.poserCases("case");
    ecrire(s, "E1", "Double");
    ecrire(s, "E2", "=[@Élèves]*2");
    ecrire(s, "A5", "Le Moulin");
    expect(s.objet?.plage).toEqual(a1("A1:E5"));
    expect(formule(s, "E5")).toBe("=[@Élèves]*2");
    expect(s.f.valid[0].plages).toEqual([a1("D2:D5")]);
    s.annuler();
    expect([s.f.tableaux[0].plage, lire(s, "A5")]).toEqual([a1("A1:E4"), "Le Moulin"]);
  });
  it("laisse dehors un total tapé à la main", () => {
    const s = ecoles();
    ecrire(s, "A5", "Total");
    ecrire(s, "B5", "=SOMME(B2:B4)");
    expect(s.f.tableaux[0].plage).toEqual(a1("A1:C4"));
  });
  it("ajoute une ligne avec Tab à la fin, même au-dessus d'un total", () => {
    const s = ecoles();
    const voisin = (_: "l" | "c", i: number, x: 1 | -1) => i + x;
    choisir(s, "C4");
    s.avancer("droite", voisin);
    expect([s.objet?.plage, s.ancre]).toEqual([a1("A1:C5"), { l: 4, c: 0 }]);
    s.totaliser();
    expect([lire(s, "A6"), lire(s, "B6")]).toEqual(["Total", 260]);
    choisir(s, "C5");
    s.avancer("droite", voisin);
    ecrire(s, "B6", "40");
    expect([s.f.tableaux[0].plage, lire(s, "B7")]).toEqual([a1("A1:C7"), 300]);
  });
  it("agrandit après un collage", () => {
    const s = ecoles();
    choisir(s, "A5");
    s.coller({ cases: [[{ v: "X" }, { v: 1 }, { v: 1 }], [{ v: "Y" }, { v: 2 }, { v: 1 }]], fusions: [] });
    expect(s.f.tableaux[0].plage).toEqual(a1("A1:C6"));
  });
});

describe("0.114.0 — trier, filtrer, déplacer", () => {
  it("filtre deux tableaux côte à côte sans que l'un montre ce que l'autre cache", () => {
    const s = ecoles();
    ["Commune", "Champrond", "Saint-Aubin", "Champrond"].forEach((t, l) => (s.choisir({ l, c: 5 }), s.ecrire(t)));
    choisir(s, "F1");
    s.creerTableau();
    const [t, u] = s.f.tableaux.map((x) => x.nom);
    s.filtrerColonne(0, { valeurs: ["Les Tilleuls", "Le Bourg"], vides: false }, t);
    s.filtrerColonne(0, { valeurs: ["Champrond"], vides: false }, u);
    s.filtrerColonne(0, null, u);
    expect([1, 2, 3].map((l) => Boolean(s.f.ligs.get(l)?.cache))).toEqual([false, true, false]);
    s.filtrerColonne(0, null, t);
    expect(s.f.ligs.get(2)?.cache).toBeUndefined();
  });
  it("déplace une colonne : formules, largeur, règles et filtre suivent, et « Annuler » remet tout", () => {
    const s = ecoles();
    ecrire(s, "F1", "=SOMME(B2:B4)");
    ecrire(s, "F2", "=SOMME(Tableau[Élèves])");
    ecrire(s, "F3", "=B3");
    s.taille("c", [1], 22);
    s.choisir({ l: 1, c: 0 });
    s.deplacerColonne(1, 0);
    expect(s.f.tableaux[0].colonnes.map((x) => x.nom)).toEqual(["Élèves", "École", "Classes"]);
    expect([lire(s, "A1"), lire(s, "A2"), lire(s, "B2")]).toEqual(["Élèves", 120, "Les Tilleuls"]);
    expect([formule(s, "F1"), lire(s, "F1"), lire(s, "F2"), formule(s, "F3")]).toEqual(["=SOMME(A2:A4)", 260, 260, "=A3"]);
    expect(s.f.cols.get(0)?.t).toBe(22);
    s.annuler();
    expect([lire(s, "A1"), lire(s, "B2"), formule(s, "F3"), s.f.cols.get(1)?.t]).toEqual(["École", 120, "=B3", 22]);
  });
  it("hors d'un tableau, déplace toute la colonne et suit « B:B »", () => {
    const s = ecoles(false);
    ecrire(s, "F1", "=SOMME(B:B)");
    s.choisirEntier("c", 1);
    s.deplacerColonne(1, 2);
    expect([formule(s, "F1"), lire(s, "F1"), lire(s, "B1"), lire(s, "C1")]).toEqual(["=SOMME(C:C)", 260, "Classes", "Élèves"]);
  });
  it("montre les titres une fois qu'ils sont sortis de l'écran", () => {
    const s = ecoles();
    expect(titresAuDessus(s.f, 0, 0).size).toBe(0);
    expect([...titresAuDessus(s.f, 2, 0).values()].map((x) => x.nom)).toEqual(["École", "Élèves", "Classes"]);
    expect(titresAuDessus(s.f, 2, 1).size).toBe(0);
    expect(titresAuDessus(s.f, 9, 0).size).toBe(0);
  });
  it("redevient une plage ordinaire sans rien perdre", () => {
    const s = ecoles();
    ecrire(s, "F1", "=SOMME(Tableau[Élèves])");
    choisir(s, "A2");
    s.defaireTableau();
    expect([s.f.tableaux.length, formule(s, "F1"), lire(s, "F1"), s.f.cel.get(0)?.s?.fond]).toEqual([0, "=SOMME($B$2:$B$4)", 260, "000091"]);
  });
});

describe("0.114.0 — rabats", () => {
  const avec = () => {
    const s = ecoles();
    choisir(s, "B1:C1");
    s.creerRabat();
    s.nommerRabat(s.aNommer!, "Données école");
    return s;
  };
  it("se plient pour soi, et se déplient quand on y va", () => {
    const s = avec();
    const r = s.f.rabats![0];
    choisir(s, "B2");
    s.plier([r], true);
    expect([s.replies.length, s.ancre.c, r.plie]).toEqual([1, 3, undefined]);
    s.choisir({ l: 1, c: 2 });
    expect(s.replies.length).toBe(0);
  });
  it("suivent les colonnes insérées, et refusent de se chevaucher", () => {
    const s = avec();
    choisir(s, "A1");
    s.inserer("c");
    expect(s.f.rabats![0]).toMatchObject({ c1: 2, c2: 3 });
    s.annuler();
    expect(s.f.rabats![0]).toMatchObject({ c1: 1, c2: 2 });
    choisir(s, "C1:D1");
    s.creerRabat();
    expect(s.f.rabats!.length).toBe(1);
  });
  it("gardent leur nom dans un aller-retour Excel, même côte à côte", () => {
    const s = avec();
    choisir(s, "D1:E1");
    s.creerRabat();
    s.nommerRabat(s.aNommer!, "Élèves & classes");
    const c = lireXlsx(ecrireXlsx(s.a.cl)).classeur;
    expect(c.feuilles[0].rabats?.map((r) => [r.c1, r.c2, r.nom])).toEqual([[1, 2, "Données école"], [3, 4, "Élèves & classes"]]);
    expect(c.noms).toEqual([]);
  });
});

describe("0.114.0 — fichiers", () => {
  it("écrit un tableau qu'Excel accepte : titres, total et couleurs concordent", () => {
    const s = ecoles();
    s.totaliser();
    const x = ecrireXlsx(s.a.cl);
    const t = strFromU8(unzipSync(x)["xl/tables/table1.xml"]);
    expect(t).toContain('totalsRowLabel="Total"');
    expect(t).toContain('totalsRowFunction="sum"');
    expect(t).toContain('name="DSFR Bleu France soutenu"');
    expect(strFromU8(unzipSync(x)["xl/styles.xml"])).toContain('<tableStyle name="DSFR Bleu France soutenu" pivot="0"');
    const c = lireXlsx(x).classeur.feuilles[0].tableaux[0];
    expect(c).toMatchObject({ nom: "Tableau", totaux: true, style: "DSFR Bleu France soutenu", filtre: [] });
    expect(strFromU8(unzipSync(ecrireOds(s.a.cl))["content.xml"])).toContain('fo:background-color="#000091"');
  });
});
