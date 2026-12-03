/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PILOTAGE-CALCULS — Les calculs de la tour de contrôle (une carte par personne encadrée) et des vues
 * d'ensemble par bureau et pour la division.
 */
import { Dossier, Tache } from "../donnees/modele";
import { Agent } from "./agents";
import { joursEntre, SEUIL_PROCHE_JOURS } from "./dates";
import { dossierClos, Implication, implication, prochaineEcheance } from "./dossiers";
import { encadre } from "./droits";
import { estClos } from "./referentiels";

export interface BilanEcheances {
  enRetard: number;
  cetteSemaine: number;
}

/** Compte les échéances en retard et à venir dans les 7 jours (dates déjà filtrées sur l'ouvert). */
export function bilanEcheances(echeances: (number | null)[], jour: number): BilanEcheances {
  let enRetard = 0;
  let cetteSemaine = 0;
  for (const e of echeances) {
    if (e === null) continue;
    const n = joursEntre(jour, e);
    if (n < 0) enRetard++;
    else if (n < SEUIL_PROCHE_JOURS) cetteSemaine++;
  }
  return { enRetard, cetteSemaine };
}

export interface FichePersonne extends BilanEcheances {
  personne: Agent;
  /** Dossiers ouverts dans le périmètre de l'encadrant, avec l'implication de la personne. */
  dossiers: { dossier: Dossier; implication: Implication }[];
  tachesOuvertes: number;
  /** Dossiers ouverts hors du périmètre (autre bureau) : seulement leur nombre, par bureau. */
  ailleurs: { bureau: string; nombre: number }[];
}

/**
 * Ce que l'encadrant voit d'une personne. Ses propres dossiers sont toujours dans son périmètre ;
 * pour un agent rattaché à deux bureaux, la cheffe ne voit le détail que pour son bureau.
 */
export function fichePersonne(personne: Agent, encadrant: Agent, dossiers: Dossier[], taches: Tache[], jour: number): FichePersonne {
  const dansPerimetre = (d: Dossier) => personne.id === encadrant.id || encadre(encadrant, d);
  const miens = dossiers
    .filter((d) => !dossierClos(d))
    .map((d) => ({ dossier: d, implication: implication(d, taches, personne.id) }))
    .filter((x) => x.implication !== null);

  const visibles = miens.filter((x) => dansPerimetre(x.dossier));
  const ailleursParBureau = new Map<string, number>();
  for (const x of miens.filter((x) => !dansPerimetre(x.dossier))) {
    ailleursParBureau.set(x.dossier.bureauPilote, (ailleursParBureau.get(x.dossier.bureauPilote) ?? 0) + 1);
  }

  // Échéances de la personne : ses dossiers (responsable) et ses tâches ouvertes, dans le périmètre.
  const idsVisibles = new Set(visibles.map((x) => x.dossier.id));
  const sesTaches = taches.filter(
    (t) => idsVisibles.has(t.dossier) && !estClos(t.avancement) && (t.responsable === personne.id || t.contributeurs.includes(personne.id)),
  );
  const echeances = [
    ...visibles.filter((x) => x.dossier.responsable === personne.id).map((x) => x.dossier.echeance),
    ...sesTaches.map((t) => t.echeance),
  ];

  return {
    personne,
    dossiers: visibles.sort((a, b) => (prochaineEcheance(a.dossier, taches) ?? Infinity) - (prochaineEcheance(b.dossier, taches) ?? Infinity)),
    tachesOuvertes: sesTaches.length,
    ailleurs: [...ailleursParBureau].map(([bureau, nombre]) => ({ bureau, nombre })),
    ...bilanEcheances(echeances, jour),
  };
}

/** Dossiers d'un bureau pilote : ouverts d'abord, par prochaine échéance. */
export function dossiersDuBureau(bureau: string, dossiers: Dossier[], taches: Tache[]) {
  return dossiers
    .filter((d) => d.bureauPilote === bureau)
    .map((d) => ({ dossier: d, echeance: prochaineEcheance(d, taches) }))
    .sort((a, b) => {
      const ca = dossierClos(a.dossier) ? 1 : 0;
      const cb = dossierClos(b.dossier) ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return (a.echeance ?? Infinity) - (b.echeance ?? Infinity) || a.dossier.titre.localeCompare(b.dossier.titre, "fr");
    });
}

export interface ChiffresBureau extends BilanEcheances {
  bureau: string;
  ouverts: number;
  termines: number;
}

/** Vue d'ensemble de la division : chiffres clés par bureau pilote. */
export function chiffresParBureau(bureaux: readonly string[], dossiers: Dossier[], taches: Tache[], jour: number): ChiffresBureau[] {
  return bureaux.map((bureau) => {
    const siens = dossiers.filter((d) => d.bureauPilote === bureau && !d.archive);
    const ouverts = siens.filter((d) => !dossierClos(d));
    return {
      bureau,
      ouverts: ouverts.length,
      termines: siens.filter((d) => d.avancement === "Terminé").length,
      ...bilanEcheances(ouverts.map((d) => prochaineEcheance(d, taches)), jour),
    };
  });
}
