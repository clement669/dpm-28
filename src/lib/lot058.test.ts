import { describe, expect, it } from "vitest";
import { brouillonCourant, brouillonsVisibles, lireCarnet, modifierCourant, nouveauBrouillon, reprendre, supprimer } from "./brouillonsCourriers";

// Des brouillons fictifs réduits à l'essentiel : un texte, vide ou non.
type B = { t: string };
const NEUF: B = { t: "" };
const vide = (b: B) => !b.t;
const lire = (x: unknown) => ({ t: String((x as B | null)?.t ?? "") });

describe("§COURRIERS-BROUILLONS : plusieurs brouillons de courrier", () => {
  it("reprend l'ancien brouillon unique, une fois", () => {
    const c = lireCarnet(null, { t: "lettre aux maires" }, NEUF, lire, vide);
    expect(c.brouillons).toHaveLength(1);
    expect(brouillonCourant(c).b.t).toBe("lettre aux maires");
    expect(lireCarnet(null, { t: "" }, NEUF, lire, vide).brouillons[0].b).toEqual(NEUF);
  });

  it("relit un carnet gardé, et corrige un courant disparu", () => {
    const c = lireCarnet({ courant: "zz", brouillons: [{ id: "a", maj: 1, b: { t: "x" } }, { id: "b", maj: 2, b: { t: "y" } }] }, null, NEUF, lire, vide);
    expect(c.courant).toBe("a");
    expect(c.brouillons.map((e) => e.b.t)).toEqual(["x", "y"]);
  });

  it("« Nouveau courrier » garde l'ancien, sauf s'il est vide", () => {
    let c = lireCarnet(null, null, NEUF, lire, vide);
    c = nouveauBrouillon(c, NEUF, vide);
    expect(c.brouillons).toHaveLength(1); // le vide n'est pas gardé
    c = modifierCourant(c, { t: "premier" }, 10);
    c = nouveauBrouillon(c, NEUF, vide, 20);
    c = modifierCourant(c, { t: "second" }, 30);
    expect(brouillonsVisibles(c, vide).map((e) => e.b.t)).toEqual(["second", "premier"]);
  });

  it("reprendre, puis supprimer le courant, bascule sur le plus récent des autres", () => {
    let c = lireCarnet(null, { t: "a" }, NEUF, lire, vide);
    const premier = c.courant;
    c = nouveauBrouillon(c, NEUF, vide, 5);
    c = modifierCourant(c, { t: "b" }, 50);
    const second = c.courant;
    c = reprendre(c, premier, vide);
    expect(brouillonCourant(c).b.t).toBe("a");
    c = supprimer(c, premier, NEUF);
    expect(c.courant).toBe(second);
    c = supprimer(c, second, NEUF);
    expect(c.brouillons).toHaveLength(1);
    expect(brouillonCourant(c).b).toEqual(NEUF);
  });

  it("quitter un brouillon vide le fait disparaître", () => {
    let c = lireCarnet(null, { t: "a" }, NEUF, lire, vide);
    const premier = c.courant;
    c = nouveauBrouillon(c, NEUF, vide);
    c = reprendre(c, premier, vide);
    expect(c.brouillons).toHaveLength(1);
  });
});
