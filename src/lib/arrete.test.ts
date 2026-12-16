/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-ARRETE — Version 0.92.0 : l'arrêté des mesures (tri, parties, classeur), les décharges de
 * direction qui suivent les mesures, et les courriers aux maires. Données fictives.
 */
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Fiche } from "./annuaire";
import { comparerLignes, faitA, LigneArrete, libelleArrete, lireTextes, niveauEcole, partiesArrete, textesParDefaut } from "./arrete";
import { dechargesAAjouter, lignesDeLArrete, versLignesArrete } from "./arreteMesures";
import { classeurArrete } from "./arreteXlsx";
import { courriersMaires, documentCourriersMaires, phraseMesure } from "./courriersMaires";
import { dechargeSuivante, quotiteDecharge, texteQuotite } from "./decharges";
import { MesureDecidee, versMesure } from "./mesuresDecidees";

const ligne = (p: Partial<LigneArrete>): LigneArrete => ({ partie: "poste-ele-plus", uai: "0289999A", commune: "Villefictive", ecole: "École élémentaire Les Tilleuls", niveau: "elementaire", quantite: 1, observation: "", ...p });

const mesure = (id: number, p: Partial<Record<string, unknown>>): MesureDecidee =>
  versMesure({ id, Rentree: "2027-2028", UAI: "0289001A", Libelle: "VILLEFICTIVE - École maternelle Les Lilas", Nature: "poste-pre", Quantite: 1, Rang: 6, ClassesApres: 6, Phase: "ph1", Statut: "votee", ...p });

const fiche = (uai: string, commune: string, nom: string, nature: string, codeCommune = "28999"): Fiche =>
  ({ cle: `uai:${uai}`, categorie: "ecole", nom, nature, statut: "Public", uai, commune, codeCommune, codePostal: "28000", adresse: [], telephone: "", courriel: "", site: "", lat: null, lon: null, circonscription: "", bassin: "", educationPrioritaire: "", options: [], horaires: [], lienOfficiel: "", responsable: null }) as unknown as Fiche;

describe("barème des décharges de direction", () => {
  it("suit le nombre de classes, ULIS comprises", () => {
    expect([1, 3, 4, 5, 6, 8, 9, 11, 12, 15].map(quotiteDecharge)).toEqual([0, 0, 0.25, 0.25, 1 / 3, 1 / 3, 0.5, 0.5, 1, 1]);
  });
  it("écrit l'écart comme l'arrêté de la division", () => {
    expect(dechargeSuivante(5, 6, 6)).toEqual({ quantite: 0.08, apres: 1 / 3, observation: "suite ouverture 6e poste - décharge à 0,33" });
    expect(dechargeSuivante(6, 5, 6)).toEqual({ quantite: -0.08, apres: 0.25, observation: "suite fermeture du 6e poste - décharge à 0,25" });
    expect(dechargeSuivante(11, 12, 11)?.observation).toBe("suite ouverture 11e poste - décharge totale");
    expect(dechargeSuivante(8, 9)?.quantite).toBe(0.17);
    expect(dechargeSuivante(6, 7)).toBeNull();
    expect(texteQuotite(0.5)).toBe("0,5");
  });
});

describe("tri et parties de l'arrêté", () => {
  it("range par niveau, puis commune (article compris, accents ignorés), puis école", () => {
    const l = [
      ligne({ uai: "1", commune: "Lucé", ecole: "École primaire B", niveau: "primaire" }),
      ligne({ uai: "2", commune: "Le Gué de Longroi", ecole: "École élémentaire", niveau: "elementaire" }),
      ligne({ uai: "3", commune: "Châteaudun", ecole: "École élémentaire Z", niveau: "elementaire" }),
      ligne({ uai: "4", commune: "Lucé", ecole: "École maternelle A", niveau: "maternelle" }),
      ligne({ uai: "5", commune: "Chartres", ecole: "École élémentaire A", niveau: "elementaire" }),
    ];
    expect([...l].sort(comparerLignes).map((x) => x.uai)).toEqual(["4", "5", "3", "2", "1"]);
  });
  it("donne les parties dans l'ordre du modèle, sans les vides", () => {
    const p = partiesArrete([ligne({ partie: "decharge-ter" }), ligne({ partie: "poste-pre-moins" })]);
    expect(p.map((x) => x.titre)).toEqual(["Retraits de postes en préélémentaire", "Décharges complémentaires (dans le cadre du TER)"]);
  });
  it("lit le niveau d'une école et écrit le libellé « COMMUNE - école »", () => {
    expect(niveauEcole("École maternelle")).toBe("maternelle");
    expect(niveauEcole("Ecole élémentaire publique")).toBe("elementaire");
    expect(niveauEcole("École primaire d'application")).toBe("primaire");
    expect(libelleArrete("Châteaudun", "École maternelle Les Lilas")).toBe("CHÂTEAUDUN - École maternelle Les Lilas");
  });
  it("garde les textes réglés et date la signature à la française", () => {
    const t = lireTextes(JSON.stringify({ signataire: "Prénom NOM", date: "2026-12-01", rentree: 1999 }), 2027);
    expect(t.rentree).toBe(2027);
    expect(t.vus).toHaveLength(5);
    expect(faitA(t)).toBe("Fait à Chartres, le 1er décembre 2026");
  });
});

