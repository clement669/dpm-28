/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-117 — Version 0.117.0 : les tableaux de Rédiger, leur Word, et le lien avec un classeur. Données fictives.
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Atelier } from "./classeur/atelier";
import { classeurVide } from "./classeur/modele";
import { lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";
import { schemaProcedure } from "./editeurProcedure";
import { docxDepuisDocument, Noeud } from "./exportWord";
import { tableauVide } from "./noeudTableau";
import { texteDuDocument } from "./procedures";
import { texteDuDocument as texteCourriel } from "./publipostageEcrit";
import { ajuster, avecLargeurs, ecart, largeursDe, lier, plageLiee, relireLie, tableauDepuis } from "./tableauEcrit";

const a1 = (a: string) => lirePlage(a)!;
const classeur = () => {
  const s = new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
  [["École", "Commune", "Élèves"], ["Les Tilleuls", "Dreux", "120"], ["Le Bourg", "Anet", "1045,5"], ["Total", "", "=SOMME(C2:C3)"]].forEach((x, l) => x.forEach((t, c) => t && (s.choisir({ l, c }), s.ecrire(t))));
  return s;
};
const depuis = (s: Session, p: string) => tableauDepuis(s.a.cl, s.a.moteur, s.f, a1(p));
const normal = (t: Noeud) => schemaProcedure().nodeFromJSON(t).toJSON() as Noeud;
const cellule = (t: Noeud, l: number, c: number) => t.content![l].content![c];
const xmlDe = (t: Noeud) => strFromU8(unzipSync(docxDepuisDocument({ type: "doc", content: [t] }, "Essai"))["word/document.xml"]);

describe("0.117.0 — un morceau de classeur en tableau", () => {
  it("reprend valeurs, couleurs, bordures, fusions et titres", () => {
    const s = classeur();
    s.choisirPlage(a1("A1:C1"));
    s.allure({ fond: "000091", coul: "FFFFFF", gras: true }, "Titres");
    s.choisirPlage(a1("A4:B4"));
    s.fusionner();
    const t = normal(depuis(s, "A1:C4"));
    expect(() => schemaProcedure().nodeFromJSON(t).check()).not.toThrow();
    expect(cellule(t, 0, 0)).toMatchObject({ type: "tableHeader", attrs: { fond: "#000091" } });
    expect(cellule(t, 0, 0).content![0].content![0].marks).toEqual(expect.arrayContaining([expect.objectContaining({ type: "bold" }), expect.objectContaining({ type: "textStyle", attrs: expect.objectContaining({ color: "#FFFFFF" }) })]));
    expect(cellule(t, 2, 2).content![0]).toMatchObject({ attrs: { textAlign: "right" }, content: [{ text: "1045,5" }] });
    expect(t.content![3].content!.map((x) => x.attrs!.colspan)).toEqual([2, 1]);
    expect(texteDuDocument({ type: "doc", content: [t] }).split("\n")).toEqual(["École | Commune | Élèves", "Les Tilleuls | Dreux | 120", "Le Bourg | Anet | 1045,5", "Total | 1165,5"]);
    expect(texteCourriel({ type: "doc", content: [t] })).toContain("Les Tilleuls | Dreux | 120");
  });
  it("laisse de côté ce qui est masqué", () => {
    const s = classeur();
    s.choisir({ l: 1, c: 1 });
    s.masquer("c", true);
    s.choisir({ l: 2, c: 0 });
    s.masquer("l", true);
    expect(texteDuDocument({ type: "doc", content: [depuis(s, "A1:C4")] }).split("\n")).toEqual(["École | Élèves", "Les Tilleuls | 120", "Total | 1165,5"]);
  });
  it("tient dans la page", () => {
    const t = depuis(classeur(), "A1:C4");
    const l = largeursDe(t)!;
    expect(l).toHaveLength(3);
    expect(largeursDe(ajuster(t, 10_000))).toEqual(l);
    expect(largeursDe(ajuster(t, 120))!.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(120);
    expect(largeursDe(avecLargeurs(t, [50, 60, 70]))).toEqual([50, 60, 70]);
  });
});

describe("0.117.0 — le lien avec le classeur", () => {
  const lie = (s: Session, p: string) => {
    const { lien, noms } = lier(s.a.cl, s.f, a1(p), { classeur: 7, titre: "Effectifs", mode: "avis", suivre: true });
    if (noms) s.faire([{ o: "noms", v: noms }], "Lien");
    return { lien, t: normal(relireLie(s.a.cl, s.a.moteur, lien, 600)!) };
  };
  const compare = (s: Session, x: ReturnType<typeof lie>) => ecart(x.t, normal(relireLie(s.a.cl, s.a.moteur, x.lien, 600)!));
  it("dit combien de cases ont changé, ou l'allure seule", () => {
    const s = classeur();
    const x = lie(s, "A1:C4");
    expect(compare(s, x)).toBe(0);
    s.choisir({ l: 1, c: 2 });
    s.ecrire("130");
    expect(compare(s, x)).toBe(2);
    s.annuler();
    expect(compare(s, x)).toBe(0);
    s.choisir({ l: 1, c: 2 });
    s.allure({ fond: "FFE9E6" }, "Fond");
    expect(compare(s, x)).toBe(-1);
  });
  it("suit ses cases quand on insère au-dessus, et la feuille quand on la renomme", () => {
    const s = classeur();
    const x = lie(s, "A1:C4");
    s.choisir({ l: 0, c: 0 });
    s.inserer("l");
    s.renommerFeuille(s.feuille, "Rentrée d'août");
    expect(plageLiee(s.a.cl, x.lien)?.p).toEqual(a1("A2:C5"));
    expect(compare(s, x)).toBe(0);
    // Un second document lié aux mêmes cases reprend le même nom.
    expect(lier(s.a.cl, s.f, a1("A2:C5"), { classeur: 7, titre: "E", mode: "auto", suivre: true })).toMatchObject({ noms: null, lien: { nom: x.lien.nom } });
  });
  it("suit un tableau qui grandit, et sait dire qu'il a disparu", () => {
    const g = new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
    [["Nom", "Nb"], ["a", "1"], ["b", "2"]].forEach((x, l) => x.forEach((t, c) => (g.choisir({ l, c }), g.ecrire(t))));
    g.choisir({ l: 0, c: 0 });
    g.creerTableau();
    const x = lie(g, "A1:B3");
    expect(x.lien.entier).toBe(true);
    g.choisir({ l: 3, c: 0 });
    g.ecrire("c");
    expect(plageLiee(g.a.cl, x.lien)?.p).toEqual(a1("A1:B4"));
    g.ajouterFeuille();
    expect(plageLiee({ ...g.a.cl, feuilles: g.a.cl.feuilles.slice(1), noms: [] }, { ...x.lien, nom: undefined })).toBeNull();
  });
});

describe("0.117.0 — le tableau dans Word", () => {
  it("largeurs, fusions, fonds, bords et titres répétés", () => {
    const s = classeur();
    s.choisirPlage(a1("A2:A3"));
    s.fusionner();
    s.choisirPlage(a1("A1:C1"));
    s.allure({ fond: "E3E3FD" }, "Fond");
    const xml = xmlDe(normal(depuis(s, "A1:C4")));
    expect(xml.match(/<w:tr>/g)).toHaveLength(4);
    expect(xml.match(/<w:tblHeader\/>/g)).toHaveLength(1);
    expect(xml).toContain('<w:shd w:val="clear" w:color="auto" w:fill="E3E3FD"/>');
    expect(xml).toContain('<w:vMerge w:val="restart"/>');
    expect(xml.match(/<w:vMerge\/>/g)).toHaveLength(1);
    expect(xml).toMatch(/<\/w:tbl><w:p>/);
    // Chaque ligne a autant de colonnes que la grille.
    const n = xml.match(/<w:gridCol /g)!.length;
    for (const tr of xml.split("<w:tr>").slice(1)) expect((tr.match(/<w:tc>/g) ?? []).length + [...tr.matchAll(/gridSpan w:val="(\d+)"/g)].reduce((a, m) => a + Number(m[1]) - 1, 0)).toBe(n);
  });
  it("un tableau écrit à la main a ses bordures", () => {
    const t = normal(tableauVide(3, 4, 600));
    expect(t.content).toHaveLength(3);
    expect(xmlDe(t).match(/<w:top w:val="single" w:sz="6" w:space="0" w:color="929292"\/>/g)).toHaveLength(12);
  });
});
