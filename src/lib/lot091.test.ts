/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-91 — Version 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES).
 */
import { describe, expect, it } from "vitest";
import type { Fiche } from "./annuaire";
import {
  avancementDe,
  avancementDuDossier,
  Campagne,
  etatDe,
  messagesRelance,
  modeleRelance,
  nouveauxDestinataires,
  reconnaitre,
  ReponseCampagne,
  reponsesAttenduesDe,
  resumeAvancement,
  texteRelances,
  trierReponses,
  versReponseCampagne,
} from "./campagnes";
import { destinatairesIndividuels } from "./publipostage";

const fiche = (cle: string, nom: string, commune: string, uai: string, courriel = ""): Fiche =>
  ({ cle, categorie: "ecole", nom, nature: "École élémentaire", statut: "Public", uai, commune, codeCommune: "", codePostal: "", adresse: [], telephone: "", courriel, site: "", lat: null, lon: null, circonscription: "", bassin: "", educationPrioritaire: "", options: [], horaires: [], lienOfficiel: "", responsable: { civilite: "Madame", nom: "Claire Martin", fonction: "Directrice" }, note: "", corrections: {}, recherche: "" }) as unknown as Fiche;

const FICHES = [
  fiche("uai:0280001A", "École élémentaire Jules Ferry", "Lucé", "0280001A", "ce.0280001a@ac-orleans-tours.fr"),
  fiche("uai:0280002B", "École élémentaire Jules Ferry", "Dreux", "0280002B", "ce.0280002b@ac-orleans-tours.fr"),
  fiche("uai:0280003C", "École maternelle Les Tilleuls", "Mainvilliers", "0280003C"),
];
const parCle = new Map(FICHES.map((f) => [f.cle, f]));

const rep = (id: number, cle: string, x: Partial<ReponseCampagne> = {}): ReponseCampagne => ({ id, campagne: 1, cle, nom: parCle.get(cle)?.nom ?? cle, recueLe: null, source: "", piece: 0, relances: 0, relanceeLe: null, note: "", ...x });
const REPONSES = [rep(1, "uai:0280001A"), rep(2, "uai:0280002B", { relances: 1, relanceeLe: Date.UTC(2026, 11, 15, 9) / 1000 }), rep(3, "uai:0280003C", { recueLe: 1765843200 })];
const JOUR = Date.UTC(2026, 11, 16) / 1000;
const campagne = (x: Partial<Campagne> = {}): Campagne => ({ id: 1, dossier: 9, titre: "Enquête de rentrée", demande: "le tableau des effectifs prévus", echeance: Date.UTC(2026, 11, 18) / 1000, close: false, creePar: "", creeLe: null, ...x });

describe("§CAMPAGNES-ETAT", () => {
  it("répondu, relancé, pas encore", () => {
    expect(REPONSES.map(etatDe)).toEqual(["attendue", "relancee", "recue"]);
    expect(avancementDe(REPONSES)).toEqual({ total: 3, recues: 1, relancees: 1, attendues: 1 });
    expect(resumeAvancement(avancementDe(REPONSES))).toBe("1 / 3 réponses");
  });
  it("ceux qui n'ont pas répondu passent devant", () => {
    expect(trierReponses([REPONSES[2], REPONSES[1], REPONSES[0]], parCle).map((r) => r.id)).toEqual([1, 2, 3]);
  });
  it("la carte du dossier additionne ses campagnes ouvertes", () => {
    const deux = [...REPONSES, rep(4, "uai:0280001A", { campagne: 2, recueLe: 1 }), rep(5, "uai:0280001A", { campagne: 3 })];
    const a = avancementDuDossier(9, [campagne(), campagne({ id: 2 }), campagne({ id: 3, close: true })], deux);
    expect(a).toMatchObject({ total: 4, recues: 2, campagnes: 2 });
    expect(avancementDuDossier(8, [campagne()], deux)).toBeNull();
  });
  it("pas de doublon à l'ajout de destinataires", () => {
    expect(nouveauxDestinataires([FICHES[0], FICHES[0], FICHES[2]], [REPONSES[0]]).map((f) => f.cle)).toEqual(["uai:0280003C"]);
  });
  it("lit une ligne Grist, même incomplète", () => {
    expect(versReponseCampagne({ id: 4, Campagne: 2, Cle: "uai:x", RecueLe: 0 })).toMatchObject({ id: 4, campagne: 2, recueLe: null, relances: 0, piece: 0 });
  });
});