describe("des mesures décidées aux lignes de l'arrêté", () => {
  const mesures = [
    mesure(1, {}),
    mesure(2, { Phase: "ph2", Conditionnelle: true, Statut: "votee" }), // pas encore levée : hors arrêté Ph2
    mesure(3, { Phase: "ph2", Conditionnelle: true, Statut: "levee", UAI: "0289002B" }),
    mesure(4, { Phase: "ph1", Conditionnelle: true, DejaArretee: true, Statut: "annulee", UAI: "0289003C", ClassesApres: 6 }),
    mesure(5, { Nature: "poste-ele", Quantite: -1, Rang: 13, ClassesApres: 12, UAI: "0289004D" }),
    mesure(6, { Phase: "ph1", Statut: "annulee", UAI: "0289005E" }),
  ];
  it("prend les mesures de la phase, sans les conditionnelles pas encore levées ni les annulées", () => {
    expect(lignesDeLArrete(mesures, 2027, "ph1").map((l) => l.mesure.id)).toEqual([1, 4, 5]);
    expect(lignesDeLArrete(mesures, 2027, "ph2").map((l) => l.mesure.id)).toEqual([]);
  });
  it("met au constat de rentrée les conditionnelles tranchées (levée : la mesure ; annulée : son retrait)", () => {
    const r = lignesDeLArrete(mesures, 2027, "rentree");
    expect(r.map((l) => [l.mesure.id, l.quantite, l.partie, l.annulation])).toEqual([
      [3, 1, 1, false],
      [4, -1, 2, true],
    ]);
  });
  it("propose les décharges de direction qui suivent, une seule fois", () => {
    const ph1 = lignesDeLArrete(mesures, 2027, "ph1");
    const d = dechargesAAjouter(ph1, mesures, "ph1");
    expect(d.map((x) => [x.uai, x.quantite, x.observation, x.mesureLiee])).toEqual([
      ["0289001A", 0.08, "suite ouverture 6e poste - décharge à 0,33", 1],
      ["0289003C", 0.08, "suite ouverture 6e poste - décharge à 0,33", 4],
    ]);
    const deja = [...mesures, mesure(9, { Nature: "decharge-direction", Quantite: 0.08, MesureLiee: 1 })];
    expect(dechargesAAjouter(ph1, deja, "ph1").map((x) => x.mesureLiee)).toEqual([4]);
    // Au constat, l'annulation de l'ouverture conditionnelle reprend la décharge.
    const rentree = dechargesAAjouter(lignesDeLArrete(deja, 2027, "rentree"), deja, "rentree");
    expect(rentree.find((x) => x.mesureLiee === 4)).toMatchObject({ quantite: -0.08, classesApres: 5, observation: "suite fermeture du 6e poste - décharge à 0,25" });
  });
});

describe("classeur de l'arrêté", () => {
  const t = { ...textesParDefaut(2027), date: "2026-12-01", signataire: "Prénom NOM" };
  const lignes = [
    ligne({ partie: "poste-pre-plus", uai: "0289001A", commune: "Villefictive", ecole: "École maternelle Les Lilas", niveau: "maternelle", observation: "6e poste - école à 6 classes" }),
    ligne({ partie: "decharge-direction", uai: "0289001A", commune: "Villefictive", ecole: "École maternelle Les Lilas", niveau: "maternelle", quantite: 0.08, observation: "suite ouverture 6e poste - décharge à 0,33" }),
  ];
  const fichiers = unzipSync(classeurArrete(t, lignes, { octets: new Uint8Array([1, 2, 3]), type: "png", largeurPx: 800, hauteurPx: 250 }));
  const p2 = strFromU8(fichiers["xl/worksheets/sheet2.xml"]);
  it("a les deux feuilles du modèle et le bloc-marque", () => {
    expect(strFromU8(fichiers["xl/workbook.xml"])).toContain('name="1ère page Arrêté"');
    expect(strFromU8(fichiers["xl/workbook.xml"])).toContain('name="Arrêté Mesures ajustements"');
    expect(fichiers["xl/media/image1.png"]).toBeDefined();
    expect(strFromU8(fichiers["xl/worksheets/sheet1.xml"])).toContain("RENTRÉE SCOLAIRE 2027");
  });
  it("écrit les bandes grises, les lignes et la signature", () => {
    expect(p2).toContain("Ajouts de postes en préélémentaire");
    expect(p2).toContain("Décharges de direction");
    expect(p2).not.toContain("Retraits de postes en élémentaire");
    expect(p2).toContain("VILLEFICTIVE - École maternelle Les Lilas");
    expect(p2).toMatch(/<c r="D6" s="\d+"><v>1<\/v><\/c>/);
    expect(p2).toMatch(/<c r="D8" s="\d+"><v>0.08<\/v><\/c>/);
    expect(p2).toContain("Fait à Chartres, le 1er décembre 2026");
    expect(p2).toContain("Prénom NOM");
    expect(strFromU8(fichiers["xl/styles.xml"])).toContain('<name val="Marianne"/>');
  });
});

