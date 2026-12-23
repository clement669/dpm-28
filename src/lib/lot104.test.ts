/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-104 — Version 0.104.0 : écrire un courriel (§MAIL-ECRIRE) : le message fabriqué se relit à l'identique,
 * les en-têtes ne se laissent pas détourner, à qui répondre, et les oublis repérés avant l'envoi.
 */
import { describe, expect, it } from "vitest";
import { lireCourriel } from "./courrielLu";
import { lirePersonnes, lireResume, separerCitation } from "./mail";
import { sansCitations, controles, corpsTexte, dateEntete, destinatairesReponse, ecrirePersonne, enteteReponse, enteteTransfert, fabriquer, joursFaux, lireMailto, MessageSortant, motsEncodes, objetReponse, objetTransfert, pieceAnnoncee, suggerer, texteDe } from "./mailEcrire";

const moi = { nom: "Agnès Démo", adresse: "agnes.demo@exemple.fr" };
const base: MessageSortant = {
  de: moi, a: [{ nom: "École élémentaire, Les Tilleuls", adresse: "e1@exemple.fr" }], cc: [{ nom: "", adresse: "c@exemple.fr" }], cci: [{ nom: "Caché", adresse: "k@exemple.fr" }],
  objet: "Prévisions d'effectifs 2027 : réponse attendue avant la fin du mois, merci à toutes et à tous", html: "<p>Bonjour,</p><p></p><ul><li><p>un</p></li><li><p>deux</p></li></ul><p>À <strong>bientôt</strong></p>",
  signature: "Agnès Démo\nDivision de la prospective", citation: null, pieces: [], enReponseA: "", references: [], important: false, messageId: "<x@exemple.fr>", date: new Date(2026, 11, 23, 9, 5, 7),
};
const tete = (o: Uint8Array) => new TextDecoder().decode(o).split("\r\n\r\n")[0];

describe("§MAIL-FABRIQUER", () => {
  it("se relit à l'identique, pièces et images comprises", () => {
    const octets = fabriquer({
      ...base,
      html: `${base.html}<img src="data:image/png;base64,AAEC">`,
      pieces: [{ nom: "Tableau d'été (été).xlsx", type: "application/vnd.ms-excel", octets: Uint8Array.from({ length: 300 }, (_, i) => i % 256) }],
    });
    const lu = lireCourriel(octets);
    expect(lu.objet).toBe(base.objet);
    expect(lu.texte).toBe("Bonjour,\n\n- un\n- deux\nÀ bientôt[image]\n\n--\nAgnès Démo\nDivision de la prospective".replace("[image]", "\n[image]"));
    expect(lu.html).toContain('<p style="margin:0"><br></p>');
    expect(lu.pieces.map((p) => [p.nom, p.enLigne, p.octets.length])).toEqual([["image1.png", true, 3], ["Tableau d'été (été).xlsx", false, 300]]);
    expect(lu.html).toContain(`src="cid:${lu.pieces[0].cid}"`);
    const r = lireResume({ uid: 1, lu: true, suivi: false, repondu: false, transfere: false, taille: 1, recu: null, entetes: tete(octets) });
    expect([r.de, ...r.a, ...r.cc]).toEqual([moi, ...base.a, ...base.cc]);
    expect(r.date?.getTime()).toBe(base.date.getTime());
    expect(r.pieces).toBe(true);
    // Aucune ligne trop longue pour un serveur.
    expect(Math.max(...new TextDecoder().decode(octets).split("\r\n").map((l) => l.length))).toBeLessThan(200);
  });
  it("ne laisse aucune valeur ouvrir un en-tête", () => {
    const t = tete(fabriquer({ ...base, objet: "a\r\nBcc: pirate@x.fr", a: [{ nom: "b\r\nX: y", adresse: "b@x.fr>\r\nCc: z@x.fr" }], cci: [] }));
    expect(t.split("\r\n").some((l) => /^(Bcc|X):/.test(l))).toBe(false);
    expect(t.match(/^Cc:/gm)?.length).toBe(1);
  });
  it("cite le message d'origine, que la lecture sait replier", () => {
    const citation = { genre: "reponse" as const, entete: enteteReponse({ de: { nom: "Hélène Morin", adresse: "h@x.fr" }, date: new Date(2026, 11, 21, 9, 12) }), html: "<p>Où en est-on ?</p>", texte: "Où en est-on ?", images: [] };
    const t = corpsTexte({ ...base, signature: "", citation });
    expect(t).toContain("Le lundi 21 décembre 2026 à 09:12, Hélène Morin a écrit :\n> Où en est-on ?");
    expect(separerCitation(t).neuf).toBe(texteDe(base.html));
    expect(enteteTransfert({ de: moi, a: base.a, cc: [], objet: "Oui", date: null })).toContain("De : Agnès Démo <agnes.demo@exemple.fr>");
  });
  it("écrit des en-têtes conformes", () => {
    expect(motsEncodes("simple")).toBe("simple");
    for (const m of motsEncodes("é".repeat(120)).split("\r\n ")) expect(m.length).toBeLessThanOrEqual(75);
    expect(ecrirePersonne({ nom: 'Martin, "J"', adresse: "j@x.fr" })).toBe('"Martin, \\"J\\"" <j@x.fr>');
    expect(lirePersonnes(ecrirePersonne({ nom: "Martin, J", adresse: "j@x.fr" }))).toEqual([{ nom: "Martin, J", adresse: "j@x.fr" }]);
    expect(dateEntete(base.date)).toMatch(/^Wed, 23 Dec 2026 09:05:07 [+-]\d{4}$/);
  });
});

