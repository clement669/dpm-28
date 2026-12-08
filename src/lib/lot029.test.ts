/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.29.0 (lot 19) : le classement de Rechercher partout (§RECHERCHE-CLASSEMENT).
 */
import { describe, expect, it } from "vitest";
import { score } from "../components/RecherchePartout";
import { repereDepuisAdresse, reperesDuTexte } from "./ici";
import { docxDepuisDocument, iconesDuDocument } from "./exportWord";
import { chercherIcones } from "./icones";
import { profilSRVB } from "./exportPdf";
import { fautIlReprendre } from "./reprise";
import { copieUtilisable } from "../donnees/copieLocale";
import { alimenteePar, lireFeuilleConstat, rentreeDe, territoireRural } from "./constat";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";

describe("Rechercher partout", () => {
  it("classe les résultats", () => {
    expect(score(["luce"], "Lucé")).toBeGreaterThan(score(["luce"], "Mairie de Lucé"));
    expect(score(["luce"], "Mairie de Lucé")).toBeGreaterThan(score(["luce"], "Lycée du Val", "Lucé"));
    expect(score(["luce"], "Lycée du Val", "Lucé")).toBeGreaterThan(0);
    expect(score(["carte", "2027"], "Carte scolaire 2027")).toBeGreaterThan(0);
    expect(score(["carte", "2028"], "Carte scolaire 2027")).toBe(0);
    expect(score([], "Accueil")).toBe(0);
    expect(score(["l'eure"], "Val de l'Eure")).toBeGreaterThan(0);
  });
});

import { finLisible, finsProposees, statutEnCours, statutLisible } from "./statut";

describe("statut choisi", () => {
  it("s'efface à sa fin, et se lit", () => {
    const maintenant = new Date(2026, 11, 7, 10, 0).getTime() / 1000; // lundi 7 décembre, 10 h
    const brut = JSON.stringify({ etat: "reunion", mot: "Commission", jusqua: maintenant + 3600 });
    const s = statutEnCours(brut, maintenant)!;
    expect(s.def.libelle).toBe("En réunion");
    expect(statutLisible(s, new Date(maintenant * 1000))).toBe("En réunion jusqu'à 11 h · Commission");
    expect(statutEnCours(brut, maintenant + 3601)).toBeNull();
    expect(statutEnCours(JSON.stringify({ etat: "absence", mot: "", jusqua: 0 }), maintenant)?.def.libelle).toBe("Absence");
    expect(statutEnCours("n'importe quoi")).toBeNull();
    expect(statutEnCours("")).toBeNull();
  });
  it("propose des fins selon l'heure", () => {
    const lundi = new Date(2026, 11, 7, 10, 0);
    const fins = finsProposees(lundi, 17 * 60).map((f) => f.libelle);
    expect(fins).toContain("Jusqu'à ce soir");
    expect(fins).toContain("Jusqu'à la fin de la semaine");
    expect(fins[fins.length - 1]).toBe("Jusqu'à ce que je le change");
    const vendredi = new Date(2026, 11, 11, 16, 0);
    const v = finsProposees(vendredi, 17 * 60);
    expect(v.map((f) => f.libelle)).not.toContain("Jusqu'à ce soir");
    const ouvre = v.find((f) => f.libelle === "Jusqu'au prochain jour ouvré")!;
    expect(new Date(ouvre.jusqua * 1000).getDay()).toBe(1);
    expect(finLisible(ouvre.jusqua, vendredi)).toBe("jusqu'à lundi 8 h");
  });
});

import { apercu } from "./tchat";
describe("mise en forme", () => {
  it("disparaît des aperçus", () => {
    expect(apercu({ t: "texte", texte: "Le **tableau** est *urgent*, ~~pas~~ demain" })).toBe("Le tableau est urgent, pas demain");
  });
});

