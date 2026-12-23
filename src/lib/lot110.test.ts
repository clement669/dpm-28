/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-110 — Version 0.110.0 : les classeurs fidèles. Une formule traduite dans tous les sens, un format
 * d'affichage à la française, et l'aller-retour complet : écrire un classeur, le relire, retrouver le même.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ecrireOds } from "./classeur/ecrireOds";
import { ecrireXlsx } from "./classeur/ecrireXlsx";
import { montrer, numeroDeDate } from "./classeur/formats";
import { depuisFichier, depuisFrancais, recopier, suivreDecalage, suivreFeuille, versFichier, versFrancais, versOdf } from "./classeur/jetons";
import { lireXlsx, teinter } from "./classeur/lireXlsx";
import { Cellule, Classeur, nomLibre, nouvelleFeuille, refusNomFeuille, style } from "./classeur/modele";
import { cle, lirePlage } from "./classeur/refs";
import { enAdresses } from "./classeur/tableaux";
import { conversionsPour } from "./conversions";

const N = (t: string) => t.replace(/[\u00a0\u202f\u2007]/g, " ");
const m = (v: Parameters<typeof montrer>[0], f?: string) => N(montrer(v, f).t);

describe("0.110.0 — les formules, dans toutes leurs écritures", () => {
  it("se lisent et s'écrivent en français", () => {
    const f = depuisFrancais(`=SI(NB.SI.ENS(Données!A:A;">=1,5";'Mes écoles'!$B$2:C9;"")>1,5;{1.2;3.4};#N/A)&"a;b"`);
    expect(f).toBe(`IF(COUNTIFS(Données!A:A,">=1,5",'Mes écoles'!$B$2:C9,"")>1.5,{1,2;3,4},#N/A)&"a;b"`);
    expect(versFrancais(f)).toBe(`=SI(NB.SI.ENS(Données!A:A;">=1,5";'Mes écoles'!$B$2:C9;"")>1,5;{1.2;3.4};#N/A)&"a;b"`);
    expect(depuisFrancais("=somme(a1:b2; VRAI)")).toBe("SUM(A1:B2, TRUE)");
    expect(depuisFrancais("=SUM(A1;B1)")).toBe("SUM(A1,B1)");
    expect(depuisFrancais("=MAX.SI(A:A;B:B;1)")).toBe("MAXIFS(A:A,B:B,1)");
    expect(versFrancais("MAXIFS(A:A,B:B,#VALUE!)")).toBe("=MAX.SI.ENS(A:A;B:B;#VALEUR!)");
  });
  it("citent un tableau nommé", () => {
    const f = "SUM(Écoles[[#This Row],[Élèves]:[Classes]],Écoles[Effectif, réel])";
    expect(depuisFrancais(versFrancais(f))).toBe(f);
    expect(versFrancais("Écoles[[#Totals],[Élèves]]")).toBe("=Écoles[[#Totaux];[Élèves]]");
  });
  it("prennent les préfixes qu'un fichier Excel attend, et les perdent en revenant", () => {
    const f = `LET(x,XLOOKUP(A1,B:B,C:C),IFERROR(x+SUM(FILTER(D2#,D2#>x)),"x"))`;
    expect(versFichier(f)).toBe(`_xlfn.LET(_xlpm.x,_xlfn.XLOOKUP(A1,B:B,C:C),IFERROR(_xlpm.x+SUM(_xlfn._xlws.FILTER(_xlfn.ANCHORARRAY(D2),_xlfn.ANCHORARRAY(D2)>_xlpm.x)),"x"))`);
    expect(depuisFichier(versFichier(f))).toBe(f);
    expect(depuisFichier(versFichier("@A1:A9*2"))).toBe("@A1:A9*2");
  });
  it("suivent une recopie, une ligne insérée ou supprimée, une feuille renommée", () => {
    expect(recopier("$A1+B$1+SUM(A1:$B$2)+C:C", 2, 1)).toBe("$A3+C$1+SUM(B3:$B$2)+D:D");
    expect(recopier("A1", -1, 0)).toBe("#REF!");
    const plus = { axe: "l" as const, a: 2, n: 2 };
    expect(suivreDecalage("SUM(A1:A9)+A2+A3+B!A9+C:C", plus, "F", "F")).toBe("SUM(A1:A11)+A2+A5+B!A9+C:C");
    expect(suivreDecalage("SUM(F!A1:A9)+A9", plus, "F", "B")).toBe("SUM(F!A1:A11)+A9");
    const moins = { axe: "l" as const, a: 2, n: -3 };
    expect(suivreDecalage("SUM(A1:A9)+A3+A6+SUM(A3:A5)+SUM(A4:A9)", moins, "F", "F")).toBe("SUM(A1:A6)+#REF!+A3+SUM(#REF!)+SUM(A3:A6)");
    expect(suivreFeuille("SUM('Ma feuille'!A1:B2)+Autre!A1", "Ma feuille", "Écoles")).toBe("SUM(Écoles!A1:B2)+Autre!A1");
    expect(suivreFeuille("Autre!A1", "Autre", null)).toBe("#REF!");
  });
  it("s'écrivent pour LibreOffice", () => {
    expect(versOdf(`IF('Mes écoles'!A1:B$2="a,b",XLOOKUP(A1,B:B,C:C),TRUE)`)).toBe(`of:=IF([$'Mes écoles'.A1:.B$2]="a,b";COM.MICROSOFT.XLOOKUP([.A1];[.B:.B];[.C:.C]);TRUE())`);
  });
  it("une fonction n'est pas une cellule", () => {
    expect(depuisFrancais("=LOG10(A1)+ATAN2(1;2)")).toBe("LOG10(A1)+ATAN2(1,2)");
    expect(lirePlage("C:A")).toEqual({ l1: 0, c1: 0, l2: 1048575, c2: 2 });
    expect(lirePlage("A")).toBeNull();
  });
});

