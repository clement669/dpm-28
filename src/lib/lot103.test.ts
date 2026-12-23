/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT103 — La boîte mail : dossiers, listes, contexte d'un courriel. Données fictives.
 */
import { describe, expect, it } from "vitest";
import type { Dossier, Etiquette } from "../donnees/modele";
import type { Agent } from "./agents";
import type { Fiche } from "./annuaire";
import { arbreDossiers, cleConversation, dateBreve, identifiantPropose, lienTrompeur, lirePersonnes, lireResume, objetNu, parPeriode, separerCitation, versNomImap } from "./mail";
import { adresseExterieure, balisesDe, dossiersDuCourriel, expediteurDe, indexerFiches, lireInvitation, rendezVousDuCourriel, SANS_LIENS } from "./mailContexte";
import { nomDossierImap } from "./mailEssai";

const d = (nom: string, role = "", separateur = "/") => ({ nom, role, separateur, ouvrable: true });

describe("§MAIL-DOSSIERS", () => {
  it("range les dossiers habituels d'abord, puis les autres sous leur parent", () => {
    const l = arbreDossiers([d("Trash", "corbeille"), d("EILE/2026"), d("Zones"), d("EILE"), d("INBOX"), d("Envoy&AOk-s"), d("Drafts")]);
    expect(l.map((x) => [x.titre, x.role, x.niveau])).toEqual([
      ["Réception", "reception", 0],
      ["Brouillons", "brouillons", 0],
      ["Envoyés", "envoyes", 0],
      ["Corbeille", "corbeille", 0],
      ["EILE", "", 0],
      ["2026", "", 1],
      ["Zones", "", 0],
    ]);
  });
  it("comprend un serveur qui range tout sous INBOX", () => {
    const l = arbreDossiers([d("INBOX.Sent", "", "."), d("INBOX", "", "."), d("INBOX.EILE.2026", "", "."), d("INBOX.EILE", "", ".")]);
    expect(l.map((x) => [x.titre, x.niveau])).toEqual([["Réception", 0], ["Envoyés", 0], ["EILE", 0], ["2026", 1]]);
  });
  it("ne donne un rôle qu'une fois", () => {
    const l = arbreDossiers([d("Envoyes"), d("Sent", "envoyes")]);
    expect(l.filter((x) => x.role === "envoyes").map((x) => x.nom)).toEqual(["Sent"]);
  });
  it("écrit un nom de dossier comme le serveur", () => {
    for (const n of ["Envoyés", "R&D", "Réunion « été »", "Archives"]) expect(nomDossierImap(versNomImap(n))).toBe(n);
    expect(versNomImap("Envoyés")).toBe("Envoy&AOk-s");
  });
});

