/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-111 — Version 0.111.0 : « Calculer », le tableur. Le moteur de calcul (§CALCUL-MOTEUR), la saisie à la
 * française (§CLASSEUR-SAISIE), les gestes sur un classeur (§CLASSEUR-OPERATIONS).
 */
import { describe, expect, it } from "vitest";
import { Moteur } from "./calcul/moteur";
import { montrer } from "./classeur/formats";
import { Atelier, CanalClasseur, LigneClasseur } from "./classeur/atelier";
import { depuisFrancais } from "./classeur/jetons";
import { Classeur, classeurVide, nouvelleFeuille, style, Valeur } from "./classeur/modele";
import { appliquer, Op } from "./classeur/operations";
import { cle, lirePlage } from "./classeur/refs";
import { lireSaisie } from "./classeur/saisie";
import { deserialiser, serialiser } from "./classeur/serie";

/** Une feuille d'essai : on y tape comme une personne, en français. */
function essai(depart: Record<string, string | number> = {}) {
  const cl: Classeur = classeurVide();
  const f = cl.feuilles[0];
  const m = new Moteur(cl);
  const k = (a: string) => {
    const p = lirePlage(a)!;
    return cle(p.l1, p.c1);
  };
  const taper = (saisies: Record<string, string | number>) => {
    const ks = Object.entries(saisies).map(([a, t]) => {
      const c = k(a);
      if (t === "") f.cel.delete(c);
      else if (typeof t === "string" && t.startsWith("=")) {
        const g = depuisFrancais(t);
        f.cel.set(c, { f: g, ...(m.demandeTableau(f, c, g) ? { mat: [1, 1] as [number, number] } : {}) });
      } else f.cel.set(c, { v: typeof t === "number" ? t : lireSaisie(t).v });
      return { f, k: c };
    });
    m.changer(ks);
  };
  taper(depart);
  const lire = (a: string): Valeur => f.cel.get(k(a))?.v ?? f.repandu.get(k(a)) ?? null;
  const vu = (plage: string) => {
    const p = lirePlage(plage)!;
    const r: string[] = [];
    for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) r.push(montrer(f.cel.get(cle(l, c))?.v ?? f.repandu.get(cle(l, c)) ?? null).t);
    return r.join(" ");
  };
  return { cl, f, m, taper, lire, vu, calc: (t: string) => (taper({ Z99: t }), montrer(lire("Z99")).t) };
}
const ECOLES = { A1: "École", B1: "Ville", C1: "Élèves", A2: "Ferry", B2: "Chartres", C2: 120, A3: "Moulin", B3: "Dreux", C3: 85, A4: "Hugo", B4: "Chartres", C4: 210, A5: "Perrault", B5: "Lucé", C5: 64 };

describe("0.111.0 — la saisie", () => {
  it("comprend nombres, pourcentages, dates et heures à la française", () => {
    expect(lireSaisie("1 234,5")).toEqual({ v: 1234.5, fmt: "#,##0.00" });
    expect(lireSaisie("12 %")).toEqual({ v: 0.12, fmt: "0%" });
    expect(lireSaisie("12", "0.0%").v).toBe(0.12);
    expect(lireSaisie("1er septembre 2026")).toEqual({ v: 46266, fmt: "d mmmm yyyy" });
    expect(lireSaisie("01/09/26").v).toBe(46266);
    expect(lireSaisie("31/02/2026").v).toBe("31/02/2026");
    expect(lireSaisie("8h30")).toEqual({ v: 8.5 / 24, fmt: "hh:mm" });
    expect(lireSaisie("-3,5 €").v).toBe(-3.5);
    expect(lireSaisie("vrai").v).toBe(true);
  });
  it("garde les zéros d'un code et le texte forcé", () => {
    expect(lireSaisie("01000").v).toBe("01000");
    expect(lireSaisie("0,5").v).toBe(0.5);
    expect(lireSaisie("0").v).toBe(0);
    expect(lireSaisie("'12").v).toBe("12");
    expect(lireSaisie("0280001A").v).toBe("0280001A");
    expect(lireSaisie("6e poste").v).toBe("6e poste");
  });
});

