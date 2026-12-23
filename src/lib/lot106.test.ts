/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOT106 — Version 0.106.0 : les envois en nombre par la boîte mail.
 */
import { describe, expect, it } from "vitest";
import type { Fiche } from "./annuaire";
import { champsVides, destinataireDe, dureeSerie, empreinte, fichesParAdresse, fusionnerHtml } from "./mailSerie";

const ecole = { cle: "uai:1", categorie: "ecole", nom: "École <Test>", nature: "École élémentaire", commune: "Anet", codePostal: "28260", adresse: ["1 rue A", "BP 2"], courriel: " CE.1@x.fr ", responsable: { fonction: "Directrice", civilite: "Madame", nom: "Claire MARTIN" } } as unknown as Fiche;
const fiches = fichesParAdresse([ecole]);
const o = { maireAuMasculin: false, date: new Date(2026, 11, 23) };

describe("§MAIL-SERIE-LOGIQUE", () => {
  const d = destinataireDe({ nom: "", adresse: "ce.1@X.fr" }, fiches);
  const inconnu = destinataireDe({ nom: "Paul Petit", adresse: "paul@x.fr" }, fiches);
  it("remplit les champs dans le HTML, sans laisser passer de balise", () => {
    expect(fusionnerHtml("<p>«Formule d'appel»,</p><p>«Établissement» «de + commune»</p>", d, o)).toBe("<p>Madame la Directrice,</p><p>École &lt;Test&gt; d'Anet</p>");
    expect(fusionnerHtml("<p>«Formule d&#39;appel»</p>", d, o)).toBe("<p>Madame la Directrice</p>");
    expect(fusionnerHtml("«Adresse»", d, o)).toBe("1 rue A<br>BP 2");
  });
  it("laisse les citations entre guillemets", () => {
    const t = "<p>Le dossier «&nbsp;Carte scolaire 2027&nbsp;» et «<b>EILE</b>»</p>";
    expect(fusionnerHtml(t, d, o)).toBe(t);
  });
  it("sait écrire à quelqu'un qui n'est pas dans l'annuaire", () => {
    expect(fusionnerHtml("«Formule d'appel» «Nom»", inconnu, o)).toBe("Madame, Monsieur Paul Petit");
    expect(champsVides("Point", "<p>«Commune»</p>", [d, inconnu], o)).toEqual(["«Commune» est vide pour Paul Petit."]);
  });
  it("distingue deux messages, pas deux casses d'adresse", () => {
    expect(empreinte("A@x.fr", "o", "t")).toBe(empreinte("a@x.fr", "o", "t"));
    expect(empreinte("a@x.fr", "o", "t")).not.toBe(empreinte("b@x.fr", "o", "t"));
    expect(empreinte("a@x.fr", "o", "t")).not.toBe(empreinte("a@x.fr", "o", "u"));
  });
  it("annonce une durée", () => expect([dureeSerie(3), dureeSerie(15), dureeSerie(60)]).toEqual(["moins d'une minute", "environ une minute", "environ 4 minutes"]));
});
