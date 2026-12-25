/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-113 — Version 0.113.0 : les gestes du quotidien du tableur : couleurs assorties, bordures, cases à
 * cocher, découpage en pages.
 */
import { describe, expect, it } from "vitest";
import { Atelier } from "./classeur/atelier";
import { echelleDe } from "./classeur/axes";
import { enCoche, formeEn } from "./classeur/cocher";
import { assorties, contraste, FAMILLES, familleDe } from "./classeur/couleurs";
import { ecrireXlsx } from "./classeur/ecrireXlsx";
import { lireXlsx } from "./classeur/lireXlsx";
import { classeurVide } from "./classeur/modele";
import { decouper, lignesTitres, zoneImpression } from "./classeur/pages";
import { allureDe } from "./classeur/operations";
import { cle, lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";

const ouvrir = () => new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
const remplir = (s: Session, a: string, xs: string[][]) => {
  const p = lirePlage(a)!;
  xs.forEach((ligne, i) => ligne.forEach((t, j) => (s.choisir({ l: p.l1 + i, c: p.c1 + j }), s.ecrire(t))));
};
const choisir = (s: Session, a: string) => s.choisirPlage(lirePlage(a)!);

describe("0.113.0 — couleurs assorties", () => {
  it("ne propose que des couleurs lisibles, la teinte assortie d'abord", () => {
    for (const f of FAMILLES) for (const c of f.tons) {
      const r = assorties(c);
      expect(r.length).toBeGreaterThan(0);
      for (const x of r) expect(contraste(x, c)).toBeGreaterThanOrEqual(r.length > 1 ? 4.5 : 3.9);
    }
    expect(assorties("000091")[0]).toBe("E3E3FD");
    expect(assorties("DAE6FD")[0]).toBe("3558A2");
  });
  it("rattache une couleur quelconque à la famille la plus proche", () => {
    expect(familleDe("1F4E9E").nom).toBe("Bleu cumulus");
    expect(familleDe("808080").nom).toBe("Gris");
  });
  it("éclaircit le texte sur un fond foncé, et le rend au noir sur un fond clair", () => {
    const s = ouvrir();
    choisir(s, "B2");
    s.colorier("000091");
    expect(allureDe(s.f, 1, 1)).toMatchObject({ fond: "000091", coul: "E3E3FD" });
    s.colorier("F5F5FE");
    expect(allureDe(s.f, 1, 1)).toEqual({ fond: "F5F5FE" });
    s.annuler();
    expect(allureDe(s.f, 1, 1)?.coul).toBe("E3E3FD");
  });
});

describe("0.113.0 — bordures", () => {
  it("remplace le trait de la case voisine au lieu de passer dessous", () => {
    const s = ouvrir();
    choisir(s, "B3");
    s.bordures({ h: { g: "thin" } }, "En haut");
    choisir(s, "B2");
    s.bordures({ b: { g: "thick", c: "000091" } }, "En bas");
    expect(allureDe(s.f, 1, 1)?.bb).toEqual({ g: "thick", c: "000091" });
    expect(allureDe(s.f, 2, 1)?.bh).toBeUndefined();
    s.annuler();
    expect(allureDe(s.f, 2, 1)?.bh).toEqual({ g: "thin" });
  });
  it("pose une diagonale et recolore l'existant sans rien ajouter", () => {
    const s = ouvrir();
    choisir(s, "B2:C3");
    s.bordures({ h: { g: "thin" }, dd: { g: "thin" } }, "Essai");
    s.recolorerBordures("C9191E");
    expect(allureDe(s.f, 1, 1)).toEqual({ bh: { g: "thin", c: "C9191E" }, dd: { g: "thin", c: "C9191E" } });
    expect(allureDe(s.f, 2, 1)).toEqual({ dd: { g: "thin", c: "C9191E" } });
  });
});

describe("0.113.0 — cases à cocher", () => {
  it("comprend ce qui était déjà écrit, et garde le reste", () => {
    expect([enCoche("Oui"), enCoche("x"), enCoche(1), enCoche("non"), enCoche(""), enCoche("à voir")]).toEqual([true, true, true, false, false, undefined]);
    const s = ouvrir();
    remplir(s, "A1", [["oui"], ["non"], ["à voir"]]);
    choisir(s, "A1:A4");
    s.poserCases("case");
    expect([0, 1, 2, 3].map((l) => s.f.cel.get(cle(l, 0))?.v)).toEqual([true, false, "à voir", false]);
    choisir(s, "A1:A2");
    s.cocher();
    expect([0, 1].map((l) => s.f.cel.get(cle(l, 0))?.v)).toEqual([false, false]);
    s.choisir({ l: 1, c: 0 });
    expect(s.ecrire("x")).toBe(true);
    expect(s.f.cel.get(cle(1, 0))?.v).toBe(true);
    expect(s.ecrire("bonjour")).toBe(false);
    s.abandonner();
    s.poserCases(null);
    expect([formeEn(s.f, 0, 0), formeEn(s.f, 1, 0)]).toEqual(["case", undefined]);
  });
  it("ne décoche pas une formule", () => {
    const s = ouvrir();
    remplir(s, "A1", [["3"], ["=A1>2"]]);
    s.choisir({ l: 1, c: 0 });
    s.poserCases("bascule");
    s.cocher();
    expect(s.f.cel.get(cle(1, 0))?.f).toBe("A1>2");
    expect(s.message?.texte).toContain("par une formule");
  });
  it("survit à un aller-retour par Excel", () => {
    const s = ouvrir();
    choisir(s, "C5:C9");
    s.poserCases("bascule");
    const f = lireXlsx(ecrireXlsx(s.a.cl)).classeur.feuilles[0];
    expect(formeEn(f, 6, 2)).toBe("bascule");
    expect(f.cel.get(cle(6, 2))?.v).toBe(false);
  });
});

describe("0.113.0 — pages à imprimer", () => {
  const s = ouvrir();
  remplir(s, "A1", [["Commune", "Élèves"], ["Champrond", "61"]]);
  const f = s.f;
  const base = { el: echelleDe(f, "l"), ec: echelleDe(f, "c"), plage: lirePlage("A1:J120")!, w: 400, h: 800 };
  it("fait tenir les colonnes, répète les titres et ne perd aucune ligne", () => {
    const d = decouper({ ...base, ajuster: "largeur", titres: { l1: 0, l2: 0 } });
    expect(d.echelle).toBe(0.5);
    // 800 / 0,5 = 1600 px : 80 lignes, puis 79 à cause des titres.
    expect(d.pages.map((x) => [x.p.l1, x.p.l2, x.titres?.l1])).toEqual([[0, 79, undefined], [80, 119, 0]]);
  });
  it("répartit les colonnes en taille réelle, et respecte les sauts", () => {
    const d = decouper({ ...base, ajuster: "reelle", titres: null, sautsLignes: [10] });
    expect(d.pages.slice(0, 2).map((x) => x.p)).toEqual([lirePlage("A1:E10"), lirePlage("A11:E50")]);
    expect(d.pages.length).toBe(8);
    expect(decouper({ ...base, ajuster: "page", titres: null }).pages.length).toBe(1);
  });
  it("reconnaît la zone d'impression et les titres venus d'Excel", () => {
    const cl = { ...s.a.cl, noms: [{ nom: "_xlnm.Print_Area", f: "'Feuille 1'!$A$1:$B$9", feuille: f.id }, { nom: "_xlnm.Print_Titles", f: "'Feuille 1'!$1:$2", feuille: f.id }] };
    expect(zoneImpression(cl, f)).toEqual(lirePlage("A1:B9"));
    expect(lignesTitres(cl, f, base.plage)).toEqual({ l1: 0, l2: 1 });
    expect(lignesTitres(s.a.cl, f, base.plage)).toEqual({ l1: 0, l2: 0 });
  });
});

describe("0.113.0 — remplir une plage encore vide", () => {
  it("Ctrl Entrée et Ctrl D vont jusqu'au bout de la sélection", () => {
    const s = ouvrir();
    choisir(s, "A1:A6");
    s.commencer("4");
    s.valider(true);
    expect(s.f.cel.get(cle(5, 0))?.v).toBe(4);
    choisir(s, "C1");
    s.ecrire("=A1*2");
    choisir(s, "C1:C8");
    s.recopier("l");
    expect(s.f.cel.get(cle(7, 2))?.f).toBe("A8*2");
  });
});