describe("0.110.0 — les formats d'affichage", () => {
  const j = numeroDeDate(2026, 9, 1);
  it("les nombres, à la française", () => {
    expect(m(1234567.891, "#,##0.00")).toBe("1 234 567,89");
    expect(m(1.005, "0.00")).toBe("1,01");
    expect(m(-1234.5, '#,##0.00\\ "€"')).toBe("-1 234,50 €");
    expect(m(0.256, "0.0%")).toBe("25,6%");
    expect(m(237181920, '0#" "##" "##" "##" "##')).toBe("02 37 18 19 20");
    expect(m(28000, "00000")).toBe("28000");
    expect(m(1000, "00000")).toBe("01000");
    expect(m(12.5, "#.##")).toBe("12,5");
    expect(m(1234567, '#,##0,"k"')).toBe("1 235k");
    expect(m(12345, "0.00E+00")).toBe("1,23E+04");
    expect(m(2.25, "# ?/?")).toBe("2 1/4");
    expect(m(-0.001, "0.0")).toBe("0,0");
    expect(m(0.1 + 0.2)).toBe("0,3");
    expect(m(1e20)).toBe("1E+20");
  });
  it("les parties d'un format : négatifs, zéro, textes, conditions", () => {
    const f = '0;[Red]"("0")";"néant";"« "@" »"';
    expect([m(5, f), m(-5, f), m(0, f), m("a", f)]).toEqual(["5", "(5)", "néant", "« a »"]);
    expect(montrer(-5, f).c).toBe("CE0500");
    expect(m(1, '[=1]0" classe";0" classes"')).toBe("1 classe");
    expect(m(3, '[=1]0" classe";0" classes"')).toBe("3 classes");
  });
  it("les dates et les durées", () => {
    expect(m(j, "dd/mm/yyyy")).toBe("01/09/2026");
    expect(m(j + 0.4375, "dddd d mmmm yyyy h:mm")).toBe("mardi 1 septembre 2026 10:30");
    expect(m(1.5, "[h]:mm")).toBe("36:00");
    expect(m(0.5, "hh:mm:ss")).toBe("12:00:00");
    expect(m(1, "dd/mm/yyyy")).toBe("01/01/1900");
    expect(m(j, "jj/mm/aaaa")).toBe("01/09/2026");
  });
});

