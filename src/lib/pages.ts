/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PAGES — Version 0.22.0 : les numéros de pages tels qu'on les tape (« 1-3, 5, 8- »).
 */

/**
 * « 1-3, 5, 8- » → [1, 2, 3, 5, 8, 9, 10] pour un document de 10 pages. Points-virgules, espaces et
 * tirets longs sont admis ; « 8- » va jusqu'à la fin, « -3 » part du début. Une page hors du document
 * ou une écriture incomprise donne un message, jamais une liste fausse.
 */
export function lirePages(texte: string, total: number): number[] | string {
  const morceaux = texte.replace(/[–—]/g, "-").split(/[,;]+/).map((m) => m.trim()).filter(Boolean);
  if (!morceaux.length) return "Indiquez au moins une page, par exemple « 1-3, 5 ».";
  const sortie: number[] = [];
  for (const m of morceaux) {
    const r = /^(\d*)\s*(-)?\s*(\d*)$/.exec(m);
    if (!r || (!r[1] && !r[3])) return `« ${m} » n'est pas compris : écrivez par exemple « 2 », « 4-7 » ou « 8- ».`;
    const debut = r[1] ? Number(r[1]) : 1;
    const fin = r[2] ? (r[3] ? Number(r[3]) : total) : debut;
    if (debut < 1 || fin > total || debut > fin) return `« ${m} » sort du document, qui a ${total} page${total > 1 ? "s" : ""}.`;
    for (let n = debut; n <= fin; n++) sortie.push(n);
  }
  return sortie;
}

/** Les pages par lots : [[1, 2, 3], [4, 5, 6], [7]] pour 7 pages par lots de 3. */
export const parLots = (total: number, taille: number): number[][] =>
  Array.from({ length: Math.ceil(total / Math.max(1, taille)) }, (_, k) => Array.from({ length: Math.min(taille, total - k * taille) }, (_, i) => k * taille + i + 1));

/** Le nom d'un fichier produit : « Note (pages 1-3).pdf ». */
export function nomDerive(nom: string, suffixe: string, extension = "pdf"): string {
  const base = nom.replace(/\.[^.]+$/, "") || "document";
  return `${base}${suffixe ? ` (${suffixe})` : ""}.${extension}`;
}

/** [1, 2, 3, 5, 8, 9] → « 1-3, 5, 8-9 ». */
export function ecrirePages(pages: number[]): string {
  const p = [...new Set(pages)].sort((a, b) => a - b);
  const sortie: string[] = [];
  for (let i = 0; i < p.length; ) {
    let j = i;
    while (j + 1 < p.length && p[j + 1] === p[j] + 1) j++;
    sortie.push(i === j ? String(p[i]) : `${p[i]}-${p[j]}`);
    i = j + 1;
  }
  return sortie.join(", ");
}
