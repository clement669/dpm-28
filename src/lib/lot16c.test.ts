/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.20.0 : le registre du courrier départ (numéros, circuit, signataires).
 */
import { describe, expect, it } from "vitest";
import { correspond, ecrireSignataires, etapes, etapeSuivante, EntreeRegistre, lireCircuit, lireSignataires, numeroter, passage, resumeDestinataires } from "./registre";
import { CHAMPS } from "./publipostage";

const entree = (x: Partial<EntreeRegistre>): EntreeRegistre => ({
  id: 1, annee: 2026, objet: "", nature: "Courrier", destinataires: "", nbDestinataires: 0, dossier: 0, redacteur: "", le: 0, signataire: "", etat: "En préparation", circuit: [], fichier: 0, courrier: 0, note: "", ...x,
});

describe("registre du courrier départ", () => {
  it("numérote par année, dans l'ordre d'enregistrement, sans trou ni doublon", () => {
    const n = numeroter([
      { id: 7, annee: 2026 },
      { id: 3, annee: 2026 },
      { id: 12, annee: 2027 },
      { id: 9, annee: 2026 },
      { id: -2, annee: 2026 },
    ]);
    expect([n.get(3), n.get(7), n.get(9), n.get(12)]).toEqual(["DPM-2026-0001", "DPM-2026-0002", "DPM-2026-0003", "DPM-2027-0001"]);
    // Une ligne pas encore enregistrée (coupure de réseau) n'a pas de numéro provisoire.
    expect(n.has(-2)).toBe(false);
    // Deux enregistrements simultanés : deux lignes, donc deux numéros distincts, les mêmes sur tous les postes.
    expect(new Set(n.values()).size).toBe(n.size);
  });

  it("suit le circuit selon la nature : un courriel part sans parapheur", () => {
    expect(etapes("Courrier")).toEqual(["En préparation", "Au visa", "Au cabinet", "Signé", "Envoyé"]);
    expect(etapeSuivante(entree({ nature: "Courriel" }))).toBe("Envoyé");
    expect(etapeSuivante(entree({ etat: "Au cabinet" }))).toBe("Signé");
    expect(etapeSuivante(entree({ etat: "Envoyé" }))).toBeNull();
    expect(etapeSuivante(entree({ etat: "Annulé" }))).toBeNull();
  });

  it("lit prudemment le circuit et les signataires", () => {
    const c = lireCircuit('[{"etat":"En préparation","le":10,"par":"a"},{"etat":"Bizarre","le":11},{"etat":"Au visa","le":12,"par":"b"}]');
    expect(c.map((p) => p.etat)).toEqual(["En préparation", "Au visa"]);
    expect(passage({ circuit: c }, "Au visa")?.par).toBe("b");
    expect(lireCircuit("pas du JSON")).toEqual([]);
    const s = lireSignataires(ecrireSignataires([{ id: "x", libelle: " Le signataire ", bloc: "Ligne 1\nLigne 2" }, { id: "", libelle: "", bloc: "" }]));
    expect(s).toEqual([{ id: "x", libelle: "Le signataire", bloc: "Ligne 1\nLigne 2" }]);
    expect(lireSignataires(undefined)).toEqual([]);
  });

  it("résume les destinataires et cherche sans accents", () => {
    expect(resumeDestinataires(["Mairie de Chartres", "Mairie de Lucé", "Mairie de Dreux", "Mairie d'Anet", "Mairie de Chartres"])).toBe("Mairie de Chartres, Mairie de Lucé, Mairie de Dreux et 1 autre");
    const e = entree({ objet: "Dérogation scolaire", destinataires: "Mairie de Lucé" });
    expect(correspond(e, "DPM-2026-0004", "derogation luce")).toBe(true);
    expect(correspond(e, "DPM-2026-0004", "0004")).toBe(true);
    expect(correspond(e, "DPM-2026-0004", "carte")).toBe(false);
  });

  it("le champ «Référence» reprend le numéro du registre", () => {
    const ref = CHAMPS.find((c) => c.nom === "Référence")!;
    expect(ref.valeur({} as never, { maireAuMasculin: false, date: new Date(), reference: "DPM-2026-0042" })).toBe("DPM-2026-0042");
    expect(ref.valeur({} as never, { maireAuMasculin: false, date: new Date() })).toBe("");
  });
});
