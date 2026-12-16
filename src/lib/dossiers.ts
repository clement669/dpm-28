/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-REGLES — Les règles de gestion autour des dossiers : implication, progression,
 * encadrement, échéances, et le contenu de « Ma semaine ».
 */
import { Dossier, Jalon, Tache } from "../donnees/modele";
import { Agent, estCheffeBureau, estChefDivision } from "./agents";
import { aujourdhui as aujourdhuiParDefaut, joursEntre, SEUIL_PROCHE_JOURS } from "./dates";
import { estClos } from "./referentiels";

export type Implication = "responsable" | "contributeur" | "taches" | null;

/**
 * §DOSSIERS-IMPLICATION — Ma place dans un dossier : responsable, en appui, tâche confiée, ou rien.
 *
 * Comment une personne est impliquée dans un dossier.
 */
export function implication(dossier: Dossier, taches: Tache[], moi: number): Implication {
  if (!moi) return null;
  if (dossier.responsable === moi) return "responsable";
  if (dossier.contributeurs.includes(moi)) return "contributeur";
  const surUneTache = taches.some(
    (t) => t.dossier === dossier.id && (t.responsable === moi || t.contributeurs.includes(moi)),
  );
  return surUneTache ? "taches" : null;
}

export function tachesDuDossier(dossier: number, taches: Tache[]): Tache[] {
  return taches.filter((t) => t.dossier === dossier).sort((a, b) => a.ordre - b.ordre || a.id - b.id);
}

/** Progression : tâches terminées sur tâches non abandonnées. */
export function progression(dossier: number, taches: Tache[]): { faites: number; total: number } {
  const utiles = taches.filter((t) => t.dossier === dossier && t.avancement !== "Abandonné");
  return { faites: utiles.filter((t) => t.avancement === "Terminé").length, total: utiles.length };
}

/** Un dossier est clos s'il est terminé, abandonné ou archivé. */
export function dossierClos(d: Dossier): boolean {
  return d.archive || estClos(d.avancement);
}

/**
 * Prochaine échéance utile d'un dossier : la plus proche parmi la sienne et celles de ses
 * tâches ouvertes. Sert au tri et aux alertes.
 */
export function prochaineEcheance(d: Dossier, taches: Tache[]): number | null {
  const dates = taches
    .filter((t) => t.dossier === d.id && !estClos(t.avancement) && t.echeance !== null)
    .map((t) => t.echeance as number);
  if (d.echeance !== null) dates.push(d.echeance);
  return dates.length ? Math.min(...dates) : null;
}

/**
 * §DOSSIERS-ORIGINE-ECHEANCE — 0.87.0 : la tâche qui donne sa « prochaine échéance » au dossier, ou null
 * si c'est l'échéance du dossier lui-même (à date égale, le dossier l'emporte). Les cartes disaient
 * « 21 déc. » ou « En retard » sans préciser qu'il s'agissait d'une tâche.
 */
export function origineEcheance(d: Dossier, taches: Tache[], echeance: number | null): Tache | null {
  if (echeance === null || d.echeance === echeance) return null;
  return taches.find((t) => t.dossier === d.id && !estClos(t.avancement) && t.echeance === echeance) ?? null;
}

/** Mes dossiers, triés : ouverts d'abord, puis par prochaine échéance (sans date en dernier). */
export function mesDossiers(dossiers: Dossier[], taches: Tache[], moi: number) {
  return dossiers
    .map((d) => ({ dossier: d, implication: implication(d, taches, moi), echeance: prochaineEcheance(d, taches) }))
    .filter((x) => x.implication !== null)
    .sort((a, b) => {
      const closA = dossierClos(a.dossier) ? 1 : 0;
      const closB = dossierClos(b.dossier) ? 1 : 0;
      if (closA !== closB) return closA - closB;
      return (a.echeance ?? Infinity) - (b.echeance ?? Infinity) || a.dossier.titre.localeCompare(b.dossier.titre, "fr");
    });
}

/**
 * Qui encadre un dossier : la ou les cheffes du bureau pilote, et toujours le chef de division.
 * Pour un dossier piloté par « Division », le chef de division seul.
 */
export function encadrement(d: Dossier, agents: Agent[]): Agent[] {
  const actifs = agents.filter((a) => a.actif);
  const chefs = actifs.filter(estChefDivision);
  if (d.bureauPilote === "Division" || !d.bureauPilote) return chefs;
  const cheffes = actifs.filter((a) => estCheffeBureau(a) && a.bureaux.includes(d.bureauPilote));
  return [...cheffes, ...chefs];
}

export interface ElementSemaine {
  type: "dossier" | "tache" | "jalon";
  id: number;
  dossier: number;
  titre: string;
  titreDossier: string;
  echeance: number;
}

/**
 * §DOSSIERS-MA-SEMAINE — Ce qui m'attend : les retards, et les échéances et jalons des 7 prochains jours.
 *
 * « Ma semaine » : mes dossiers et tâches ouverts, en retard ou à échéance dans les 7 jours, et les
 * jalons des 7 prochains jours (un jalon passé n'est pas « en retard » : c'est une date, pas un travail).
 */
export function maSemaine(dossiers: Dossier[], taches: Tache[], moi: number, jour = aujourdhuiParDefaut(), jalons: Jalon[] = []): ElementSemaine[] {
  const parId = new Map(dossiers.map((d) => [d.id, d]));
  const dans = (e: number | null) => e !== null && joursEntre(jour, e) < SEUIL_PROCHE_JOURS;
  const elements: ElementSemaine[] = [];
  for (const d of dossiers) {
    if (d.responsable === moi && !dossierClos(d) && dans(d.echeance)) {
      elements.push({ type: "dossier", id: d.id, dossier: d.id, titre: d.titre, titreDossier: d.titre, echeance: d.echeance! });
    }
  }
  for (const t of taches) {
    const d = parId.get(t.dossier);
    if (!d || dossierClos(d) || estClos(t.avancement) || !dans(t.echeance)) continue;
    if (t.responsable !== moi && !t.contributeurs.includes(moi)) continue;
    elements.push({ type: "tache", id: t.id, dossier: d.id, titre: t.titre, titreDossier: d.titre, echeance: t.echeance! });
  }
  for (const j of jalons) {
    const d = parId.get(j.dossier);
    if (!d || dossierClos(d) || j.date === null || joursEntre(jour, j.date) < 0 || !dans(j.date)) continue;
    if (implication(d, taches, moi) === null) continue;
    elements.push({ type: "jalon", id: j.id, dossier: d.id, titre: j.titre, titreDossier: d.titre, echeance: j.date });
  }
  return elements.sort((a, b) => a.echeance - b.echeance);
}
