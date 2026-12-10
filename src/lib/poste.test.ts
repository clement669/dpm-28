/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-POSTE — Tests du logiciel du poste : lecture de l'adresse du document, verdict des vérifications.
 */
import { describe, expect, it } from "vitest";
import { analyserAdresseDocument, lireVerification, ReponsePoste } from "./poste";
import { gesteDuLien } from "../poste/navigateur";
import { empreinteSignal } from "../poste/transportPoste";

const G = "https://grist.numerique.gouv.fr";
const rep = (statut: number, corps: unknown, erreur = ""): ReponsePoste => ({
  statut,
  corps: typeof corps === "string" ? corps : JSON.stringify(corps),
  erreur,
  chemin: "par le proxy 10.0.0.1:8080 (détection automatique (WPAD))",
  duree_ms: 120,
});

describe("analyserAdresseDocument", () => {
  it("lit l'adresse affichée par le navigateur", () => {
    expect(analyserAdresseDocument(`${G}/o/dpm28/AbCdEf123456/Pilotage-DPM/p/3`)).toEqual({ serveur: G, document: "AbCdEf123456" });
  });
  it("lit les adresses /doc/ et de l'API, et celles collées sans https://", () => {
    expect(analyserAdresseDocument(`${G}/doc/AbCdEf123456`)?.document).toBe("AbCdEf123456");
    expect(analyserAdresseDocument(`${G}/o/dpm28/api/docs/AbCdEf123456/tables`)?.document).toBe("AbCdEf123456");
    expect(analyserAdresseDocument(`${G}/api/docs/AbCdEf123456`)?.document).toBe("AbCdEf123456");
    expect(analyserAdresseDocument(` grist.numerique.gouv.fr/o/dpm28/AbCdEf123456/Nom `)).toEqual({ serveur: G, document: "AbCdEf123456" });
  });
  it("refuse ce qui n'est pas une adresse de document", () => {
    expect(analyserAdresseDocument("")).toBeNull();
    expect(analyserAdresseDocument("AbCdEf123456")).toBeNull();
    expect(analyserAdresseDocument(`${G}/o/dpm28/`)).toBeNull();
    expect(analyserAdresseDocument(`http://grist.numerique.gouv.fr/o/dpm28/AbCdEf123456`)).toBeNull();
  });
});

describe("lireVerification", () => {
  it("reconnaît une clé Grist et nomme le compte", () => {
    const l = lireVerification("profil", rep(200, { id: 5, name: "Agent Fictif", email: "agent.fictif@exemple.fr" }));
    expect(l.niveau).toBe("ok");
    expect(l.texte).toContain("Agent Fictif (agent.fictif@exemple.fr)");
  });
  it("dit qu'une clé est refusée, qu'un document est introuvable ou interdit", () => {
    expect(lireVerification("profil", rep(401, { error: "x" })).texte).toMatch(/ne reconnaît pas la clé/);
    expect(lireVerification("document", rep(404, { error: "x" })).texte).toMatch(/ne trouve pas/);
    expect(lireVerification("document", rep(403, { error: "x" })).texte).toMatch(/refuse l'accès/);
  });
  it("compte les tables du document et les modèles d'Albert", () => {
    expect(lireVerification("document", rep(200, { tables: [{ id: "A" }, { id: "B" }] })).texte).toBe("Le document est lisible (2 tables).");
    expect(lireVerification("albert", rep(200, { data: [{ id: "m" }] })).texte).toBe("Albert répond (1 modèle disponible).");
  });
  it("distingue un réglage manquant, un réseau coupé et la protection anti-robots", () => {
    expect(lireVerification("albert", rep(0, "", "clé Albert manquante")).niveau).toBe("attention");
    const coupe = lireVerification("document", rep(0, "", "error sending request ← 10060"));
    expect(coupe.niveau).toBe("ko");
    expect(coupe.detail).toContain("10060");
    expect(lireVerification("profil", rep(200, "<html>Incapsula incident</html>")).texte).toMatch(/anti-robots/);
  });
});

describe("gesteDuLien (logiciel du poste)", () => {
  const doc = `${G}/api/docs/AbCdEf123456`;
  const ici = "http://tauri.localhost";
  it("fait télécharger le document par le programme", () => {
    expect(gesteDuLien(`${doc}/download`, doc, ici)).toEqual({ type: "document-grist", chemin: "download" });
    expect(gesteDuLien(`${doc}/download/xlsx`, doc, ici)).toEqual({ type: "document-grist", chemin: "download/xlsx" });
  });
  it("envoie les liens extérieurs au navigateur et garde les liens internes", () => {
    expect(gesteDuLien("https://data.education.gouv.fr/explore", doc, ici).type).toBe("lien");
    expect(gesteDuLien(`${G}/o/dpm28/AbCdEf123456`, doc, ici).type).toBe("lien");
    expect(gesteDuLien("mailto:agent@exemple.fr", doc, ici).type).toBe("lien");
    expect(gesteDuLien(`${ici}/index.html#/dossiers`, doc, ici).type).toBe("interne");
    expect(gesteDuLien("blob:http://tauri.localhost/1234", doc, ici).type).toBe("fichier-local");
  });
});

describe("empreinteSignal", () => {
  it("change quand Quand ou Direct changent, pas autrement", () => {
    const a = empreinteSignal([{ id: 1, Quand: 10, Direct: "x", Autre: 1 }]);
    expect(empreinteSignal([{ id: 1, Quand: 10, Direct: "x", Autre: 2 }])).toBe(a);
    expect(empreinteSignal([{ id: 1, Quand: 11, Direct: "x" }])).not.toBe(a);
    expect(empreinteSignal([{ id: 1, Quand: 10, Direct: "y" }])).not.toBe(a);
  });
});
