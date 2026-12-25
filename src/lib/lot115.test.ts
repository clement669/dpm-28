/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-115 — Version 0.115.0 : l'annuaire des écoles dans le tableur : critères, liste en tableau, colonnes
 * complétées d'après les UAI, tableau actualisé. Écoles fictives.
 */
import { describe, expect, it } from "vitest";
import { assembler, depuisEducation, depuisServicePublic, Fiche } from "./annuaire";
import { Constat, versConstat } from "./constat";
import { Atelier } from "./classeur/atelier";
import { champEcole, choisirEcoles, comparer, Critere, direSource, reconnaitre, reunir, Savoir } from "./classeur/ecoles";
import { ecrireXlsx } from "./classeur/ecrireXlsx";
import { lireXlsx } from "./classeur/lireXlsx";
import { classeurVide } from "./classeur/modele";
import { cle, lirePlage } from "./classeur/refs";
import { Session } from "./classeur/session";
import { zonesDepuisAnnuaire } from "./secteurs";

const ecole = (uai: string, nom: string, commune: string, code: string, circo: string, statut = "Public") =>
  depuisEducation({ identifiant_de_l_etablissement: uai, nom_etablissement: nom, type_etablissement: "Ecole", statut_public_prive: statut, nom_commune: commune, code_commune: code, code_postal: "28000", libelle_nature: "ECOLE DE NIVEAU ELEMENTAIRE", nom_circonscription: circo ? `Circonscription d'inspection du 1er degré de ${circo}` : null, telephone: "0237000001" })!;
const constat = (id: number, UAI: string, EffTotal: number, ClTotal: number, CM2: number, Rentree = "2026-2027") => versConstat({ id, Rentree, UAI, EffTotal, ClTotal, CM2, MoyEcole: EffTotal / ClTotal });
const savoir = (plus: Fiche[] = [], constats: Constat[] = [constat(1, "0289001A", 120, 5, 24), constat(2, "0289002B", 80, 4, 12), constat(3, "0289001A", 200, 9, 40, "2025-2026")]): Savoir => {
  const base = [
    ecole("0289001A", "École élémentaire Les Tilleuls", "Dreux", "28134", "Dreux 1"),
    ecole("0289002B", "École élémentaire Le Bourg", "Anet", "28007", "Dreux 2"),
    ecole("0289003C", "École élémentaire Sainte-Agathe", "Dreux", "28134", "", "Privé"),
    depuisServicePublic({ id: "m1", nom: "Mairie - Dreux", code_insee_commune: "28134", adresse_courriel: "mairie@exemple.fr" })!,
    ...plus,
  ];
  const fiches = assembler(base, [{ codeCommune: "28134", civilite: "Madame", nom: "Jeanne Exemple" }], []);
  return reunir(fiches, constats, { secteurs: new Map([["28134", [{ cle: "c", libelle: "Collège A", court: "A" }, { cle: "d", libelle: "Collège B", court: "B" }]]]), circonscriptions: zonesDepuisAnnuaire(fiches, "circonscription"), bassins: new Map() });
};
const ouvrir = () => new Session(new Atelier(classeurVide(), "moi", { lire: async () => [], ecrire: async () => 1 }));
const a1 = (a: string) => lirePlage(a)!;
const choisir = (s: Session, a: string) => s.choisirPlage(a1(a));
const ecrire = (s: Session, a: string, t: string) => (choisir(s, a), s.ecrire(t));
const lire = (s: Session, a: string) => s.f.cel.get(cle(a1(a).l1, a1(a).c1))?.v;
const uais = (s: Savoir, criteres: Critere[]) => choisirEcoles(s, { categorie: "ecole", criteres }).map((f) => f.uai);

describe("0.115.0 — les critères", () => {
  const s = savoir();
  it("compare sans accents ni majuscules, accepte plusieurs valeurs", () => {
    expect(uais(s, [{ champ: "commune", op: "est", valeur: "dreux" }])).toEqual(["0289003C", "0289001A"].sort((a, b) => (a === "0289001A" ? -1 : b === "0289001A" ? 1 : 0)));
    expect(uais(s, [{ champ: "commune", op: "est", valeur: "Dreux ; ANET" }])).toHaveLength(3);
    expect(uais(s, [{ champ: "commune", op: "est", valeur: "" }])).toHaveLength(3);
    expect(uais(s, [{ champ: "secteur", op: "est", valeur: "collège b" }])).toHaveLength(2);
  });
  it("compare les effectifs de la dernière rentrée ; sans effectif connu, l'école ne répond pas", () => {
    expect(uais(s, [{ champ: "effTotal", op: "plus", valeur: "100" }])).toEqual(["0289001A"]);
    expect(uais(s, [{ champ: "effTotal", op: "moins", valeur: "150,5" }])).toEqual(["0289002B", "0289001A"]);
    expect(uais(s, [{ champ: "effTotal", op: "vide", valeur: "" }])).toEqual(["0289003C"]);
    expect(champEcole("cm2")!.valeur(s.uai.get("0289001A")!, s)).toBe(24);
  });
  it("range une mairie dans la circonscription de ses écoles, et donne à une école son maire", () => {
    expect(choisirEcoles(s, { categorie: "mairie", criteres: [{ champ: "circonscription", op: "est", valeur: "Dreux 1" }] })).toHaveLength(1);
    expect(champEcole("maire")!.valeur(s.uai.get("0289001A")!, s)).toBe("Jeanne Exemple");
  });
  it("se dit en une phrase", () => {
    expect(direSource({ categorie: "ecole", criteres: [{ champ: "commune", op: "est", valeur: "Dreux" }, { champ: "effTotal", op: "plus", valeur: "" }, { champ: "rpi", op: "rempli", valeur: "" }] })).toBe("Commune est Dreux, RPI est renseigné");
  });
});

