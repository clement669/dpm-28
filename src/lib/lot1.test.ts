/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT1 — Tests du lot 1 : valeurs Grist, noms, échéances, droits, règle des 3 secondes, historique.
 */
import { describe, expect, it } from "vitest";
import { actionsModification, valeurHistorique } from "../donnees/actions";
import { Dossier, Tache } from "../donnees/modele";
import { dateGristVersSaisie, dateSaisieVersGrist, liste, ref, refs, versListeGrist } from "../donnees/valeurs";
import { Agent, decouperNom } from "./agents";
import { echeanceRelative, statutEcheance } from "./dates";
import { demander } from "./differe";
import { bureauxPilotesPossibles, encadre, peutVoirDetail } from "./droits";
import { encadrement, implication, maSemaine, mesDossiers, progression } from "./dossiers";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;

const agent = (id: number, role: string, bureaux: string[]): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role, bureaux, actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false,
});
const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 0, contributeurs: [],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, dossierId: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: dossierId, titre: `T${id}`, responsable: 0, contributeurs: [], echeance: null,
  avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});

describe("valeurs Grist", () => {
  it("lit les listes au format Grist ou texte", () => {
    expect(liste(["L", "1D", "2D"])).toEqual(["1D", "2D"]);
    expect(liste("1D, 2D")).toEqual(["1D", "2D"]);
    expect(liste(null)).toEqual([]);
    expect(versListeGrist(["1D"])).toEqual(["L", "1D"]);
    expect(versListeGrist([])).toBeNull();
  });
  it("lit les références", () => {
    expect(ref(3)).toBe(3);
    expect(ref(0)).toBe(0);
    expect(ref(null)).toBe(0);
    expect(refs(["L", 2, 5])).toEqual([2, 5]);
    expect(refs(null)).toEqual([]);
  });
  it("convertit les dates dans les deux sens", () => {
    const s = dateSaisieVersGrist("2026-12-15")!;
    expect(s).toBe(Date.UTC(2026, 11, 15) / 1000);
    expect(dateGristVersSaisie(s)).toBe("2026-12-15");
    expect(dateSaisieVersGrist("")).toBeNull();
  });
});

describe("noms", () => {
  it("découpe le format ProConnect « Clement.Gagnot »", () => {
    expect(decouperNom("Clement.Gagnot")).toEqual({ prenom: "Clement", nom: "Gagnot" });
    expect(decouperNom("Marie-Anne.De_La_Tour")).toEqual({ prenom: "Marie-Anne", nom: "De La Tour" });
  });
});

describe("échéances", () => {
  it("classe les échéances", () => {
    expect(statutEcheance(AUJ - J, false, AUJ)).toBe("retard");
    expect(statutEcheance(AUJ, false, AUJ)).toBe("proche");
    expect(statutEcheance(AUJ + 6 * J, false, AUJ)).toBe("proche");
    expect(statutEcheance(AUJ + 7 * J, false, AUJ)).toBe("ok");
    expect(statutEcheance(null, false, AUJ)).toBe("aucune");
    expect(statutEcheance(AUJ - J, true, AUJ)).toBe("close");
  });
  it("formule l'échéance en clair", () => {
    expect(echeanceRelative(AUJ, AUJ)).toBe("aujourd'hui");
    expect(echeanceRelative(AUJ + J, AUJ)).toBe("demain");
    expect(echeanceRelative(AUJ + 5 * J, AUJ)).toBe("dans 5 jours");
    expect(echeanceRelative(AUJ - 3 * J, AUJ)).toBe("il y a 3 jours");
  });
});

