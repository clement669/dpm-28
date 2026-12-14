/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.54.0 : un courriel (.eml) déposé dans un dossier (§COURRIEL-LU). Exemples fictifs.
 */
import { describe, expect, it } from "vitest";
import { celluleExcel, decoderEntete, etablissementsCites, htmlEnTexte, lireCourriel, lireValeur, nomArchive, nomExpediteur, pieceAccessoire, tableauxDuHtml } from "./courrielLu";
import { echeancesDuTexte } from "./extraction";

const b64 = (s: string) => Buffer.from(s, "utf-8").toString("base64");
const enOctets = (s: string) => new Uint8Array(Buffer.from(s, "utf-8"));

const EML = [
  "Date: Fri, 27 Nov 2026 17:18:33 +0100",
  "From: Camille Exemple <camille.exemple@exemple.fr>",
  "To: Division <division@exemple.fr>",
  `Subject: =?UTF-8?B?${b64("Préparation arrêté")}?=`,
  " =?UTF-8?Q?_CDEN?=",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="----MIXTE"',
  "",
  "------MIXTE",
  'Content-Type: multipart/alternative; boundary="----ALT"',
  "",
  "------ALT",
  "Content-Type: text/plain; charset=UTF-8; format=flowed",
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "Bonjour,=0D",
  "Pourriez-vous pr=C3=A9parer l'arr=C3=AAt=C3=A9 du CDEN du 27/11 avant le=",
  " 14/12 ? L'=C3=A9cole 0289901A est concern=C3=A9e.",
  "",
  "Cordialement,",
  "------ALT",
  "Content-Type: text/html; charset=UTF-8",
  "Content-Transfer-Encoding: 8bit",
  "",
  "<html><body><p>Bonjour,</p><table class=\"moz-email-headers-table\"><tr><th>Sujet :</th><td>x</td></tr><tr><th>Date :</th><td>y</td></tr></table>",
  "<table><tr><th>École</th><th>Effectif</th></tr><tr><td>Les Tilleuls</td><td>1&nbsp;234</td></tr><tr><td colspan=\"2\">Total</td></tr></table></body></html>",
  "------ALT--",
  "",
  "------MIXTE",
  "Content-Type: application/pdf;",
  ` name="=?UTF-8?B?${b64("Arrêté n°1.pdf")}?="`,
  "Content-Disposition: attachment;",
  " filename*=UTF-8''Arr%C3%AAt%C3%A9%20n%C2%B01.pdf",
  "Content-Transfer-Encoding: base64",
  "",
  b64("%PDF-1.4 fictif"),
  "------MIXTE",
  'Content-Type: text/vcard; charset=UTF-8; name="cexemple.vcf"',
  'Content-Disposition: attachment; filename="cexemple.vcf"',
  "Content-Transfer-Encoding: base64",
  "",
  b64("BEGIN:VCARD\nEND:VCARD"),
  "------MIXTE",
  "Content-Type: image/png",
  "Content-ID: <logo@exemple>",
  "Content-Transfer-Encoding: base64",
  "",
  "iVBORw0KGgo=",
  "------MIXTE--",
  "",
].join("\r\n");

