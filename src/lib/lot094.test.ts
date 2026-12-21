/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-94 — Version 0.94.0 : les widgets (§WIDGETS-0-94). Données fictives uniquement.
 */
import { describe, expect, it } from "vitest";
import type { Dossier, Evenement, Jalon, Tache } from "../donnees/modele";
import type { EntreeRegistre } from "./registre";
import { aSigner, compteurMesConges, lireWidgets, MAX_SUPPLEMENTS, maSemaine, prochaineReunion, quandCourt, quandReunion } from "./widgets";

const J = 86400;
const jour = (a: number, m: number, j: number) => Date.UTC(a, m - 1, j) / 1000;
const ouvre = (j: number) => ![0, 6].includes(new Date(j * 1000).getUTCDay()) && j !== jour(2026, 12, 25) && j !== jour(2027, 1, 1);
const vacances = [{ nom: "d'hiver", debut: "2027-02-13", reprise: "2027-03-01" }];
/** Congés posés : clés « jour:moment ». */
const conges = (...cles: string[]) => (j: number) => ({ matin: cles.includes(`${j}:M`), apresMidi: cles.includes(`${j}:A`) });
const jourEntier = (j: number) => [`${j}:M`, `${j}:A`];

describe("le compteur jusqu'à mes congés (§WIDGETS-MES-CONGES)", () => {
  const lundi = new Date(2026, 11, 14, 9, 0); // lundi 14 décembre 2026, 9 h

  it("compte les jours jusqu'à mes prochains congés et dit quand", () => {
    const c = compteurMesConges(lundi, conges(...jourEntier(jour(2026, 12, 23)), ...jourEntier(jour(2026, 12, 24)), ...jourEntier(jour(2026, 12, 28))), ouvre, vacances);
    expect(c.valeur).toBe("9");
    // Le bloc court par-dessus Noël (férié) et le week-end.
    expect(c.texte).toMatch(/^jours avant mes congés, du mer\. 23 déc\. au lun\. 28 déc\.$/);
  });

  it("une demi-journée seule", () => {
    const c = compteurMesConges(lundi, conges(`${jour(2026, 12, 16)}:A`), ouvre, vacances);
    expect(c).toEqual({ valeur: "2", texte: "jours avant mes congés, le mer. 16 déc. après-midi" });
  });

  it("en congé : la date de reprise", () => {
    const c = compteurMesConges(lundi, conges(...jourEntier(jour(2026, 12, 14)), ...jourEntier(jour(2026, 12, 15))), ouvre, vacances);
    expect(c.arrive).toBe(true);
    expect(c.texte).toBe("En congé : reprise le mercredi 16 décembre");
  });

  it("l'après-midi : avant midi trente, puis en congé", () => {
    const pose = conges(`${jour(2026, 12, 14)}:A`);
    expect(compteurMesConges(lundi, pose, ouvre, vacances).texte).toBe("En congé cet après-midi");
    expect(compteurMesConges(new Date(2026, 11, 14, 14, 0), pose, ouvre, vacances).texte).toBe("En congé : reprise le mardi 15 décembre");
  });

  it("sans congé posé : les vacances scolaires, en le disant", () => {
    const c = compteurMesConges(lundi, conges(), ouvre, vacances);
    expect(c.texte).toMatch(/avant les vacances d'hiver \(aucun congé posé\)$/);
  });
});

describe("Ma semaine (§WIDGETS-MA-SEMAINE)", () => {
  const d = (id: number, x: Partial<Dossier>): Dossier => ({ id, titre: `Dossier ${id}`, description: "", type: "", bureauPilote: "1D", responsable: 1, contributeurs: [], echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...x });
  const t = (id: number, x: Partial<Tache>): Tache => ({ id, dossier: 1, titre: `Tâche ${id}`, responsable: 1, contributeurs: [], echeance: null, avancement: "À faire", ordre: id, creePar: "", creeLe: null, ...x });
  const auj = jour(2026, 12, 21);
  it("mes échéances et les jalons de mes dossiers, d'ici sept jours ; les retards comptés à part", () => {
    const dossiers = [d(1, { echeance: auj + 3 * J }), d(2, { responsable: 2, echeance: auj + J }), d(3, { echeance: auj - J }), d(4, { echeance: auj + 9 * J }), d(5, { avancement: "Terminé", echeance: auj })];
    const taches = [t(1, { echeance: auj }), t(2, { echeance: auj + 2 * J, responsable: 2, contributeurs: [1] }), t(3, { echeance: auj - 2 * J }), t(4, { dossier: 5, echeance: auj })];
    const jalons: Jalon[] = [{ id: 1, dossier: 1, titre: "CTSD", date: auj + 4 * J, note: "" }, { id: 2, dossier: 2, titre: "Pas à moi", date: auj + J, note: "" }];
    const r = maSemaine(1, auj, dossiers, taches, jalons);
    expect(r.elements.map((x) => `${x.sorte}:${x.titre}`)).toEqual(["tache:Tâche 1", "tache:Tâche 2", "dossier:Dossier 1", "jalon:CTSD"]);
    expect(r.enRetard).toBe(2);
    expect(quandCourt(auj, auj)).toBe("Aujourd'hui");
    expect(quandCourt(auj + J, auj)).toBe("Demain");
    expect(quandCourt(auj + 3 * J, auj)).toBe("Jeu. 24 déc.");
  });
});

describe("Prochaine réunion (§WIDGETS-REUNION)", () => {
  const e = (id: number, x: Partial<Evenement>): Evenement => ({ id, titre: `Réunion ${id}`, jour: jour(2026, 12, 21), jourFin: null, heureDebut: "", heureFin: "", lieu: "", description: "", bureau: "", participants: [], dossier: 0, creePar: "", lienVisio: "", ...x });
  it("la prochaine où je suis attendu, pas encore finie", () => {
    const evts = [e(1, { heureDebut: "09:00", heureFin: "10:00" }), e(2, { heureDebut: "14:00", heureFin: "15:00", participants: [2] }), e(3, { heureDebut: "16:00", participants: [1, 2] }), e(4, { jour: jour(2026, 12, 22), heureDebut: "08:30" })];
    const maintenant = new Date(2026, 11, 21, 10, 30);
    expect(prochaineReunion(evts, 1, maintenant)?.id).toBe(3);
    expect(prochaineReunion(evts, 1, new Date(2026, 11, 21, 9, 30))?.id).toBe(1);
    expect(quandReunion(evts[0], maintenant)).toBe("Aujourd'hui, 9 h – 10 h");
    expect(quandReunion(e(5, { jour: jour(2026, 12, 24), heureDebut: "09:30" }), maintenant)).toBe("Jeu. 24 déc., 9 h 30");
    expect(quandReunion(e(6, { jour: jour(2026, 12, 22) }), maintenant)).toBe("Demain (journée)");
  });
});

describe("À signer, à envoyer (§WIDGETS-SIGNER) et réglages", () => {
  it("mes courriers en route, par étape", () => {
    const x = (etat: EntreeRegistre["etat"], redacteur = "agent@exemple.fr") => ({ etat, redacteur }) as EntreeRegistre;
    expect(aSigner([x("Au visa"), x("Au visa"), x("Au cabinet"), x("Signé"), x("Envoyé"), x("Au visa", "autre@exemple.fr")], "Agent@exemple.fr")).toEqual({ visa: 2, cabinet: 1, signe: 1 });
  });
  it("les nouveaux suppléments se lisent ; six au plus", () => {
    const r = lireWidgets({ supplements: [{ id: "a", type: "vacances" }, { id: "b", type: "vacances", source: "scolaires" }, { id: "c", type: "liste", liste: 4 }, { id: "d", type: "equipe" }, { id: "e", type: "inconnu" }] });
    expect(r.supplements).toEqual([{ id: "a", type: "vacances", source: "conges" }, { id: "b", type: "vacances", source: "scolaires" }, { id: "c", type: "liste", liste: 4 }, { id: "d", type: "equipe" }]);
    expect(MAX_SUPPLEMENTS).toBe(6);
  });
});
