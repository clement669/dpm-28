/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.24.0 : familles Images et Listes et fichiers de la boîte à outils.
 */
import { describe, expect, it } from "vitest";
import { comparerListes, decoderTexte, dedoublonner, encoderAnsi, enCsv, fusionnerTableaux, lireCsv, nomsUniques, ressembleAEntete, separateurProbable } from "./listes";
import { alphaEncre, boiteVisible, dimensionsReduites, formatDeFichier, nomImage, seuilPapier } from "./retouche";
import { genreFichier, outilsPourFichiers } from "./boiteOutils";

describe("CSV", () => {
  it("devine le séparateur et lit les guillemets", () => {
    const t = 'UAI;Nom;Commune\r\n0280001A;"École ""Les Tilleuls""";Chartres\r\n0280002B;"Sur deux\nlignes";Dreux\r\n';
    expect(separateurProbable(t)).toBe(";");
    expect(lireCsv(t)).toEqual([["UAI", "Nom", "Commune"], ["0280001A", 'École "Les Tilleuls"', "Chartres"], ["0280002B", "Sur deux\nlignes", "Dreux"]]);
    expect(separateurProbable("a,b,c\n1,2,3")).toBe(",");
  });
  it("relit ce qu'il écrit", () => {
    const l = [["a;b", 'c"d', " e"], ["1", "", "3"]];
    expect(lireCsv(enCsv(l), ";")).toEqual(l);
  });
  it("reconnaît l'ANSI et l'UTF-8", () => {
    const ansi = encoderAnsi("École – « été » 5 €");
    expect(ansi.perdus).toBe(0);
    expect(decoderTexte(ansi.octets)).toEqual({ texte: "École – « été » 5 €", encodage: "ANSI" });
    expect(decoderTexte(new TextEncoder().encode("﻿École"))).toEqual({ texte: "École", encodage: "UTF-8" });
    expect(encoderAnsi("ok 🙂").perdus).toBe(1);
  });
});

describe("listes", () => {
  it("compare sans accents ni majuscules", () => {
    const r = comparerListes(["École A", "ecole b", "École C", "École A"], ["ECOLE A", "École D", "  école   c "]);
    expect(r.seulementA).toEqual(["ecole b"]);
    expect(r.seulementB).toEqual(["École D"]);
    expect(r.communs).toEqual(["École A", "École C"]);
    expect(r.repetesA).toBe(1);
  });
  it("retire les doublons sur les colonnes choisies", () => {
    const l = [["Nom", "Prénom", "Ville"], ["Dupont", "Léa", "Chartres"], ["DUPONT", "Lea", "Dreux"], ["Dupont", "Léo", "Chartres"], ["", "", "x"], ["", "", "y"]];
    const r = dedoublonner(l, [0, 1], true);
    expect(r.gardees).toHaveLength(5);
    expect(r.retirees).toEqual([{ ligne: ["DUPONT", "Lea", "Dreux"], numero: 3, gardee: 2 }]);
    expect(dedoublonner(l, [], true).retirees).toHaveLength(0);
  });
  it("fusionne en alignant les en-têtes", () => {
    const f = fusionnerTableaux(
      [
        { nom: "a.xlsx", lignes: [["UAI", "Nom"], ["1", "A"]] },
        { nom: "b.csv", lignes: [["nom", "uai", "Effectif"], ["B", "2", "12"]] },
      ],
      true,
    );
    expect(f.colonnes).toEqual(["Fichier d'origine", "UAI", "Nom", "Effectif"]);
    expect(f.lignes).toEqual([["a.xlsx", "1", "A", ""], ["b.csv", "2", "B", "12"]]);
    expect(f.propres[1].colonnes).toEqual(["Effectif"]);
  });
  it("divers", () => {
    expect(ressembleAEntete(["UAI", "Nom"])).toBe(true);
    expect(ressembleAEntete(["0280001A", "12"])).toBe(false);
    expect(ressembleAEntete(["28000", "12"])).toBe(false);
    expect(nomsUniques(["a.pdf", "A.pdf", "b"])).toEqual(["a.pdf", "A (2).pdf", "b"]);
  });
});

