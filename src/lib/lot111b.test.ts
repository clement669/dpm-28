/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-111-SESSION — Version 0.111.0 : ce que l'on fait devant un classeur, sans navigateur.
 */
import { describe, expect, it } from "vitest";
import { CATALOGUE, chercherFonctions, completer, fiche } from "./calcul/catalogue";
import { expliquer } from "./calcul/expliquer";
import { FONCTIONS } from "./calcul/registre";
import { Atelier } from "./classeur/atelier";
import { Echelle, largeurDe, pixelsColonne } from "./classeur/axes";
import { Conditionnel } from "./classeur/conditionnel";
import { montrer } from "./classeur/formats";
import { fixer, guider, relire } from "./classeur/guide";
import { depuisFrancais, versFrancais } from "./classeur/jetons";
import { classeurVide, Style } from "./classeur/modele";
import { bilan, region, sansTotal, valeurDe } from "./classeur/parcourir";
import { css, depuisCss, depuisTexte, formatMso, lireTexte } from "./classeur/pressePapiers";
import { cle, lirePlage } from "./classeur/refs";
import { suite } from "./classeur/remplir";
import { sauf, Session, textePourSaisir } from "./classeur/session";
import { depuisCondition, garde, valeursDuFiltre, versCondition } from "./classeur/trierFiltrer";
import { couper, deballer, emballer, photosCompletes, photosDeTrop } from "./classeurs";

const voisin = (_: "l" | "c", i: number, s: 1 | -1) => Math.max(0, i + s);
/** Une session neuve ; `mettre("A1", "12")` tape dans une case, `lire("A1")` rend ce qu'on y voit. */
function ouvrir() {
  const s = new Session(new Atelier(classeurVide(), "moi", null));
  const en = (a: string) => {
    const p = lirePlage(a)!;
    return { l: p.l1, c: p.c1 };
  };
  const mettre = (a: string, t: string) => {
    s.choisir(en(a));
    return s.ecrire(t);
  };
  const lire = (a: string) => {
    const { l, c } = en(a);
    return montrer(valeurDe(s.f, l, c), s.f.cel.get(cle(l, c))?.s?.fmt).t;
  };
  const prendre = (a: string) => s.choisirPlage(lirePlage(a)!);
  return { s, mettre, lire, prendre, en, colonne: (a: string, n: number) => Array.from({ length: n }, (_, i) => lire(a[0] + (Number(a.slice(1)) + i))) };
}

describe("taper et corriger", () => {
  it("lit ce qu'on tape, avec son format, et le rend tel quel", () => {
    const { s, mettre, lire, en } = ouvrir();
    mettre("A1", "1 234,5");
    mettre("A2", "01/09/2026");
    mettre("A3", "12 %");
    mettre("A4", "0280101A");
    mettre("A5", "=A1*2");
    expect(["A1", "A2", "A3", "A4", "A5"].map(lire)).toEqual(["1\u202f234,50", "01/09/2026", "12%", "0280101A", "2\u202f469,00"]);
    s.choisir(en("A2"));
    expect(s.texteBarre).toBe("01/09/2026");
    s.choisir(en("A5"));
    expect(s.texteBarre).toBe("=A1*2");
    expect(textePourSaisir({ v: "12" })).toBe("'12");
    expect(textePourSaisir({ v: 0.125, s: { fmt: "0.0%" } })).toBe("12,5%");
  });
  it("refuse une formule fausse en disant où, et ferme les parenthèses oubliées", () => {
    const { s, mettre, lire } = ouvrir();
    mettre("A1", "4");
    expect(mettre("B1", "=A1+")).toBe(false);
    expect(s.saisie?.curseur).toBe(4);
    expect(s.message?.texte).toMatch(/pas finie/);
    s.abandonner();
    expect(mettre("B1", "=SOMME(A1;ARRONDI(2,4;0")).toBe(true);
    expect(lire("B1")).toBe("6");
    expect(relire("=SOMME(A1,A2)")).toMatchObject({ faute: expect.stringMatching(/point-virgule/) });
  });
  it("donne à une formule le format de ce qu'elle calcule", () => {
    const { mettre, lire } = ouvrir();
    mettre("A1", "28/02/2027");
    mettre("B1", "=A1+1");
    mettre("C1", "=B1-A1");
    expect([lire("B1"), lire("C1")]).toEqual(["01/03/2027", "1"]);
  });
  it("écrit l'adresse des cases pointées, fige avec F4, propose les fonctions", () => {
    const { s, en } = ouvrir();
    s.choisir(en("C1"));
    s.commencer("=SOM");
    expect(s.guide?.propositions?.liste[0].nom).toBe("SOMME");
    s.proposer("SOMME");
    expect(s.pointable).toBe(true);
    s.pointer(en("A1"), en("B3"));
    expect(s.saisie?.texte).toBe("=SOMME(A1:B3");
    s.pointer(en("A1"), en("A1"));
    s.figerReference();
    expect(s.saisie?.texte).toBe("=SOMME($A$1");
    expect(guider("=SI(A1>2;", 9, s.f, s.a.cl).fonction).toMatchObject({ rang: 1, f: { nom: "SI" } });
    expect(fixer("=$A$1", 2)?.texte).toBe("=A$1");
    s.ajouterFeuille();
    expect(s.saisie).not.toBeNull();
    s.taper("=SOMME(", 7);
    s.pointer(en("A1"), en("A2"));
    expect(s.saisie?.texte).toBe("=SOMME('Feuille 2'!A1:A2");
  });
  it("garde les listes déroulantes et les bornes d'une feuille", () => {
    const { s, mettre, prendre, lire } = ouvrir();
    prendre("A1:A5");
    s.regleSaisie({ type: "list", f1: '"Primaire,Maternelle"', erreur: {} });
    s.choisir({ l: 1, c: 0 });
    expect(s.choix).toEqual(["Primaire", "Maternelle"]);
    expect(mettre("A2", "Collège")).toBe(false);
    s.abandonner();
    expect(mettre("A2", "maternelle")).toBe(true);
    s.choisir({ l: 2, c: 0 });
    s.regleSaisie({ type: "whole", op: "between", f1: "1", f2: "30", erreur: {} });
    expect(mettre("A3", "31")).toBe(false);
    expect(s.message?.texte).toBe("Cette case attend un nombre entre 1 et 30.");
    s.abandonner();
    expect(s.f.valid.map((v) => v.plages.length)).toEqual([2, 1]);
    expect(lire("A3")).toBe("");
  });
});

