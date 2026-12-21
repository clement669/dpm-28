/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.22.1 : dates, délais et écriture de la boîte à outils (§BOITE-DELAIS, §BOITE-ECRITURE).
 */
import { describe, expect, it } from "vitest";
import { age, ajouterMois, calculerEcheance, compterJours, semaineIso } from "./delais";
import { compter, dateEnLettres, montantEnLettres, nombreEnLettres, uniformiserNom } from "./ecriture";

describe("jours ouvrés", () => {
  it("décembre 2026 : Noël, week-ends, vacances", () => {
    const r = compterJours("2026-12-01", "2026-12-31", [{ nom: "de Noël", debut: "2026-12-19", reprise: "2027-01-04" }]);
    expect(r.calendaires).toBe(31);
    expect(r.weekEnds).toBe(8);
    expect(r.feries.map((f) => f.nom)).toEqual(["Noël"]);
    expect(r.ouvres).toBe(22);
    expect(r.ouvresEnVacances).toBe(8);
  });
});

describe("échéances", () => {
  it("deux mois de date à date, reportés au jour ouvré suivant", () => {
    expect(calculerEcheance("2026-03-15", 2, "mois", "apres", false).date).toBe("2026-05-15");
    // 2027-05-08 : Victoire 1945 (samedi) → lundi 10.
    const e = calculerEcheance("2027-03-08", 2, "mois", "apres", true);
    expect(e).toEqual({ date: "2027-05-10", avantReport: "2027-05-08", raison: "Victoire 1945" });
  });
  it("31 janvier + 1 mois = dernier jour de février", () => {
    expect(ajouterMois("2027-01-31", 1)).toBe("2027-02-28");
    expect(ajouterMois("2028-01-31", 1)).toBe("2028-02-29");
  });
  it("jours ouvrés, et à rebours", () => {
    expect(calculerEcheance("2026-12-24", 2, "jours-ouvres", "apres", false).date).toBe("2026-12-29");
    expect(calculerEcheance("2026-12-28", 15, "jours", "avant", true)).toEqual({ date: "2026-12-11", avantReport: "2026-12-13", raison: "dimanche" });
  });
});

describe("âge et semaine", () => {
  it("âge au 31 décembre", () => {
    expect(age("2016-03-15", "2026-12-31")).toEqual({ ans: 10, mois: 9, jours: 16 });
    expect(age("2016-12-31", "2026-12-31")).toEqual({ ans: 10, mois: 0, jours: 0 });
  });
  it("semaine ISO", () => {
    expect(semaineIso("2026-12-04")).toEqual({ semaine: 49, annee: 2026 });
    expect(semaineIso("2027-01-01")).toEqual({ semaine: 53, annee: 2026 });
  });
});

describe("en toutes lettres", () => {
  it("orthographe traditionnelle", () => {
    const cas: [number, string][] = [
      [21, "vingt et un"], [71, "soixante et onze"], [80, "quatre-vingts"], [81, "quatre-vingt-un"], [97, "quatre-vingt-dix-sept"],
      [200, "deux cents"], [222, "deux cent vingt-deux"], [1000, "mille"], [80000, "quatre-vingt mille"], [200000, "deux cent mille"],
      [2000000, "deux millions"], [200000000, "deux cents millions"], [1874, "mille huit cent soixante-quatorze"], [2026, "deux mille vingt-six"],
    ];
    for (const [n, t] of cas) expect(nombreEnLettres(n)).toBe(t);
  });
  it("orthographe rectifiée (1990)", () => {
    expect(nombreEnLettres(21, true)).toBe("vingt-et-un");
    expect(nombreEnLettres(2345, true)).toBe("deux-mille-trois-cent-quarante-cinq");
    expect(nombreEnLettres(2000300, true)).toBe("deux millions trois-cents");
  });
  it("montants et dates", () => {
    expect(montantEnLettres(1234.5)).toBe("mille deux cent trente-quatre euros et cinquante centimes");
    expect(montantEnLettres(1)).toBe("un euro");
    expect(montantEnLettres(2000000)).toBe("deux millions d'euros");
    expect(dateEnLettres("2026-12-01")).toBe("premier décembre deux mille vingt-six");
  });
});

