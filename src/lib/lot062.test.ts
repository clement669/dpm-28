/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.62.0 (lot J) : la zone « Reprendre » de l'accueil (§REPRENDRE).
 */
import { describe, expect, it } from "vitest";
import { accepter, carteVisible, choisirCartes, Contexte, documentParti, Journal, refuser, SILENCE_MS } from "./reprendre";

const JOUR = 86400;
const jour = Date.UTC(2026, 11, 14) / 1000;
const maintenant = (jour + 15 * 3600) * 1000;
const dossier = (o: object) => ({ id: 1, titre: "Carte scolaire", description: "", type: "", bureauPilote: "1D", responsable: 7, contributeurs: [], echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...o });
const doc = (o: object) => ({ id: 3, nature: "Document", titre: "Note aux maires", resume: "", bureau: "Division", contenu: "{}", texte: "", version: 0, marque: 0, validations: [], creePar: "", creeLe: 0, modifieePar: "moi@ac.fr", modifieeLe: maintenant / 1000 - 3600, archivee: false, ...o });
const ctx = (o: Partial<Contexte> = {}): Contexte => ({ journal: { refus: {} }, moi: { id: 7, email: "moi@ac.fr" }, dossiers: [], procedures: [], registre: [], jour, maintenant, ...o }) as Contexte;

describe("0.62.0 — Reprendre", () => {
  it("propose le dernier document modifié, sauf s'il est parti", () => {
    expect(choisirCartes(ctx({ procedures: [doc({})] as never })).map((c) => c.titre)).toEqual(["Note aux maires"]);
    const parti = doc({ contenu: '{"attrs":{"publipostage":{"registre":12}}}' });
    expect(documentParti(parti as never, [{ id: 12, etat: "Envoyé" }])).toBe(true);
    expect(documentParti(parti as never, [{ id: 12, etat: "Au visa" }])).toBe(false);
    expect(choisirCartes(ctx({ procedures: [parti] as never, registre: [{ id: 12, etat: "Envoyé" }] }))).toEqual([]);
    // Le document d'un collègue n'est pas « le mien ».
    expect(choisirCartes(ctx({ procedures: [doc({ modifieePar: "autre@ac.fr" })] as never }))).toEqual([]);
  });
  it("propose le dernier dossier ouvert et la dernière page, sans doublon", () => {
    const journal: Journal = {
      refus: {},
      dossier: { id: 1, quand: maintenant - 60_000 },
      page: { instantane: { adresse: "#/annuaire", defilement: 300, quand: maintenant - 120_000, masque: false }, lien: "#/annuaire", titre: "Annuaire", detail: "", icone: "fr-icon-file-line" },
    };
    const c = choisirCartes(ctx({ journal, dossiers: [dossier({})] as never }));
    expect(c.map((x) => x.genre)).toEqual(["dossier", "page"]);
    expect(c[1].detail).toBe("il y a 2 min");
    const doublon = { ...journal, page: { ...journal.page!, lien: "#/dossiers/1" } };
    expect(choisirCartes(ctx({ journal: doublon, dossiers: [dossier({})] as never })).map((x) => x.genre)).toEqual(["dossier"]);
  });
  it("suggère un dossier en retard ou à échéance dans deux jours, en disant pourquoi", () => {
    const d = [dossier({ id: 2, titre: "Enquête", echeance: jour + JOUR }), dossier({ id: 3, titre: "Lointain", echeance: jour + 10 * JOUR }), dossier({ id: 4, titre: "Pas à moi", responsable: 9, echeance: jour })];
    const c = choisirCartes(ctx({ dossiers: d as never }));
    expect(c.map((x) => [x.genre, x.titre, x.detail])).toEqual([["suggestion", "Enquête", "Échéance demain"]]);
    const retard = choisirCartes(ctx({ dossiers: [dossier({ id: 5, contributeurs: [7], responsable: 9, echeance: jour - 3 * JOUR })] as never }));
    expect(retard[0].detail).toBe("En retard : échéance il y a 3 jours");
  });
  it("« Pas maintenant » ferme la carte ; trois fois de suite, sa sorte se tait trente jours", () => {
    const c = { genre: "page" as const, cle: "page:#/carte" };
    let j: Journal = refuser({ refus: {} }, c, maintenant);
    expect(carteVisible(c, j, maintenant)).toBe(false);
    expect(carteVisible({ ...c, cle: "page:#/annuaire" }, j, maintenant)).toBe(true);
    j = refuser(refuser(j, { ...c, cle: "b" }, maintenant), { ...c, cle: "c" }, maintenant);
    expect(carteVisible({ ...c, cle: "d" }, j, maintenant + 1000)).toBe(false);
    expect(carteVisible({ ...c, cle: "d" }, j, maintenant + SILENCE_MS + 1)).toBe(true);
    expect(accepter(refuser({ refus: {} }, c, maintenant), "page").refus.page).toBeUndefined();
  });
});
