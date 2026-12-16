/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-90 — Version 0.90.0 : le champ de date à la française (§SAISIE-DATE-LECTURE) et les absences
 * en barres du calendrier (§CALENDRIER-BARRES).
 */
import { describe, expect, it } from "vitest";
import { barresAbsences } from "./barresAbsences";
import { dateEnToutesLettres, formaterDate, grilleDuMois, isoValide, lireDate, raccourcisDate, remarqueJour } from "./saisieDate";

const AUJ = "2026-12-16"; // un mercredi
const NOEL = { nom: "de Noël", debut: "2026-12-19", reprise: "2027-01-04" };
const HIVER = { nom: "d'hiver", debut: "2027-02-13", reprise: "2027-03-01" };

describe("0.90.0 — lire une date à la française", () => {
  it.each([
    ["18/12/2026", "2026-12-18"],
    ["18/12/26", "2026-12-18"],
    ["18/12", "2026-12-18"],
    ["5/1", "2027-01-05"],
    ["18.12.2026", "2026-12-18"],
    ["18 12 2026", "2026-12-18"],
    ["18122026", "2026-12-18"],
    ["1812", "2026-12-18"],
    ["2026-12-18", "2026-12-18"],
    ["18 décembre", "2026-12-18"],
    ["vendredi 18 déc. 2026", "2026-12-18"],
    ["1er mars", "2027-03-01"],
    ["3 FÉVRIER 2027", "2027-02-03"],
    ["20", "2026-12-20"],
    ["10", "2027-01-10"],
  ])("« %s » → %s", (texte, attendu) => expect(lireDate(texte, AUJ)).toBe(attendu));

  it("comprend les mots du quotidien", () => {
    expect(lireDate("aujourd'hui", AUJ)).toBe(AUJ);
    expect(lireDate("Demain", AUJ)).toBe("2026-12-17");
    expect(lireDate("après-demain", AUJ)).toBe("2026-12-18");
    expect(lireDate("hier", AUJ)).toBe("2026-12-15");
    expect(lireDate("J-15", AUJ)).toBe("2026-12-01");
    expect(lireDate("j+3", AUJ)).toBe("2026-12-19");
    expect(lireDate("+10", AUJ)).toBe("2026-12-26");
  });

  it("comprend les jours de la semaine, toujours à venir", () => {
    expect(lireDate("vendredi", AUJ)).toBe("2026-12-18");
    expect(lireDate("ven.", AUJ)).toBe("2026-12-18");
    expect(lireDate("mercredi", AUJ)).toBe("2026-12-23"); // pas aujourd'hui : le suivant
    expect(lireDate("lundi prochain", AUJ)).toBe("2026-12-21");
    expect(lireDate("lundi en huit", AUJ)).toBe("2026-12-28");
  });

  it("comprend « dans… », « début », « mi », « fin »", () => {
    expect(lireDate("dans 2 semaines", AUJ)).toBe("2026-12-30");
    expect(lireDate("dans quinze jours", AUJ)).toBe("2026-12-31");
    expect(lireDate("dans un mois", AUJ)).toBe("2027-01-16");
    expect(lireDate("fin janvier", AUJ)).toBe("2027-01-29"); // le 31 est un dimanche : dernier jour ouvré
    expect(lireDate("début mars", AUJ)).toBe("2027-03-01");
    expect(lireDate("mi-février", AUJ)).toBe("2027-02-15");
    expect(lireDate("fin du mois", AUJ)).toBe("2026-12-31");
    expect(lireDate("fin de semaine", AUJ)).toBe("2026-12-18");
  });

  it("refuse ce qui n'existe pas, sans deviner", () => {
    expect(lireDate("31/04/2027", AUJ)).toBeNull();
    expect(lireDate("29/02/2027", AUJ)).toBeNull();
    expect(lireDate("bientôt", AUJ)).toBeNull();
    expect(lireDate("13/13", AUJ)).toBeNull();
    expect(lireDate("", AUJ)).toBe("");
    expect(lireDate("   ", AUJ)).toBe("");
  });

  it("affiche toujours jj/mm/aaaa et écrit la date en lettres", () => {
    expect(formaterDate("2027-03-01")).toBe("01/03/2027");
    expect(formaterDate("")).toBe("");
    expect(dateEnToutesLettres("2027-03-01")).toBe("lundi 1er mars 2027");
    expect(isoValide("2028-02-29")).toBe(true);
  });
});

describe("0.90.0 — le calendrier du champ connaît la division", () => {
  const ctx = { vacances: [NOEL, HIVER], fermeture: (iso: string) => (iso === "2026-12-24" ? "Fermeture de Noël" : null) };

  it("signale un week-end et propose le jour ouvré d'avant", () => {
    expect(remarqueJour("2026-12-20", ctx)).toEqual({ texte: "C'est un dimanche", proposition: "2026-12-18" });
  });
  it("signale un férié, en sautant une fermeture du service", () => {
    expect(remarqueJour("2026-12-25", ctx)).toEqual({ texte: "C'est un jour férié (Noël)", proposition: "2026-12-23" });
  });
  it("signale une fermeture du service", () => {
    expect(remarqueJour("2026-12-24", ctx)?.proposition).toBe("2026-12-23");
  });
  it("dit simplement les vacances, sans rien proposer", () => {
    expect(remarqueJour("2026-12-22", ctx)).toEqual({ texte: "Pendant les vacances de Noël : les écoles sont fermées" });
    expect(remarqueJour("2026-12-17", ctx)).toBeNull();
  });
  it("propose la veille ouvrée des prochaines vacances", () => {
    expect(raccourcisDate("2027-01-10", [NOEL, HIVER]).map((r) => r.iso)).toEqual(["2027-01-10", "2027-01-17", "2027-02-12"]);
    expect(raccourcisDate(AUJ, [NOEL]).find((r) => r.libelle.startsWith("Avant"))?.iso).toBe("2026-12-18");
  });
  it("montre un mois en six semaines, du lundi au dimanche", () => {
    const g = grilleDuMois(2027, 3);
    expect([g.length, g[0], g[41]]).toEqual([42, "2027-03-01", "2027-04-11"]);
  });
});

describe("0.90.0 — les absences en barres continues", () => {
  // Une semaine du lundi 14 au dimanche 20 décembre 2026, en jours (secondes Grist, minuit UTC).
  const J = (n: number) => Date.UTC(2026, 11, n) / 1000;
  const semaine = [14, 15, 16, 17, 18, 19, 20].map(J);
  it("une absence de plusieurs jours fait une seule barre, le nom une fois", () => {
    const absent = new Map([[J(15), [1]], [J(16), [1]], [J(17), [1, 2]], [J(18), [1]]]);
    const barres = barresAbsences(semaine, (j) => absent.get(j) ?? []);
    expect(barres).toEqual([
      { agent: 1, debut: 1, fin: 4, ligne: 0 },
      { agent: 2, debut: 3, fin: 3, ligne: 1 },
    ]);
  });
  it("un trou coupe la barre, et une ligne libérée resservit", () => {
    const absent = new Map([[J(14), [1]], [J(16), [1, 2]], [J(18), [3]]]);
    expect(barresAbsences(semaine, (j) => absent.get(j) ?? [])).toEqual([
      { agent: 1, debut: 0, fin: 0, ligne: 0 },
      { agent: 1, debut: 2, fin: 2, ligne: 0 },
      { agent: 2, debut: 2, fin: 2, ligne: 1 },
      { agent: 3, debut: 4, fin: 4, ligne: 0 },
    ]);
  });
});
