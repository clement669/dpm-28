/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-112 — Version 0.112.0 : à plusieurs dans un classeur. La sélection et la saisie suivent les gestes des
 * collègues, deux saisies au même moment se signalent, l'historique se relit et l'on peut y revenir.
 */
import { describe, expect, it } from "vitest";
import { Atelier, CanalClasseur, Conflit, LigneClasseur } from "./classeur/atelier";
import { classeurAlors, momentsDuJournal, revenirA } from "./classeur/historique";
import { classeurVide } from "./classeur/modele";
import { Op } from "./classeur/operations";
import { touchees } from "./classeur/recaler";
import { cle, lirePlage } from "./classeur/refs";
import { deserialiser, serialiser } from "./classeur/serie";
import { Session } from "./classeur/session";
import { presentsSur, versPresenceClasseur } from "./classeurs";

/** Un journal commun, et un poste par personne ; `retenir` coupe les réceptions, le temps d'agir sans se voir. */
function bureau(...noms: string[]) {
  const lignes: LigneClasseur[] = [];
  let horloge = 1000;
  const coupes = new Set<string>();
  const depart = JSON.stringify(serialiser(classeurVide()));
  const postes = noms.map((nom) => {
    const canal: CanalClasseur = {
      lire: async (apres) => {
        if (coupes.has(nom)) throw new Error("coupé");
        return JSON.parse(JSON.stringify(lignes.filter((l) => l.id > apres)));
      },
      ecrire: async (base, gestes, quoi, envoi) => {
        lignes.push(JSON.parse(JSON.stringify({ id: lignes.length + 1, base, gestes, client: nom, envoi, auteur: `${nom}@exemple.fr`, moment: horloge, quoi })));
        return lignes.length;
      },
    };
    const s = new Session(new Atelier(deserialiser(JSON.parse(depart)), nom, canal));
    const conflits: Conflit[] = [];
    s.a.surReception = (l) => s.recevoir(l.gestes, nom === "luce" ? "Omar" : "Luce");
    s.a.surConflit = (c) => conflits.push(...c);
    return { s, conflits };
  });
  return {
    lignes, postes, coupes,
    avancer: (n: number) => (horloge += n),
    tous: async () => {
      for (let i = 0; i < 3; i++) for (const p of postes) await p.s.a.vider(500).then(() => p.s.a.recevoir());
    },
  };
}
const en = (a: string) => ({ l: lirePlage(a)!.l1, c: lirePlage(a)!.c1 });
const ecrire = (s: Session, a: string, t: string) => {
  s.choisir(en(a));
  s.commencer(t);
  expect(s.valider()).toBe(true);
};
const lu = (s: Session, a: string) => s.f.cel.get(cle(en(a).l, en(a).c))?.v;
const texte = (s: Session) => JSON.stringify(serialiser(s.a.cl));

describe("0.112.0 — ma place, quand un collègue agit (§CLASSEUR-SESSION-SUIVRE)", () => {
  it("garde ma sélection et ma formule en cours sur les mêmes cases", async () => {
    const { postes: [luce, omar], tous } = bureau("luce", "omar");
    ecrire(omar.s, "A5", "7");
    await tous();
    omar.s.choisir(en("B5"));
    omar.s.commencer("=A5*2");
    luce.s.choisirEntier("l", 1);
    luce.s.inserer("l");
    await tous();
    expect(omar.s.saisie).toMatchObject({ l: 5, c: 1, texte: "=A6*2", curseur: 5 });
    expect(omar.s.vue).toMatchObject({ l: 5, c: 1 });
    expect(omar.s.bouge.n).toBe(1);
    expect(omar.s.valider()).toBe(true);
    await tous();
    expect(lu(luce.s, "B6")).toBe(14);
    expect(texte(luce.s)).toBe(texte(omar.s));
  });
  it("ne touche pas à une formule incomplète, et suit un tri", async () => {
    const { postes: [luce, omar], tous } = bureau("luce", "omar");
    for (const [a, t] of [["A1", "Nom"], ["A2", "c"], ["A3", "b"], ["A4", "a"]]) ecrire(luce.s, a, t);
    await tous();
    omar.s.choisir(en("B2"));
    omar.s.commencer("=SOMME(");
    luce.s.a.faire([{ o: "tri", f: "f1", p: lirePlage("A2:B4")!, de: [2, 1, 0] }], "Tri");
    await tous();
    expect(omar.s.saisie).toMatchObject({ l: 3, c: 1, texte: "=SOMME(" });
  });
  it("dit ce que j'avais écrit si la ligne disparaît", async () => {
    const { postes: [luce, omar], tous } = bureau("luce", "omar");
    ecrire(luce.s, "A3", "x");
    await tous();
    omar.s.choisir(en("B3"));
    omar.s.commencer("à relancer lundi");
    luce.s.choisirEntier("l", 2);
    luce.s.supprimer("l");
    await tous();
    expect(omar.s.saisie).toBeNull();
    expect(omar.s.message?.texte).toContain("à relancer lundi");
  });
  it("ressortir d'une case sans rien changer ne défait pas la saisie d'un collègue", async () => {
    const { postes: [luce, omar], tous } = bureau("luce", "omar");
    ecrire(luce.s, "A1", "avant");
    await tous();
    omar.s.choisir(en("A1"));
    omar.s.commencer(null);
    ecrire(luce.s, "A1", "après");
    await tous();
    omar.s.valider();
    await tous();
    expect(lu(omar.s, "A1")).toBe("après");
  });
});