describe("§MAIL-MODELE", () => {
  it("lit les personnes d'un en-tête", () => {
    expect(lirePersonnes('"Martin, Jeanne" <j.martin@exemple.fr>, =?UTF-8?Q?=C3=89cole?= <e@exemple.fr>, k@exemple.fr')).toEqual([
      { nom: "Martin, Jeanne", adresse: "j.martin@exemple.fr" },
      { nom: "École", adresse: "e@exemple.fr" },
      { nom: "", adresse: "k@exemple.fr" },
    ]);
    expect(lirePersonnes("")).toEqual([]);
    expect(lirePersonnes("undisclosed-recipients:;")).toEqual([]);
  });
  it("lit un message de la liste", () => {
    const r = lireResume({
      uid: 4, lu: false, suivi: true, repondu: false, transfere: false, taille: 900, recu: 1798000000,
      entetes: "From: E <e@exemple.fr>\r\nSubject: RE: [EILE]\r\n Emploi du temps\r\nContent-Type: multipart/mixed; boundary=x\r\nReferences: <a@x> <b@x>\r\nIn-Reply-To: <b@x>\r\nImportance: High\r\n\r\n",
    });
    expect(r).toMatchObject({ objet: "RE: [EILE] Emploi du temps", pieces: true, important: true, references: ["<a@x>", "<b@x>"], suivi: true });
    expect(r.date?.getTime()).toBe(1798000000000);
  });
  it("reconnaît une conversation", () => {
    expect(objetNu("RE: TR: Re : Effectifs")).toBe("Effectifs");
    expect(objetNu("Rentrée 2027")).toBe("Rentrée 2027");
    expect(cleConversation("Fwd: Éffectifs !")).toBe("effectifs");
  });
  it("groupe par période", () => {
    const m = new Date(2026, 11, 23, 15);
    const j = (n: number) => ({ date: new Date(2026, 11, n, 9) });
    expect(parPeriode([j(23), j(23), j(22), j(21), j(15), j(2), { date: new Date(2025, 5, 1) }, { date: null }], m).map((g) => [g.titre, g.messages.length])).toEqual([
      ["Aujourd'hui", 2], ["Hier", 1], ["Cette semaine", 1], ["La semaine dernière", 1], ["Décembre", 1], ["Juin 2025", 1], ["Sans date", 1],
    ]);
    expect(dateBreve(new Date(2026, 11, 23, 9, 5), m)).toBe("09:05");
  });
  it("sépare le texte neuf de l'historique", () => {
    expect(separerCitation("Bonjour,\nD'accord.\n\nLe 12 déc. 2026 à 10:00, Jeanne Martin a écrit :\n> Bonjour")).toMatchObject({ neuf: "Bonjour,\nD'accord." });
    expect(separerCitation("Vu.\n\nDe : Jeanne\nEnvoyé : lundi\nObjet : x").neuf).toBe("Vu.");
    expect(separerCitation("De : Jeanne\nEnvoyé : lundi\ntransfert seul").cite).toBe("");
    expect(separerCitation("Le directeur a écrit une lettre.").cite).toBe("");
  });
  it("démasque un lien trompeur", () => {
    expect(lienTrompeur("https://www.education.gouv.fr/aide", "https://voleur.example/x")).toBe("education.gouv.fr");
    expect(lienTrompeur("impots.gouv.fr", "https://faux.gouv.fr/")).toBe("impots.gouv.fr");
    expect(lienTrompeur("cliquez ici", "https://voleur.example/")).toBe("");
    expect(lienTrompeur("education.gouv.fr", "https://www.education.gouv.fr/page")).toBe("");
  });
  it("propose l'identifiant prenom.nom", () => {
    expect(identifiantPropose("Jeanne.Martin@ac-orleans-tours.fr")).toBe("jeanne.martin");
    expect(identifiantPropose("j@exemple.fr", "Élise", "De La Tour")).toBe("elise.de-la-tour");
    expect(identifiantPropose("")).toBe("");
  });
});

const dossier = (id: number, titre: string, etiquettes: number[] = [], avancement = "En cours") => ({ id, titre, etiquettes, avancement }) as unknown as Dossier;
const dossiers = [dossier(1, "EILE 2026-2027"), dossier(2, "Carte scolaire R2027", [7]), dossier(3, "Suivi des ULIS"), dossier(4, "EILE 2025", [], "clos")];
const etiquettes = [{ id: 7, nom: "CTSD" }] as Etiquette[];
const clos = (x: Dossier) => x.avancement === "clos";