/** Un classeur fictif qui réunit tout ce que l'outil promet de garder. */
function exemple(): Classeur {
  const f = nouvelleFeuille("Écoles", "f1");
  const g = nouvelleFeuille("Bilan de l'année", "f2");
  const titre = style({ gras: true, coul: "FFFFFF", fond: "000091", h: "center", v: "center", renvoi: true, bb: { g: "medium", c: "000091" } });
  const poser = (x: typeof f, l: number, c: number, v: Cellule) => x.cel.set(cle(l, c), v);
  ["UAI", "École", "Élèves", "Classes", "E/C", "Ouverture"].forEach((t, c) => poser(f, 0, c, { v: t, s: titre }));
  [["0280001A", "Jules Ferry", 120, 5, 24, 45901], ["0280002B", "La Vallée\n(annexe)", 85, 4, 21.25, 45902]].forEach((l, i) =>
    l.forEach((v, c) => poser(f, i + 1, c, c === 4 ? { v, f: `C${i + 2}/D${i + 2}`, s: style({ fmt: "0.00" }) } : { v, s: c === 5 ? style({ fmt: "dd/mm/yyyy", h: "right" }) : undefined })));
  poser(f, 4, 0, { v: "Note importante ", r: [{ t: "Note " }, { t: "importante ", s: style({ gras: true, coul: "CE0500" }) }], note: { t: "À vérifier\navec l'école", par: "C. G." } });
  poser(f, 4, 1, { v: "Annuaire", lien: "https://www.education.gouv.fr/?a=1&b=2" });
  poser(f, 4, 2, { v: "Bilan", lien: "#'Bilan de l''année'!A1" });
  poser(f, 5, 0, { v: { e: "#N/A" }, f: "NA()" });
  poser(f, 5, 1, { v: true });
  f.cols.set(1, { t: 28.5 });
  f.cols.set(3, { t: 9, cache: true });
  f.ligs.set(0, { t: 30 });
  f.ligs.set(4, { t: 15.75, auto: true, s: style({ ital: true }) });
  f.fusions.push({ l1: 7, c1: 0, l2: 8, c2: 2 });
  f.figer = { l: 1, c: 2 };
  f.onglet = "18753C";
  f.tableaux.push({ nom: "Écoles28", plage: { l1: 0, c1: 0, l2: 2, c2: 5 }, titres: true, totaux: false, filtre: [{ c: 1, valeurs: ["Jules Ferry"], vides: true }], colonnes: ["UAI", "École", "Élèves", "Classes", "E/C", "Ouverture"].map((nom) => ({ nom, formule: nom === "E/C" ? "Écoles28[[#This Row],[Élèves]]/Écoles28[[#This Row],[Classes]]" : undefined })), style: "TableStyleMedium2", lignesAlternees: true });
  f.valid.push({ plages: [{ l1: 1, c1: 1, l2: 40, c2: 1 }], type: "list", f1: "'Bilan de l''année'!$A$1:$A$5", videPermis: true, erreur: { titre: "Hors liste", texte: "Choisissez une école", genre: "warning" }, invite: false });
  f.mfc.push({ plages: [{ l1: 1, c1: 4, l2: 9, c2: 4 }], regles: [{ type: "cellIs", op: "greaterThan", formules: ["24"], s: style({ coul: "CE0500", fond: "FFE9E9" }), priorite: 1 }, { type: "colorScale", formules: [], priorite: 2, bornes: [{ type: "min" }, { type: "max" }], couleurs: ["FFFFFF", "000091"] }] });
  poser(g, 0, 0, { v: 205, f: "SUM(Écoles!C2:C3)", s: style({ fmt: '#,##0" élèves"', taille: 14 }) });
  poser(g, 2, 0, { v: "Jules Ferry", f: "FILTER(Écoles!B2:B3,Écoles!C2:C3>0)", mat: [2, 1] });
  g.repandu.set(cle(3, 0), "La Vallée\n(annexe)");
  g.sansQuadrillage = true;
  g.impression = { page: { orientation: "landscape", paperSize: "9", fitToHeight: "0" }, ajuster: true, marges: { left: "0.5", right: "0.5", top: "0.6", bottom: "0.6", header: "0.3", footer: "0.3" }, entete: { attrs: {}, textes: { oddFooter: "&CPage &P & suite" } } };
  return { feuilles: [f, g], noms: [{ nom: "Total", f: "'Bilan de l''année'!$A$1" }, { nom: "_xlnm.Print_Area", f: "'Bilan de l''année'!$A$1:$C$9", feuille: "f2" }], defaut: { police: "Arial", taille: 10 } };
}
/** Le même, sans les champs vides ni le chemin d'origine : de quoi comparer. */
const nu = (x: unknown): unknown =>
  x instanceof Map ? [...x].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, nu(v)]) : Array.isArray(x) ? x.map(nu) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== undefined && v !== false && k !== "origine" && !(k === "autres" && !Object.keys(v as object).length)).map(([k, v]) => [k, nu(v)])) : x;

