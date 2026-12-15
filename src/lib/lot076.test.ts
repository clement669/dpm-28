/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * 0.76.0 : champs de l'auteur, champs à remplir, accords selon l'auteur dans les modèles.
 */
import { describe, expect, it } from "vitest";
import { appliquerRemplacements, detecterRemplacements, femininProbable, remplacementManuel } from "./modeleAuteur";
import { Auteur, fusionner, lireJeton, valeurSansDestinataire } from "./publipostage";

const claire: Auteur = { prenom: "Claire", nom: "Martin", fonction: "Cheffe de bureau", telephone: "02 36 15 12 34", courriel: "claire.martin@exemple.fr", bureau: "Bureau 1D", genre: "Féminin" };
const paul: Auteur = { ...claire, prenom: "Paul", nom: "Durand", genre: "Masculin" };
const doc = (...textes: string[]) => ({ type: "doc", content: textes.map((t) => ({ type: "paragraph", content: [{ type: "text", text: t }] })) });

describe("0.76.0 — champs de l'auteur et champs à remplir", () => {
  it("lit les jetons ?… et @…|…", () => {
    expect(lireJeton("?date de naissance")).toMatchObject({ sorte: "aRemplir", nom: "date de naissance" });
    expect(lireJeton("@soussignée|soussigné")).toMatchObject({ sorte: "accord", auteur: true, feminin: "soussignée", masculin: "soussigné" });
    expect(lireJeton("chère|cher")).not.toHaveProperty("auteur");
  });
  it("remplit sans destinataire ce qui ne dépend que de l'auteur", () => {
    const o = { maireAuMasculin: false, date: new Date(), auteur: claire };
    expect(valeurSansDestinataire("Mon nom complet", o)).toBe("Claire MARTIN");
    expect(valeurSansDestinataire("@soussignée|soussigné", o)).toBe("soussignée");
    expect(valeurSansDestinataire("@soussignée|soussigné", { ...o, auteur: paul })).toBe("soussigné");
    expect(valeurSansDestinataire("@soussignée|soussigné", { ...o, auteur: { ...paul, genre: "" } })).toBe("soussigné·e");
    expect(valeurSansDestinataire("?lieu de naissance", o)).toBe("[lieu de naissance]");
    expect(valeurSansDestinataire("Commune", o)).toBeNull();
  });
  it("le publipostage remplit aussi les champs de l'auteur", () => {
    const d = { cle: "x", fiche: { nom: "École", adresse: [], codePostal: "", commune: "", nature: "", uai: "", circonscription: "", telephone: "", courriel: "", categorie: "ecole" }, etablissements: [] } as unknown as Parameters<typeof fusionner>[1];
    expect(fusionner("«@Soussignée|Soussigné» «Mon nom complet»", d, { maireAuMasculin: false, date: new Date(), auteur: paul })).toBe("Soussigné Paul DURAND");
  });
});

describe("0.76.0 — à l'enregistrement d'un modèle", () => {
  const d = doc("Je soussignée Claire MARTIN, née le 3 mars, certifie l'exactitude.", "Le dossier est chargé ; il est né d'un échange.", "Contact : 02 36 15 12 34.");
  it("propose les accords des phrases en « je » et les coordonnées de l'auteur", () => {
    const r = detecterRemplacements(d, claire);
    const cles = r.map((x) => x.jeton);
    expect(cles).toContain("@soussignée|soussigné");
    expect(r.find((x) => x.jeton === "@née|né")?.occurrences).toBe(1); // pas « il est né »
    expect(cles).not.toContain("@chargée|chargé"); // pas de « je » dans la phrase
    expect(cles).toContain("Mon nom complet");
    expect(cles).toContain("Mon téléphone");
  });
  it("remplace les mots choisis par des champs, sans toucher au reste", () => {
    const r = detecterRemplacements(d, claire).filter((x) => x.jeton !== "Mon téléphone");
    const m = appliquerRemplacements(d, r);
    const p = m.content![0].content!;
    expect(p.map((c) => (c.type === "champ" ? `«${c.attrs!.jeton}»` : c.text)).join("")).toBe("Je «@soussignée|soussigné» «Mon nom complet», «@née|né» le 3 mars, certifie l'exactitude.");
    expect(d.content[0].content[0].text).toContain("soussignée"); // l'original n'a pas bougé
  });
  it("devine un féminin, et accepte un mot ajouté à la main", () => {
    expect(femininProbable("inscrit")).toBe("inscrite");
    expect(femininProbable("travailleur")).toBe("travailleuse");
    expect(remplacementManuel(d, "certifié", "certifiée").occurrences).toBe(0);
  });
});