describe("§MAIL-CONTEXTE", () => {
  it("lit les balises utiles de l'objet", () => {
    expect(balisesDe("[EXTERNE] RE: [EILE] Emploi du temps [2]")).toEqual(["EILE"]);
  });
  it("reconnaît le dossier dont on parle", () => {
    const de = (objet: string, appris = SANS_LIENS) => dossiersDuCourriel(objet, dossiers, etiquettes, appris, clos).map((x) => [x.dossier.id, x.sur]);
    expect(de("RE: [EILE] Emploi du temps")).toEqual([[1, true]]);
    expect(de("[CTSD] ordre du jour")).toEqual([[2, true]]);
    expect(de("Carte scolaire R2027 : vos remarques")).toEqual([[2, true]]);
    expect(de("Effectifs ULIS à vérifier")).toEqual([[3, false]]);
    expect(de("Bonjour")).toEqual([]);
    // Ce que l'agent a dit l'emporte, même vers un dossier clos.
    expect(de("[EILE] suite", { balises: { eile: 4 }, conversations: {} })[0]).toEqual([4, true]);
    expect(de("RE: Bonjour", { balises: {}, conversations: { bonjour: 3 } })).toEqual([[3, true]]);
  });
  it("reconnaît qui écrit", () => {
    const fiches = [{ cle: "uai:0280001A", uai: "0280001A", courriel: "" }, { cle: "mairie:1", uai: "", courriel: "Mairie@ville.fr" }] as Fiche[];
    const i = indexerFiches(fiches);
    const agents = [{ id: 1, email: "j.martin@ac-orleans-tours.fr" }] as Agent[];
    const de = (adresse: string) => expediteurDe({ nom: "", adresse }, agents, i);
    expect(de("J.Martin@ac-orleans-tours.fr").type).toBe("agent");
    expect(de("ce.0280001a@ac-orleans-tours.fr")).toMatchObject({ type: "fiche", fiche: { cle: "uai:0280001A" } });
    expect(de("mairie@ville.fr")).toMatchObject({ type: "fiche", fiche: { cle: "mairie:1" } });
    expect(de("x@gmail.com")).toEqual({ type: "inconnu", exterieur: true });
    expect(adresseExterieure("a@eure-et-loir.gouv.fr")).toBe(false);
    expect(adresseExterieure("a@ac-paris.fr.voleur.com")).toBe(true);
  });
});

describe("§MAIL-CONTEXTE-RDV", () => {
  const recu = new Date(2026, 11, 23, 10);
  it("trouve une réunion, son heure et son lieu", () => {
    expect(rendezVousDuCourriel("RE: [EILE] Réunion", "Bonjour,\nJe vous propose une réunion le jeudi 14 janvier de 9h30 à 11h, salle Beauce.\nRéponse avant le 8 janvier.", recu)).toMatchObject([
      { jour: "2027-01-14", debut: "09:30", fin: "11:00", lieu: "Salle Beauce", titre: "Réunion" },
    ]);
  });
  it("lit une date et une heure sur deux lignes, et le lien de visio", () => {
    const [r] = rendezVousDuCourriel("Point", "Date : 12/01/2027\nHeure : 14 h\nLieu : DSDEN, 3e étage\nhttps://visio.numerique.gouv.fr/abc", recu);
    expect(r).toMatchObject({ jour: "2027-01-12", debut: "14:00", fin: "", lieu: "DSDEN, 3e étage", visio: "https://visio.numerique.gouv.fr/abc" });
  });
  it("ne prend ni une échéance, ni un horaire de travail, ni le passé", () => {
    expect(rendezVousDuCourriel("Enquête", "Merci de répondre avant le 15 janvier.", recu)).toEqual([]);
    expect(rendezVousDuCourriel("Réunion", "La réunion du 3 décembre 2026 à 14h s'est bien passée.", recu)).toEqual([]);
    expect(rendezVousDuCourriel("Réunion", "Le 12 janvier, 24 h de cours sont prévues.", recu)).toEqual([]);
  });
  it("lit une invitation jointe", () => {
    const ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Point effectifs\\, 1D\r\nDTSTART;TZID=Europe/Paris:20270114T093000\r\nDTEND;TZID=Europe/Paris:20270114T103000\r\nLOCATION:Salle\r\n  Beauce\r\nEND:VEVENT\r\nEND:VCALENDAR";
    expect(lireInvitation(ics)).toMatchObject({ jour: "2027-01-14", debut: "09:30", fin: "10:30", titre: "Point effectifs, 1D", lieu: "Salle Beauce" });
    expect(lireInvitation("rien")).toBeNull();
  });
});
