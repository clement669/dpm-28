/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT3 — Tests du lot 3 : étiquettes, mini-tchat, jalons, traces.
 */
import { describe, expect, it } from "vitest";
import { actionsSuppression, actionTraceCreation } from "../donnees/actions";
import { Dossier, Etiquette, Lecture, Message, Tache } from "../donnees/modele";
import { normaliser } from "../donnees/valeurs";
import { Agent } from "./agents";
import { cleFil, lireCleFil, luPar, nonLus, nonLusDuDossier, participants, peutVoirFil } from "./discussions";
import { couleurParDefaut, doublon, etiquettesAffichees, peutGererEtiquette, porteesOfficielles, suggestions } from "./etiquettes";
import { COULEURS_ETIQUETTES } from "./referentiels";

const agent = (id: number, role: string, bureaux: string[], p: Partial<Agent> = {}): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role, bureaux, actif: true,
  administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false, ...p,
});
const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 0, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 0, contributeurs: [], echeance: null,
  avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});
const etiquette = (id: number, nom: string, type: string, p: Partial<Etiquette> = {}): Etiquette => ({
  id, nom, nomNormalise: normaliser(nom), type, portee: "", couleur: "blue-ecume", auteur: "a5@x.fr", ...p,
});
const msg = (id: number, fil: string, auteur: string, quand: number): Message => ({ id, fil, dossier: 1, auteur, texte: "…", quand });
const lect = (id: number, lecteur: string, fil: string, dernierLu: number): Lecture => ({ id, lecteur, fil, dernierLu });

const chef = agent(1, "Chef de division", ["Division"]);
const cheffe2D = agent(2, "Cheffe de bureau", ["2D"]);
const cheffe1D = agent(3, "Cheffe de bureau", ["1D"]);
const paul = agent(5, "Agent", ["2D"]);
const lea = agent(6, "Agent", ["2D"]);
const admin = agent(7, "Agent", ["1D"], { administrateur: true });
const agents = [chef, cheffe2D, cheffe1D, paul, lea, admin];

describe("normalisation", () => {
  it("ignore casse, accents et espaces en trop", () => {
    expect(normaliser("  Carte   Scolaire ÉTÉ ")).toBe("carte scolaire ete");
  });
});

describe("étiquettes", () => {
  const perso = etiquette(1, "À relire", "Personnelle", { auteur: "A5@x.fr" });
  const persoAutre = etiquette(2, "Secret", "Personnelle", { auteur: "a6@x.fr" });
  const equipe = etiquette(3, "Relance mairie", "Équipe");
  const officielle = etiquette(4, "Carte scolaire", "Officielle", { portee: "2D", auteur: "a2@x.fr" });
  const toutes = [perso, persoAutre, equipe, officielle];
  const d = dossier(1, { etiquettes: [1, 2, 3, 4] });

  it("n'affiche que ce que la personne a le droit de voir", () => {
    expect(etiquettesAffichees(d, toutes, paul, true).map((e) => e.id)).toEqual([4, 3, 1]);
    expect(etiquettesAffichees(d, toutes, lea, true).map((e) => e.id)).toEqual([4, 3, 2]);
    // En résumé : officielles et ses étiquettes personnelles seulement.
    expect(etiquettesAffichees(d, toutes, paul, false).map((e) => e.id)).toEqual([4, 1]);
  });

  it("suggère sans tenir compte des accents, en commençant par le début du nom", () => {
    const sugg = suggestions("rel", toutes, paul, []);
    expect(sugg.map((e) => e.id)).toEqual([3, 1]);
    expect(suggestions("carte", toutes, paul, [4])).toEqual([]);
    expect(suggestions("", toutes, lea, []).map((e) => e.id)).toEqual([4, 3, 2]);
  });

  it("repère un doublon de même type", () => {
    expect(doublon("relance MAIRIE", "Équipe", toutes, paul)?.id).toBe(3);
    expect(doublon("relance mairie", "Personnelle", toutes, paul)).toBeUndefined();
  });

  it("réserve la gestion selon le type", () => {
    expect(peutGererEtiquette(perso, paul)).toBe(true);
    expect(peutGererEtiquette(persoAutre, paul)).toBe(false);
    expect(peutGererEtiquette(equipe, paul)).toBe(true);
    expect(peutGererEtiquette(equipe, lea)).toBe(false);
    expect(peutGererEtiquette(equipe, admin)).toBe(true);
    expect(peutGererEtiquette(officielle, cheffe2D)).toBe(true);
    expect(peutGererEtiquette(officielle, cheffe1D)).toBe(false);
    expect(peutGererEtiquette(officielle, chef)).toBe(true);
    expect(porteesOfficielles(cheffe1D)).toEqual(["1D"]);
    expect(porteesOfficielles(admin)).toEqual(["1D", "2D", "Division"]);
    expect(porteesOfficielles(paul)).toEqual([]);
  });

  it("propose une couleur stable de la palette", () => {
    expect(couleurParDefaut("Carte scolaire")).toBe(couleurParDefaut("carte  SCOLAIRE"));
    expect(COULEURS_ETIQUETTES).toContain(couleurParDefaut("x"));
  });
});