describe("0.111.0 — le moteur de calcul", () => {
  it("cherche, compte et additionne", () => {
    const e = essai(ECOLES);
    expect(e.calc('=RECHERCHEX("hugo";A2:A5;C2:C5)')).toBe("210");
    expect(e.calc('=RECHERCHEX("Prévert";A2:A5;C2:C5;"absente")')).toBe("absente");
    expect(e.calc('=RECHERCHEV("Moulin";A2:C5;3;FAUX)')).toBe("85");
    expect(e.calc('=INDEX(C2:C5;EQUIV("Perrault";A2:A5;0))')).toBe("64");
    expect(e.calc('=SOMME.SI.ENS(C2:C5;B2:B5;"Chartres")')).toBe("330");
    expect(e.calc('=NB.SI(C:C;">80")')).toBe("3");
    expect(e.calc('=TEXTE(46266;"jj/mm/aaaa")&" "&TEXTE(1234,5;"# ##0,00")')).toBe("01/09/2026 1\u202f234,50");
    expect(e.calc("=SOMMEPROD((B2:B5=\"Chartres\")*C2:C5)")).toBe("330");
    expect(e.calc("=RECHERCHEX(99;C2:C5;A2:A5;;1)")).toBe("Ferry");
    expect(e.calc("=RECHERCHEX(99;C2:C5;A2:A5;;-1)")).toBe("Moulin");
  });
  it("ne recalcule que ce qui dépend du changement, de proche en proche", () => {
    const e = essai({ A1: 1, A2: "=A1+1", A3: "=A2*10", B1: "=SOMME(A1:A3)" });
    expect(e.vu("A1:B3")).toBe("1 23 2  20 ");
    e.taper({ A1: 5 });
    expect(e.vu("A1:B3")).toBe("5 71 6  60 ");
    e.taper({ A2: "" });
    expect(e.lire("B1")).toBe(5);
  });
  it("suit une chaîne de vingt mille cases sans déborder", () => {
    const e = essai({ A1: 1 });
    for (let l = 1; l < 20000; l++) e.f.cel.set(cle(l, 0), { f: `A${l}+1` });
    e.m.reconstruire(true);
    expect(e.lire("A20000")).toBe(20000);
    e.taper({ A1: 2 });
    expect(e.lire("A20000")).toBe(20001);
  });
  it("signale une formule qui dépend d'elle-même, et s'en remet", () => {
    const e = essai({ A1: "=B1", B1: "=C1+A1", C1: 1 });
    expect(e.vu("A1:B1")).toBe("#BOUCLE! #BOUCLE!");
    e.taper({ A1: 4 });
    expect(e.vu("A1:B1")).toBe("4 5");
  });
  it("remplit plusieurs cases, et le dit quand la place manque", () => {
    const e = essai({ ...ECOLES, E1: '=FILTRE(A2:A5;B2:B5="Chartres")', F1: "=NBVAL(E1#)", G1: "=NBVAL(E1:E9)" });
    expect(e.vu("E1:G2")).toBe("Ferry 2 2 Hugo  ");
    e.taper({ B3: "Chartres" });
    expect(e.vu("E1:G3")).toBe("Ferry 3 3 Moulin   Hugo  ");
    e.taper({ E2: "occupé" });
    expect(e.lire("E1")).toEqual({ e: "#SPILL!" });
    expect(e.vu("E2:E3")).toBe("occupé ");
    e.taper({ E2: "" });
    expect(e.vu("E1:E3")).toBe("Ferry Moulin Hugo");
    e.taper({ B2: "Lucé", B3: "Lucé", B4: "Lucé" });
    expect(e.vu("E1:E3")).toBe("#CALC!  ");
    e.taper({ E1: "" });
    expect(e.f.repandu.size).toBe(0);
  });
  it("trie, dédoublonne, assemble", () => {
    const e = essai(ECOLES);
    e.taper({ E1: "=TRIER(UNIQUE(B2:B5))", F1: "=TRIERPAR(A2:A5;C2:C5;-1)", G1: "=ASSEMB.V(A2:A3;\"fin\")", H1: "=B2:B4&\"!\"", I1: "=TRANSPOSE(SEQUENCE(1;3;10;5))" });
    expect(e.vu("E1:E4")).toBe("Chartres Dreux Lucé ");
    expect(e.vu("F1:F4")).toBe("Hugo Ferry Moulin Perrault");
    expect(e.vu("G1:G3")).toBe("Ferry Moulin fin");
    expect(e.vu("H1:H3")).toBe("Chartres! Dreux! Chartres!");
    expect(e.vu("I1:I3")).toBe("10 15 20");
  });
  it("connaît LET et LAMBDA", () => {
    const e = essai(ECOLES);
    expect(e.calc("=LET(n;SOMME(C2:C5);m;NB(C2:C5);ARRONDI(n/m;1))")).toBe("119,8");
    expect(e.calc("=LET(double;LAMBDA(x;x*2);double(21))")).toBe("42");
    expect(e.calc("=SOMME(MAP(C2:C5;LAMBDA(x;SI(x>100;1;0))))")).toBe("2");
    expect(e.calc("=REDUCE(0;C2:C5;LAMBDA(a;b;a+b))")).toBe("479");
    expect(e.calc("=LAMBDA(x;y;x+y)(3;4)")).toBe("7");
  });
  it("suit les cases visées en calculant (INDIRECT, DECALER)", () => {
    const e = essai({ A1: 1, A2: 2, A3: 3, B1: "=SOMME(DECALER(A1;0;0;C1;1))", C1: "=D1+1", D1: 1, E1: '=INDIRECT("A"&D1)*10' });
    expect(e.vu("B1:E1")).toBe("3 2 1 10");
    e.taper({ D1: 2 });
    expect(e.vu("B1:E1")).toBe("6 3 2 20");
  });
  it("une référence simple à une plage se réduit à sa ligne, sauf en tableau", () => {
    const e = essai(ECOLES);
    e.f.cel.set(cle(2, 5), { f: "C2:C5*2" }); // F3, comme la relit un vieux classeur
    e.m.reconstruire(true);
    expect(e.lire("F3")).toBe(170);
  });
  it("garde le dernier résultat connu d'une fonction qu'il n'a pas", () => {
    const e = essai();
    e.f.cel.set(0, { f: "CUBEVALUE(A2)", v: 12 });
    e.f.cel.set(1, { f: "A1+1" });
    e.m.reconstruire(true);
    expect(e.vu("A1:B1")).toBe("12 13");
    expect(e.m.figees.size).toBe(1);
    e.taper({ C1: "=INCONNUE(1)" });
    expect(e.vu("C1:C1")).toBe("#NOM?");
  });
  it("les sous-totaux ignorent les lignes filtrées et les autres sous-totaux", () => {
    const e = essai({ A1: "t", A2: 1, A3: 2, A4: 3, A5: "=SOUS.TOTAL(9;A2:A4)", A6: "=SOUS.TOTAL(9;A2:A5)" });
    expect(e.vu("A5:A6")).toBe("6 6");
    e.f.filtre = { plage: { l1: 0, l2: 3, c1: 0, c2: 0 }, criteres: [{ c: 0, valeurs: ["1", "3"] }] };
    e.f.ligs.set(2, { cache: true });
    e.m.lignesCachees();
    expect(e.vu("A5:A6")).toBe("4 4");
  });
});

