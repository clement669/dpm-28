/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ETIQUETTES-TYPES — Les étiquettes, en trois sortes :
 *   - personnelle : visible de son seul auteur, sur n'importe quel dossier qu'il voit, et jamais
 *     inscrite au journal ;
 *   - d'équipe : visible de tous ceux qui voient le dossier en détail (aucun partage à gérer) ;
 *   - officielle : visible de tous, y compris dans les vues résumées, avec une couleur commune ;
 *     créée par l'encadrement ou l'administrateur.
 * La saisie propose les étiquettes existantes sans souci des accents ni des majuscules, pour
 * éviter que « Carte scolaire » et « carte  scolaire » ne vivent leur vie chacune de leur côté.
 */
import { Dossier, Etiquette } from "../donnees/modele";
import { normaliser } from "../donnees/valeurs";
import { Agent, estAdministrateur, estCheffeBureau, estChefDivision, normaliserEmail } from "./agents";
import { BUREAUX_PILOTES, COULEURS_ETIQUETTES } from "./referentiels";

export const estDe = (e: Etiquette, a: Agent | undefined) => Boolean(a) && normaliserEmail(e.auteur) === normaliserEmail(a!.email);

/**
 * §ETIQUETTES-VISIBLE — Telle étiquette est-elle visible de telle personne ?
 *
 * L'étiquette existe-t-elle pour cette personne (suggestions, page de gestion) ?
 */
export function etiquetteVisible(e: Etiquette, a: Agent | undefined): boolean {
  return e.type !== "Personnelle" || estDe(e, a);
}

/**
 * Étiquettes d'un dossier affichées à une personne. `detail` : la personne voit le dossier en
 * détail (sinon, seules les officielles et ses propres étiquettes personnelles apparaissent).
 */
export function etiquettesAffichees(d: Dossier, toutes: Etiquette[], a: Agent | undefined, detail: boolean): Etiquette[] {
  const parId = new Map(toutes.map((e) => [e.id, e]));
  const ordre = { Officielle: 0, Équipe: 1, Personnelle: 2 } as Record<string, number>;
  return d.etiquettes
    .map((id) => parId.get(id))
    .filter((e): e is Etiquette => Boolean(e))
    .filter((e) => (e.type === "Personnelle" ? estDe(e, a) : e.type === "Officielle" || detail))
    .sort((x, y) => (ordre[x.type] ?? 3) - (ordre[y.type] ?? 3) || x.nom.localeCompare(y.nom, "fr"));
}

/** Bureaux pour lesquels une personne peut créer des étiquettes officielles. */
export function porteesOfficielles(a: Agent | undefined): string[] {
  if (estAdministrateur(a)) return [...BUREAUX_PILOTES];
  if (estCheffeBureau(a)) return a!.bureaux.filter((b) => b !== "Division");
  return [];
}

/** Renommer, recolorer, fusionner ou supprimer une étiquette. */
export function peutGererEtiquette(e: Etiquette, a: Agent | undefined): boolean {
  if (!a) return false;
  if (e.type === "Personnelle") return estDe(e, a);
  if (e.type === "Officielle") return estAdministrateur(a) || (estCheffeBureau(a) && a.bureaux.includes(e.portee));
  return estDe(e, a) || estAdministrateur(a) || estChefDivision(a);
}

/** Fusion des doublons : réservée au chef de division et à l'administrateur. */
export const peutFusionner = (a: Agent | undefined) => estAdministrateur(a);

/**
 * §ETIQUETTES-SUGGESTIONS — Les étiquettes proposées pendant la saisie.
 *
 * Suggestions pendant la saisie : étiquettes existantes dont le nom contient le texte tapé
 * (sans tenir compte de la casse ni des accents), en commençant par celles qui commencent ainsi.
 */
export function suggestions(saisie: string, toutes: Etiquette[], a: Agent | undefined, dejaPosees: number[], max = 8): Etiquette[] {
  const cible = normaliser(saisie);
  const ordre = { Officielle: 0, Équipe: 1, Personnelle: 2 } as Record<string, number>;
  return toutes
    .filter((e) => etiquetteVisible(e, a) && !dejaPosees.includes(e.id))
    .map((e) => ({ e, n: e.nomNormalise || normaliser(e.nom) }))
    .filter(({ n }) => !cible || n.includes(cible))
    .sort((x, y) => Number(!x.n.startsWith(cible)) - Number(!y.n.startsWith(cible)) || (ordre[x.e.type] ?? 3) - (ordre[y.e.type] ?? 3) || x.n.localeCompare(y.n))
    .slice(0, max)
    .map(({ e }) => e);
}

/** Étiquette existante de même nom et de même type (pour ne pas créer de doublon). */
export function doublon(nom: string, type: string, toutes: Etiquette[], a: Agent | undefined): Etiquette | undefined {
  const n = normaliser(nom);
  return toutes.find((e) => e.type === type && (e.nomNormalise || normaliser(e.nom)) === n && etiquetteVisible(e, a));
}

/** Couleur proposée par défaut à une nouvelle étiquette : stable pour un même nom. */
export function couleurParDefaut(nom: string): string {
  let somme = 0;
  for (const c of normaliser(nom)) somme = (somme * 31 + c.charCodeAt(0)) >>> 0;
  return COULEURS_ETIQUETTES[somme % COULEURS_ETIQUETTES.length];
}

/** Description pour l'infobulle : « Étiquette officielle · Bureau 1D · créée par Sophie Martin ». */
export function descriptionEtiquette(e: Etiquette, auteur: string): string {
  const type = e.type === "Personnelle" ? "Étiquette personnelle (visible de vous seul)" : e.type === "Officielle" ? "Étiquette officielle" : "Étiquette d'équipe";
  const portee = e.type === "Officielle" && e.portee ? ` · ${e.portee === "Division" ? "Division" : `Bureau ${e.portee}`}` : "";
  return `${type}${portee}${auteur ? ` · créée par ${auteur}` : ""}`;
}
