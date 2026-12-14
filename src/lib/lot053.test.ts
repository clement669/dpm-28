/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-53 — Les courriels préparés avec la lettre en PDF jointe (§COURRIEL-EML). Données fictives.
 */
import { strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { base64, enTeteUtf8, fichierEml, nomDeFichier } from "./eml";
import { MESSAGE_PAR_DEFAUT } from "./publipostageEcrit";
import { fusionner } from "./publipostage";

const pdf = new Uint8Array(100_000).map((_, i) => i % 251);

describe("un courriel prêt à partir, lettre jointe", () => {
  const eml = strFromU8(fichierEml({ a: ["ce.0289901a@exemple.fr"], objet: "Rentrée 2027 — École des Essais", corps: "Madame la Directrice,\nVeuillez trouver ci-joint…", pieces: [{ nom: "Rentrée - École des Essais.pdf", octets: pdf }] }));

  it("s'ouvre comme un brouillon, adressé au bon destinataire, objet en UTF-8", () => {
    expect(eml).toContain("To: ce.0289901a@exemple.fr\r\n");
    expect(eml).toContain("X-Unsent: 1\r\n");
    expect(eml).toContain(`Subject: ${enTeteUtf8("Rentrée 2027 — École des Essais")}\r\n`);
    expect(enTeteUtf8("Simple")).toBe("Simple");
  });

  it("emporte la lettre en pièce jointe, intacte", () => {
    expect(eml).toContain('Content-Disposition: attachment; filename="=?UTF-8?B?');
    const partie = eml.split("Content-Disposition: attachment")[1].split("\r\n\r\n")[1].split("\r\n--")[0];
    const lu = Uint8Array.from(atob(partie.replace(/\r\n/g, "")), (c) => c.charCodeAt(0));
    expect(lu).toEqual(pdf);
    expect(base64(pdf).split("\r\n").every((l) => l.length <= 76)).toBe(true);
  });

  it("donne des noms de fichier valables sous Windows, et un message par défaut à champs", () => {
    expect(nomDeFichier('Courrier : rentrée / "2027"')).toBe("Courrier rentrée 2027");
    expect(MESSAGE_PAR_DEFAUT).toContain("«Formule d'appel»");
    expect(typeof fusionner).toBe("function");
  });
});
