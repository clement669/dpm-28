/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-PROTECTION — Reconnaître une base de l'outil (même en retard) et vérifier le mot de passe.
 */
import { describe, expect, it } from "vitest";
import { EtatDocument, TABLES } from "./schema";
import { empreinte, natureDocument, SOCLE, verifierMotDePasse } from "./protection";

function etatAvec(ids: string[]): EtatDocument {
  const etat: EtatDocument = {};
  for (const t of TABLES) etat[t.id] = ids.includes(t.id) ? Object.fromEntries(t.colonnes.map((c) => [c.id, {}])) : undefined;
  return etat;
}

describe("nature du document", () => {
  it("le socle ne nomme que des tables du schéma, et reste figé", () => {
    const ids = TABLES.map((t) => t.id);
    expect(SOCLE.filter((s) => !ids.includes(s))).toEqual([]);
    expect(SOCLE.length).toBe(55);
  });

  it("complet quand rien ne manque", () => {
    expect(natureDocument(etatAvec(TABLES.map((t) => t.id)))).toBe("complet");
  });

  it("en retard : tables récentes ou colonnes absentes, sans mot de passe", () => {
    expect(natureDocument(etatAvec([...SOCLE]))).toBe("retard");
    const etat = etatAvec(TABLES.map((t) => t.id));
    delete etat.Agents!.NomComplet;
    expect(natureDocument(etat)).toBe("retard");
  });

  it("inconnu : document vierge, ou une seule table du socle manquante", () => {
    expect(natureDocument(etatAvec([]))).toBe("inconnu");
    expect(natureDocument(etatAvec(SOCLE.filter((s) => s !== "Dossiers")))).toBe("inconnu");
  });
});

describe("mot de passe", () => {
  it("reconnaît le bon, refuse les autres et le vide", async () => {
    const sel = new Uint8Array(16).fill(7);
    const ref = await empreinte("Phrase de passe d'essai", sel, 1000);
    expect(ref.startsWith("pbkdf2-sha256$1000$")).toBe(true);
    expect(await verifierMotDePasse("Phrase de passe d'essai", ref)).toBe(true);
    expect(await verifierMotDePasse("phrase de passe d'essai", ref)).toBe(false);
    expect(await verifierMotDePasse("", ref)).toBe(false);
  });

  it("l'empreinte provisoire n'accepte pas un mot de passe au hasard", async () => {
    expect(await verifierMotDePasse("motdepasse")).toBe(false);
  });
});
