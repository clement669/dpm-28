/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FILTRES-ETIQUETTES — Le filtre par étiquette : un dossier est gardé s'il porte au moins une des étiquettes choisies.
 */
import { Dossier, Etiquette } from "../donnees/modele";

export function filtrerParEtiquettes<T extends { dossier: Dossier }>(elements: T[], choisies: number[]): T[] {
  if (choisies.length === 0) return elements;
  return elements.filter((x) => x.dossier.etiquettes.some((id) => choisies.includes(id)));
}

/** Étiquettes proposées dans le filtre : celles présentes sur les dossiers affichés et visibles de la personne. */
export function etiquettesDuFiltre(dossiers: Dossier[], visibles: (d: Dossier) => Etiquette[]): Etiquette[] {
  const vues = new Map<number, Etiquette>();
  for (const d of dossiers) for (const e of visibles(d)) vues.set(e.id, e);
  const ordre = { Officielle: 0, Équipe: 1, Personnelle: 2 } as Record<string, number>;
  return [...vues.values()].sort((a, b) => (ordre[a.type] ?? 3) - (ordre[b.type] ?? 3) || a.nom.localeCompare(b.nom, "fr"));
}