describe("0.54.0 — lire un courriel .eml", () => {
  const c = lireCourriel(enOctets(EML));
  it("lit l'en-tête, encodages compris", () => {
    expect(c.objet).toBe("Préparation arrêté CDEN");
    expect(nomExpediteur(c.de)).toBe("Camille Exemple");
    expect(c.a).toContain("division@exemple.fr");
    expect(c.date?.toISOString()).toBe("2026-11-27T16:18:33.000Z");
  });
  it("lit le texte en quoted-printable", () => {
    expect(c.texte).toContain("préparer l'arrêté du CDEN du 27/11 avant le 14/12 ?");
    expect(c.texte).toContain("L'école 0289901A est concernée.");
  });
  it("garde les pièces jointes, et repère les accessoires", () => {
    expect(c.pieces.map((p) => p.nom)).toEqual(["Arrêté n°1.pdf", "cexemple.vcf", "piece-3.png"]);
    expect(new TextDecoder().decode(c.pieces[0].octets)).toBe("%PDF-1.4 fictif");
    expect(c.pieces.map(pieceAccessoire)).toEqual([false, true, true]);
  });
  it("tire les vrais tableaux du HTML, sans celui d'un transfert", () => {
    const t = tableauxDuHtml(c.html);
    expect(t).toEqual([[["École", "Effectif"], ["Les Tilleuls", "1 234"], ["Total", ""]]]);
    expect(celluleExcel("1 234")).toBe(1234);
    expect(celluleExcel("Les Tilleuls")).toBe("Les Tilleuls");
  });
  it("propose les dates du courriel, l'année d'après sa date d'envoi", () => {
    const e = echeancesDuTexte(c.texte, c.date!);
    expect(e.map((x) => [x.date, x.nature])).toEqual([["2026-11-27", "date"], ["2026-12-14", "échéance"]]);
  });
  it("retrouve les établissements cités, par UAI ou par nom complet", () => {
    const fiches = [
      { cle: "uai:0289901A", uai: "0289901A", nom: "École élémentaire Les Tilleuls", commune: "Chartres" },
      { cle: "uai:0289902B", uai: "0289902B", nom: "École maternelle Les Coquelicots", commune: "Chartres" },
      { cle: "uai:0289903C", uai: "0289903C", nom: "École maternelle Les Coquelicots", commune: "Lucé" },
      { cle: "uai:0289904D", uai: "0289904D", nom: "École primaire Jean Moulin", commune: "Dreux" },
    ];
    expect(etablissementsCites(c.texte, fiches).map((f) => f.cle)).toEqual(["uai:0289901A"]);
    expect(etablissementsCites("Visite à l'école maternelle les Coquelicots de Lucé, puis école primaire Jean-Moulin.", fiches).map((f) => f.cle)).toEqual(["uai:0289903C", "uai:0289904D"]);
    expect(etablissementsCites("École maternelle Les Coquelicots", fiches)).toEqual([]);
  });
  it("nomme le PDF d'archive", () => {
    expect(nomArchive({ objet: "Re: Calendrier / CDEN", date: new Date(2026, 10, 27) })).toBe("Courriel du 2026-11-27 - Re  Calendrier CDEN.pdf".replace("  ", " "));
  });
});

describe("0.54.0 — détails de lecture", () => {
  it("décode les en-têtes RFC 2047 et RFC 2231", () => {
    expect(decoderEntete("=?iso-8859-1?Q?R=E9union_du_mardi?=")).toBe("Réunion du mardi");
    expect(decoderEntete(`=?UTF-8?B?${b64("Préparation arrêté CDEN")}?=`)).toBe("Préparation arrêté CDEN");
    expect(lireValeur("attachment; filename*0*=UTF-8''r%C3%A9; filename*1*=sum%C3%A9.pdf").params.get("filename")).toBe("résumé.pdf");
    expect(lireValeur('text/plain; charset="windows-1252"').params.get("charset")).toBe("windows-1252");
  });
  it("un message en HTML seul donne son texte", () => {
    expect(htmlEnTexte("<p>Bonjour&nbsp;!</p><p>Ligne&nbsp;1<br>Ligne 2</p>")).toBe("Bonjour !\nLigne 1\nLigne 2\n");
  });
  it("un texte en ISO-8859-1 est relu", () => {
    const eml = new Uint8Array([...Buffer.from("Subject: Test\r\nContent-Type: text/plain; charset=iso-8859-1\r\n\r\nD", "latin1"), 0xe9, ...Buffer.from("cision", "latin1")]);
    expect(lireCourriel(eml).texte).toBe("Décision");
  });
  it("« 28310 Janville » n'est plus une date", () => {
    expect(echeancesDuTexte("1 rue de l'Église - 28310 Janville-en-Beauce", new Date(2026, 10, 5))).toEqual([]);
    expect(echeancesDuTexte("Réunion le 10 janvier", new Date(2026, 10, 5)).map((e) => e.date)).toEqual(["2027-01-10"]);
    expect(echeancesDuTexte("Arrêté n° 1/2 et ratio 3,5/10", new Date(2026, 10, 5))).toEqual([]);
  });
});
