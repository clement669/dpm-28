/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AGENDA-ELEMENTS — Les éléments datés du calendrier et de la frise : échéances des dossiers et des
 * tâches, jalons.
 *
 * Les dates sont des jours Grist (secondes à minuit UTC). On ne manipule jamais d'heures ici : une
 * échéance est un jour, et le fuseau horaire n'a pas voix au chapitre.
 */
import { Dossier, Jalon, Tache } from "../donnees/modele";
import { joursEntre } from "./dates";
import { dossierClos } from "./dossiers";
import { estClos } from "./referentiels";

export type TypeElement = "dossier" | "tache" | "jalon";

export interface ElementAgenda {
  cle: string;
  type: TypeElement;
  date: number;
  titre: string;
  /** Titre du dossier (pour une tâche ou un jalon). */
  contexte: string;
  dossier: number;
  bureau: string;
  /** Fait (tâche ou dossier clos) ou passé (jalon) : affiché en retrait. */
  fait: boolean;
}

/**
 * `detail(d)` : la personne voit-elle ce dossier en détail ? Sinon, seule son échéance apparaît
 * (pas ses tâches ni ses jalons), comme dans les vues résumées.
 */
export function elementsAgenda(dossiers: Dossier[], taches: Tache[], jalons: Jalon[], detail: (d: Dossier) => boolean, jour: number): ElementAgenda[] {
  const elements: ElementAgenda[] = [];
  for (const d of dossiers) {
    if (d.echeance !== null) {
      elements.push({ cle: `d${d.id}`, type: "dossier", date: d.echeance, titre: d.titre, contexte: "", dossier: d.id, bureau: d.bureauPilote, fait: dossierClos(d) });
    }
    if (!detail(d)) continue;
    for (const t of taches) {
      if (t.dossier !== d.id || t.echeance === null) continue;
      elements.push({ cle: `t${t.id}`, type: "tache", date: t.echeance, titre: t.titre, contexte: d.titre, dossier: d.id, bureau: d.bureauPilote, fait: estClos(t.avancement) || dossierClos(d) });
    }
    for (const j of jalons) {
      if (j.dossier !== d.id || j.date === null) continue;
      elements.push({ cle: `j${j.id}`, type: "jalon", date: j.date, titre: j.titre, contexte: d.titre, dossier: d.id, bureau: d.bureauPilote, fait: joursEntre(jour, j.date) < 0 });
    }
  }
  const ordre = { jalon: 0, dossier: 1, tache: 2 };
  return elements.sort((a, b) => a.date - b.date || ordre[a.type] - ordre[b.type] || a.titre.localeCompare(b.titre, "fr"));
}

const JOUR = 86400;

/** Premier jour (lundi) de la semaine contenant ce jour. */
export function debutSemaine(jour: number): number {
  const js = new Date(jour * 1000).getUTCDay(); // 0 = dimanche
  return jour - ((js + 6) % 7) * JOUR;
}

/** Semaines (lundi → dimanche) qui couvrent un mois : 4 à 6 lignes de 7 jours. */
export function grilleMois(annee: number, mois: number): number[][] {
  const premier = Date.UTC(annee, mois, 1) / 1000;
  const dernier = Date.UTC(annee, mois + 1, 0) / 1000;
  const semaines: number[][] = [];
  for (let debut = debutSemaine(premier); debut <= dernier; debut += 7 * JOUR) {
    semaines.push(Array.from({ length: 7 }, (_, i) => debut + i * JOUR));
  }
  return semaines;
}

/** Regroupe les éléments par jour. */
export function parJour(elements: ElementAgenda[]): Map<number, ElementAgenda[]> {
  const m = new Map<number, ElementAgenda[]>();
  for (const e of elements) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  return m;
}

/**
 * §AGENDA-PISTES — Range les éléments de la frise sur des pistes, pour qu'aucun ne chevauche son voisin.
 *
 * Frise : place chaque élément sur la première piste libre, pour que les étiquettes ne se
 * chevauchent pas. Entrée triée par position ; renvoie le numéro de piste de chaque élément.
 */
export function placerSurPistes(boites: { debut: number; fin: number }[], ecart = 8): number[] {
  const finsDePiste: number[] = [];
  return boites.map((b) => {
    let piste = finsDePiste.findIndex((fin) => fin + ecart <= b.debut);
    if (piste === -1) {
      piste = finsDePiste.length;
      finsDePiste.push(b.fin);
    } else {
      finsDePiste[piste] = b.fin;
    }
    return piste;
  });
}