describe("noms et comptage", () => {
  it("reconnaît le nom en capitales", () => {
    expect(uniformiserNom("DUPONT marie-hélène", "Prénom NOM", "nom-prenom")).toBe("Marie-Hélène DUPONT");
    expect(uniformiserNom("Mme Léa MARTIN", "NOM Prénom", "prenom-nom")).toBe("Mme MARTIN Léa");
    expect(uniformiserNom("jean durand", "NOM Prénom", "prenom-nom")).toBe("DURAND Jean");
    expect(uniformiserNom("hélène de la tour", "Prénom NOM", "prenom-nom")).toBe("Hélène DE LA TOUR");
  });
  it("compte", () => {
    const c = compter("Bonjour à tous. Voici la note !\n\nDeuxième paragraphe.");
    expect(c).toMatchObject({ mots: 8, phrases: 3, paragraphes: 2 });
  });
});

describe("listes quelconques", () => {
  it("met en forme", async () => {
    const { mettreEnForme } = await import("./ecriture");
    expect(mettreEnForme("  SAINT-GEORGES-SUR-EURE ", "mots")).toBe("Saint-Georges-sur-Eure");
    expect(mettreEnForme("saint-jean-de-la-ruelle", "mots")).toBe("Saint-Jean-de-la-Ruelle");
    expect(mettreEnForme("l'aigle", "mots")).toBe("L'Aigle");
    expect(mettreEnForme("lucé", "majuscules")).toBe("LUCÉ");
    expect(mettreEnForme("ÉCOLE DES  TILLEULS", "phrase")).toBe("École des tilleuls");
  });
});

describe("widgets de l'accueil", () => {
  it("compteurs", async () => {
    const w = await import("./widgets");
    const h = { sortie: 17 * 60, sortieVendredi: 16 * 60 + 30 };
    const vac = [{ nom: "de Noël", debut: "2026-12-19", reprise: "2027-01-04" }];
    expect(w.compteurVacances(new Date(2026, 11, 4, 10), vac)).toEqual({ valeur: "15", texte: "jours avant les vacances de Noël" });
    expect(w.compteurVacances(new Date(2026, 11, 24, 10), vac).arrive).toBe(true);
    expect(w.compteurWeekend(new Date(2026, 11, 4, 15, 0), h)).toEqual({ valeur: "1 h 30", texte: "avant le week-end" });
    expect(w.compteurWeekend(new Date(2026, 11, 4, 16, 45), h).arrive).toBe(true);
    expect(w.compteurWeekend(new Date(2026, 11, 2, 9), h)).toEqual({ valeur: "2", texte: "jours avant le week-end" });
    expect(w.compteurSortie(new Date(2026, 11, 3, 16, 10), h, false)).toEqual({ valeur: "50 min", texte: "avant l'heure de sortie" });
    expect(w.compteurDate(new Date(2026, 11, 4), { id: "x", type: "date", titre: "Commission", date: "2026-12-16" })).toEqual({ valeur: "J-12", texte: "Commission" });
  });
  it("lit prudemment les réglages", async () => {
    const w = await import("./widgets");
    const r = w.lireWidgets({ horloge: { style: "analogique" }, supplements: [{ type: "inconnu" }, { type: "date", date: "pas une date" }, ...Array(8).fill({ type: "vacances" })] });
    expect(r.horloge).toEqual({ visible: true, style: "analogique", secondes: false });
    expect(r.supplements[0]).toMatchObject({ type: "date", date: "" });
    expect(r.supplements).toHaveLength(w.MAX_SUPPLEMENTS); // 0.94.0 : six au plus (quatre avant)
    expect(w.grilleMois(2026, 11)[0]).toEqual(["", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  });
});