describe("§CAMPAGNES-RECONNAITRE", () => {
  it("par l'adresse de l'expéditeur", () => {
    expect(reconnaitre({ de: "Direction <CE.0280002B@ac-orleans-tours.fr>" }, REPONSES, parCle)?.reponse.id).toBe(2);
  });
  it("par l'UAI dans le nom du fichier", () => {
    expect(reconnaitre({ nomFichier: "previsions_0280001A.xlsx" }, REPONSES, parCle)?.reponse.id).toBe(1);
  });
  it("par la commune quand un seul destinataire y est", () => {
    expect(reconnaitre({ nomFichier: "Réponse école Mainvilliers.pdf" }, REPONSES, parCle)?.reponse.id).toBe(3);
  });
  it("deux homonymes sans commune : on ne choisit pas", () => {
    expect(reconnaitre({ nomFichier: "Ecole elementaire Jules Ferry.pdf" }, REPONSES, parCle)).toBeNull();
    expect(reconnaitre({ nomFichier: "Ecole elementaire Jules Ferry Dreux.pdf" }, REPONSES, parCle)?.reponse.id).toBe(2);
  });
  it("rien de reconnaissable", () => {
    expect(reconnaitre({ nomFichier: "scan001.pdf" }, REPONSES, parCle)).toBeNull();
  });
});

describe("§CAMPAGNES-MESSAGERIE", () => {
  it("un courriel reçu propose la réponse attendue, la campagne citée dans l'objet d'abord", () => {
    const reps = [rep(1, "uai:0280001A"), rep(6, "uai:0280001A", { campagne: 2 })];
    const r = reponsesAttenduesDe({ de: "ce.0280001a@ac-orleans-tours.fr", objet: "RE: Structures 2027" }, [campagne(), campagne({ id: 2, titre: "Structures 2027" })], reps, parCle);
    expect(r.map((x) => x.campagne.id)).toEqual([2, 1]);
  });
  it("une réponse déjà reçue ou une campagne close ne se propose plus", () => {
    const reps = [rep(1, "uai:0280001A", { recueLe: 5 }), rep(6, "uai:0280001A", { campagne: 2 })];
    expect(reponsesAttenduesDe({ de: "ce.0280001a@ac-orleans-tours.fr", objet: "" }, [campagne(), campagne({ id: 2, close: true })], reps, parCle)).toEqual([]);
  });
});

describe("§CAMPAGNES-RELANCE", () => {
  it("le modèle reprend le titre, la demande et l'échéance", () => {
    const m = modeleRelance(campagne(), JOUR);
    expect(m.objet).toBe("Relance : Enquête de rentrée");
    expect(m.corps).toContain("« Enquête de rentrée » (le tableau des effectifs prévus), attendue pour le vendredi 18 décembre. Pourriez-vous me la faire parvenir d'ici là ?");
    expect(modeleRelance(campagne(), JOUR, true).objet).toBe("Nouvelle relance : Enquête de rentrée");
    expect(modeleRelance(campagne({ echeance: Date.UTC(2026, 11, 10) / 1000 }), JOUR).corps).toContain("dès que possible");
  });
  it("un message par destinataire ayant une adresse, champs remplis", () => {
    const dest = new Map(destinatairesIndividuels(FICHES).map((d) => [d.fiche.cle, d]));
    const { messages, sansAdresse } = messagesRelance(
      modeleRelance(campagne(), JOUR),
      REPONSES.map((r) => ({ reponse: r, destinataire: dest.get(r.cle)! })),
      { maireAuMasculin: false, date: new Date(2026, 11, 16), auteur: { prenom: "Hélène", nom: "Morin", fonction: "Cheffe de bureau", telephone: "", courriel: "", bureau: "", genre: "Féminin" } },
    );
    expect(messages.map((x) => x.reponse)).toEqual([1, 2]);
    expect(sansAdresse.map((x) => x.id)).toEqual([3]);
    expect(messages[0].a).toEqual(["ce.0280001a@ac-orleans-tours.fr"]);
    expect(messages[0].corps).toMatch(/^Madame la Directrice,/);
    expect(messages[0].corps).toContain("Hélène MORIN\nCheffe de bureau\n");
    expect(messages[0].corps).not.toContain("«Formule");
    expect(messages[0].corps).toContain("d'ici là\u00a0?");
  });
  it("dit combien de fois on a relancé", () => {
    expect(texteRelances(REPONSES[1], JOUR)).toBe("relancé, le 15 déc.");
    expect(texteRelances({ ...REPONSES[1], relances: 2 }, JOUR)).toBe("relancé 2 fois, le 15 déc.");
    expect(texteRelances(REPONSES[0], JOUR)).toBe("");
  });
});