describe("recopier, copier, coller", () => {
  it("devine la suite d'une série", () => {
    const v = (cs: Parameters<typeof suite>[0], n: number) => Array.from({ length: n }, (_, i) => suite(cs)(cs.length + i).v);
    expect(v([{ v: 1 }, { v: 3 }], 3)).toEqual([5, 7, 9]);
    expect(v([{ v: 5 }], 2)).toEqual([5, 5]);
    expect(v([{ v: "Lundi" }], 2)).toEqual(["Mardi", "Mercredi"]);
    expect(v([{ v: "École 08" }], 3)).toEqual(["École 09", "École 10", "École 11"]);
    const mois = [46266, 46296].map((n) => ({ v: n, s: { fmt: "dd/mm/yyyy" } }));
    expect(v(mois, 2).map((n) => montrer(n!, "dd/mm/yyyy").t)).toEqual(["01/11/2026", "01/12/2026"]);
  });
  it("tire une formule, et descend jusqu'en bas du tableau voisin", () => {
    const { s, mettre, prendre, colonne } = ouvrir();
    ["1", "2", "3", "4"].forEach((x, i) => mettre(`A${i + 1}`, x));
    mettre("B1", "=A1*10");
    prendre("B1");
    s.remplirVersLeBas();
    expect(colonne("B1", 4)).toEqual(["10", "20", "30", "40"]);
    s.annuler();
    expect(colonne("B1", 2)).toEqual(["10", ""]);
  });
  it("colle ses propres formules, ses valeurs seules, et transpose", () => {
    const { s, mettre, prendre, lire } = ouvrir();
    mettre("A1", "2");
    mettre("A2", "3");
    mettre("B1", "=A1*10");
    prendre("B1");
    const x = s.copier()!;
    prendre("B2");
    s.coller(x);
    expect(lire("B2")).toBe("30");
    prendre("D1");
    s.coller(x, "valeurs");
    expect(s.f.cel.get(cle(0, 3))).toMatchObject({ v: 20 });
    prendre("A1:A2");
    const y = s.copier()!;
    prendre("F1");
    s.coller(y, "transposer");
    expect([lire("F1"), lire("G1")]).toEqual(["2", "3"]);
    prendre("A1");
    const z = s.copier(true)!;
    prendre("A9");
    s.coller(z);
    prendre("B1");
    expect(s.texteBarre).toBe("=A9*10");
  });
  it("lit le texte et les allures d'Excel", () => {
    expect(lireTexte('a\t"b\nc"\r\n"dit ""oui"""\t12\r\n')).toEqual([["a", "b\nc"], ['dit "oui"', "12"]]);
    expect(depuisTexte("12,5\t0123").cases[0].map((x) => x?.v)).toEqual([12.5, "0123"]);
    expect(formatMso('"\\#\\,\\#\\#0\\.00"')).toBe("#,##0.00");
    expect(formatMso('"dd\\/mm\\/yyyy"')).toBe("dd/mm/yyyy");
    const base = { police: "Arial", taille: 10 };
    const s: Style = { gras: true, fond: "FFFF00", h: "center", bb: { g: "medium" } };
    const r = Object.fromEntries(css(s, base).split(";").map((x) => [x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1)]));
    expect(depuisCss(r, base)).toMatchObject(s);
  });
});

