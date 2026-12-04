/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-COORDONNEES — Version 0.22.0 : les adresses électroniques, numéros de téléphone et UAI
 * d'un texte (une liste de diffusion, un tableau d'écoles numérisé…), relevés et dédoublonnés.
 */

export type GenreCoordonnee = "courriel" | "telephone" | "uai";

export interface Coordonnee {
  genre: GenreCoordonnee;
  /** La valeur mise au propre : minuscules pour un courriel, « 02 37 00 00 00 » pour un téléphone. */
  valeur: string;
  /** La ligne du texte où elle a été trouvée (pour la reconnaître). */
  ligne: string;
}

const COURRIEL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Un numéro français : 0X XX XX XX XX, séparé par des espaces, points ou tirets (ou rien), ou +33.
const TELEPHONE = /(?:\+33\s?\(?0?\)?\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/g;
// Un UAI : sept chiffres et une lettre (les écoles d'Eure-et-Loir commencent par 028).
const UAI = /\b\d{7}[A-Za-z]\b/g;

export function telephoneLisible(brut: string): string {
  const chiffres = brut.replace(/\D/g, "").replace(/^33/, "0").replace(/^00/, "0");
  const dix = chiffres.length === 9 ? `0${chiffres}` : chiffres;
  return dix.length === 10 ? dix.replace(/(\d{2})(?=\d)/g, "$1 ") : brut.trim();
}

export function releverCoordonnees(texte: string): Coordonnee[] {
  const vus = new Set<string>();
  const sortie: Coordonnee[] = [];
  const ajouter = (genre: GenreCoordonnee, valeur: string, ligne: string) => {
    const cle = `${genre}|${valeur}`;
    if (vus.has(cle)) return;
    vus.add(cle);
    sortie.push({ genre, valeur, ligne: ligne.trim().replace(/\s+/g, " ").slice(0, 160) });
  };
  for (const ligne of texte.split(/\r?\n/)) {
    for (const m of ligne.matchAll(COURRIEL)) ajouter("courriel", m[0].replace(/[.'-]+$/, "").toLowerCase(), ligne);
    // Les numéros dans une adresse électronique ne sont pas des téléphones.
    const sansCourriels = ligne.replace(COURRIEL, " ");
    for (const m of sansCourriels.matchAll(TELEPHONE)) ajouter("telephone", telephoneLisible(m[0]), ligne);
    for (const m of sansCourriels.matchAll(UAI)) ajouter("uai", m[0].toUpperCase(), ligne);
  }
  const ordre: GenreCoordonnee[] = ["courriel", "telephone", "uai"];
  return sortie.sort((a, b) => ordre.indexOf(a.genre) - ordre.indexOf(b.genre));
}
