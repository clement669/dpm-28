/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT7 — Tests du lot 7 : tirage sans répétition, temps qui passe, messages, victoires, blagues.
 */
import { describe, expect, it } from "vitest";
import { Blague, Dossier, EntreeHistorique, Situation, Tache } from "../donnees/modele";
import { candidats, ContexteAccueil, contexteAccueil, ligneDossier, MESSAGES, rendre, texteVictoires, victoiresDuJour } from "./accueil";
import { Agent } from "./agents";
import { candidatsBlagues, morceaux } from "./blagues";
import { coupsDeMain } from "./indicateurs";
import { joursOuvresEntre, moment, paques, prochainesVacances } from "./moments";
import { lireParametres } from "./parametres";
import { apresTirage, ETAT_VIDE, EtatTirage, tirer } from "./tirage";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;

const agent = (id: number, p: Partial<Agent> = {}): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role: "Agent", bureaux: ["2D"], actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false, ...p,
});
const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 1, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: AUJ - 30 * J, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 1, contributeurs: [], echeance: null, avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});
const trace = (id: number, table: string, ligne: number, apres: string, quand: number, par = "a1@x.fr"): EntreeHistorique => ({
  id, table, ligne, champ: "Avancement", avant: "En cours", apres, quand, par, dossier: table === "Dossiers" ? ligne : 1,
});
const ctx = (p: Partial<ContexteAccueil> = {}): ContexteAccueil => ({
  role: "agent", moment: "journee", lundiMatin: false, rentree: false, echeancesAujourdhui: 0, echeancesSemaine: 2, retards: 0, terminesSemaine: 0, demandes: 0, vacances: null, equipe: null, ...p,
});