describe("mini-tchat", () => {
  const d = dossier(1, { bureauPilote: "2D", responsable: 5 });
  const t = tache(10, 1, { responsable: 6 });

  it("réunit les personnes affectées et l'encadrement", () => {
    expect(participants(d, agents).map((a) => a.id)).toEqual([5, 2, 1]);
    expect(participants(d, agents, t).map((a) => a.id)).toEqual([5, 6, 2, 1]);
    expect(peutVoirFil(lea, d, agents)).toBe(false);
    expect(peutVoirFil(lea, d, agents, t)).toBe(true);
    expect(peutVoirFil(cheffe1D, d, agents, t)).toBe(false);
  });

  it("compte les non-lus et la mention « Lu »", () => {
    const fil = cleFil("Taches", 10);
    expect(lireCleFil(fil)).toEqual({ type: "Taches", id: 10 });
    const messages = [msg(1, fil, "a5@x.fr", 100), msg(2, fil, "a6@x.fr", 200), msg(3, fil, "a6@x.fr", 300)];
    const lectures = [lect(1, "a5@x.fr", fil, 250), lect(2, "A6@x.fr", fil, 300)];
    expect(nonLus(fil, "a5@x.fr", messages, lectures)).toBe(1);
    expect(nonLus(fil, "a6@x.fr", messages, lectures)).toBe(0);
    expect(luPar(messages[0], participants(d, agents, t), lectures).map((a) => a.id)).toEqual([6]);
    expect(luPar(messages[2], participants(d, agents, t), lectures).map((a) => a.id)).toEqual([]);
    expect(nonLusDuDossier(d, paul, agents, [t], [], messages, lectures)).toBe(1);
    expect(nonLusDuDossier(d, cheffe1D, agents, [t], [], messages, lectures)).toBe(0);
  });
});

describe("traces", () => {
  it("note le dossier concerné, y compris pour une suppression", () => {
    const ctx = { signal: 1, quand: 1000, dossier: 7 };
    expect(actionTraceCreation("Jalons", 3, "CTSD", ctx)[3]).toMatchObject({ Champ: "création", Dossier: 7 });
    expect(actionTraceCreation("Dossiers", 7, "X", { signal: 1, quand: 1 })[3]).toMatchObject({ Dossier: 7 });
    const s = actionsSuppression("Jalons", 3, "CTSD", ctx);
    expect(s[0]).toEqual(["RemoveRecord", "Jalons", 3]);
    expect(s[1][3]).toMatchObject({ Champ: "suppression", Avant: "CTSD", Dossier: 7 });
  });
});

import { actionsEtiquettesDossier } from "../donnees/actions";
import { maSemaine } from "./dossiers";
import { decouperLiens, libelleJour } from "./texte";

describe("étiquettes posées sur un dossier", () => {
  const toutes = [etiquette(1, "Perso", "Personnelle"), etiquette(3, "Relance", "Équipe"), etiquette(4, "Carte", "Officielle")];
  const ctx = { signal: 9, quand: 50 };
  it("trace les étiquettes publiques, jamais les personnelles", () => {
    const a = actionsEtiquettesDossier(2, [4], [4, 3], toutes, ctx);
    expect(a[0]).toEqual(["UpdateRecord", "Dossiers", 2, { Etiquettes: ["L", 4, 3] }]);
    expect(a[1][3]).toMatchObject({ Champ: "Etiquettes", Avant: "Carte", Apres: "Carte, Relance", Dossier: 2 });
    const b = actionsEtiquettesDossier(2, [4], [4, 1], toutes, ctx);
    expect(b.map((x) => x[1])).toEqual(["Dossiers", "Signal"]);
    expect(actionsEtiquettesDossier(2, [4], [4], toutes, ctx)).toEqual([]);
  });
});

describe("jalons dans « Ma semaine »", () => {
  const J = 86400;
  const AUJ = Date.UTC(2026, 11, 2) / 1000;
  it("garde les jalons à venir des 7 jours de mes dossiers", () => {
    const dossiers = [dossier(1, { responsable: 5 }), dossier(2, { responsable: 6 })];
    const jalons = [
      { id: 1, dossier: 1, titre: "CTSD", date: AUJ + 2 * J, note: "" },
      { id: 2, dossier: 1, titre: "Passé", date: AUJ - J, note: "" },
      { id: 3, dossier: 2, titre: "Pas à moi", date: AUJ + J, note: "" },
      { id: 4, dossier: 1, titre: "Loin", date: AUJ + 30 * J, note: "" },
    ];
    expect(maSemaine(dossiers, [], 5, AUJ, jalons).map((e) => `${e.type}${e.id}`)).toEqual(["jalon1"]);
  });
});

describe("texte des messages", () => {
  it("rend les adresses cliquables sans la ponctuation finale", () => {
    expect(decouperLiens("Voir https://docs.numerique.gouv.fr/docs/abc/. Merci")).toEqual([
      { texte: "Voir " }, { lien: "https://docs.numerique.gouv.fr/docs/abc/" }, { texte: ". Merci" },
    ]);
    expect(decouperLiens("Rien")).toEqual([{ texte: "Rien" }]);
  });
  it("nomme les jours", () => {
    const maintenant = new Date(2026, 11, 2, 15, 0);
    expect(libelleJour(new Date(2026, 11, 2, 9, 0).getTime() / 1000, maintenant)).toBe("Aujourd'hui");
    expect(libelleJour(new Date(2026, 11, 1, 23, 0).getTime() / 1000, maintenant)).toBe("Hier");
    expect(libelleJour(new Date(2026, 10, 30, 9, 0).getTime() / 1000, maintenant)).toBe("lundi 30 novembre");
  });
});