describe("aperçus des liens de l'outil (0.29.5)", () => {
  it("reconnaît les adresses", () => {
    expect(repereDepuisAdresse("#/dossiers/12")).toMatchObject({ type: "dossier", cible: { id: 12 } });
    expect(repereDepuisAdresse("#/procedures/3")).toMatchObject({ type: "ecrit", cible: { id: 3, nature: "Procédure" } });
    expect(repereDepuisAdresse("#/annuaire/0280001A")).toMatchObject({ type: "fiche", cible: { cle: "0280001A" } });
    expect(repereDepuisAdresse("#/carte/commune/28218")).toMatchObject({ type: "commune", cible: { code: "28218" } });
    expect(repereDepuisAdresse("#/calendrier")).toMatchObject({ type: "page", titre: "Calendrier" });
    expect(repereDepuisAdresse("bonjour")).toBeNull();
  });
  it("trouve les liens d'un message, sans doublon", () => {
    const r = reperesDuTexte("Voir #/dossiers/4, puis #/dossiers/4 et #/conges. Merci");
    expect(r.map((x) => x.type)).toEqual(["dossier", "page"]);
  });
});

describe("listes mélangées en Word (0.29.7)", () => {
  it("garde les niveaux et le genre de chaque sous-liste", () => {
    const p = (t: string) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
    const li = (t: string, ...sous: unknown[]) => ({ type: "listItem", content: [p(t), ...sous] });
    const doc = { type: "doc", content: [{ type: "orderedList", attrs: { start: 1 }, content: [
      li("Titre 1", { type: "bulletList", content: [li("item 1"), li("item 2")] }),
      li("Titre 2", { type: "orderedList", attrs: { start: 3 }, content: [li("item 3")] }),
    ] }] };
    const z = unzipSync(docxDepuisDocument(doc as never, "Essai"));
    const corps = strFromU8(z["word/document.xml"]);
    const num = strFromU8(z["word/numbering.xml"]);
    // item 1 : niveau 1, puces (numId 1) ; item 3 : niveau 1, numéros, à partir de 3
    expect(corps).toMatch(/<w:ilvl w:val="1"\/><w:numId w:val="1"\/>.*item 1/);
    expect(num).toContain('<w:lvlOverride w:ilvl="1"><w:startOverride w:val="3"/>');
  });
});