describe("§MAIL-REPONDRE", () => {
  const p = (x: string) => ({ nom: "", adresse: `${x}@x.fr` });
  const r = { de: p("ecole"), a: [p("moi"), p("b")], cc: [p("c"), p("B")], repondreA: [] };
  it("à une personne, à tous, jamais à soi-même", () => {
    expect(destinatairesReponse(r, ["moi@x.fr"], false)).toEqual({ a: [p("ecole")], cc: [] });
    expect(destinatairesReponse(r, ["MOI@x.fr"], true)).toEqual({ a: [p("ecole")], cc: [p("b"), p("c")] });
    expect(destinatairesReponse({ ...r, repondreA: [p("liste")] }, ["moi@x.fr"], false).a).toEqual([p("liste")]);
  });
  it("relance les destinataires de son propre message", () => {
    expect(destinatairesReponse({ ...r, de: p("moi"), a: [p("b")] }, ["moi@x.fr"], false).a).toEqual([p("b")]);
  });
  it("n'empile pas les RE", () => {
    expect(objetReponse("RE: Re : [EILE] Point")).toBe("RE: [EILE] Point");
    expect(objetTransfert("RE: Point")).toBe("TR: Point");
  });
  it("lit un lien mailto", () => {
    expect(lireMailto("mailto:a@x.fr,b@x.fr?subject=Point%20%C3%A9t%C3%A9&body=Un%0D%0ADeux&cc=c@x.fr")).toEqual({ a: [p("a"), p("b")], cc: [p("c")], cci: [], objet: "Point été", corps: "Un\nDeux" });
  });
});

describe("§MAIL-CONTROLES", () => {
  it("reconnaît une pièce annoncée", () => {
    for (const t of ["Vous trouverez ci-joint le tableau.", "La note en pièce jointe", "le tableau en PJ.", "Je vous joins la liste", "Le document joint précise", "Détail en annexe"]) expect(pieceAnnoncee(t), t).not.toBe("");
    for (const t of ["Vous pouvez me joindre au 12 34", "Je me joins à vous", "conjointement", "Projet éducatif", "Je vous joins par téléphone demain"]) expect(pieceAnnoncee(t), t).toBe("");
  });
  it("repère un jour qui ne correspond pas à sa date", () => {
    const le = new Date(2026, 11, 23);
    expect(joursFaux("Rendez-vous mardi 14 janvier à 10 h", le)).toEqual([{ ecrit: "mardi 14 janvier", juste: "jeudi 14 janvier" }]);
    expect(joursFaux("jeudi 14 janvier, puis vendredi 1er janvier 2027", le)).toEqual([]);
    expect(joursFaux("lundi 31 février", le)).toEqual([]);
  });
  it("relit le message avant l'envoi", () => {
    const m = { a: [], cc: [], objet: "Point", html: "<p>Voir ci-joint</p>", pieces: [] };
    expect(controles(m).map((c) => c.type)).toEqual(["piece"]);
    expect(controles({ ...m, pieces: [{ octets: new Uint8Array(16 * 1024 * 1024) }] }).map((c) => c.type)).toEqual(["lourd"]);
    expect(controles({ ...m, objet: "", html: "<p></p>" }).map((c) => c.type)).toEqual(["objet", "vide"]);
    const maires = Array.from({ length: 5 }, (_, i) => ({ nom: "", adresse: `m${i}@commune.example` }));
    expect(controles({ ...m, html: "<p>Bonjour</p>", a: maires }).map((c) => c.type)).toEqual(["visibles"]);
  });
});

describe("§MAIL-CITER dans le texte", () => {
  const html = "<p>Oui.</p><p>Le mardi 5 mai 2026 à 10:00, Léa a écrit :</p><blockquote><p>Vois ci-joint</p><blockquote><p>a &amp; b</p></blockquote></blockquote>";
  it("met des chevrons à ce qui est cité, un par niveau", () => {
    expect(texteDe(html)).toBe("Oui.\nLe mardi 5 mai 2026 à 10:00, Léa a écrit :\n> Vois ci-joint\n> > a & b");
  });
  it("ne reproche pas à l'agent les mots des autres", () => {
    expect(sansCitations(html)).toBe("<p>Oui.</p>");
    expect(controles({ a: [], cc: [], objet: "x", html, pieces: [] })).toEqual([]);
  });
});

describe("§MAIL-SUGGERER", () => {
  const c = [
    { nom: "Hélène Morin", adresse: "helene.morin@x.fr", detail: "Bureau 1D", sorte: "agent" as const },
    { nom: "École Jean Moulin", adresse: "e1@x.fr", detail: "Lucé 0280001A", sorte: "fiche" as const },
    { nom: "Bureau 1D", adresse: "", detail: "3 personnes", sorte: "groupe" as const, personnes: [] },
  ];
  it("cherche par le début des mots, sans accents", () => {
    expect(suggerer("mor hel", c, new Map(), []).map((x) => x.nom)).toEqual(["Hélène Morin"]);
    expect(suggerer("luce", c, new Map(), []).map((x) => x.nom)).toEqual(["École Jean Moulin"]);
    expect(suggerer("1d", c, new Map(), []).map((x) => x.nom)).toEqual(["Bureau 1D", "Hélène Morin"]);
  });
  it("met en tête ceux à qui l'on écrit, écarte ceux déjà là", () => {
    expect(suggerer("mo", c, new Map([["e1@x.fr", 3]]), [])[0].adresse).toBe("e1@x.fr");
    expect(suggerer("mo", c, new Map(), ["HELENE.morin@x.fr"]).map((x) => x.adresse)).toEqual(["e1@x.fr"]);
  });
});