describe("0.112.0 — deux saisies au même moment (§CLASSEUR-ATELIER-CONFLIT)", () => {
  it("prévient les deux, chacun de son côté", async () => {
    const { postes: [luce, omar], coupes, tous } = bureau("luce", "omar");
    coupes.add("omar");
    ecrire(luce.s, "B2", "12");
    await luce.s.a.vider(300);
    ecrire(omar.s, "B2", "15");
    ecrire(omar.s, "C2", "à part");
    await new Promise((r) => setTimeout(r, 20));
    coupes.clear();
    await tous();
    expect([lu(luce.s, "B2"), lu(omar.s, "B2")]).toEqual([15, 15]);
    expect(omar.conflits).toMatchObject([{ l: 1, c: 1, mienne: true, auteur: "luce@exemple.fr" }]);
    expect(luce.conflits).toMatchObject([{ l: 1, c: 1, mienne: false, auteur: "omar@exemple.fr" }]);
  });
  it("se tait quand l'autre avait vu, ou quand les deux ont écrit la même chose", async () => {
    const { postes: [luce, omar], coupes, tous } = bureau("luce", "omar");
    ecrire(luce.s, "B2", "12");
    await tous();
    ecrire(omar.s, "B2", "15");
    await tous();
    coupes.add("omar");
    ecrire(luce.s, "B3", "oui");
    await luce.s.a.vider(300);
    ecrire(omar.s, "B3", "oui");
    await new Promise((r) => setTimeout(r, 20));
    coupes.clear();
    await tous();
    expect([...luce.conflits, ...omar.conflits]).toEqual([]);
  });
});