describe("icônes (0.29.8)", () => {
  const brut = JSON.parse(readFileSync("public/icones/catalogue.json", "utf8")) as { icones: [string, number, number, string, string][] };
  const icones = brut.icones.map(([nom, jeu, famille, mots, dessin]) => ({ nom, jeu, famille, mots, dessin, cle: `${nom.replace(/-/g, " ")} ${mots}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), plein: nom.endsWith("-fill") }));
  it("trouve en français comme en anglais, sans doublon de nom", () => {
    expect(new Set(icones.map((i) => i.nom)).size).toBe(icones.length);
    expect(chercherIcones(icones, "calendrier").some((i) => i.nom === "calendar-line")).toBe(true);
    expect(chercherIcones(icones, "calendar", { style: "fill" }).every((i) => i.plein)).toBe(true);
    expect(icones.every((i) => i.dessin.length > 10)).toBe(true);
  });
  it("une icône par couleur pour Word", () => {
    const ic = (couleur?: string) => ({ type: "icone", attrs: { nom: "a", dessin: "<path d='M0 0'/>" }, marks: couleur ? [{ type: "textStyle", attrs: { color: couleur } }] : [] });
    const doc = { type: "doc", content: [{ type: "paragraph", content: [ic(), ic(), ic("#000091")] }] };
    expect(iconesDuDocument(doc as never).map((i) => i.couleur)).toEqual(["#161616", "#000091"]);
  });
});

describe("profil sRVB du PDF (0.29.9)", () => {
  it("est un profil ICC v2 bien formé", () => {
    const p = profilSRVB();
    const v = new DataView(p.buffer);
    expect(v.getUint32(0)).toBe(p.length);
    expect(String.fromCharCode(...p.slice(36, 40))).toBe("acsp");
    expect(String.fromCharCode(...p.slice(16, 20))).toBe("RGB ");
    expect(v.getUint32(128)).toBe(9);
  });
});

describe("reprise après un redémarrage (0.29.11)", () => {
  const i = (quand: number, masque = false) => ({ adresse: "#/annuaire", defilement: 600, quand, masque });
  it("reprend après une courte interruption, pas après une longue", () => {
    expect(fautIlReprendre(null, 1000, false)).toBe(false);
    expect(fautIlReprendre(i(0), 4_000, false)).toBe(true);
    expect(fautIlReprendre(i(0), 31_000, false)).toBe(false);
  });
  it("reprend aussi un onglet caché ou mis en veille, dans une limite", () => {
    expect(fautIlReprendre(i(0, true), 3600_000, false)).toBe(true);
    expect(fautIlReprendre(i(0, true), 3 * 3600_000, false)).toBe(false);
    expect(fautIlReprendre(i(0), 5 * 3600_000, true)).toBe(true);
  });
});

describe("copie des données sur le poste (0.29.12)", () => {
  const c = (quand: number, version = "v1", document = "doc") => ({ document, version, quand, session: { email: "a@b.fr" }, donnees: { agents: [] } }) as never;
  it("n'affiche qu'une copie récente, du même document et de la même version", () => {
    expect(copieUtilisable(c(0), "doc", 1000, "v1")).toBe(true);
    expect(copieUtilisable(c(0), "autre", 1000, "v1")).toBe(false);
    expect(copieUtilisable(c(0, "v0"), "doc", 1000, "v1")).toBe(false);
    expect(copieUtilisable(c(0), "doc", 8 * 24 * 3600_000, "v1")).toBe(false);
    expect(copieUtilisable(null, "doc", 1000, "v1")).toBe(false);
  });
});

describe("constat des effectifs (0.30.0)", () => {
  const lignes = [
    ["", "Constat des effectifs des écoles publiques - Rentrée Scolaire 2026-2027 - Eure-et-Loir"],
    [],
    ["", "ID", "UAI", "TYPE", "NOM ", "COMMUNE", "RPI\n", " (N° - NOM - situation locale - situation départementale)", "IPS", "TPS", "PS", "MS", "GS", "Eff. \nMat", "CP", "Eff. Total \nEcole", "ALIMENTE (UAI)", "TRI BLOC", "Colonne inconnue"],
    ["", "1", "0289902B", "E.M.PU", "LES COQUELICOTS", "CHARTRES", "", "", "92,4", "0", "24", "26", "25", "75", "0", "75", "0289901a", "2", "x"],
    ["", "2", "0289901A", "E.E.PU", "DES TILLEULS", "CHARTRES", "RPD1", "A (M 902B) - B", "92.4", "", "", "", "", "", "24", "24", "", "2", ""],
    ["", "", "Total", "et moyennes", "", "", "", "", "", "", "", "", "", "", "", "99", "", "", ""],
  ];
  it("reconnaît les colonnes, la rentrée et les écoles", () => {
    const f = lireFeuilleConstat(lignes)!;
    expect(f.rentree).toBe("2026-2027");
    expect(f.lignes.map((l) => l.uai)).toEqual(["0289902B", "0289901A"]);
    expect(f.lignes[0]).toMatchObject({ type: "E.M.PU", nom: "LES COQUELICOTS", ips: 92.4, gs: 25, effMat: 75, alimente: "0289901A" });
    expect(f.lignes[1]).toMatchObject({ rpi: "RPD1", rpiDetail: "A (M 902B) - B", cp: 24, tps: null });
    expect(f.ignorees).toEqual(["Colonne inconnue"]);
    expect(lireFeuilleConstat([["a", "b"], ["c"]])).toBeNull();
  });
  it("lit la rentrée et les liens entre écoles", () => {
    expect(rentreeDe("Constat RS 2026-2027")).toBe("2026-2027");
    expect(rentreeDe("Rentrée 2027")).toBe("2027-2028");
    const c = (uai: string, alimente: string, nom: string) => ({ uai, alimente, nom, rentree: "2026-2027" }) as never;
    expect(alimenteePar([c("A", "E", "Zèbres"), c("B", "E", "Abeilles"), c("C", "", "x")], "E", "2026-2027").map((x: { nom: string }) => x.nom)).toEqual(["Abeilles", "Zèbres"]);
  });
});

describe("libellés du constat (0.30.1)", () => {
  it("nomme les territoires éducatifs ruraux", () => {
    expect(territoireRural("A")).toBe("Authon-du-Perche (A)");
    expect(territoireRural(" t")).toBe("Toury (T)");
    expect(territoireRural("Z")).toBe("Z");
  });
});
