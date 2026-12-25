/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-118 — Version 0.118.0 : l'assistant du tableur. Ce qui part chez Albert, la lecture de sa réponse, et les
 * formules acceptées ou refusées par notre moteur. Données fictives, aucun appel au réseau.
 */
import { describe, expect, it } from "vitest";
import { decrire, lireReponse, messagesTableur, places, Proposee, verifier } from "./classeur/assistant";
import { Atelier } from "./classeur/atelier";
import { classeurVide } from "./classeur/modele";
import { cle, ecrirePlage, lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";

const LIGNES = [["École", "Commune", "Élèves", "Classes"], ["Les Tilleuls", "Dreux", "100", "4"], ["Le Bourg", "Anet", "60", "3"], ["Jules-Ferry", "Dreux", "200", "8"]];
const feuille = (tableau = true) => {
  const s = new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
  LIGNES.forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
  s.choisir({ l: 0, c: 0 });
  if (tableau) (s.creerTableau(), s.renommerTableau("Effectifs"));
  return s;
};
const p = (formule: string, parLigne = false, titre = ""): Proposee => ({ formule, parLigne, titre, explication: "" });
const essai = (s: Session, x: Proposee) => verifier(s.a.moteur, s.a.cl, s.f, x, places(s.a.cl, s.f, s.ancre));
const lire = (s: Session, a: string) => s.f.cel.get(cle(lirePlage(a)!.l1, lirePlage(a)!.c1))?.v;

describe("0.118.0 — demander une formule à Albert", () => {
  it("envoie la forme du classeur, jamais ses valeurs", () => {
    for (const t of [true, false]) {
      const s = feuille(t);
      const d = decrire(s.a.cl, s.f, s.ancre, places(s.a.cl, s.f, s.ancre));
      expect(d).toContain("« Élèves » : nombres");
      expect(d).toContain("C2:C4");
      const tout = JSON.stringify(messagesTableur("le total", d));
      for (const x of ["Tilleuls", "Dreux", "Anet", "Jules"]) expect(tout).not.toContain(x);
      expect(tout).toContain("MOYENNE.SI.ENS(");
    }
  });
  it("choisit une place libre à côté des données", () => {
    const s = feuille();
    const ou = places(s.a.cl, s.f, { l: 1, c: 2 });
    expect(ou).toMatchObject({ une: { c: 5 }, ligne: { c: 4, l1: 1, l2: 3, tableau: "Effectifs" } });
    expect(places(s.a.cl, s.f, { l: 8, c: 7 }).une).toEqual({ l: 8, c: 7 });
  });
  it("lit la réponse, même entourée de texte ou sans JSON", () => {
    expect(lireReponse('<think>hum</think>```json\n{"reponse":"Voici.","propositions":[{"formule":"SOMME(C2:C4)","ligne_par_ligne":false}]}\n```')).toMatchObject({ texte: "Voici.", propositions: [{ formule: "=SOMME(C2:C4)", parLigne: false }] });
    expect(lireReponse("Essayez :\n=NB(C2:C4)")).toMatchObject({ texte: "Essayez :", propositions: [{ formule: "=NB(C2:C4)" }] });
    expect(lireReponse("Ce n'est pas possible.")).toEqual({ texte: "Ce n'est pas possible.", propositions: [] });
  });
  it("accepte une bonne formule et donne son résultat", () => {
    const s = feuille();
    expect(essai(s, p('=SOMME.SI(Effectifs[Commune];"Dreux";Effectifs[Élèves])'))).toMatchObject({ refus: "", resultat: "300", prudence: "" });
    expect(essai(s, p("=AVERAGE(Effectifs[Élèves])"))).toMatchObject({ refus: "", formule: "=MOYENNE(Effectifs[Élèves])", resultat: "120" });
    expect(essai(s, p("=SUMIF(B2:B4,\"Anet\",C2:C4)"))).toMatchObject({ refus: "", resultat: "60" });
    expect(essai(s, p("=LET(x;SOMME(C2:C4);x*2)"))).toMatchObject({ refus: "", resultat: "720" });
    expect(essai(s, p('=NB.SI(Effectifs[Commune];"Dreu")')).prudence).toContain("orthographe");
  });
  it("refuse ce qui n'existe pas ici, et dit pourquoi", () => {
    const s = feuille();
    expect(essai(s, p("=MOYENNEMAGIQUE(C2:C4)")).refus).toContain("MOYENNEMAGIQUE");
    expect(essai(s, p("=SOMME(Effectifs[Filles])")).refus).toContain("colonne");
    expect(essai(s, p("=SOMME(Ecoles[Élèves])")).refus).not.toBe("");
    expect(essai(s, p("=SOMME(Budget!C2:C4)")).refus).toContain("Budget");
    expect(essai(s, p("=SOMME(Élèves)")).refus).not.toBe("");
    expect(essai(s, p("=SOMME((C2:C4")).refus).toBe("");
    expect(essai(s, p("=C2/*D2")).refus).toContain("mal écrite");
    s.choisir({ l: 5, c: 2 });
    expect(essai(s, p("=SOMME(C:C)")).refus).toContain("elle-même");
  });
  it("écrit une case, ou toute une colonne avec son titre", () => {
    for (const t of [true, false]) {
      const s = feuille(t);
      s.choisir({ l: 1, c: 2 });
      const x = essai(s, p("=C2/D2", true, "Élèves par classe"));
      expect(x).toMatchObject({ refus: "", resultat: "25" });
      expect(ecrirePlage(x.ou)).toBe("E2:E4");
      expect(s.ecrireProposee(x)).toBe(true);
      expect(["E1", "E2", "E3", "E4"].map((a) => lire(s, a))).toEqual(["Élèves par classe", 25, 20, 25]);
      s.choisir({ l: 7, c: 0 });
      expect(s.ecrireProposee(essai(s, p("=MAX(C2:C4)")))).toBe(true);
      expect(lire(s, "A8")).toBe(200);
    }
  });
});