describe("courriers aux maires", () => {
  const fiches = new Map<string, Fiche>([
    ["0289001A", fiche("0289001A", "Villefictive", "École maternelle Les Lilas", "École maternelle")],
    ["0289004D", fiche("0289004D", "Villefictive", "École élémentaire Les Tilleuls", "École élémentaire")],
    ["0289002B", fiche("0289002B", "Bourg-Essai", "École primaire", "École primaire", "28998")],
  ]);
  const mesures = [
    mesure(1, {}),
    mesure(5, { Nature: "poste-ele", Quantite: -1, Rang: 13, ClassesApres: 12, UAI: "0289004D" }),
    mesure(7, { Conditionnelle: true, DejaArretee: true, UAI: "0289002B", Condition: "si 150 élèves" }),
    mesure(8, { Nature: "decharge-direction", Quantite: 0.08, UAI: "0289001A" }),
    mesure(10, { UAI: "0289777Z" }),
  ];
  const c = courriersMaires(lignesDeLArrete(mesures, 2027, "ph1"), fiches, 2027);
  it("fait un courrier par commune, sans les décharges", () => {
    expect(c.communes.map((x) => [x.commune, x.mesures.length])).toEqual([
      ["Bourg-Essai", 1],
      ["Villefictive", 2],
    ]);
    expect(c.introuvables).toEqual(["0289777Z"]);
    expect(c.choisis.sort()).toEqual(["uai:0289001A", "uai:0289002B", "uai:0289004D"]);
    expect(c.tableur.lignes[1][1]).toBe("– École élémentaire Les Tilleuls : fermeture d'un poste en élémentaire (13e poste, école à 12 classes)\n– École maternelle Les Lilas : ouverture d'un poste en préélémentaire (6e poste, école à 6 classes)");
  });
  it("dit qu'une conditionnelle se confirme au constat", () => {
    expect(phraseMesure(lignesDeLArrete(mesures, 2027, "ph1").find((l) => l.mesure.id === 7)!)).toContain("sous condition : elle sera confirmée ou non au vu des effectifs constatés à la rentrée (si 150 élèves)");
  });
  it("prépare un document de Rédiger : destinataires par commune, tableur, champ des mesures", () => {
    const d = documentCourriersMaires(c, 2027, true);
    expect(d.attrs?.publipostage).toMatchObject({ parCommune: true });
    expect(d.attrs?.tableur).toBe(c.tableur);
    expect(JSON.stringify(d.content)).toContain('"jeton":"Mesures de carte scolaire"');
  });
  it("garde les lignes lues dans l'ordre du tri pour le classeur", () => {
    const l = versLignesArrete(lignesDeLArrete(mesures, 2027, "ph1"), fiches);
    expect(l.find((x) => x.uai === "0289004D")).toMatchObject({ commune: "Villefictive", niveau: "elementaire", partie: "poste-ele-moins", quantite: 1 });
  });
});

describe("décharge liée à sa mesure", () => {
  const mesures = [
    mesure(1, { Phase: "ph2", Conditionnelle: true, DejaArretee: false, Statut: "votee", Rang: 5, ClassesApres: 5 }),
    mesure(2, { Nature: "decharge-direction", Quantite: 0.08, DechargeApres: 1 / 3, Phase: "ph2", MesureLiee: 1 }),
  ];
  it("n'entre pas tant que sa mesure conditionnelle n'est pas levée", () => {
    expect(lignesDeLArrete(mesures, 2027, "ph2")).toEqual([]);
  });
  it("entre au constat avec sa mesure levée", () => {
    const levee = [{ ...mesures[0], statut: "levee" as const }, mesures[1]];
    expect(lignesDeLArrete(levee, 2027, "rentree").map((l) => [l.mesure.id, l.partie])).toEqual([
      [1, 1],
      [2, 5],
    ]);
  });
});