describe("trier, filtrer, compter", () => {
  const tableau = () => {
    const o = ouvrir();
    const { s, mettre } = o;
    ["École", "Élèves"].forEach((x, i) => mettre("AB"[i] + 1, x));
    ([["Tilleuls", "87"], ["bourg", "61"], ["Écoliers", "142"], ["Zay", ""]] as const).forEach(([a, b], i) => (mettre(`A${i + 2}`, a), mettre(`B${i + 2}`, b)));
    s.choisir({ l: 1, c: 0 });
    return o;
  };
  it("trie sans déplacer les titres, vides à la fin, et s'annule", () => {
    const { s, colonne } = tableau();
    s.trier(1);
    expect(colonne("A1", 5)).toEqual(["École", "bourg", "Écoliers", "Tilleuls", "Zay"]);
    s.choisir({ l: 1, c: 1 });
    s.trier(-1);
    expect(colonne("B1", 5)).toEqual(["Élèves", "142", "87", "61", ""]);
    s.annuler();
    s.annuler();
    expect(colonne("A1", 5)).toEqual(["École", "Tilleuls", "bourg", "Écoliers", "Zay"]);
  });
  it("filtre par valeurs et par conditions, écrites comme Excel", () => {
    const { s } = tableau();
    s.basculerFiltre();
    const caches = () => [...s.f.ligs].filter(([, d]) => d.cache).map(([i]) => i + 1);
    s.filtrerColonne(1, { conditions: [versCondition("greaterThan", "80")] });
    expect(caches()).toEqual([3, 5]);
    expect(bilan(s.f, [lirePlage("B1:B5")!])).toMatchObject({ nombres: 2, somme: 229 });
    expect(valeursDuFiltre(s.f, s.f.filtre!, 0).valeurs.map((x) => x.t)).toEqual(["Écoliers", "Tilleuls"]);
    s.filtrerColonne(1, null);
    s.filtrerColonne(0, { conditions: [versCondition("contient", "eco")] });
    expect(caches()).toEqual([2, 3, 5]);
    expect(s.f.filtre!.criteres[0].conditions).toEqual([{ op: "equal", v: "*eco*" }]);
    expect(depuisCondition({ op: "equal", v: "*eco*" })).toEqual({ g: "contient", t: "eco" });
    s.basculerFiltre();
    expect(caches()).toEqual([]);
    expect(garde({ c: 0, valeurs: ["x"], vides: true }, null, "")).toBe(true);
  });
  it("reconnaît le tableau autour d'une case et découpe une plage", () => {
    const { s } = tableau();
    expect(region(s.f, 2, 1)).toEqual({ l1: 0, c1: 0, l2: 4, c2: 1 });
    expect(sauf(lirePlage("A1:C3")!, [lirePlage("B2")!])).toHaveLength(4);
  });
});

describe("mettre en forme", () => {
  it("ajoute et retire des chiffres après la virgule sans abîmer le format", () => {
    const { s, mettre } = ouvrir();
    mettre("A1", "1234,5");
    s.allure({ fmt: '#,##0.00 "€";[Red]-#,##0.00 "€"' }, "x");
    s.decimales(-1);
    expect(s.allureActive?.fmt).toBe('#,##0.0 "€";[Red]-#,##0.0 "€"');
    s.decimales(-1);
    s.decimales(-1);
    expect(s.allureActive?.fmt).toBe('#,##0 "€";[Red]-#,##0 "€"');
    s.decimales(1);
    expect(s.allureActive?.fmt).toBe('#,##0.0 "€";[Red]-#,##0.0 "€"');
  });
  it("calcule les mises en forme conditionnelles", () => {
    const { s, mettre, prendre } = ouvrir();
    ["5", "25", "25", "Bourg"].forEach((x, i) => mettre(`A${i + 1}`, x));
    prendre("A1:A4");
    s.regleAllure({ type: "cellIs", op: "greaterThan", formules: ["20"], s: { gras: true } });
    s.regleAllure({ type: "duplicateValues", formules: [], s: { fond: "FF0000" } });
    s.regleAllure({ type: "expression", formules: [depuisFrancais("A1=5")], s: { ital: true } });
    const c = new Conditionnel(s.a.moteur, s.f);
    expect([0, 1, 2, 3].map((l) => c.parure(l, 0)?.s ?? null)).toEqual([{ ital: true }, { gras: true, fond: "FF0000" }, { gras: true, fond: "FF0000" }, { gras: true }]);
  });
  it("circule dans une sélection avec Entrée et Tab", () => {
    const { s, prendre } = ouvrir();
    prendre("A1:B2");
    const vus = [0, 1, 2, 3].map(() => (s.avancer("bas", voisin), `${s.ancre.l}${s.ancre.c}`));
    expect(vus).toEqual(["10", "01", "11", "00"]);
    expect(s.plage).toEqual(lirePlage("A1:B2"));
    s.choisir({ l: 4, c: 2 });
    s.avancer("droite", voisin);
    s.avancer("droite", voisin);
    s.avancer("bas", voisin);
    expect(s.ancre).toEqual({ l: 5, c: 2 });
  });
});

