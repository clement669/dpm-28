/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MODELES-EDITIONS — Les modèles de dossiers annuels (lot 12).
 *
 * La structure d'un dossier (tâches, jalons, étiquettes) est reprise chaque année, avec les dates
 * de la dernière édition décalées d'un an. Un jour non travaillé (week-end, férié, fermeture) est
 * avancé au jour ouvré précédent : mieux vaut une échéance un vendredi qu'un dimanche.
 */
import { Dossier, Etiquette, Fermeture, Jalon, Modele, ModeleJalon, ModeleTache, Tache } from "../donnees/modele";
import { Agent, estAdministrateur, normaliserEmail } from "./agents";
import { estWeekEnd, JOUR, jourFerme } from "./conges";
import { bureauxEncadres, bureauxPilotesPossibles } from "./droits";

export interface ElementStructure {
  titre: string;
  /** Date (échéance d'une tâche, date d'un jalon) ou null. */
  date: number | null;
  note?: string;
}

export interface Structure {
  titre: string;
  description: string;
  type: string;
  bureauPilote: string;
  etiquettes: number[];
  echeance: number | null;
  taches: ElementStructure[];
  jalons: ElementStructure[];
}

const normaliser = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Étiquettes transmises : d'équipe et officielles (jamais les personnelles). */
const publiques = (ids: number[], etiquettes: Etiquette[]) => ids.filter((id) => etiquettes.find((e) => e.id === id && e.type !== "Personnelle"));

export function structureDepuisDossier(d: Dossier, taches: Tache[], jalons: Jalon[], etiquettes: Etiquette[]): Structure {
  return {
    titre: d.titre,
    description: d.description,
    type: d.type,
    bureauPilote: d.bureauPilote,
    etiquettes: publiques(d.etiquettes, etiquettes),
    echeance: d.echeance,
    taches: taches.filter((t) => t.dossier === d.id).sort((a, b) => a.ordre - b.ordre).map((t) => ({ titre: t.titre, date: t.echeance })),
    jalons: jalons.filter((j) => j.dossier === d.id).sort((a, b) => (a.date ?? 0) - (b.date ?? 0)).map((j) => ({ titre: j.titre, date: j.date, note: j.note })),
  };
}

/**
 * Structure d'un modèle. Si une édition existe déjà (dossier créé depuis ce modèle), ses dates
 * l'emportent : on part toujours de « l'année précédente ».
 */
export function structureDepuisModele(mod: Modele, mt: ModeleTache[], mj: ModeleJalon[], derniere?: Structure): Structure {
  const date = (liste: ElementStructure[] | undefined, titre: string, defaut: number | null) => liste?.find((x) => normaliser(x.titre) === normaliser(titre))?.date ?? defaut;
  return {
    titre: derniere?.titre ?? mod.titre,
    description: mod.description,
    type: mod.type || "Annuel",
    bureauPilote: mod.bureauPilote,
    etiquettes: mod.etiquettes,
    echeance: derniere?.echeance ?? mod.echeance,
    taches: mt.filter((t) => t.modele === mod.id).sort((a, b) => a.ordre - b.ordre).map((t) => ({ titre: t.titre, date: date(derniere?.taches, t.titre, t.echeance) })),
    jalons: mj.filter((j) => j.modele === mod.id).sort((a, b) => (a.date ?? 0) - (b.date ?? 0)).map((j) => ({ titre: j.titre, date: date(derniere?.jalons, j.titre, j.date), note: j.note })),
  };
}

/** Dernière édition d'un modèle : le dossier le plus récent créé à partir de lui. */
export function derniereEdition(mod: Modele, dossiers: Dossier[]): Dossier | undefined {
  return dossiers.filter((d) => d.modele === mod.id || (!dossiers.some((x) => x.modele === mod.id) && d.id === mod.dossierSource)).sort((a, b) => (b.creeLe ?? 0) - (a.creeLe ?? 0))[0];
}

/** Années décalées : « Carte scolaire 2027 » → « Carte scolaire 2028 » ; « 2026-2027 » → « 2027-2028 ». */
export function titreDecale(titre: string, annees = 1): string {
  return titre.replace(/\b(20\d\d)\b/g, (a) => String(Number(a) + annees));
}

/** Titre de modèle : sans les années (« Carte scolaire 2027 » → « Carte scolaire »). */
export function titreModele(titre: string): string {
  return titre.replace(/\b20\d\d(\s*[-–/]\s*20\d\d)?\b/g, "").replace(/\s*[-–:·,]\s*$/, "").replace(/\s{2,}/g, " ").trim() || titre;
}

/**
 * §MODELES-DECALER — Une date décalée d'un an (ou plus), ramenée au jour ouvré précédent si besoin.
 *
 * Même jour, `annees` plus tard ; un jour non travaillé (week-end, férié, fermeture) est avancé
 * au jour ouvré précédent. Le 29 février devient le 28.
 */
export function dateDecalee(j: number, annees: number, fermetures: Fermeture[] = []): number {
  const d = new Date(j * 1000);
  const a = d.getUTCFullYear() + annees;
  const jourDuMois = Math.min(d.getUTCDate(), new Date(Date.UTC(a, d.getUTCMonth() + 1, 0)).getUTCDate());
  let r = Date.UTC(a, d.getUTCMonth(), jourDuMois) / 1000;
  for (let k = 0; k < 40 && (estWeekEnd(r) || jourFerme(r, fermetures)); k++) r -= JOUR;
  return r;
}

/** Nombre d'années de décalage : 1, ou davantage si l'édition de référence est ancienne. */
export function decalageAnnees(s: Structure, jour: number): number {
  const dates = [s.echeance, ...s.taches.map((t) => t.date), ...s.jalons.map((j) => j.date)].filter((x): x is number => x !== null);
  if (!dates.length) return 1;
  const repere = s.echeance ?? Math.max(...dates);
  let n = 1;
  while (n < 20 && dateDecalee(repere, n) < jour) n++;
  return n;
}

/**
 * §MODELES-SUIVANTE — La proposition d'édition suivante : tâches, jalons et dates, prêts à être revus.
 *
 * Structure de l'édition suivante : titre et dates décalés.
 */
export function editionSuivante(s: Structure, annees: number, fermetures: Fermeture[] = []): Structure {
  const decaler = (x: number | null) => (x === null ? null : dateDecalee(x, annees, fermetures));
  return {
    ...s,
    titre: titreDecale(s.titre, annees),
    echeance: decaler(s.echeance),
    taches: s.taches.map((t) => ({ ...t, date: decaler(t.date) })),
    jalons: s.jalons.map((j) => ({ ...j, date: decaler(j.date) })),
  };
}

// ---------------------------------------------------------------------------
// Droits

/** Modifier ou supprimer un modèle : son auteur, l'encadrement de son bureau, l'administrateur. */
export function peutGererModele(a: Agent | undefined, mod: Modele): boolean {
  if (!a) return false;
  return normaliserEmail(mod.creePar) === normaliserEmail(a.email) || estAdministrateur(a) || bureauxEncadres(a).includes(mod.bureauPilote);
}

/** Créer une édition : il faut pouvoir créer un dossier dans ce bureau pilote. */
export function peutCreerDepuis(a: Agent | undefined, bureauPilote: string): boolean {
  return bureauxPilotesPossibles(a).includes(bureauPilote);
}