describe("0.110.0 — l'aller-retour", () => {
  it("un classeur écrit en .xlsx se relit à l'identique", () => {
    const c = exemple();
    const { classeur, constat } = lireXlsx(ecrireXlsx(c, { titre: "Essai" }));
    const f = classeur.feuilles[0];
    // Seules hauteurs et largeurs par défaut s'ajoutent, dites par le fichier.
    for (const x of classeur.feuilles) delete x.hauteurDefaut;
    expect(f.figer).toEqual({ l: 1, c: 2 });
    expect(nu(classeur)).toEqual(nu(c));
    expect(constat).toEqual({ approche: [], perdu: [] });
  });
  it("les formules y portent le nom qu'Excel attend, et les dynamiques le disent", () => {
    const z = unzipSync(ecrireXlsx(exemple()));
    const xml = strFromU8(z["xl/worksheets/sheet2.xml"]);
    expect(xml).toContain('<c r="A3" t="str" cm="1"><f t="array" ref="A3:A4">_xlfn._xlws.FILTER(Écoles!B2:B3,Écoles!C2:C3&gt;0)</f><v>Jules Ferry</v></c>');
    expect(z["xl/metadata.xml"]).toBeDefined();
  });
  it("les images du fichier d'origine suivent leur feuille", () => {
    const z = unzipSync(ecrireXlsx(exemple()));
    const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    z["xl/worksheets/_rels/sheet2.xml.rels"] = strToU8(`<Relationships><Relationship Id="rId9" Type="${R}/drawing" Target="../drawings/drawing7.xml"/></Relationships>`);
    z["xl/drawings/drawing7.xml"] = strToU8('<xdr:wsDr><xdr:pic/></xdr:wsDr>');
    z["xl/drawings/_rels/drawing7.xml.rels"] = strToU8(`<Relationships><Relationship Id="rId1" Type="${R}/image" Target="../media/image1.png"/></Relationships>`);
    z["xl/media/image1.png"] = new Uint8Array([1, 2, 3]);
    z["[Content_Types].xml"] = strToU8(strFromU8(z["[Content_Types].xml"]).replace("<Override", '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing7.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override'));
    const origine = zipSync(z);
    const lu = lireXlsx(origine);
    expect(lu.constat.approche[0]).toMatch(/^1 image ou forme/);
    lu.classeur.feuilles.reverse();
    const rendu = unzipSync(ecrireXlsx(lu.classeur, { origine }));
    expect(rendu["xl/media/image1.png"]).toEqual(new Uint8Array([1, 2, 3]));
    expect(strFromU8(rendu["xl/worksheets/_rels/sheet1.xml.rels"])).toContain("/xl/drawings/drawing7.xml");
    expect(strFromU8(rendu["[Content_Types].xml"])).toContain('Extension="png"');
  });
  it("l'OpenDocument garde valeurs, formules, dates et listes", () => {
    const z = unzipSync(ecrireOds(exemple()));
    expect(Object.keys(z)[0]).toBe("mimetype");
    const x = strFromU8(z["content.xml"]);
    expect(x).toContain('table:formula="of:=[.C2]/[.D2]" office:value-type="float" office:value="24"');
    expect(x).toContain('office:date-value="2025-09-01"');
    expect(x).toContain("cell-content-is-in-list([$'Bilan de l''année'.$A$1:.$A$5])");
    expect(x).toContain('table:number-columns-spanned="3" table:number-rows-spanned="2"');
    expect(x).toContain("<text:p>La Vallée</text:p><text:p>(annexe)</text:p>");
  });
  it("refuse clairement ce qui n'est pas un classeur", () => {
    expect(() => lireXlsx(new Uint8Array([0xd0, 0xcf, 0x11]))).toThrow(/mot de passe/);
    expect(() => lireXlsx(strToU8("bonjour"))).toThrow(/n'est pas un classeur/);
  });
});

describe("0.110.0 — les petites règles", () => {
  it("un tableau nommé se lit en adresses", () => {
    const c = exemple();
    const [f, g] = c.feuilles;
    expect(enAdresses(c, "Écoles28[Élèves]", g, 0, 0)).toBe("Écoles!$C$2:$C$3");
    expect(enAdresses(c, "Écoles28[[#This Row],[Élèves]]", f, 2, 4)).toBe("$C$3");
    expect(enAdresses(c, "[@Classes]", f, 1, 4)).toBe("$D$2");
    expect(enAdresses(c, "Écoles28[[#Headers],[UAI]:[Élèves]]", f, 9, 9)).toBe("$A$1:$C$1");
    expect(enAdresses(c, "Écoles28[Absente]", f, 9, 9)).toBe("#REF!");
  });
  it("un nom de feuille est permis par Excel et unique", () => {
    expect(nomLibre("Écoles [2026]", ["écoles  2026"])).toBe("Écoles  2026 2");
    expect(refusNomFeuille("a/b", [])).toMatch(/refuse/);
    expect(refusNomFeuille("Bilan", ["bilan"])).toMatch(/déjà/);
  });
  it("une couleur de thème s'éclaircit comme dans Excel", () => {
    expect(teinter("4472C4", 0.7999816888943144)).toBe("DAE3F3");
    expect(teinter("FFFFFF", -0.1499984740745262)).toBe("D9D9D9");
  });
  it("un classeur à macros devient un Excel ordinaire ou un OpenDocument", () => {
    expect(conversionsPour("classeur", "a.xlsm").map((c) => c.vers)).toEqual(["pdf", "ods", "xlsx"]);
    expect(conversionsPour("classeur", "a.xls").map((c) => c.vers)).toEqual(["pdf"]);
  });
});