describe("0.115.0 — une liste dans la feuille", () => {
  const CHAMPS = ["uai", "nom", "effTotal"];
  const src = { categorie: "ecole" as const, criteres: [{ champ: "commune", op: "est" as const, valeur: "Dreux" }] };
  const poser = (k = savoir()) => {
    const s = ouvrir();
    choisir(s, "B2");
    s.insererEcoles(choisirEcoles(k, src), CHAMPS, src, k, false);
    return s;
  };
  it("devient un tableau qui se souvient de ses critères, en un seul geste à annuler", () => {
    const s = poser();
    expect(s.objet).toMatchObject({ nom: "Écoles", plage: a1("B2:D4"), source: src });
    expect(["B2", "D2"].map((a) => lire(s, a))).toEqual(["UAI", "Élèves"]);
    expect([lire(s, "D3"), lire(s, "D4")]).toEqual(expect.arrayContaining([120]));
    s.annuler();
    expect(s.f.cel.size).toBe(0);
  });
  it("n'écrase rien, et sait aller sur une nouvelle feuille", () => {
    const s = ouvrir();
    ecrire(s, "C3", "déjà là");
    choisir(s, "B2");
    const k = savoir();
    s.insererEcoles(choisirEcoles(k, src), CHAMPS, src, k, false);
    expect(s.f.tableaux).toHaveLength(0);
    expect(s.message?.texte).toContain("C3");
    s.insererEcoles(choisirEcoles(k, src), CHAMPS, src, k, true);
    expect([s.f.nom, s.f.tableaux.length, lire(s, "A1")]).toEqual(["Écoles", 1, "UAI"]);
    s.annuler();
    expect(s.a.cl.feuilles).toHaveLength(1);
  });
  it("s'actualise : valeurs changées, écoles nouvelles, colonnes renommées et déplacées", () => {
    const s = poser();
    ecrire(s, "D2", "Effectif 2026");
    s.deplacerColonne(3, 1);
    s.totaliser();
    ecrire(s, "E2", "Remarque");
    const neuf = savoir([ecole("0289004D", "École élémentaire des Prés", "Dreux", "28134", "Dreux 1")], [constat(1, "0289001A", 131, 5, 24), constat(4, "0289004D", 50, 2, 9)]);
    choisir(s, "C3");
    const r = comparer(s.f, s.objet!, neuf)!;
    expect([r.d.length, r.neuves.map((x) => x.uai), r.sorties]).toEqual([1, ["0289004D"], 0]);
    s.actualiserEcoles(neuf, true);
    expect(s.objet).toMatchObject({ plage: a1("B2:E6"), totaux: true });
    expect([lire(s, "B5"), lire(s, "C5"), lire(s, "B6")]).toEqual([50, "0289004D", "Total"]);
    expect(comparer(s.f, s.objet!, neuf)).toEqual({ d: [], neuves: [], sorties: 0 });
  });
  it("sans la colonne UAI, il n'y a rien à suivre", () => {
    const s = ouvrir();
    const k = savoir();
    s.insererEcoles(choisirEcoles(k, src), ["nom", "commune"], src, k, false);
    expect(s.objet?.source).toBeUndefined();
    expect(comparer(s.f, s.objet!, k)).toBeNull();
  });
  it("part en Excel comme un tableau ordinaire", () => {
    const f = lireXlsx(ecrireXlsx(poser().a.cl)).classeur.feuilles[0];
    expect(f.tableaux[0]).toMatchObject({ nom: "Écoles", plage: a1("B2:D4") });
  });
});

describe("0.115.0 — compléter des colonnes", () => {
  it("à côté de simples données, d'après les UAI", () => {
    const s = ouvrir();
    [["UAI", "Avis"], ["0289001a", "oui"], ["0289999Z", "non"]].forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
    choisir(s, "B2");
    expect(reconnaitre(s.f, 1, 1, savoir())).toMatchObject({ uai: 0, inconnues: 1, parNom: 0 });
    s.completerEcoles(["nom", "effTotal"], savoir());
    expect(["C1", "D1", "C2", "D2", "C3"].map((a) => lire(s, a))).toEqual(["Nom", "Élèves", "École élémentaire Les Tilleuls", 120, undefined]);
  });
  it("dans un tableau, en poussant ce qui gêne, et sans deux titres pareils", () => {
    const s = ouvrir();
    [["Code", "Nom"], ["0289001A", "x"], ["0289002B", "y"]].forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
    choisir(s, "A1");
    s.creerTableau();
    ecrire(s, "D2", "voisin");
    choisir(s, "A2");
    s.completerEcoles(["nom", "clTotal"], savoir());
    expect(s.objet?.colonnes).toEqual([{ nom: "Code", champ: "uai" }, { nom: "Nom" }, { nom: "Nom 2", champ: "nom" }, { nom: "Classes", champ: "clTotal" }]);
    expect([lire(s, "D3"), lire(s, "F2")]).toEqual([4, "voisin"]);
  });
  it("à défaut d'UAI, par le nom et la commune", () => {
    const s = ouvrir();
    [["École", "Commune"], ["Les Tilleuls", "Dreux"]].forEach((x, l) => x.forEach((t, c) => (s.choisir({ l, c }), s.ecrire(t))));
    expect(reconnaitre(s.f, 1, 0, savoir())).toMatchObject({ uai: -1, parNom: 1 });
    s.completerEcoles(["uai"], savoir());
    expect(lire(s, "C2")).toBe("0289001A");
  });
});