describe("images", () => {
  it("calcule", () => {
    expect(dimensionsReduites(4000, 3000, 1600)).toEqual({ l: 1600, h: 1200 });
    expect(dimensionsReduites(800, 600, 1600)).toEqual({ l: 800, h: 600 });
    expect(alphaEncre(250, 200)).toBe(0);
    expect(alphaEncre(100, 200)).toBe(255);
    expect(alphaEncre(180, 200)).toBe(128);
    expect(seuilPapier([...Array(900).fill(230), ...Array(100).fill(20)])).toBe(195);
    const px = new Uint8ClampedArray(4 * 4 * 4);
    px[(1 * 4 + 2) * 4 + 3] = 255;
    px[(2 * 4 + 1) * 4 + 3] = 255;
    expect(boiteVisible(px, 4, 4)).toEqual({ x: 1, y: 1, l: 2, h: 2 });
    expect(formatDeFichier("image/png", "x.png")).toBe("png");
    expect(formatDeFichier("image/heic", "x.heic")).toBe("jpeg");
    expect(nomImage("photo.JPEG", "réduite", "webp")).toBe("photo réduite.webp");
  });
});

describe("catalogue", () => {
  it("propose les outils des tableaux et de l'archive", () => {
    expect(genreFichier({ name: "liste.csv", type: "" })).toBe("tableau");
    expect(outilsPourFichiers([{ name: "a.xlsx", type: "" }]).map((o) => o.id)).toEqual(["convertir-tableau", "dedoublonner", "completer", "convertir", "rapprocher", "fusionner", "zip"]);
    expect(outilsPourFichiers([{ name: "a.docx", type: "" }]).map((o) => o.id)).toEqual(["convertir", "zip"]);
    // 0.99.0 : « Convertir » n'est pas proposé pour ce qu'il ne sait pas convertir.
    expect(outilsPourFichiers([{ name: "a.zip", type: "" }]).map((o) => o.id)).toEqual(["zip"]);
    expect(outilsPourFichiers([{ name: "a.xlsx", type: "" }, { name: "b.csv", type: "" }]).map((o) => o.id)).toEqual(["rapprocher", "fusionner", "zip"]);
  });
});

describe("annuaire (0.24.1)", () => {
  it("retrouve les établissements par l'UAI, puis par le nom", async () => {
    const { assembler } = await import("./annuaire");
    const { colonneUai, colonneParTitre, indexUai, rapprocher, communesDuSecteur, courrielsDe } = await import("./annuaireOutils");
    const base = (x: Record<string, unknown>) => ({
      cle: `uai:${x.uai}`, categorie: "ecole", nature: "École élémentaire", statut: "Public", codePostal: "28000", adresse: [], telephone: "", courriel: "", site: "", lat: null, lon: null, circonscription: "",
      bassin: "", educationPrioritaire: "", options: [], horaires: [], lienOfficiel: "", responsable: null, note: "", corrections: {}, recherche: "", ...x,
    });
    const fiches = assembler(
      [
        base({ uai: "0289901A", nom: "École élémentaire des Tilleuls", commune: "Chartres", codeCommune: "28085", courriel: "ce.0289901a@exemple.fr" }),
        base({ uai: "0289911K", nom: "École maternelle des Tilleuls", commune: "Lucé", codeCommune: "28218", nature: "École maternelle", courriel: "CE.0289901A@exemple.fr" }),
        base({ uai: "0289906F", nom: "École élémentaire Jean de la Fontaine", commune: "Lucé", codeCommune: "28218" }),
      ] as never,
      [],
      [],
    );
    const idx = indexUai(fiches);
    expect(rapprocher(fiches, idx, { uai: "0289906f" })).toMatchObject({ mode: "uai", fiche: { nom: "École élémentaire Jean de la Fontaine" } });
    expect(rapprocher(fiches, idx, { uai: "0289999Z", nom: "Tilleuls" }).mode).toBe("");
    expect(rapprocher(fiches, idx, { nom: "Ecole des Tilleuls", commune: "Chartres" })).toMatchObject({ mode: "nom", fiche: { uai: "0289901A" } });
    expect(rapprocher(fiches, idx, { nom: "Tilleuls" }).mode).toBe("");
    expect(rapprocher(fiches, idx, { nom: "E.E. Jean de la Fontaine" })).toMatchObject({ mode: "nom", fiche: { uai: "0289906F" } });
    expect(colonneUai([["Nom", "Code"], ["a", "0289901A"], ["b", "0289906F"]], true)).toBe(1);
    expect(colonneParTitre(["UAI", "Nom de l'école", "Ville"], ["ecole", "nom"])).toBe(1);
    expect(communesDuSecteur(new Map([["28085", [{ cle: "A", libelle: "", court: "" }]], ["28218", [{ cle: "B", libelle: "", court: "" }, { cle: "A", libelle: "", court: "" }]]]), "A")).toEqual(["28085", "28218"]);
    expect(courrielsDe(fiches)).toEqual(["ce.0289901a@exemple.fr"]);
  });
});