describe("0.112.0 — l'historique (§CLASSEUR-HISTORIQUE)", () => {
  const seance = async () => {
    const b = bureau("luce", "omar");
    const [luce, omar] = b.postes;
    const photo = { cl: serialiser(luce.s.a.cl), marque: 0, faites: [] };
    ecrire(luce.s, "A1", "Élèves");
    ecrire(luce.s, "A2", "24");
    await b.tous();
    b.avancer(120);
    ecrire(omar.s, "B2", "=A2*2");
    await b.tous();
    b.avancer(3600);
    luce.s.choisirEntier("l", 0);
    luce.s.inserer("l");
    ecrire(luce.s, "A3", "30");
    await b.tous();
    return { ...b, luce: luce.s, omar: omar.s, photo };
  };
  it("se lit par moments de travail, le plus récent d'abord", async () => {
    const { lignes } = await seance();
    const m = momentsDuJournal(lignes);
    expect(m.map((x) => x.auteur)).toEqual(["luce@exemple.fr", "omar@exemple.fr", "luce@exemple.fr"]);
    expect(m[1].quoi).toEqual(["Saisie en B2"]);
    expect(m[0].quoi).toContain("Insertion de 1 ligne");
  });
  it("reconstruit le classeur d'alors, et montre ce qui venait de changer", async () => {
    const { lignes, photo } = await seance();
    const m = momentsDuJournal(lignes)[1];
    const alors = classeurAlors([photo], lignes, m.lignes[0].id)!;
    expect(alors.cl.feuilles[0].cel.get(cle(1, 1))?.v).toBe(48);
    expect(alors.touche).toEqual([{ f: "f1", plage: lirePlage("B2") }]);
    expect(classeurAlors([{ ...photo, marque: 99 }], lignes, 1)).toBeNull();
  });
  it("y revient pour tout le monde, et « Annuler » rétablit", async () => {
    const { luce, omar, lignes, photo, tous } = await seance();
    const avant = texte(luce);
    const alors = classeurAlors([photo], lignes, momentsDuJournal(lignes)[1].lignes[0].id)!;
    luce.faire(revenirA(luce.a.cl, alors.cl), "Retour");
    await tous();
    expect([lu(luce, "A2"), lu(luce, "B2"), lu(omar, "B2")]).toEqual([24, 48, 48]);
    expect(texte(luce)).toBe(texte(omar));
    expect(revenirA(luce.a.cl, alors.cl)).toEqual([]);
    luce.annuler();
    await tous();
    expect(JSON.parse(texte(luce)).feuilles[0].cel.length).toBe(JSON.parse(avant).feuilles[0].cel.length);
    expect([lu(luce, "A3"), lu(omar, "B3")]).toEqual([30, 60]);
  });
  it("revient aussi quand des feuilles ont été ajoutées, renommées ou supprimées", async () => {
    const { postes: [luce, omar], tous } = bureau("luce", "omar");
    ecrire(luce.s, "A1", "5");
    luce.s.a.faire([{ o: "feuPlus", id: "f2", nom: "Bilan", rang: 1 }, { o: "cel", f: "f2", d: [[0, 0, { f: "'Feuille 1'!A1+1", v: null }]] }], "Feuille");
    await tous();
    const alors = deserialiser(JSON.parse(texte(luce.s)));
    luce.s.a.faire([{ o: "feuNom", f: "f1", nom: "Effectifs" }, { o: "feuMoins", f: "f2" }], "Ménage");
    await tous();
    luce.s.faire(revenirA(luce.s.a.cl, alors), "Retour");
    await tous();
    for (const { s } of [luce, omar]) {
      expect(s.a.cl.feuilles.map((f) => [f.id, f.nom])).toEqual([["f1", "Feuille 1"], ["f2", "Bilan"]]);
      expect(s.a.cl.feuilles[1].cel.get(0)?.v).toBe(6);
    }
  });
});

describe("0.112.0 — la présence", () => {
  it("compte chaque collègue une fois, sans mon onglet ni les postes éteints", () => {
    const p = (id: number, Email: string, Client: string, Moment: number, Classeur = 1) => versPresenceClasseur({ id, Classeur, Email, Client, Moment, Selection: JSON.stringify({ f: "f1", l: id, c: 0 }) });
    const r = presentsSur([p(1, "luce@exemple.fr", "a", 1000), p(2, "luce@exemple.fr", "b", 1010), p(3, "omar@exemple.fr", "c", 1005), p(4, "vieux@exemple.fr", "d", 100), p(5, "ailleurs@exemple.fr", "e", 1010, 2)], 1, "c", 1012);
    expect(r.map((x) => [x.email, x.vue?.l])).toEqual([["luce@exemple.fr", 2]]);
  });
  it("sait quelles cases un geste a touchées, une fois tout décalé", () => {
    const g: Op[] = [{ o: "cel", f: "f1", d: [[2, 0, { v: 1 }]] }, { o: "dec", f: "f1", axe: "l", a: 0, n: 1 }];
    expect(touchees(g).map((x) => [x.plage.l1, x.plage.l2])).toEqual([[3, 3], [0, 0]]);
  });
});

describe("0.112.1 — fusionner (retour de Clément)", () => {
  it("retire les bordures intérieures et garde le contour", () => {
    const s = new Session(new Atelier(classeurVide(), "moi", null));
    s.choisirPlage(lirePlage("B2:C3")!);
    const fin = { g: "thin" };
    s.bordures({ h: fin, b: fin, g: fin, d: fin, ih: fin, iv: fin }, "Toutes");
    s.fusionner();
    const x = (a: string) => s.f.cel.get(cle(en(a).l, en(a).c))?.s;
    expect(x("B2")).toMatchObject({ bh: fin, bg: fin });
    expect([x("B2")?.bd, x("B2")?.bb, x("C3")?.bh, x("C3")?.bg]).toEqual([undefined, undefined, undefined, undefined]);
    expect(x("C3")).toMatchObject({ bb: fin, bd: fin });
    s.annuler();
    expect(x("B2")).toMatchObject({ bd: fin, bb: fin });
  });
});