/** Le classeur, mis à plat pour comparer : cases dans l'ordre, allures en clair. */
const aPlat = (cl: Classeur) =>
  JSON.stringify([cl.noms, cl.feuilles.map((f) => ({ ...f, repandu: undefined, cel: [...f.cel].sort((a, b) => a[0] - b[0]), ligs: [...f.ligs].sort((a, b) => a[0] - b[0]), cols: [...f.cols].sort((a, b) => a[0] - b[0]) }))], (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** Sans les résultats des formules, que chaque poste recalcule. */
const sansResultats = (cl: Classeur) => aPlat({ ...cl, feuilles: cl.feuilles.map((f) => ({ ...f, cel: new Map([...f.cel].map(([k, c]) => [k, c.f === undefined ? c : { ...c, v: undefined, mat: undefined }])) })) });

/** Un tirage au sort toujours le même : un essai qui échoue se rejoue. */
export function hasard(graine: number) {
  let s = graine;
  return (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * n);
  };
}
function classeurMele(): Classeur {
  const cl = classeurVide();
  const [f, g] = [cl.feuilles[0], nouvelleFeuille("Mes écoles", "f2")];
  f.nom = "Bilan";
  cl.feuilles.push(g);
  for (let l = 0; l < 12; l++) for (let c = 0; c < 6; c++) f.cel.set(cle(l, c), c < 4 ? { v: l * 10 + c, s: c === 2 ? style({ gras: true }) : undefined } : { f: c === 4 ? `SUM(A${l + 1}:$C${l + 1})+'Mes écoles'!A${l + 1}` : `SUM(A$1:A${l + 1})`, v: 0 });
  for (let l = 0; l < 12; l++) g.cel.set(cle(l, 0), { v: l }).set(cle(l, 1), { f: `Bilan!B${l + 1}*Total`, v: 0 });
  cl.noms = [{ nom: "Total", f: "Bilan!$A$1:$B$9" }];
  f.fusions = [{ l1: 8, l2: 9, c1: 1, c2: 2 }];
  f.mfc = [{ plages: [{ l1: 0, l2: 11, c1: 0, c2: 0 }], regles: [{ type: "expression", formules: ["A1>B1"], priorite: 1 }] }];
  f.filtre = { plage: { l1: 0, l2: 11, c1: 0, c2: 3 }, criteres: [{ c: 1, valeurs: ["1"] }] };
  f.tableaux = [];
  g.tableaux = [{ nom: "T", plage: { l1: 0, l2: 11, c1: 0, c2: 2 }, titres: true, totaux: false, filtre: null, colonnes: [{ nom: "a" }, { nom: "b" }, { nom: "c" }] }];
  f.ligs.set(3, { t: 30 });
  f.cols.set(1, { t: 20, s: style({ ital: true }) });
  f.figer = { l: 2, c: 1 };
  return cl;
}
/** Un geste au hasard, sur une petite zone pour que les gestes se croisent. */
export function gesteAuHasard(cl: Classeur, h: (n: number) => number, n: number): Op {
  const f = cl.feuilles[h(cl.feuilles.length)];
  const p = () => {
    const [l1, c1] = [h(10), h(5)];
    return { l1, c1, l2: l1 + h(4), c2: c1 + h(3) };
  };
  switch (h(15)) {
    case 0:
    case 1:
      return { o: "cel", f: f.id, d: [[h(12), h(6), h(4) ? { v: `n${n}` } : null], [h(12), h(6), { f: `SUM(A${1 + h(9)}:B${1 + h(12)})` }]] };
    case 2:
      return { o: "sty", f: f.id, p: [p()], s: { gras: true, fond: h(2) ? "FFEE00" : null } };
    case 3:
      return { o: "sty", f: f.id, p: [{ l1: 0, l2: 1048575, c1: h(5), c2: 5 }], s: { ital: true } };
    case 4:
      return { o: "sty", f: f.id, p: [p()], bords: { h: { g: "thin" }, b: { g: "thin" }, iv: null } };
    case 5:
    case 6:
      return { o: "dec", f: f.id, axe: h(2) ? "l" : "c", a: h(9), n: 1 + h(3) };
    case 7:
    case 8:
      return { o: "dec", f: f.id, axe: h(2) ? "l" : "c", a: h(9), n: -1 - h(3) };
    case 9:
      return { o: "fus", f: f.id, p: p(), oui: h(3) > 0 };
    case 10: {
      const q = p();
      const de = Array.from({ length: q.l2 - q.l1 + 1 }, (_, i) => i).reverse();
      return { o: "tri", f: f.id, p: q, de };
    }
    case 11:
      return { o: "dep", f: f.id, p: p(), f2: cl.feuilles[h(cl.feuilles.length)].id, l: h(9), c: h(5) };
    case 12:
      return h(2) ? { o: "feuNom", f: f.id, nom: `Feuille ${n}` } : { o: "feuPlus", id: `n${n}`, nom: "Copie", rang: h(3), de: f.id };
    case 13:
      return h(3) ? { o: "note", f: f.id, l: h(9), c: h(5), n: h(2) ? { t: "à voir" } : null } : { o: "feuMoins", f: f.id };
    default:
      return h(2) ? { o: "dims", f: f.id, axe: "l", d: [[h(9), { t: 20 + h(9), cache: h(2) ? true : undefined }]] } : { o: "feuRang", f: f.id, rang: h(3) };
  }
}

describe("0.111.0 — les gestes", () => {
  it("chaque geste s'annule exactement (trois mille gestes au hasard)", () => {
    const h = hasard(28);
    for (let t = 0; t < 300; t++) {
      const cl = classeurMele();
      const pile: { op: Op; avant: string; inverse: Op[] }[] = [];
      for (let i = 0; i < 10; i++) {
        const avant = aPlat(cl);
        const op = gesteAuHasard(cl, h, i);
        pile.push({ op, avant, inverse: appliquer(cl, op).inverse });
      }
      for (const x of pile.reverse()) {
        x.inverse.forEach((o) => appliquer(cl, o));
        expect(aPlat(cl), JSON.stringify(x.op)).toBe(x.avant);
      }
    }
  });
  it("insérer une ligne décale les formules de tout le classeur et garde l'allure", () => {
    const cl = classeurMele();
    appliquer(cl, { o: "dec", f: "f1", axe: "l", a: 2, n: 2 });
    expect(cl.feuilles[0].cel.get(cle(4, 4))!.f).toBe("SUM(A5:$C5)+'Mes écoles'!A3");
    expect(cl.feuilles[1].cel.get(cle(4, 1))!.f).toBe("Bilan!B7*Total");
    expect(cl.noms[0].f).toBe("Bilan!$A$1:$B$11");
    expect(cl.feuilles[0].cel.get(cle(2, 2))).toEqual({ s: style({ gras: true }) });
  });
  it("couper-coller : ce qui désignait les cases les suit, jusque dans une autre feuille", () => {
    const cl = classeurVide();
    const [f, g] = [cl.feuilles[0], nouvelleFeuille("Autre", "f2")];
    cl.feuilles.push(g);
    f.cel.set(cle(0, 0), { v: 1 }).set(cle(0, 1), { f: "A1+C1" }).set(cle(5, 0), { f: "A1*2+B1" });
    appliquer(cl, { o: "dep", f: "f1", p: { l1: 0, l2: 0, c1: 0, c2: 1 }, f2: "f2", l: 3, c: 3 });
    expect(g.cel.get(cle(3, 4))!.f).toBe("D4+'Feuille 1'!C1");
    expect(f.cel.get(cle(5, 0))!.f).toBe("Autre!D4*2+Autre!E4");
  });
  it("trier déplace les formules avec leur ligne", () => {
    const cl = classeurVide();
    const f = cl.feuilles[0];
    [3, 1, 2].forEach((v, l) => f.cel.set(cle(l, 0), { v }).set(cle(l, 1), { f: `A${l + 1}*10` }));
    appliquer(cl, { o: "tri", f: "f1", p: { l1: 0, l2: 2, c1: 0, c2: 1 }, de: [1, 2, 0] });
    const m = new Moteur(cl);
    m.reconstruire(true);
    expect([0, 1, 2].map((l) => [f.cel.get(cle(l, 0))!.v, f.cel.get(cle(l, 1))!.f, f.cel.get(cle(l, 1))!.v])).toEqual([[1, "A1*10", 10], [2, "A2*10", 20], [3, "A3*10", 30]]);
  });
  it("un classeur enregistré se relit à l'identique", () => {
    const cl = classeurMele();
    expect(aPlat(deserialiser(JSON.parse(JSON.stringify(serialiser(cl)))))).toBe(aPlat(cl));
  });
});

/** Un journal de Grist simulé : les lignes prennent un numéro dans l'ordre où elles arrivent, après un délai au hasard. */
export function journalSimule(h: (n: number) => number, pannes = 0) {
  const lignes: LigneClasseur[] = [];
  const attendre = () => new Promise<void>((r) => setTimeout(r, h(4)));
  const canal = (client: string): CanalClasseur => ({
    lire: async (apres) => {
      await attendre();
      const r = lignes.filter((l) => l.id > apres);
      await attendre();
      return JSON.parse(JSON.stringify(r)) as LigneClasseur[];
    },
    ecrire: async (base, gestes, quoi, envoi) => {
      await attendre();
      // Une panne sur deux arrive après l'écriture : la réponse seule est perdue.
      const panne = pannes && h(pannes) === 0 ? 1 + h(2) : 0;
      if (panne === 1) throw new Error("panne");
      const id = lignes.length + 1;
      lignes.push(JSON.parse(JSON.stringify({ id, base, gestes, client, envoi, auteur: client, moment: 0, quoi })) as LigneClasseur);
      await attendre();
      if (panne === 2) throw new Error("panne");
      return id;
    },
  });
  return { lignes, canal };
}
describe("0.111.0 — le journal", () => {
  it("quatre postes agissent en même temps, et finissent tous avec le même classeur", async () => {
    for (let t = 0; t < 12; t++) {
      const h = hasard(100 + t);
      const j = journalSimule(h);
      const depart = JSON.stringify(serialiser(classeurMele()));
      const postes = ["a", "b", "c", "d"].map((c) => new Atelier(deserialiser(JSON.parse(depart)), c, j.canal(c)));
      let n = 0;
      for (let i = 0; i < 60; i++) {
        const p = postes[h(4)];
        n++;
        if (h(8) === 0) p.annuler();
        else p.faire([gesteAuHasard(p.cl, h, n)], `geste ${n}`);
        if (h(3) === 0) await new Promise((r) => setTimeout(r, h(6)));
        if (h(3) === 0) void postes[h(4)].recevoir();
      }
      for (let k = 0; k < 400 && !(postes.every((p) => p.calme) && postes.every((p) => p.marque === j.lignes.length)); k++) {
        await new Promise((r) => setTimeout(r, 2));
        for (const p of postes) void p.recevoir();
      }
      expect(postes.map((p) => [p.calme, p.marque]), postes.map((p) => p.erreur).join()).toEqual(postes.map(() => [true, j.lignes.length]));
      // Un poste qui arrive après coup relit tout et voit la même chose.
      const nouveau = new Atelier(deserialiser(JSON.parse(depart)), "e", j.canal("e"));
      await nouveau.recevoir();
      const voulu = sansResultats(nouveau.cl);
      postes.forEach((p, i) => expect(sansResultats(p.cl), `poste ${i}, essai ${t}`).toBe(voulu));
      // Et les formules donnent le même résultat partout.
      const valeurs = (cl: Classeur) => cl.feuilles.map((f) => [...f.cel].sort((a, b) => a[0] - b[0]).map(([k, c]) => [k, c.v]));
      postes.forEach((p) => expect(valeurs(p.cl)).toEqual(valeurs(nouveau.cl)));
      postes.forEach((p) => p.arreter());
    }
  }, 60000);
  it("deux gestes en même temps gardent chacun leur sens", async () => {
    const h = hasard(5);
    const j = journalSimule(h);
    const depart = JSON.stringify(serialiser(classeurMele()));
    const [a, b] = ["a", "b"].map((c) => new Atelier(deserialiser(JSON.parse(depart)), c, j.canal(c)));
    a.faire([{ o: "dec", f: "f1", axe: "l", a: 1, n: 1 }], "insérer");
    b.faire([{ o: "cel", f: "f1", d: [[4, 0, { v: "B" }], [5, 0, { f: "A5+1" }]] }], "écrire");
    for (let k = 0; k < 60; k++) await Promise.all([a.recevoir(), b.recevoir(), new Promise((r) => setTimeout(r, 1))]);
    for (const p of [a, b]) {
      expect(p.cl.feuilles[0].cel.get(cle(5, 0))?.v).toBe("B");
      expect(p.cl.feuilles[0].cel.get(cle(6, 0))?.f).toBe("A6+1");
    }
    // « Annuler » défait mon geste, là où il se trouve maintenant, et rien d'autre.
    b.annuler();
    expect(b.cl.feuilles[0].cel.get(cle(5, 0))?.v).toBe(40);
    expect(b.cl.feuilles[0].cel.get(cle(1, 0))?.v).toBeUndefined();
  });
});
