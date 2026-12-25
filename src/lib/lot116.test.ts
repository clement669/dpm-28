/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-116 — Version 0.116.0 : les formules en français courant, le résumé d'une colonne, le nettoyage et les
 * formules suspectes. Données fictives.
 */
import { describe, expect, it } from "vitest";
import { Atelier } from "./classeur/atelier";
import { versFrancais } from "./classeur/jetons";
import { classeurVide } from "./classeur/modele";
import { cle, lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";
import { doublons, nettoyages, resumer, suspectes } from "./classeur/verifier";

const ouvrir = () => new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
const a1 = (a: string) => lirePlage(a)!;
const choisir = (s: Session, a: string) => s.choisirPlage(a1(a));
const ecrire = (s: Session, a: string, t: string) => (choisir(s, a), s.ecrire(t));
const lire = (s: Session, a: string) => s.f.cel.get(cle(a1(a).l1, a1(a).c1))?.v;
const formule = (s: Session, a: string) => ((f) => (f === undefined ? undefined : versFrancais(f)))(s.f.cel.get(cle(a1(a).l1, a1(a).c1))?.f);
const remplir = (lignes: string[][]) => {
  const s = ouvrir();
  lignes.forEach((x, l) => x.forEach((t, c) => t !== "" && (s.choisir({ l, c }), s.ecrire(t))));
  choisir(s, "A1");
  return s;
};
const ECOLES = [["École", "Commune", "CM1", "CM2", "Élèves par classe", "Classes"], ["Les Tilleuls", "Dreux", "20", "24", "22", "5"], ["Le Bourg", "Anet", "10", "12", "20,5", "3"], ["Jules-Ferry", "Dreux", "30", "27", "25", "8"], ["Les Prés", "Nogent-le-Roi", "8", "9", "17", "2"]];
const effectifs = (tableau = true) => {
  const s = remplir(ECOLES);
  if (tableau) (s.creerTableau(), s.renommerTableau("Effectifs"));
  return s;
};
/** Ce que l'outil comprend, et ce que cela donne. */
const compris = (s: Session, ou: string, t: string) => {
  choisir(s, ou);
  s.commencer(t);
  const x = s.lecture;
  const r = (x?.liste ?? []).map((y) => y.formule);
  let v: unknown;
  if (x?.liste.length && x.liste[0].curseur === undefined) {
    s.prendre(x.liste[0]);
    expect(s.valider()).toBe(true);
    v = lire(s, ou);
    s.annuler();
  } else s.abandonner();
  return { r, v, x };
};

describe("0.116.0 — les formules en français courant", () => {
  it("un calcul sur une colonne, même si son titre est aussi une adresse", () => {
    const s = effectifs();
    expect(compris(s, "H2", "= moyenne CM2")).toMatchObject({ r: ["=MOYENNE(Effectifs[CM2])"], v: 18, x: { seule: true } });
    expect(compris(s, "H2", "=somme des cm1").v).toBe(68);
    expect(compris(s, "H2", "= plus grand élèves par classe").v).toBe(25);
    expect(compris(s, "H2", "=médiane classe")).toMatchObject({ r: ["=MEDIANE(Effectifs[Classes])"], v: 4 });
    expect(compris(s, "H2", "=somme cm").r).toEqual(["=SOMME(Effectifs[CM1])", "=SOMME(Effectifs[CM2])"]);
  });
  it("avec des conditions", () => {
    const s = effectifs();
    expect(compris(s, "H2", "= somme CM2 si commune = dreux")).toMatchObject({ r: ['=SOMME.SI.ENS(Effectifs[CM2];Effectifs[Commune];"Dreux")'], v: 51 });
    expect(compris(s, "H2", "=moyenne de CM2 à Dreux").v).toBe(25.5);
    expect(compris(s, "H2", "=somme CM2 si commune est dreux et classes > 5").v).toBe(27);
    expect(compris(s, "H2", "=somme CM2 pour élèves par classe au moins 20,5").v).toBe(63);
    expect(compris(s, "H2", "=combien d'écoles si classes au plus 3").v).toBe(2);
    expect(compris(s, "H2", "=nombre de communes différentes").v).toBe(3);
    expect(compris(s, "H2", "=somme CM2 si commune différent de Dreux").v).toBe(21);
    expect(compris(s, "H2", "=somme CM2 si commune contient le-roi").v).toBe(9);
    expect(compris(s, "H2", "=nombre écoles à Nogent").v).toBe(1);
  });
  it("une valeur ou une colonne introuvable ne donne pas de formule, et le dit", () => {
    const s = effectifs();
    expect(compris(s, "H2", "=somme CM2 si commune = Paris").r).toEqual([]);
    const x = compris(s, "H2", "=moyenne CP").x;
    expect(x?.liste).toEqual([]);
    expect(x?.manque).toContain("« CP »");
    expect(x?.manque).toContain("CM2");
  });
  it("sur des données ordinaires, sans se compter soi-même", () => {
    const s = effectifs(false);
    expect(compris(s, "H2", "=moyenne CM2")).toMatchObject({ r: ["=MOYENNE(D2:D5)"], v: 18 });
    expect(compris(s, "D7", "=somme CM2").v).toBe(72);
    expect(compris(effectifs(), "D3", "=somme CM2").r).toEqual([]);
  });
  it("entre colonnes, sur la ligne où l'on est", () => {
    const s = effectifs();
    expect(compris(s, "G2", "=CM1 + CM2 par classe")).toMatchObject({ v: 24.8 });
    choisir(s, "G3");
    s.commencer("=CM2/CM1");
    expect(s.lecture).toMatchObject({ seule: false, liste: [{ formule: "=[@CM2]/[@CM1]" }] });
    s.abandonner();
    expect(compris(s, "G3", "=élèves par classe * classes").v).toBe(61.5);
    expect(compris(s, "H9", "=CM2 / classes").r).toEqual([]);
  });
  it("laisse tranquilles les vraies formules", () => {
    const s = effectifs();
    for (const t of ["=SOMME(A1:A3)", "=A1", "=MOYENNE", "=B2*2", "=somme", '="moyenne"', "=1+2"]) {
      choisir(s, "H2");
      s.commencer(t);
      expect([t, s.lecture]).toEqual([t, null]);
      s.abandonner();
    }
  });
  it("complète les colonnes après un crochet", () => {
    const s = effectifs();
    choisir(s, "H2");
    s.commencer("=SOMME(Effectifs[cm");
    expect(s.lecture?.liste.map((x) => x.formule)).toEqual(["=SOMME(Effectifs[CM1]", "=SOMME(Effectifs[CM2]"]);
    s.prendre(s.lecture!.liste[1]);
    expect(s.valider()).toBe(true);
    expect(lire(s, "H2")).toBe(72);
  });
});

describe("0.116.0 — vérifier une feuille", () => {
  it("résume une colonne", () => {
    const s = effectifs();
    choisir(s, "D3");
    expect(resumer(s.f, s.zone, 3)).toMatchObject({ titre: "CM2", total: 4, vides: 0, nombres: 4, chiffres: { somme: 72, moyenne: 18, mediane: 18, min: 9, max: 27 } });
    expect(resumer(s.f, s.zone, 1)).toMatchObject({ differentes: 3, frequentes: [{ t: "Dreux", n: 2 }, { t: "Anet", n: 1 }, { t: "Nogent-le-Roi", n: 1 }] });
  });
  it("nettoie sans toucher aux codes ni aux formules", () => {
    const s = remplir([["Commune", "Élèves", "Le", "Code postal"], ["' DREUX  VILLE", "'1 200", "'01/09/2026", "'28100"], ["Anet", "80", "'2 sept. 2026", "'28260"], ["Anet", "80", "'2 sept. 2026", "'28260"]]);
    const n = nettoyages(s.f, s.zone);
    expect(n.map((x) => [x.genre, x.d.length])).toEqual([["espaces", 1], ["nombres", 1], ["dates", 3], ["casse", 1]]);
    s.nettoyer(n, "Nettoyage");
    expect(["A2", "B2", "C2", "D2"].map((a) => lire(s, a))).toEqual(["Dreux Ville", 1200, 46266, "28100"]);
    expect(nettoyages(s.f, s.zone)).toEqual([]);
    expect(doublons(s.f, s.zone)).toEqual([3]);
    s.dedoublonner([3], false);
    expect(s.f.cel.get(cle(3, 0))?.s?.fond).toBe("FEEBD0");
    ecrire(s, "H4", "à garder");
    choisir(s, "A2");
    s.dedoublonner([3], true);
    expect(s.message?.texte).toContain("H4");
    ecrire(s, "H4", "");
    choisir(s, "A2");
    s.dedoublonner([3], true);
    expect(lire(s, "A4")).toBeUndefined();
  });
  it("repère ce qui rompt une suite de formules, et le corrige", () => {
    const s = remplir([["a", "b"], ["1", "=A2*2"], ["2", "=A3*2"], ["3", "7"], ["4", "=A5*2"], ["5", "=A6*3"], ["6", "=A7*2"], ["", "=SOMME(A2:A5)"], ["", "=1/0"]]);
    const x = suspectes(s.f);
    expect(x.map((y) => [y.l + 1, y.genre])).toEqual([[4, "nombre"], [6, "differente"], [8, "incomplete"], [9, "erreur"]]);
    s.corriger(x[0]);
    expect(formule(s, "B4")).toBe("=A4*2");
    const t = remplir([["n"], ["1"], ["2"], ["3"], ["=SOMME(A2:A3)"]]);
    const y = suspectes(t.f);
    expect(y).toMatchObject([{ genre: "incomplete" }]);
    t.corriger(y[0]);
    expect(lire(t, "A5")).toBe(6);
  });
});
