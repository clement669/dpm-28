/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-POSTE — Tests du logiciel du poste : lecture de l'adresse du document, verdict des vérifications.
 */
import { describe, expect, it } from "vitest";
import { analyserAdresseDocument, lireVerification, ReponsePoste } from "./poste";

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
