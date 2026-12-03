/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT5 — Tests du lot 5 : situations et notifications.
 */
import { describe, expect, it } from "vitest";
import { Dossier, Notification, Situation, Tache } from "../donnees/modele";
import { Agent } from "./agents";
import {
  actionsNotifications, actionsRappels, destinatairesAide, elementsCentre, notificationsCreation, notificationsModification, rappelsAttendus,
} from "./notifications";
import { lireParametres } from "./parametres";
import { ciblePropose, demandesPour, depuis, libelleSituation, peutLever, situationsActives, valideurPropose } from "./situations";

const J = 86400;
const AUJ = Date.UTC(2026, 11, 2) / 1000;

const agent = (id: number, role: string, bureaux: string[], p: Partial<Agent> = {}): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role, bureaux, actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false, ...p,
});
const chef = agent(1, "Chef de division", ["Division"]);
const cheffe2D = agent(2, "Cheffe de bureau", ["2D"]);
const helene = agent(3, "Agent", ["1D", "2D"]);
const paul = agent(4, "Agent", ["2D"], { parametres: JSON.stringify({ notifications: { modification: false } }) });
const parti = agent(5, "Agent", ["2D"], { actif: false });
const agents = [chef, cheffe2D, helene, paul, parti];

const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 3, contributeurs: [4],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...p,
});
const tache = (id: number, d: number, p: Partial<Tache> = {}): Tache => ({
  id, dossier: d, titre: `T${id}`, responsable: 3, contributeurs: [], echeance: null, avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...p,
});
const situation = (id: number, p: Partial<Situation> = {}): Situation => ({
  id, dossier: 1, tache: 0, type: "À envoyer", debut: AUJ, fin: null, aupresAgent: 0, aupresExterne: "", demande: "", creePar: "a3@x.fr", cloturePar: "", ...p,
});
const notif = (id: number, p: Partial<Notification> = {}): Notification => ({
  id, destinataire: 3, type: "modification", titre: "", texte: "", lien: "", dossier: 1, cle: "", nombre: 1, lue: false, auteur: "", creeLe: AUJ, remercie: false, ...p,
});

describe("situations", () => {
  const s = [
    situation(1),
    situation(2, { tache: 7, type: "En attente de réponse", aupresExterne: "Mairie" }),
    situation(3, { type: "En attente de signature", aupresAgent: 1 }),
    situation(4, { type: "En attente de validation", aupresAgent: 1, fin: AUJ + 10 }),
  ];

  it("sont cumulables et séparées entre dossier et tâches", () => {
    expect(situationsActives(s, 1).map((x) => x.id)).toEqual([1, 3]);
    expect(situationsActives(s, 1, 7).map((x) => x.id)).toEqual([2]);
  });

  it("deviennent des demandes pour la personne visée tant qu'elles sont actives", () => {
    expect(demandesPour(1, s).map((x) => x.id)).toEqual([3]);
    expect(demandesPour(3, s)).toEqual([]);
  });

  it("proposent le bon valideur et le bon signataire", () => {
    expect(valideurPropose(dossier(1), agents, helene)?.id).toBe(2);
    expect(valideurPropose(dossier(1, { bureauPilote: "Division" }), agents, helene)?.id).toBe(1);
    expect(valideurPropose(dossier(1), agents, cheffe2D)?.id).toBe(1);
    expect(valideurPropose(dossier(1, { bureauPilote: "1D" }), agents, helene)?.id).toBe(1);
    expect(ciblePropose("En attente de signature", dossier(1), agents, helene)?.id).toBe(1);
    expect(ciblePropose("À envoyer", dossier(1), agents, helene)).toBeUndefined();
  });

  it("se lèvent par ceux qui modifient le dossier ou par la personne visée", () => {
    expect(peutLever(s[2], chef, false)).toBe(true);
    expect(peutLever(s[2], paul, false)).toBe(false);
    expect(peutLever(s[2], paul, true)).toBe(true);
  });

  it("ont un libellé et une durée lisibles", () => {
    expect(libelleSituation(s[2], agents)).toBe("En attente de signature · P1 N1");
    expect(libelleSituation(s[1], agents)).toBe("En attente de réponse · Mairie");
    expect(depuis(AUJ, AUJ + 3600)).toBe("depuis aujourd'hui");
    expect(depuis(AUJ, AUJ + 3 * J)).toBe("depuis 3 jours");
  });
});

