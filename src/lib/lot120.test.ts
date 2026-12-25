/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-120 — Version 0.120.0 : les vues enregistrées. Garder, retrouver, annuler, et suivre la feuille quand ses
 * lignes et ses colonnes bougent. Données fictives.
 */
import { describe, expect, it } from "vitest";
import { Atelier } from "./classeur/atelier";
import { classeurVide } from "./classeur/modele";
import { deserialiserFeuille, serialiserFeuille } from "./classeur/serie";
import { Session } from "./classeur/session";

const LIGNES = [["École", "Commune", "Élèves", "Classes"], ["Les Tilleuls", "Dreux", "100", "4"], ["Le Bourg", "Anet", "60", "3"], ["Jules-Ferry", "Dreux", "200", "8"]];
const remplir = (tableau = false) => {
  const s = new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
  LIGNES.forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
  s.choisir({ l: 1, c: 0 });
  if (tableau) s.creerTableau();
  else s.basculerFiltre();
  return s;
};
const lignes = (s: Session) => [...s.f.ligs].filter(([, x]) => x.cache).map(([l]) => l).sort();
const colonnes = (s: Session) => [...s.f.cols].filter(([, x]) => x.cache).map(([c]) => c).sort();
const masquer = (s: Session, c: number) => (s.choisirEntier("c", c), s.masquer("c", true));
const nom = (s: Session) => ((v) => (v && v !== "tout" ? v.nom : v))(s.vueActive);

describe("0.120.0 — les vues enregistrées", () => {
  for (const tableau of [false, true])
    it(`garde et retrouve un filtre et des colonnes masquées (${tableau ? "tableau" : "filtre de la feuille"})`, () => {
      const s = remplir(tableau);
      const t = s.objet?.nom;
      expect(nom(s)).toBe("tout");
      s.filtrerColonne(1, { valeurs: ["Dreux"] }, t);
      masquer(s, 3);
      expect(nom(s)).toBe(null);
      s.enregistrerVue("  Dreux ");
      expect(nom(s)).toBe("Dreux");
      s.montrerVue(null);
      expect([lignes(s), colonnes(s), nom(s)]).toEqual([[], [], "tout"]);
      s.montrerVue(s.f.vues![0]);
      expect([lignes(s), colonnes(s), nom(s)]).toEqual([[2], [3], "Dreux"]);
      // Un seul geste à annuler.
      s.annuler();
      expect([lignes(s), colonnes(s)]).toEqual([[], []]);
      expect(deserialiserFeuille(JSON.parse(JSON.stringify(serialiserFeuille(s.f)))).vues).toEqual(s.f.vues);
    });
  it("repose le filtre de la feuille s'il a été retiré", () => {
    const s = remplir();
    s.filtrerColonne(1, { valeurs: ["Anet"] });
    s.enregistrerVue("Anet");
    s.basculerFiltre();
    expect(s.f.filtre).toBeUndefined();
    s.montrerVue(s.f.vues![0]);
    expect(lignes(s)).toEqual([1, 3]);
    expect(nom(s)).toBe("Anet");
  });
  it("suit les lignes et les colonnes ajoutées, supprimées ou déplacées", () => {
    const s = remplir(true);
    s.filtrerColonne(1, { valeurs: ["Dreux"] }, s.objet!.nom);
    masquer(s, 3);
    s.enregistrerVue("Dreux");
    s.montrerVue(null);
    s.choisir({ l: 0, c: 0 });
    s.inserer("l");
    s.inserer("c");
    expect(s.f.vues![0]).toMatchObject({ cachees: [[4, 4]], criteres: [{ l: 1, c: 2 }] });
    s.montrerVue(s.f.vues![0]);
    expect([lignes(s), colonnes(s), nom(s)]).toEqual([[3], [4], "Dreux"]);
    s.annuler();
    s.deplacerColonne(2, 4);
    expect(s.f.vues![0]).toMatchObject({ cachees: [[3, 3]], criteres: [{ l: 1, c: 4 }] });
    s.montrerVue(s.f.vues![0]);
    expect([lignes(s), colonnes(s), nom(s)]).toEqual([[3], [3], "Dreux"]);
    s.annuler();
    s.choisirEntier("c", 3);
    s.supprimer("c");
    expect(s.f.vues![0].cachees).toEqual([]);
  });
  it("retient les rabats repliés, se renomme et se retire", () => {
    const s = remplir();
    s.choisirEntier("c", 2);
    s.creerRabat();
    const r = s.f.rabats![0];
    s.plier([r], true);
    s.enregistrerVue("Court");
    s.montrerVue(null);
    expect(s.estPlie(r)).toBe(false);
    s.montrerVue(s.f.vues![0]);
    expect(s.estPlie(r)).toBe(true);
    // Le même nom met la vue à jour au lieu d'en créer une seconde.
    masquer(s, 3);
    s.enregistrerVue("court");
    expect(s.f.vues).toHaveLength(1);
    expect(s.f.vues![0]).toMatchObject({ nom: "Court", cachees: [[3, 3]] });
    s.renommerVue(s.f.vues![0].id, "Résumé");
    expect(nom(s)).toBe("Résumé");
    s.retirerVue(s.f.vues![0].id);
    expect(s.f.vues ?? []).toEqual([]);
    expect(colonnes(s)).toEqual([3]);
  });
});
