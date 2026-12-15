/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MARQUE — Version 0.84.0 : le nom, le sous-titre et l'icône de l'outil, propres à chaque document.
 *
 * Installé sur un document neuf (§PROTECTION-DOCUMENT), l'outil peut porter un autre nom que
 * « Pilotage DPM » et une autre icône, prise dans le catalogue du DSFR et de Remix Icon. Le choix est
 * rangé dans la table Configuration (clé « Marque », en JSON) ; un document qui n'en a pas garde le nom
 * et l'icône d'origine. Je garde aussi une copie sur le poste, pour que l'écran d'ouverture affiche le
 * bon nom avant même d'avoir lu Grist.
 *
 * La mention d'auteur exigée par la licence (« Pilotage DPM, conçu et développé par Clément Gagnot »)
 * ne dépend PAS de ce choix : elle reste en pied de page, quel que soit le nom.
 */

export interface Marque {
  nom: string;
  sousTitre: string;
  /** L'icône choisie (nom et dessin SVG, grille 24 × 24), ou null pour l'icône d'origine. */
  icone: { nom: string; dessin: string } | null;
}

export const NOM_ORIGINE = "Pilotage DPM";
export const CLE_MARQUE = "Marque";
export const ICONE_ORIGINE = "fr-icon-dashboard-3-line";
export const MARQUE_ORIGINE: Marque = { nom: NOM_ORIGINE, sousTitre: "DSDEN d'Eure-et-Loir · Division de la prospective et des moyens", icone: null };

const CLE_POSTE = "dpm-marque";
const LONGUEUR_NOM = 40;
const LONGUEUR_SOUS_TITRE = 90;

/** §MARQUE-LIRE — La marque d'après la valeur de Configuration ; l'origine si elle manque ou est abîmée. */
export function lireMarque(valeur?: string | null): Marque {
  if (!valeur) return MARQUE_ORIGINE;
  try {
    const brut = JSON.parse(valeur) as Partial<Marque>;
    const nom = String(brut.nom ?? "").trim().slice(0, LONGUEUR_NOM) || NOM_ORIGINE;
    const sousTitre = String(brut.sousTitre ?? "").trim().slice(0, LONGUEUR_SOUS_TITRE);
    const i = brut.icone;
    const icone = i && typeof i.nom === "string" && typeof i.dessin === "string" && i.dessin.length < 20000 ? { nom: i.nom, dessin: i.dessin } : null;
    return { nom, sousTitre, icone };
  } catch {
    return MARQUE_ORIGINE;
  }
}

export function ecrireMarque(m: Marque): string {
  return JSON.stringify({ nom: m.nom.trim().slice(0, LONGUEUR_NOM) || NOM_ORIGINE, sousTitre: m.sousTitre.trim().slice(0, LONGUEUR_SOUS_TITRE), icone: m.icone });
}

function depuisPoste(): Marque {
  try {
    return lireMarque(localStorage.getItem(CLE_POSTE));
  } catch {
    return MARQUE_ORIGINE;
  }
}

let courante: Marque = depuisPoste();

/** La marque du document ouvert (ou, avant sa lecture, celle gardée sur le poste). */
export function marque(): Marque {
  return courante;
}

/** Le nom de l'outil, pour les textes, titres de fenêtres et noms de fichiers. */
export function nomOutil(): string {
  return courante.nom;
}

/** §MARQUE-APPLIQUER — Retient la marque du document, sur le poste aussi, et renomme l'onglet. */
export function appliquerMarque(m: Marque) {
  courante = m;
  try {
    if (m === MARQUE_ORIGINE || ecrireMarque(m) === ecrireMarque(MARQUE_ORIGINE)) localStorage.removeItem(CLE_POSTE);
    else localStorage.setItem(CLE_POSTE, ecrireMarque(m));
  } catch {
    /* stockage refusé : tant pis, l'écran d'ouverture montrera le nom d'origine */
  }
  if (typeof document !== "undefined") document.title = m.nom;
}