describe("expliquer, ranger", () => {
  it("a une explication pour chaque fonction du moteur", () => {
    const noms = [...FONCTIONS.keys()].filter((n) => /^[A-Z]/.test(n)).map((n) => versFrancais(`${n}(`).slice(1, -1));
    expect(noms.filter((n) => !fiche(n))).toEqual([]);
    expect(CATALOGUE.filter((f) => !noms.includes(f.nom)).map((f) => f.nom)).toEqual([]);
    expect(chercherFonctions("sans doublons")[0].nom).toBe("UNIQUE");
    expect(completer("rech")[0].nom).toBe("RECHERCHEX");
  });
  it("dit une formule en une phrase", () => {
    const d = (t: string) => expliquer(depuisFrancais(t));
    expect(d('RECHERCHEX(A2;Seuils!A:A;Seuils!C:C;"absent")')).toBe("La valeur de la colonne C de « Seuils » en face de A2 dans la colonne A de « Seuils » (ou « absent » si rien n'est trouvé).");
    expect(d('NB.SI(D2:D9;">24")')).toBe("Le nombre de cases de D2:D9 qui valent plus de 24.");
    expect(d("SI(")).toBe("");
  });
  it("mesure les lignes et les colonnes sans les parcourir", () => {
    const e = new Echelle(20, [[2, 0], [5, 50]]);
    expect([e.debut(3), e.debut(6), e.a(39), e.a(40), e.a(125), e.a(130)]).toEqual([40, 130, 1, 3, 5, 6]);
    expect(pixelsColonne(largeurDe(80))).toBe(80);
  });
  it("emballe un contenu, le coupe, et retrouve les photos entières", () => {
    const gros = Array.from({ length: 900 }, (_, i) => ({ v: `École ${i}` }));
    expect(emballer(gros).startsWith("gz:")).toBe(true);
    expect(deballer(emballer(gros))).toEqual(gros);
    const m = couper("abcdefg", 3);
    const ligne = (id: number, Marque: number, Morceau: number, Total: number, Contenu: string) => ({ id, Marque, Morceau, Total, Contenu, Moment: 0 });
    const lignes = [...m.map((x, i) => ligne(4 + i, 9, i + 1, 3, x)), ligne(8, 12, 1, 2, "zz")];
    expect(photosCompletes(lignes).map((p) => [p.marque, p.premiere, p.contenu])).toEqual([[9, 4, "abcdefg"]]);
    const jour = 86400 * 400;
    const photos = [[1, -40], [2, -3], [3, -3], [4, 0], [5, 0], [6, 0], [7, 0]].map(([marque, j]) => ({ ids: [marque], marque, moment: jour + j * 86400 }));
    expect(photosDeTrop(photos, jour)).toEqual({ photos: [1, 2, 4], journalJusqua: 3 });
  });
});

describe("les finitions de l'écran (§CLASSEUR-PARCOURIR-TOTAL)", () => {
  it("trie un tableau sans emporter sa ligne de total", () => {
    const { s, mettre } = ouvrir();
    mettre("A1", "École"); mettre("B1", "Élèves");
    mettre("A2", "Jean-Zay"); mettre("B2", "142");
    mettre("A3", "Le Bourg"); mettre("B3", "61");
    mettre("A4", "Total"); mettre("B4", "=SOMME(B2:B3)");
    expect(sansTotal(s.f, lirePlage("A1:B4")!)).toEqual(lirePlage("A1:B3"));
    // Une formule de ligne n'est pas un total ; un tableau sans total ne perd rien.
    mettre("A4", "Les Tilleuls"); mettre("B4", "=B2+B3");
    expect(sansTotal(s.f, lirePlage("A1:B4")!)).toEqual(lirePlage("A1:B4"));
  });
  it("trouve une fonction par ce qu'on veut faire", () => {
    expect(chercherFonctions("chercher une valeur").map((f) => f.nom)).toContain("RECHERCHEX");
    expect(chercherFonctions("compter condition").map((f) => f.nom)).toContain("NB.SI");
    expect(chercherFonctions("zzz")).toEqual([]);
  });
});
