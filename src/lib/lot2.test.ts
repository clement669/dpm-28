/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT2 — Tests du lot 2 : rôles, affectation, tour de contrôle, vues d'ensemble.
 */
import { describe, expect, it } from "vitest";
import { valeurHistorique } from "../donnees/actions";
import { Dossier, Tache } from "../donnees/modele";
import { Agent, estAdministrateur, estAnniversaire, libelleRole, lireAnniversaire } from "./agents";
import { agentsAffectables, bureauxEncadres, peutAffecter, personnesEncadrees } from "./droits";
import { chiffresParBureau, dossiersDuBureau, fichePersonne } from "./pilotage";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;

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

const chef = agent(1, "Chef de division", ["Division"], { genre: "Masculin" });
const cheffe1D = agent(2, "Cheffe de bureau", ["1D"], { genre: "Féminin" });
const cheffe2D = agent(3, "Cheffe de bureau", ["2D"]);
const helene = agent(4, "Agent", ["1D", "2D"]);
const paul = agent(5, "Agent", ["2D"]);
const parti = agent(6, "Agent", ["1D"], { actif: false });
const agents = [chef, cheffe1D, cheffe2D, helene, paul, parti];

describe("rôles et libellés", () => {
  it("accorde les titres selon le genre", () => {
    expect(libelleRole(cheffe1D)).toBe("Cheffe de bureau");
    expect(libelleRole(chef)).toBe("Chef de division");
    expect(libelleRole(cheffe2D)).toBe("Responsable de bureau");
    expect(libelleRole(agent(9, "Chef de bureau", ["1D"], { genre: "Féminin" }))).toBe("Cheffe de bureau");
  });
  it("reconnaît l'administrateur de l'outil", () => {
    expect(estAdministrateur(helene)).toBe(false);
    expect(estAdministrateur({ ...helene, administrateur: true })).toBe(true);
    expect(estAdministrateur(chef)).toBe(true);
  });
  it("lit l'anniversaire (jour et mois)", () => {
    expect(lireAnniversaire("25/12")).toEqual({ jour: 25, mois: 12 });
    expect(lireAnniversaire("3.4")).toEqual({ jour: 3, mois: 4 });
    expect(lireAnniversaire("31/13")).toBeNull();
    expect(lireAnniversaire("")).toBeNull();
    expect(estAnniversaire({ ...paul, anniversaire: "02/12" }, new Date(2026, 11, 2))).toBe(true);
    expect(estAnniversaire(paul, new Date(2026, 11, 2))).toBe(false);
  });
});

describe("affectation", () => {
  it("limite la cheffe aux agents rattachés au bureau pilote", () => {
    expect(agentsAffectables(cheffe1D, "1D", agents).map((a) => a.id)).toEqual([2, 4]);
    expect(agentsAffectables(cheffe1D, "2D", agents).map((a) => a.id)).toEqual([2]);
    expect(agentsAffectables(chef, "2D", agents).map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect(agentsAffectables(paul, "2D", agents).map((a) => a.id)).toEqual([5]);
  });
  it("réserve l'affectation à l'encadrement du dossier", () => {
    expect(peutAffecter(cheffe2D, dossier(1, { bureauPilote: "2D" }))).toBe(true);
    expect(peutAffecter(cheffe2D, dossier(1, { bureauPilote: "1D" }))).toBe(false);
    expect(peutAffecter(paul, dossier(1, { responsable: 5 }))).toBe(false);
    expect(peutAffecter(chef, dossier(1, { bureauPilote: "Division" }))).toBe(true);
  });
  it("trace les personnes par leur nom dans l'historique", () => {
    const noms = (id: number) => `Nom${id}`;
    expect(valeurHistorique("Responsable", 4, noms)).toBe("Nom4");
    expect(valeurHistorique("Contributeurs", ["L", 4, 5], noms)).toBe("Nom4, Nom5");
    expect(valeurHistorique("Responsable", 0, noms)).toBe("");
  });
});

describe("tour de contrôle", () => {
  it("liste les personnes encadrées, soi-même en premier, sans les inactifs", () => {
    expect(personnesEncadrees(cheffe1D, agents).map((a) => a.id)).toEqual([2, 4]);
    expect(personnesEncadrees(chef, agents).map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect(personnesEncadrees(paul, agents)).toEqual([]);
    expect(bureauxEncadres(cheffe2D)).toEqual(["2D"]);
  });

  it("ne montre à la cheffe que le détail de son bureau, et le nombre pour l'autre", () => {
    const dossiers = [
      dossier(1, { bureauPilote: "1D", responsable: 4, echeance: AUJ - J }),
      dossier(2, { bureauPilote: "2D", responsable: 4 }),
      dossier(3, { bureauPilote: "2D", contributeurs: [4] }),
      dossier(4, { bureauPilote: "1D", responsable: 4, avancement: "Terminé" }),
    ];
    const taches = [tache(1, 1, { responsable: 4, echeance: AUJ + 2 * J }), tache(2, 2, { responsable: 4, echeance: AUJ - J })];
    const f = fichePersonne(helene, cheffe1D, dossiers, taches, AUJ);
    expect(f.dossiers.map((x) => x.dossier.id)).toEqual([1]);
    expect(f.ailleurs).toEqual([{ bureau: "2D", nombre: 2 }]);
    expect(f.enRetard).toBe(1); // le dossier 1 ; la tâche en retard du 2D n'est pas comptée ici
    expect(f.cetteSemaine).toBe(1);
    expect(f.tachesOuvertes).toBe(1);

    const vueChef = fichePersonne(helene, chef, dossiers, taches, AUJ);
    expect(vueChef.dossiers.map((x) => x.dossier.id).sort()).toEqual([1, 2, 3]);
    expect(vueChef.ailleurs).toEqual([]);
    expect(vueChef.enRetard).toBe(2);
  });

  it("montre toujours à l'encadrant ses propres dossiers", () => {
    const d = [dossier(1, { bureauPilote: "2D", responsable: 2 })];
    expect(fichePersonne(cheffe1D, cheffe1D, d, [], AUJ).dossiers).toHaveLength(1);
  });
});

describe("vues d'ensemble", () => {
  const dossiers = [
    dossier(1, { bureauPilote: "1D", echeance: AUJ - J }),
    dossier(2, { bureauPilote: "1D", avancement: "Terminé" }),
    dossier(3, { bureauPilote: "1D", echeance: AUJ + 3 * J }),
    dossier(4, { bureauPilote: "2D" }),
    dossier(5, { bureauPilote: "1D", archive: true }),
  ];
  it("trie les dossiers d'un bureau", () => {
    expect(dossiersDuBureau("1D", dossiers, []).map((x) => x.dossier.id)).toEqual([1, 3, 2, 5]);
  });
  it("compte par bureau pilote", () => {
    expect(chiffresParBureau(["1D", "2D"], dossiers, [], AUJ)).toEqual([
      { bureau: "1D", ouverts: 2, termines: 1, enRetard: 1, cetteSemaine: 1 },
      { bureau: "2D", ouverts: 1, termines: 0, enRetard: 0, cetteSemaine: 0 },
    ]);
  });
});