describe("notifications", () => {
  const dossiers = [dossier(1)];
  const taches = [tache(7, 1, { responsable: 3 })];
  const data = { agents, dossiers, taches, jalons: [] };

  it("préviennent la personne nouvellement affectée, et les autres d'une modification", () => {
    const n = notificationsModification("Dossiers", 1, { Responsable: 3, Contributeurs: ["L", 4] }, { Responsable: 3, Contributeurs: ["L", 4, 2] }, chef, data);
    expect(n.map((x) => [x.type, x.destinataires])).toEqual([["affectation", [2]], ["modification", [3, 4]]]);
    expect(n[0].texte).toContain("en appui");
  });

  it("ne disent rien quand rien ne change", () => {
    expect(notificationsModification("Taches", 7, { Titre: "T7" }, { Titre: "T7" }, chef, data)).toEqual([]);
  });

  it("décrivent l'avancement d'une tâche", () => {
    const n = notificationsModification("Taches", 7, { Avancement: "À faire" }, { Avancement: "Terminé" }, chef, data);
    expect(n[0].texte).toBe("P1 N1 a changé l'avancement de la tâche « T7 » : Terminé.");
  });

  it("préviennent le responsable d'une nouvelle tâche qu'on lui confie", () => {
    const n = notificationsCreation("Taches", { Dossier: 1, Responsable: 4 }, "Relire", chef, data, 9);
    expect(n.map((x) => [x.type, x.destinataires])).toEqual([["affectation", [4]], ["modification", [3]]]);
  });

  it("ne s'écrivent ni à soi-même, ni à un inactif, ni à qui a désactivé le type", () => {
    const a = actionsNotifications([{ destinataires: [1, 3, 4, 5], type: "modification", titre: "D1", texte: "x", dossier: 1 }], 1, agents, [], AUJ);
    expect(a.map((x) => (x[3] as { Destinataire: number }).Destinataire)).toEqual([3]);
  });

  it("regroupent les modifications non lues d'un même dossier", () => {
    const a = actionsNotifications([{ destinataires: [3], type: "modification", titre: "D1", texte: "y", dossier: 1 }], 1, agents, [notif(8, { nombre: 2 })], AUJ);
    expect(a).toEqual([["UpdateRecord", "Notifications", 8, { Titre: "D1", Texte: "y", Nombre: 3, CreeLe: AUJ }]]);
    const b = actionsNotifications([{ destinataires: [3], type: "modification", titre: "D1", texte: "y", dossier: 1 }], 1, agents, [notif(8, { lue: true })], AUJ);
    expect(b[0][0]).toBe("AddRecord");
  });

  it("rappellent les échéances proches et dépassées, une seule fois", () => {
    const ds = [dossier(1, { echeance: AUJ + 2 * J }), dossier(2, { echeance: AUJ + 9 * J }), dossier(3, { echeance: AUJ - J, responsable: 4 })];
    const ts = [tache(7, 1, { echeance: AUJ - 2 * J }), tache(8, 1, { echeance: AUJ, avancement: "Terminé" })];
    const r = rappelsAttendus(helene, ds, ts, agents, AUJ);
    expect(r.map((x) => x.titre)).toEqual(["Échéance dans 2 jours", "Échéance dépassée (30 nov.)"]);
    // La cheffe est prévenue du dossier en retard de Paul (2D).
    expect(rappelsAttendus(cheffe2D, ds, ts, agents, AUJ).map((x) => x.titre)).toEqual(["Dossier en retard dans votre équipe"]);
    const deja = [notif(1, { cle: r[0].cle, type: "echeance" })];
    expect(actionsRappels(helene, r, deja, AUJ)).toHaveLength(1);
  });

  it("n'affichent que les types acceptés, non lues d'abord", () => {
    const n = [notif(1, { destinataire: 4, type: "modification" }), notif(2, { destinataire: 4, type: "aide", lue: true }), notif(3, { destinataire: 4, type: "aide", creeLe: AUJ - 10 })];
    expect(elementsCentre(paul, n, []).map((e) => e.id)).toEqual([3, 2]);
  });

  it("proposent l'aide au responsable et à l'encadrement", () => {
    expect(destinatairesAide(dossier(1), agents).map((a) => a.id)).toEqual([3, 2, 1]);
  });

  it("sont toutes activées par défaut dans les réglages", () => {
    expect(lireParametres("").notifications.message).toBe(true);
    expect(lireParametres(JSON.stringify({ notifications: { aide: false } })).notifications).toMatchObject({ aide: false, demande: true });
  });
});
