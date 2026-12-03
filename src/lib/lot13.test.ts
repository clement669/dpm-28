/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT13 — Tests du lot 13 : calendrier officiel, année entière, visio, courriel, sauvegarde, fermetures.
 */
import { describe, expect, it } from "vitest";
import { Dossier, Evenement, Periode } from "../donnees/modele";
import { TABLE_EVENEMENTS } from "../grist/schema";
import { Agent } from "./agents";
import { adresseCalendrier, connuJusquA, dateParis, nomVacances, versVacances } from "./calendrierScolaire";
import { anneesAOuvrir, jourDe, periodesSuggerees } from "./conges";
import { courrielDossier, courrielEvenement, dateLongue, lienMailto, lireAdresses } from "./courriel";
import { calendrierIcs, evenementVersIcs } from "./ics";
import { VACANCES_ZONE_B } from "./moments";
import { joursDepuisSauvegarde, rappelSauvegarde } from "./sauvegarde";
import { fournisseurVisio, normaliserLienVisio } from "./visio";

const J = (a: number, m: number, j: number) => jourDe(a, m - 1, j);

/** Extrait réel de l'API du ministère (zone B, Orléans-Tours), lu le 3 décembre 2026. */
const MINISTERE = [
  { description: "Vacances de la Toussaint", population: "-", start_date: "2026-10-16T22:00:00+00:00", end_date: "2026-11-01T23:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances de Noël", population: "-", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances d'Hiver", population: "-", start_date: "2027-02-19T23:00:00+00:00", end_date: "2027-03-07T23:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances de Printemps", population: "-", start_date: "2027-04-16T22:00:00+00:00", end_date: "2027-05-02T22:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Pont de l'Ascension", population: "-", start_date: "2027-05-06T22:00:00+00:00", end_date: "2027-05-06T22:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances d'Été", population: "Élèves", start_date: "2027-07-02T22:00:00+00:00", end_date: "2027-09-01T22:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances d'Été", population: "Enseignants", start_date: "2027-07-02T22:00:00+00:00", end_date: "2027-08-31T22:00:00+00:00", annee_scolaire: "2026-2027" },
  { description: "Vacances de la Toussaint", population: "-", start_date: "2027-10-22T22:00:00+00:00", end_date: "2027-11-07T23:00:00+00:00", annee_scolaire: "2027-2028" },
  { description: "Vacances de Noël", population: "-", start_date: "2027-12-17T23:00:00+00:00", end_date: "2028-01-02T23:00:00+00:00", annee_scolaire: "2027-2028" },
  { description: "Vacances d'Hiver", population: "-", start_date: "2028-02-04T23:00:00+00:00", end_date: "2028-02-20T23:00:00+00:00", annee_scolaire: "2027-2028" },
  { description: "Vacances de Printemps", population: "-", start_date: "2028-04-07T22:00:00+00:00", end_date: "2028-04-23T22:00:00+00:00", annee_scolaire: "2027-2028" },
  { description: "Pont de l'Ascension", population: "-", start_date: "2028-05-24T22:00:00+00:00", end_date: "2028-05-28T22:00:00+00:00", annee_scolaire: "2027-2028" },
  { description: "Début des Vacances d'Été", population: "-", start_date: "2028-07-03T22:00:00+00:00", end_date: "2028-07-03T22:00:00+00:00", annee_scolaire: "2027-2028" },
];

describe("calendrier scolaire officiel", () => {
  it("lit les dates à l'heure de Paris (hiver comme été)", () => {
    expect(dateParis("2026-12-18T23:00:00+00:00")).toBe("2026-12-19");
    expect(dateParis("2026-10-16T22:00:00+00:00")).toBe("2026-10-17");
  });

  it("nomme les vacances comme l'outil", () => {
    expect(nomVacances("Vacances d'Hiver")).toBe("d'hiver");
    expect(nomVacances("Pont de l'Ascension")).toBe("de l'Ascension");
    expect(nomVacances("Début des Vacances d'Été")).toBe("d'été");
    expect(nomVacances("Vacances de Noël")).toBe("de Noël");
  });

  it("convertit l'extrait du ministère : élèves seulement, pont, été incomplet", () => {
    const v = versVacances(MINISTERE);
    expect(v).toHaveLength(12);
    expect(v[1]).toEqual({ nom: "de Noël", debut: "2026-12-19", reprise: "2027-01-04", annee: "2026-2027" });
    expect(v.find((x) => x.nom === "de l'Ascension" && x.annee === "2026-2027")).toMatchObject({ debut: "2027-05-07", reprise: "2027-05-10" });
    expect(v.find((x) => x.nom === "d'été" && x.annee === "2026-2027")).toMatchObject({ debut: "2027-07-03", reprise: "2027-09-02" });
    expect(v.find((x) => x.nom === "d'été" && x.annee === "2027-2028")).toMatchObject({ debut: "2028-07-04", reprise: "2028-09-01", finAConfirmer: true });
    expect(connuJusquA(v)).toBe("2028-09-01");
  });

  it("garde des dates intégrées identiques à celles du ministère (solution de secours)", () => {
    expect(VACANCES_ZONE_B).toEqual(versVacances(MINISTERE));
  });

  it("ignore les lignes incomplètes", () => {
    expect(versVacances([{ description: "", start_date: "" }, { description: "Vacances de Noël" } as never])).toEqual([]);
  });

  it("interroge la zone B et l'académie d'Orléans-Tours", () => {
    const u = decodeURIComponent(adresseCalendrier("2025-12-03"));
    expect(u).toContain('zones="Zone B"');
    expect(u).toContain('location="Orléans-Tours"');
    expect(u).toContain("end_date >= date'2025-12-03'");
  });
});

describe("tableaux de congés de toute une année", () => {
  const vacances = versVacances(MINISTERE);
  const per = (debut: number, fin: number): Periode => ({ id: 1, titre: "x", debut, fin, seuil: 0, statut: "Ouverte", valideePar: "", valideeLe: null, creePar: "" });

  it("propose l'année en cours (ce qui reste) puis la suivante", () => {
    const a = anneesAOuvrir(J(2026, 12, 3), [per(J(2026, 12, 21), J(2027, 1, 1))], vacances);
    expect(a.map((x) => x.annee)).toEqual(["2026-2027", "2027-2028"]);
    expect(a[0].suggestions.map((s) => s.titre)).toEqual(["Congés d'hiver 2027", "Congés de printemps 2027", "Congés de l'Ascension 2027", "Congés d'été 2027"]);
    expect(a[1].suggestions).toHaveLength(6);
    expect(a[1].suggestions[5]).toMatchObject({ titre: "Congés d'été 2028", finAConfirmer: true, fin: J(2028, 8, 31) });
  });

  it("considère comme ouverte une période dont les dates ont été retouchées", () => {
    const a = anneesAOuvrir(J(2026, 12, 3), [per(J(2027, 2, 24), J(2027, 3, 3))], vacances);
    expect(a[0].suggestions.map((s) => s.titre)).not.toContain("Congés d'hiver 2027");
  });

  it("ne propose pas des vacances déjà commencées", () => {
    const a = anneesAOuvrir(J(2026, 12, 21), [], vacances);
    expect(a[0].suggestions[0].titre).toBe("Congés d'hiver 2027");
  });

  it("garde les tableaux proposés au cas par cas, depuis le calendrier officiel", () => {
    expect(periodesSuggerees(J(2026, 12, 3), [], vacances).map((s) => s.titre)).toEqual(["Congés de Noël 2026", "Congés d'hiver 2027", "Congés de printemps 2027"]);
  });
});

describe("visio", () => {
  it("accepte un lien collé, avec ou sans https://", () => {
    expect(normaliserLienVisio("  https://visio.numerique.gouv.fr/abc-defg-hij ")).toBe("https://visio.numerique.gouv.fr/abc-defg-hij");
    expect(normaliserLienVisio("visio.numerique.gouv.fr/abc")).toBe("https://visio.numerique.gouv.fr/abc");
    expect(normaliserLienVisio("")).toBe("");
  });

  it("refuse ce qui n'est pas une adresse web", () => {
    expect(normaliserLienVisio("javascript:alert(1)")).toBeNull();
    expect(normaliserLienVisio("salle 204")).toBeNull();
  });

  it("reconnaît les outils courants", () => {
    expect(fournisseurVisio("https://visio.numerique.gouv.fr/abc")).toBe("Visio (La Suite numérique)");
    expect(fournisseurVisio("https://teams.microsoft.com/l/meetup-join/x")).toBe("Microsoft Teams");
    expect(fournisseurVisio("https://www.exemple.fr/salle")).toBe("exemple.fr");
  });

  it("suit l'événement dans l'agenda (.ics) et dans le schéma", () => {
    const e: Evenement = { id: 3, titre: "Point", jour: J(2026, 12, 3), jourFin: null, heureDebut: "14:00", heureFin: "15:00", lieu: "", description: "Ordre du jour", bureau: "2D", participants: [], dossier: 0, creePar: "", lienVisio: "https://visio.numerique.gouv.fr/abc" };
    const ics = calendrierIcs([evenementVersIcs(e)], "x", 0).replace(/\r\n /g, "");
    expect(ics).toContain("LOCATION:Visioconférence");
    expect(ics).toContain("URL:https://visio.numerique.gouv.fr/abc");
    expect(ics).toContain("DESCRIPTION:Rejoindre la visio : https://visio.numerique.gouv.fr/abc\\n\\nOrdre du jour");
    expect(TABLE_EVENEMENTS.colonnes.some((c) => c.id === "LienVisio")).toBe(true);
  });
});

describe("envoyer par courriel", () => {
  const agents = [
    { id: 1, prenom: "Clément", nom: "Gagnot", email: "clement.gagnot@ac-orleans-tours.fr", actif: true },
    { id: 2, prenom: "Hélène", nom: "Morin", email: "helene.morin@ac-orleans-tours.fr", actif: true },
  ] as unknown as Agent[];

  it("fabrique un lien mailto lisible par les messageries", () => {
    const l = lienMailto(["a@b.fr", "c.d@e.fr"], { objet: "Dossier « X »", corps: "Bonjour,\nLigne 2" });
    expect(l.startsWith("mailto:a@b.fr,c.d@e.fr?subject=")).toBe(true);
    expect(l).toContain("body=Bonjour%2C%0D%0ALigne%202");
    expect(decodeURIComponent(l.split("subject=")[1].split("&")[0])).toBe("Dossier « X »");
  });

  it("trie les adresses saisies", () => {
    expect(lireAdresses("a@b.fr; mairie@chartres.fr,  pas-une-adresse")).toEqual({ valides: ["a@b.fr", "mairie@chartres.fr"], invalides: ["pas-une-adresse"] });
  });

  it("rédige un point d'étape sur un dossier", () => {
    const d = { id: 7, titre: "Carte scolaire 2027", avancement: "En cours", meteo: "Nuageux", responsable: 1, contributeurs: [2], echeance: J(2027, 1, 15) } as Dossier;
    const taches = [
      { id: 1, dossier: 7, titre: "Note au DASEN", responsable: 1, contributeurs: [], echeance: J(2026, 12, 9), avancement: "En cours", ordre: 1, creePar: "", creeLe: null },
      { id: 2, dossier: 7, titre: "Fait", responsable: 1, contributeurs: [], echeance: J(2026, 12, 1), avancement: "Terminé", ordre: 2, creePar: "", creeLe: null },
    ];
    const jalons = [{ id: 1, dossier: 7, titre: "CTSD", date: J(2026, 12, 12), note: "" }];
    const c = courrielDossier(d, { agents, taches, jalons, moi: agents[0], jour: J(2026, 12, 3) });
    expect(c.objet).toBe("Dossier « Carte scolaire 2027 »");
    expect(c.corps).toContain("- Responsable : Clément Gagnot (en appui : Hélène Morin)");
    expect(c.corps).toContain("- Échéance : vendredi 15 janvier 2027");
    expect(c.corps).toContain("- Note au DASEN (Clément Gagnot), pour le mercredi 9 décembre");
    expect(c.corps).toContain("- Jalon : CTSD, le samedi 12 décembre");
    expect(c.corps).not.toContain("Fait");
    expect(c.corps.endsWith("Cordialement,\nClément Gagnot")).toBe(true);
  });

  it("rédige une invitation avec le lien de visio", () => {
    const e = { titre: "Point", lieu: "", lienVisio: "https://visio.numerique.gouv.fr/abc", description: "" } as Evenement;
    const c = courrielEvenement(e, "jeudi 3 décembre, 14 h – 15 h", { moi: agents[0] });
    expect(c.objet).toBe("Point – jeudi 3 décembre, 14 h – 15 h");
    expect(c.corps).toContain("- Lien de la visio : https://visio.numerique.gouv.fr/abc");
  });

  it("n'ajoute l'année que si elle change", () => {
    expect(dateLongue(J(2026, 12, 9), J(2026, 12, 3))).toBe("mercredi 9 décembre");
    expect(dateLongue(J(2027, 1, 15), J(2026, 12, 3))).toBe("vendredi 15 janvier 2027");
  });
});

describe("sauvegarde locale", () => {
  const maintenant = Date.UTC(2026, 11, 3, 12) ;
  it("rappelle discrètement une sauvegarde absente ou ancienne", () => {
    expect(rappelSauvegarde({}, maintenant)).toBe("Pas encore de sauvegarde sur un poste");
    expect(rappelSauvegarde({ DerniereSauvegarde: String(maintenant / 1000 - 3 * 86400) }, maintenant)).toBeNull();
    expect(rappelSauvegarde({ DerniereSauvegarde: String(maintenant / 1000 - 9 * 86400) }, maintenant)).toBe("Dernière sauvegarde il y a 9 jours");
    expect(joursDepuisSauvegarde({ DerniereSauvegarde: "x" }, maintenant)).toBeNull();
  });
});

describe("tableaux écartés et dates d'un seul jour", () => {
  it("ne repropose pas un tableau décoché, et oublie le passé", async () => {
    const { ecrireEcartees, lireEcartees, texteDates } = await import("./conges");
    const vacances = versVacances(MINISTERE);
    const ecartees = lireEcartees({ PeriodesEcartees: ecrireEcartees([J(2026, 1, 5)], [J(2027, 5, 7)], J(2026, 12, 3)) });
    expect(ecartees).toEqual([J(2027, 5, 7)]);
    const a = anneesAOuvrir(J(2026, 12, 3), [], vacances, ecartees);
    expect(a[0].suggestions.map((s) => s.titre)).not.toContain("Congés de l'Ascension 2027");
    expect(texteDates(J(2027, 5, 7), J(2027, 5, 7))).toBe("le 7 mai 2027");
  });
});

describe("fermetures obligatoires du service", async () => {
  const { congesImposes, decompte, ensembleConges, fermetureDu, impose, jourFerme, joursDeLaPeriode, presence, sousLeSeuil, actionsConges } = await import("./conges");
  const { dateDecalee } = await import("./modeles");
  const fin = [{ id: 1, jour: J(2026, 12, 24), jourFin: J(2027, 1, 1), libelle: "Fermeture de fin d'année" }];
  const agents = [
    { id: 1, prenom: "Clément", nom: "Gagnot", email: "c@x.fr", actif: true },
    { id: 2, prenom: "Hélène", nom: "Morin", email: "f@x.fr", actif: true },
  ] as unknown as Agent[];

  it("couvre toute la période, du premier au dernier jour", () => {
    expect(fermetureDu(J(2026, 12, 29), fin)?.libelle).toBe("Fermeture de fin d'année");
    expect(fermetureDu(J(2027, 1, 4), fin)).toBeUndefined();
    expect(jourFerme(J(2026, 12, 25), fin)).toBe("Noël");
  });

  it("impose les jours ouvrés, pas les week-ends, les fériés ni les indisponibilités", () => {
    expect(impose(1, J(2026, 12, 24), fin, [])).toBe(true);
    expect(impose(1, J(2026, 12, 25), fin, [])).toBe(false); // Noël
    expect(impose(1, J(2026, 12, 26), fin, [])).toBe(false); // samedi
    expect(impose(1, J(2026, 12, 28), fin, [{ id: 1, agent: 1, debut: J(2026, 12, 1), fin: null }])).toBe(false);
  });

  it("compte les jours de fermeture dans le décompte, à poser à la pointeuse", () => {
    // Tableau du 21 décembre au 1er janvier ; fermeture du 24 au 1er : 24, 28, 29, 30, 31 (25 et 1er fériés).
    const jours = joursDeLaPeriode({ debut: J(2026, 12, 21), fin: J(2027, 1, 1) });
    const rien = decompte(1, jours, new Set(), fin, []);
    expect(rien.quantite).toBe("5 jours à poser");
    expect(rien.phrase).toBe("5 jours à poser, du jeudi 24 au jeudi 31 décembre");
    const avec = decompte(1, jours, ensembleConges([{ id: 1, agent: 1, jour: J(2026, 12, 23), moment: "Après-midi" }]), fin, []);
    expect(avec.phrase).toBe("5 jours et une demi-journée à poser, du mercredi 23 décembre après-midi au jeudi 31 décembre");
  });

  it("n'alerte pas sur la permanence pendant une fermeture, et ne se pose pas à la main", () => {
    const p = presence(J(2026, 12, 28), "Matin", agents, new Set(), fin, []);
    expect(p.ferme).toBe("Fermeture de fin d'année");
    expect(sousLeSeuil([p], 2)).toEqual([]);
    expect(actionsConges([{ agent: 1, jour: J(2026, 12, 28), moment: "Matin" }], true, [], fin, [], 0)).toEqual([]);
  });

  it("met les jours imposés dans l'agenda (.ics)", () => {
    const c = congesImposes(1, fin, [], J(2026, 12, 29));
    expect([...new Set(c.map((x) => x.jour))]).toEqual([J(2026, 12, 29), J(2026, 12, 30), J(2026, 12, 31)]);
    expect(c).toHaveLength(6);
  });

  it("recule une date d'édition suivante au-delà d'une longue fermeture", () => {
    const longue = [{ id: 2, jour: J(2027, 7, 12), jourFin: J(2027, 8, 6), libelle: "Été" }];
    expect(dateDecalee(J(2026, 8, 3), 1, longue)).toBe(J(2027, 7, 9));
  });
});
