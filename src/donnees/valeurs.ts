/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-VALEURS — La conversion des valeurs entre Grist et le widget.
 *
 * Grist a ses manies, qu'il faut connaître : une liste (choix multiple, références multiples)
 * arrive sous la forme ["L", a, b] ; une référence est un numéro de ligne, 0 voulant dire « vide » ;
 * une date est un nombre de secondes depuis 1970, minuit UTC pour une date sans heure. Les
 * fonctions ci-dessous absorbent ces particularités, pour que le reste du code n'ait jamais à
 * s'en soucier.
 */

/** Lit une liste Grist. Tolère l'ancien format texte (« 1D,2D ») et les valeurs vides. */
export function liste(valeur: unknown): string[] {
  if (Array.isArray(valeur)) {
    const elements = valeur[0] === "L" ? valeur.slice(1) : valeur;
    return elements.map((e) => String(e)).filter(Boolean);
  }
  if (typeof valeur === "string" && valeur.trim()) {
    return valeur.split(",").map((e) => e.trim()).filter(Boolean);
  }
  return [];
}

/** Lit une liste de références (numéros de lignes). */
export function refs(valeur: unknown): number[] {
  if (!Array.isArray(valeur)) return [];
  const elements = valeur[0] === "L" ? valeur.slice(1) : valeur;
  return elements.map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

/** Lit une référence simple : numéro de ligne, ou 0 si vide. */
export function ref(valeur: unknown): number {
  const n = Number(valeur);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Encode une liste pour l'écrire dans Grist (null si vide). */
export function versListeGrist<T>(elements: T[]): (string | T)[] | null {
  return elements.length ? ["L", ...elements] : null;
}

/** Lit un nombre (date, heure, ordre…) ; null si vide. */
export function nombre(valeur: unknown): number | null {
  return typeof valeur === "number" && Number.isFinite(valeur) ? valeur : null;
}

export function booleen(valeur: unknown, parDefaut = false): boolean {
  return typeof valeur === "boolean" ? valeur : parDefaut;
}

/** « 2026-12-15 » (champ date du navigateur) → secondes Grist (minuit UTC). */
export function dateSaisieVersGrist(saisie: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(saisie);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 1000;
}

/** Secondes Grist → « 2026-12-15 » pour un champ date du navigateur. */
export function dateGristVersSaisie(secondes: number | null): string {
  if (secondes === null) return "";
  return new Date(secondes * 1000).toISOString().slice(0, 10);
}

/** Texte comparable : sans majuscules, sans accents, espaces réduits (« Carte  scolaire » = « carte scolaire »). */
export function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