describe("tirage sans répétition", () => {
  const ids = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}` }));

  it("ne tire jamais deux fois de suite ni à peu d'intervalle", () => {
    let etat: EtatTirage = ETAT_VIDE;
    const tires: string[] = [];
    for (let i = 0; i < 300; i++) {
      const r = tirer(ids, etat)!;
      tires.push(r.id);
      etat = r.etat;
    }
    for (let i = 4; i < tires.length; i++) expect(tires.slice(i - 4, i)).not.toContain(tires[i]);
  });

  it("divise le poids par deux, puis le remet à 1 quand tous les autres sont passés", () => {
    let e = apresTirage(ETAT_VIDE, "a", ["a", "b", "c"]);
    expect(e.poids.a).toBe(0.5);
    e = apresTirage(e, "b", ["a", "b", "c"]);
    expect(e.poids.a).toBe(0.5);
    e = apresTirage(e, "c", ["a", "b", "c"]);
    expect(e.poids.a).toBeUndefined();
    expect(e.poids.c).toBe(0.5);
  });

  it("se relit sans risque depuis les réglages", () => {
    expect(lireParametres(JSON.stringify({ tirages: { blagues: { poids: { b1: 0.5, b2: 7 }, historique: ["b1", 3] } } })).tirages.blagues).toEqual({ poids: { b1: 0.5 }, historique: ["b1"] });
    expect(lireParametres("").ton).toBe(2);
    expect(lireParametres("").tutoiement).toBe(true);
  });
});

describe("le temps qui passe", () => {
  it("connaît Pâques, les jours fériés et les jours ouvrés", () => {
    expect(paques(2027).getDate()).toBe(28);
    expect(paques(2027).getMonth()).toBe(2);
    // Du vendredi 30 octobre au mercredi 4 novembre 2026 : lundi 2 et mardi 3 (le 1er est un dimanche férié).
    expect(joursOuvresEntre(new Date(2026, 9, 30), new Date(2026, 10, 4))).toBe(2);
  });

  it("ne dit jamais « bon week-end » avant l'heure", () => {
    const h = { sortie: 17 * 60, sortieVendredi: 17 * 60 };
    expect(moment(new Date(2026, 11, 4, 15, 59), h)).toBe("journee");
    expect(moment(new Date(2026, 11, 4, 16, 30), h)).toBe("vendredi");
    expect(moment(new Date(2026, 11, 4, 17, 5), h)).toBe("soir");
    expect(moment(new Date(2026, 11, 5, 10, 0), h)).toBe("weekend");
    expect(moment(new Date(2026, 10, 11, 10, 0), h)).toBe("weekend");
  });

  it("annonce les prochaines vacances de la zone B", () => {
    expect(prochainesVacances(new Date(2026, 11, 14))).toMatchObject({ jours: 5, enCours: false, vacances: { nom: "de Noël" } });
    expect(prochainesVacances(new Date(2026, 11, 24))?.enCours).toBe(true);
  });
});

describe("messages personnels", () => {
  it("tutoient, vouvoient et s'accordent", () => {
    const t = "[Tu es|Vous êtes] {le meilleur|la meilleure|une valeur sûre} !";
    expect(rendre(t, "m", true)).toBe("Tu es le meilleur !");
    expect(rendre(t, "f", false)).toBe("Vous êtes la meilleure !");
    expect(rendre(t, "n", true)).toBe("Tu es une valeur sûre !");
    expect(rendre("{[te|vous] voilà débarrassé|[te|vous] voilà débarrassée|c'est derrière [toi|vous]}", "n", false)).toBe("c'est derrière vous");
    expect(rendre("$n dossiers", "m", true, { n: 3 })).toBe("3 dossiers");
  });

  it("n'oublient aucun accord ni aucun tutoiement", () => {
    for (const m of MESSAGES) for (const g of ["m", "f", "n"] as const) for (const tu of [true, false]) expect(rendre(m.texte, g, tu)).not.toMatch(/[[\]{}|]/);
  });

  it("respectent le ton et favorisent le contexte", () => {
    const sobres = candidats(ctx(), 1).map((c) => c.id);
    expect(sobres.every((id) => MESSAGES.find((m) => m.id === id)!.ton === 1)).toBe(true);
    const charge = candidats(ctx({ echeancesSemaine: 5 }), 2);
    expect(charge.find((c) => c.id === "c5")!.bonus).toBeGreaterThan(charge.find((c) => c.id === "g2")!.bonus!);
    expect(candidats(ctx({ moment: "vendredi" }), 2).every((c) => c.id.startsWith("v"))).toBe(true);
    expect(candidats(ctx(), 2).some((c) => c.id.startsWith("e"))).toBe(false);
    expect(candidats(ctx({ role: "cheffe" }), 2).some((c) => c.id === "e4")).toBe(true);
  });

  it("calculent le contexte de la journée", () => {
    const moi = agent(1);
    const ds = [dossier(1, { echeance: AUJ }), dossier(2, { echeance: AUJ - J })];
    const c = contexteAccueil(moi, { dossiers: ds, taches: [], situations: [], historique: [trace(1, "Taches", 5, "Terminé", AUJ)] }, new Date(AUJ * 1000 + 3600_000), AUJ, "journee", null);
    expect(c).toMatchObject({ echeancesAujourdhui: 1, retards: 1, terminesSemaine: 1, role: "agent" });
  });
});

describe("ligne sur le dossier en cours", () => {
  const moi = agent(1, { genre: "Féminin" });
  const base = { moi, situations: [] as Situation[], jour: AUJ, maintenant: AUJ + 10 * 3600 };

  it("félicite selon le déroulé du dossier", () => {
    const avance = ligneDossier({ ...base, dossiers: [dossier(1, { avancement: "Terminé", echeance: AUJ + 5 * J })], taches: [], historique: [trace(1, "Dossiers", 1, "Terminé", AUJ + 3600)] }, "f", true, () => 0)!;
    expect(avance.genre).toBe("bravo");
    expect(avance.texte).toBe("Félicitations pour « D1 », bouclé avec 5 jours d'avance. Du grand art !");
    const juste = ligneDossier({ ...base, dossiers: [dossier(1, { avancement: "Terminé", echeance: AUJ })], taches: [], historique: [trace(1, "Dossiers", 1, "Terminé", AUJ + 3600)] }, "f", true, () => 0)!;
    expect(juste.texte).toContain("c'était moins une");
    const attente = ligneDossier({
      ...base,
      situations: [{ id: 1, dossier: 1, tache: 0, type: "En attente de réponse", debut: AUJ - 20 * J, fin: AUJ - 2 * J, aupresAgent: 0, aupresExterne: "Mairie de Dreux", demande: "", creePar: "", cloturePar: "" }],
      dossiers: [dossier(1, { avancement: "Terminé", echeance: AUJ + 10 * J })],
      taches: [],
      historique: [trace(1, "Dossiers", 1, "Terminé", AUJ + 3600)],
    }, "f", false, () => 0)!;
    expect(attente.texte).toBe("« D1 » est bouclé malgré 18 jours d'attente (Mairie de Dreux) : chapeau !");
  });

  it("sinon, rappelle ce qui est prévu", () => {
    const l = ligneDossier({ ...base, dossiers: [dossier(1, { echeance: AUJ + 4 * J })], taches: [tache(3, 1, { echeance: AUJ })], historique: [] }, "f", true)!;
    expect(l.texte).toBe("Aujourd'hui : « T3 » (D1). Échéance du dossier : dans 4 jours.");
    const p = ligneDossier({ ...base, dossiers: [dossier(1, { echeance: AUJ + 2 * J })], taches: [], historique: [] }, "f", true)!;
    expect(p.texte).toBe("Prochaine étape : le dossier « D1 », dans 2 jours.");
  });
});

describe("petites victoires et entraide", () => {
  it("comptent les victoires du jour", () => {
    const moi = agent(1);
    const v = victoiresDuJour(moi, [trace(1, "Taches", 3, "Terminé", AUJ + 10), trace(2, "Taches", 4, "Terminé", AUJ - 10)], [], [{ id: 1, fil: "Dossiers:1", dossier: 1, auteur: "a1@x.fr", texte: "x", quand: AUJ + 50 }], AUJ);
    expect(texteVictoires(v)).toEqual(["1 tâche terminée", "1 message envoyé"]);
  });

  it("mettent en valeur les coups de main", () => {
    const helene = agent(3);
    const ds = [dossier(1, { contributeurs: [3] }), dossier(2), dossier(3, { responsable: 3 })];
    const ts = [tache(1, 2, { responsable: 3 }), tache(2, 3, { responsable: 3 })];
    const s: Situation[] = [{ id: 1, dossier: 2, tache: 0, type: "Demande à un collègue", debut: AUJ - J, fin: AUJ, aupresAgent: 3, aupresExterne: "", demande: "", creePar: "", cloturePar: "" }];
    expect(coupsDeMain(helene, ds, ts, s, [], AUJ + 10)).toEqual({ dossiers: 2, demandes: 1, aides: 0, total: 3 });
  });
});

describe("blagues", () => {
  const b = (id: number, p: Partial<Blague> = {}): Blague => ({ id, debut: "D", milieu: "", chute: "C", theme: "", active: true, plusSouventPour: [], ...p });
  it("écartent les blagues masquées ou rejetées, et favorisent le rôle", () => {
    const c = candidatsBlagues([b(1), b(2, { active: false }), b(3), b(4, { plusSouventPour: ["Chef de division"] })], agent(1, { role: "Chef de division" }), ["b3"]);
    expect(c).toEqual([{ id: "b1", bonus: 1 }, { id: "b4", bonus: 2 }]);
  });
  it("gèrent l'italique", () => {
    expect(morceaux("Parce que *oui*.")).toEqual([{ texte: "Parce que ", italique: false }, { texte: "oui", italique: true }, { texte: ".", italique: false }]);
  });
});