describe("mes dossiers", () => {
  const dossiers = [
    dossier(1, { responsable: 9, echeance: AUJ + 30 * J }),
    dossier(2, { responsable: 5, contributeurs: [9] }),
    dossier(3, { responsable: 5 }),
    dossier(4, { responsable: 5 }),
    dossier(5, { responsable: 9, avancement: "Terminé", echeance: AUJ - 99 * J }),
  ];
  const taches = [tache(1, 3, { responsable: 9, echeance: AUJ + 2 * J }), tache(2, 1, { avancement: "Terminé" }), tache(3, 1, { avancement: "Abandonné" })];

  it("repère comment je suis impliqué", () => {
    expect(implication(dossiers[0], taches, 9)).toBe("responsable");
    expect(implication(dossiers[1], taches, 9)).toBe("contributeur");
    expect(implication(dossiers[2], taches, 9)).toBe("taches");
    expect(implication(dossiers[3], taches, 9)).toBeNull();
  });
  it("trie : ouverts par échéance, sans date ensuite, clos à la fin", () => {
    expect(mesDossiers(dossiers, taches, 9).map((x) => x.dossier.id)).toEqual([3, 1, 2, 5]);
  });
  it("calcule la progression sans compter les tâches abandonnées", () => {
    expect(progression(1, taches)).toEqual({ faites: 1, total: 1 });
  });
  it("liste ma semaine", () => {
    expect(maSemaine(dossiers, taches, 9, AUJ).map((e) => `${e.type}${e.id}`)).toEqual(["tache1"]);
  });
});

describe("encadrement et droits", () => {
  const chef = agent(1, "Chef de division", ["Division"]);
  const cheffe1D = agent(2, "Cheffe de bureau", ["1D"]);
  const helene = agent(3, "Agent", ["1D", "2D"]);
  const agents = [chef, cheffe1D, helene];

  it("désigne l'encadrement du bureau pilote", () => {
    expect(encadrement(dossier(1, { bureauPilote: "1D" }), agents).map((a) => a.id)).toEqual([2, 1]);
    expect(encadrement(dossier(1, { bureauPilote: "Division" }), agents).map((a) => a.id)).toEqual([1]);
  });
  it("applique les droits de lecture", () => {
    const d1D = dossier(1, { bureauPilote: "1D", responsable: 7 });
    const d2D = dossier(2, { bureauPilote: "2D", responsable: 7 });
    expect(encadre(cheffe1D, d1D)).toBe(true);
    expect(encadre(cheffe1D, d2D)).toBe(false);
    expect(peutVoirDetail(chef, d2D, [])).toBe(true);
    expect(peutVoirDetail(helene, d2D, [])).toBe(false);
    expect(peutVoirDetail(helene, d2D, [tache(1, 2, { contributeurs: [3] })])).toBe(true);
  });
  it("propose les bons bureaux pilotes à la création", () => {
    expect(bureauxPilotesPossibles(chef)).toEqual(["1D", "2D", "Division"]);
    expect(bureauxPilotesPossibles(helene)).toEqual(["1D", "2D"]);
  });
});

describe("règle des 3 secondes", () => {
  it("garde la valeur de départ et annule si on y revient", () => {
    const a = demander(undefined, "À faire", "Terminé", 1000)!;
    expect(a).toEqual({ initiale: "À faire", cible: "Terminé", depuis: 1000 });
    const b = demander(a, "À faire", "En cours", 2000)!;
    expect(b).toEqual({ initiale: "À faire", cible: "En cours", depuis: 2000 });
    expect(demander(b, "À faire", "À faire", 2500)).toBeNull();
  });
});

describe("actions avec historique", () => {
  const ctx = { signal: 1, quand: 1000 };
  it("n'écrit que les champs changés, avec leur trace et le signal", () => {
    const actions = actionsModification("Taches", 4, { Titre: "A", Echeance: null }, { Titre: "A", Echeance: AUJ }, ctx);
    expect(actions).toEqual([
      ["UpdateRecord", "Taches", 4, { Echeance: AUJ }],
      ["AddRecord", "Historique", null, { TableCible: "Taches", Ligne: 4, Champ: "Echeance", Avant: "", Apres: "2026-12-02", Quand: 1000 }],
      ["UpdateRecord", "Signal", 1, { Quand: 1000 }],
    ]);
  });
  it("ne fait rien si rien ne change", () => {
    expect(actionsModification("Taches", 4, { Titre: "A" }, { Titre: "A" }, ctx)).toEqual([]);
  });
  it("rend les listes lisibles", () => {
    expect(valeurHistorique("Bureau", ["L", "1D", "2D"])).toBe("1D, 2D");
  });
});
