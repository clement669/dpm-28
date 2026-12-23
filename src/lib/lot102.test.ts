/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-102 — Version 0.102.0 : l'essai de la boîte mail (§MAIL-ESSAI) : étapes, messages, noms des
 * dossiers, et un rapport qui ne révèle rien.
 */
import { describe, expect, it } from "vitest";
import { cheminDossier, CompteMail, EssaiMail, etapesEssai, messagesEssai, nomDossierImap, rapportEssai } from "./mailEssai";

const compte: CompteMail = { hote: "imaps.exemple.fr", port: 993, identifiant: "jdupont", mot_de_passe: true, envoi_hote: "", envoi_port: 465 };
const reussi: EssaiMail = {
  tentatives: [
    { voie: "direct", par: "", echec: "connexion", erreur: "pas de réponse en 8 secondes", duree_ms: 8000 },
    { voie: "proxy", par: "10.0.0.1:8080", echec: "", erreur: "", duree_ms: 200 },
  ],
  arret: "", refuse: false, erreur: "",
  lecture: {
    capacites: ["IDLE"], dossiers: [{ nom: "INBOX", separateur: "/" }, { nom: "INBOX/Secret", separateur: "/" }], total: 1240, quota: null, inchange: true,
    messages: [
      { uid: 9, lu: false, entetes: "From: =?UTF-8?B?w4ljb2xl?= <e@exemple.fr>\r\nSubject: =?UTF-8?Q?Rentr=C3=A9e?=\r\nDate: Mon, 21 Dec 2026 10:00:00 +0100\r\n\r\n" },
      { uid: 7, lu: true, entetes: "Subject: \u00c3\u00a9t\u00c3\u00a9\r\n\r\n" },
    ],
  },
  envoi: null, duree_ms: 9000,
};
const niveaux = (e: EssaiMail) => etapesEssai(e).map((x) => `${x.titre} ${x.lecture.niveau}`);

describe("0.102.0 — l'essai de la boîte mail", () => {
  it("dit chaque étape, et le chemin qui passe", () => {
    expect(niveaux(reussi)).toEqual(["Réseau ok", "Identification ok", "Lecture ok", "Rien n'a changé ok"]);
    expect(etapesEssai(reussi)[0].lecture.texte).toContain("par le proxy 10.0.0.1:8080");
  });
  it("s'arrête à l'étape en échec", () => {
    const base = { ...reussi, lecture: null };
    expect(niveaux({ ...base, arret: "reseau", tentatives: [reussi.tentatives[0]] })).toEqual(["Réseau ko"]);
    expect(niveaux({ ...base, arret: "accueil" })).toEqual(["Réseau ok", "Accueil du serveur ko"]);
    expect(niveaux({ ...base, arret: "lecture" })).toEqual(["Réseau ok", "Identification ok", "Lecture ko"]);
    const refus = etapesEssai({ ...base, arret: "identification", refuse: true })[1].lecture.texte;
    const coupure = etapesEssai({ ...base, arret: "identification", refuse: false })[1].lecture.texte;
    expect(refus).toContain("effacé le mot de passe");
    expect(coupure).not.toContain("effacé");
  });
  it("juge le serveur d'envoi à part", () => {
    const envoi = { tentatives: [reussi.tentatives[1]], repond: false, capacites: [], erreur: "554 non" };
    expect(niveaux({ ...reussi, envoi }).at(-1)).toBe("Serveur d'envoi ko");
    expect(niveaux({ ...reussi, envoi: { ...envoi, repond: true } }).at(-1)).toBe("Serveur d'envoi ok");
  });
  it("décode les en-têtes, encodés ou en UTF-8 brut", () => {
    const [a, b] = messagesEssai(reussi);
    expect([a.de, a.objet, a.lu]).toEqual(["École", "Rentrée", false]);
    expect(a.date?.toISOString()).toBe("2026-12-21T09:00:00.000Z");
    expect([b.de, b.objet, b.date]).toEqual(["(expéditeur inconnu)", "été", null]);
  });
  it("traduit les noms de dossiers", () => {
    expect(nomDossierImap("Envoy&AOk-s")).toBe("Envoyés");
    expect(nomDossierImap("R&-D")).toBe("R&D");
    expect(cheminDossier({ nom: "INBOX/Carte &AOk-coles", separateur: "/" })).toBe("Boîte de réception › Carte écoles");
  });
  it("rend un rapport sans identifiant, adresse, objet ni nom de dossier", () => {
    const r = rapportEssai({ ...reussi, erreur: "x" }, compte, "0.102.0");
    for (const secret of ["jdupont", "Rentrée", "École", "e@exemple.fr", "Secret"]) expect(r).not.toContain(secret);
    const refus = rapportEssai({ ...reussi, lecture: null, arret: "identification", refuse: true, erreur: "NO user=<jdupont>, jean.dupont@exemple.fr" }, compte, "0.102.0");
    expect(refus).not.toMatch(/dupont/i);
    expect(refus).toContain("imaps.exemple.fr:993");
  });
});
