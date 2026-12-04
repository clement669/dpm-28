/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Lot 18 : le correcteur (règles maison, mentions des courriers, Grammalecte).
 */
import { describe, expect, it } from "vitest";
import { BLOC_VOIES_DE_RECOURS, ContexteRedaction, phrases, relire, REGLES, verifierMentions } from "./redaction";
import { travailleurEssai } from "./correcteur-noeud";
import { fusionner, texteDepuisBlocs } from "./correcteur";

const courrier: ContexteRedaction = { profil: "courrier" };
const regles = (texte: string, ctx = courrier) => relire(texte, ctx).map((r) => `${r.regle}:${r.extrait}→${r.suggestions[0] ?? ""}`);
const de = (texte: string, id: string, ctx = courrier) => relire(texte, ctx).filter((r) => r.regle === id);

describe("règles maison : la charte", () => {
  it("chaque règle a une explication et une source", () => {
    for (const r of REGLES) {
      expect(r.explication.length, r.id).toBeGreaterThan(40);
      expect(r.source.url, r.id).toMatch(/^https:\/\//);
      expect(r.source.libelle, r.id).not.toBe("");
    }
    expect(new Set(REGLES.map((r) => r.id)).size).toBe(REGLES.length);
  });

  it("abréviations : en toutes lettres, sauf les exceptions de la charte", () => {
    const r = de("Mme Durand et M. Petit ont pris RDV au 12 bd Chasles, svp. Voir art. 3, cf. annexe, etc.", "charte.abreviations");
    expect(r.map((x) => x.extrait)).toEqual(["Mme", "M.", "RDV", "bd", "svp", "art."]);
    expect(r[0].suggestions).toEqual(["Madame"]);
    expect(de("le 1er janvier, l'article 1er, le 1er degré", "charte.abreviations").map((x) => x.extrait)).toEqual(["1er"]);
    expect(de("Le 1er degré", "charte.abreviations")[0].suggestions).toEqual(["premier"]);
  });

  it("« Mademoiselle » devient « Madame »", () => {
    expect(regles("Mademoiselle Durand", courrier)).toContain("circulaire.mademoiselle:Mademoiselle→Madame");
  });

  it("anglicismes : l'équivalent courant, « mail » seulement après un déterminant", () => {
    const r = regles("Merci de m'envoyer un mail et le feedback du meeting. Le mail Jean-Moulin est fermé.");
    expect(r).toContain("charte.anglicismes:mail→courriel");
    expect(r).toContain("charte.anglicismes:feedback→commentaires");
    expect(r).toContain("charte.anglicismes:meeting→réunion");
    expect(r.filter((x) => x.includes(":mail→"))).toHaveLength(1);
    expect(de("Le parking est plein.", "charte.anglicismes")[0].message).toMatch(/toléré/);
  });

  it("guillemets à la française", () => {
    expect(de('Il a dit "bonjour à tous".', "charte.guillemets")[0].suggestions[0]).toBe("« bonjour à tous »");
  });

  it("conjonctions : à partir de trois dans la même phrase", () => {
    expect(de("Il pleut et il vente.", "charte.conjonctions")).toHaveLength(0);
    expect(de("Il pleut et il vente, mais nous sortons, car il le faut.", "charte.conjonctions").map((x) => x.extrait)).toEqual(["mais", "car"]);
  });

  it("dates et horaires", () => {
    expect(regles("Le 28 Novembre 2019, puis le 03/12/2026 à 14 h 30, 20:15, 9 heures et 18h.")).toEqual(
      expect.arrayContaining(["charte.dates:Novembre→novembre", "charte.dates:03/12/2026→3 décembre 2026", "charte.horaires:14 h 30→14h30", "charte.horaires:20:15→20h15", "charte.horaires:9 heures→9h"]),
    );
    expect(de("à 18h et à 9h30", "charte.horaires")).toHaveLength(0);
    expect(de("le 31/02/2026", "charte.dates")).toHaveLength(0);
  });

  it("Français, fonctions et institutions", () => {
    const r = regles("Les français ont reçu le Directeur académique et le Ministre de l'éducation nationale. Le gouvernement a parlé.");
    expect(r).toEqual(expect.arrayContaining(["charte.francais:français→Français", "charte.fonctions:Directeur→directeur", "charte.fonctions:Ministre→ministre", "charte.fonctions:éducation nationale→Éducation nationale", "charte.fonctions:gouvernement→Gouvernement"]));
    // Formule d'appel : majuscule d'usage.
    expect(de("Madame la Directrice, Monsieur le Maire,", "charte.fonctions")).toHaveLength(0);
    // « le Préfet » seul est admis, « le Préfet de… » non.
    expect(de("Le Préfet est venu. Le Préfet de Police aussi.", "charte.fonctions")).toHaveLength(1);
  });

  it("majuscules accentuées", () => {
    expect(regles("Etat, Ecole, ETAT, A partir de demain, Ca va. Amiens et Eure-et-Loir restent.")).toEqual(
      expect.arrayContaining(["charte.majuscules-accentuees:Etat→État", "charte.majuscules-accentuees:Ecole→École", "charte.majuscules-accentuees:ETAT→ÉTAT", "charte.majuscules-accentuees:A→À", "charte.majuscules-accentuees:Ca→Ça"]),
    );
    expect(de("Amiens et Eure-et-Loir restent. A cause", "charte.majuscules-accentuees")).toHaveLength(0);
  });

  it("texte tout en majuscules, sauf les sigles", () => {
    expect(de("MERCI DE RÉPONDRE RAPIDEMENT", "charte.tout-majuscules")).toHaveLength(1);
    expect(de("La DSDEN et le CDEN", "charte.tout-majuscules")).toHaveLength(0);
  });

  it("négations", () => {
    const r = regles("Le salarié ne peut refuser sa formation. Il n'est pas trop tard. L'adoption n'est pas possible pour les couples non mariés.");
    expect(r).toEqual(expect.arrayContaining(["charte.negations:ne peut refuser→ne peut pas refuser", "charte.negations:Il n'est pas trop tard→Il est encore temps", "charte.negations:non→"]));
    expect(de("Il ne peut que s'en réjouir. Nous ne pouvons pas venir.", "charte.negations")).toHaveLength(0);
  });

  it("nombres", () => {
    const r = regles("Nous attendons 3 élèves et 20000 participants, soit 70 000 000 000 € et 66 900 000 habitants. Voir le point 3 et 5 km.");
    expect(r).toEqual(expect.arrayContaining(["charte.nombres:3→trois", "charte.nombres:20000→20 000", "charte.nombres:70 000 000 000 €→70 milliards d'euros", "charte.nombres:66 900 000 →66,9 millions d'"]));
    expect(r.filter((x) => x.startsWith("charte.nombres"))).toHaveLength(4);
    expect(de("à 9 h, le 3 mars, en 6e, au 28000 Chartres, 02 37 45 17 08", "charte.nombres")).toHaveLength(0);
  });

  it("ponctuation : point-virgule, sauf dans les listes ; exclamation dans les courriers", () => {
    expect(de("Nous venons ; vous partez.\n- les écoles ;\n- les collèges.", "charte.ponctuation").map((x) => x.extrait)).toEqual([" ;"]);
    expect(de("Merci !", "charte.ponctuation")).toHaveLength(1);
    expect(de("Merci !", "charte.ponctuation", { profil: "document" })).toHaveLength(0);
    expect(de("Selon lui, « la réunion (…) s'est bien passée ».", "charte.ponctuation")).toHaveLength(0);
  });

  it("phrases longues : plus de 40 mots", () => {
    const longue = Array.from({ length: 45 }, (_, i) => `mot${i}`).join(" ") + ".";
    expect(de(longue, "charte.phrases-longues")[0].message).toMatch(/45 mots/);
    expect(phrases("Une. Deux ? Trois\nQuatre")).toHaveLength(4);
  });

  it("sigles de l'éducation : expliqués à la première apparition", () => {
    const r = de("La DSDEN écrit à la DSDEN et aux AESH. Le CDEN (conseil départemental de l'éducation nationale) se réunit.", "charte.sigles");
    expect(r.map((x) => x.extrait)).toEqual(["DSDEN", "AESH"]);
    expect(r[0].suggestions[0]).toBe("DSDEN (direction des services départementaux de l'éducation nationale)");
  });

  it("point médian et féminisation (circulaire du 5 mai 2021)", () => {
    expect(regles("Les enseignant·e·s, les directeur·rice·s et l'inscrit·e.")).toEqual(
      expect.arrayContaining(["circulaire.point-median:enseignant·e·s→enseignantes et enseignants", "circulaire.point-median:directeur·rice·s→directrices et directeurs", "circulaire.point-median:inscrit·e→inscrite ou inscrit"]),
    );
    expect(de("Écrivez à prenom.nom@ac-orleans-tours.fr ou sur www.education.gouv.fr", "circulaire.point-median")).toHaveLength(0);
    expect(regles("Madame le Directeur, Madame le Maire")).toEqual(expect.arrayContaining(["circulaire.feminisation:le Directeur→la Directrice", "circulaire.feminisation:le Maire→la Maire"]));
    expect(de("Madame le Maire", "circulaire.feminisation", { profil: "courrier", maireAuMasculin: true })).toHaveLength(0);
  });

  it("« je vous pris » et les profils", () => {
    expect(regles("Je vous pris d'agréer")).toContain("langue.je-vous-prie:pris→prie");
    // Un message n'a que la langue : ni charte de style, ni sigles.
    expect(relire("RDV demain avec la DSDEN !", { profil: "message" })).toHaveLength(0);
    expect(relire("RDV demain", courrier, new Set(["charte.abreviations"]))).toHaveLength(0);
  });
});

describe("mentions des courriers (CRPA, CJA)", () => {
  const base = { objet: "", texte: "", signature: "Marc Durand\nChef de la division", entete: "DSDEN\n15 place de la République\n28000 Chartres" };

  it("décision défavorable : voies de recours, motivation, signataire", () => {
    const m = verifierMentions({ ...base, objet: "Demande de dérogation", texte: "J'ai le regret de vous informer que votre demande est refusée." });
    const ids = Object.fromEntries(m.map((x) => [x.id, x]));
    expect(ids["voies-de-recours"].present).toBe(false);
    expect(ids["voies-de-recours"].bloc).toBe(BLOC_VOIES_DE_RECOURS);
    expect(ids.motivation.manque).toHaveLength(2);
    expect(ids.signataire.present).toBe(true);
    const corrige = verifierMentions({
      ...base,
      texte: `En application de l'article D. 211-11 du code de l'éducation, et compte tenu des effectifs, votre demande est refusée.\n${BLOC_VOIES_DE_RECOURS}`,
    });
    expect(corrige.filter((x) => x.obligatoire && !x.present)).toEqual([]);
  });

  it("le bloc des voies de recours respecte lui-même la charte", () => {
    expect(relire(BLOC_VOIES_DE_RECOURS, courrier).filter((r) => r.regle !== "charte.sigles")).toEqual([]);
  });

  it("accusé de réception et pièces manquantes", () => {
    const ar = verifierMentions({ ...base, texte: "J'accuse réception de votre demande." }).find((x) => x.id === "accuse-reception")!;
    expect(ar.present).toBe(false);
    expect(ar.manque.length).toBeGreaterThanOrEqual(2);
    const pm = verifierMentions({ ...base, texte: "Votre dossier est incomplet. Merci de transmettre les pièces suivantes :\n- un justificatif de domicile\navant le 15 janvier 2027." }).find((x) => x.id === "pieces-manquantes")!;
    expect(pm.present).toBe(true);
  });

  it("un courrier d'information n'a que la mention conseillée de l'agent", () => {
    const m = verifierMentions({ ...base, texte: "Je vous informe de la tenue d'une réunion." });
    expect(m.map((x) => [x.id, x.obligatoire])).toEqual([["agent", false]]);
  });
});

describe("Grammalecte et la fusion des remarques", () => {
  const w = travailleurEssai();

  it("Grammalecte trouve accords, conjugaisons et mots inconnus, en ignorant les mots connus", () => {
    const texte = "Les élève sont arrivés. Ils on mangé.\nMadame Durand attend vos réponse.";
    const r = w.verifier(texte, ["Durand"]);
    const regles = r.map((x) => `${x.famille}:${String(x.message).slice(0, 20)}`);
    expect(r.some((x) => x.famille === "grammaire" && (x.suggestions as string[]).includes("élèves"))).toBe(true);
    expect(r.some((x) => (x.suggestions as string[]).includes("ont"))).toBe(true);
    expect(r.every((x) => !String(x.message).includes("Durand"))).toBe(true);
    expect(regles.length).toBeGreaterThanOrEqual(3);
    // Positions : dans le texte entier, paragraphes compris.
    const rep = r.find((x) => (x.suggestions as string[]).includes("réponses"));
    expect(rep && texte.slice(rep.debut as number, rep.fin as number)).toBe("réponse");
  });

  it("fusion : la règle maison l'emporte sur la typographie de Grammalecte au même endroit", () => {
    const texte = 'Il a dit "oui".';
    const gl = [{ debut: 9, fin: 14, origine: "grammalecte", regle: "typo_guillemets", option: "typo", categorie: "Signes typographiques", famille: "typographie", message: "Guillemets", suggestions: ["« oui »"], url: "" }];
    const r = fusionner(texte, gl, relire(texte, courrier));
    expect(r).toHaveLength(1);
    expect(r[0].origine).toBe("maison");
  });

  it("le texte d'un éditeur : un champ devient son exemple, et ses positions sont retrouvées", () => {
    // Premier paragraphe : contenu de 1 à 12 (« Bonjour » 1-8, le champ en 9, « , » 10-11) ; second : à partir de 14.
    const t = texteDepuisBlocs([
      { debut: 1, morceaux: [{ texte: "Bonjour " }, { champ: "Formule d'appel", exemple: "Madame la Directrice" }, { texte: " ," }] },
      { debut: 14, morceaux: [{ texte: "Merci." }] },
    ]);
    expect(t.texte).toBe("Bonjour Madame la Directrice ,\nMerci.");
    expect(t.versPosition(0)).toBe(1);
    expect(t.versPosition(8)).toBe(9);
    expect(t.versPosition(t.texte.indexOf(","))).toBe(11);
    expect(t.dansChamp(10, 12)).toBe(true);
    expect(t.dansChamp(0, 7)).toBe(false);
    expect(t.versPosition(t.texte.indexOf("Merci"))).toBe(14);
  });
});

describe("version 0.20.0 : la signature garde ses majuscules", () => {
  it("dans le bloc de signature, les titres ne sont pas signalés", () => {
    const bloc = "L'Inspecteur d'académie,\nDirecteur académique des services\nde l'Éducation nationale d'Eure-et-Loir\n\nPierre LAMBERT DE SAINT-ANDRÉ";
    expect(relire(bloc, { profil: "courrier", zone: "signature" }).filter((r) => r.regle === "charte.fonctions" || r.regle === "charte.tout-majuscules")).toEqual([]);
    expect(relire("Je remercie le Directeur académique.", { profil: "courrier", zone: "corps" }).some((r) => r.regle === "charte.fonctions")).toBe(true);
  });
});
