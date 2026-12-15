/*
 * Pilotage DPM — conçu et développé par Clément Gagnot.
 *
 * §ACTIONS-SELECTION — 0.79.0 (souhait de Clément) : ce que le clic droit propose sur les mots
 * sélectionnés dans Rédiger. Je garde ici la partie sans écran, pour qu'elle soit éprouvée seule :
 * le menu lui-même est dans AlbertRediger (§ACTIONS-SELECTION-MENU).
 */
import { formesAccord } from "./modeleAuteur";
import { Auteur, nomComplet } from "./publipostage";

/** Une sélection qui peut devenir un champ : une seule ligne, ni trop courte ni trop longue. */
export function selectionConvertible(texte: string): boolean {
  const t = texte.trim();
  return t.length >= 1 && t.length <= 60 && !/[\n￼]/.test(t);
}

/** Le champ à remplir qui prend la place des mots : « date de naissance » devient [date de naissance]. */
export function jetonARemplir(texte: string): string {
  return `?${texte.trim().replace(/^\[+|\]+$/g, "").replace(/\s+/g, " ")}`;
}

/** Un seul mot (avec ses traits d'union ou apostrophes) : seul un mot s'accorde. */
export function estUnMot(texte: string): boolean {
  return /^[\p{L}][\p{L}'’-]*$/u.test(texte.trim());
}

/** L'accord selon l'auteur, avec les formes devinées (à corriger au besoin). */
export function accordPropose(mot: string): { masculin: string; feminin: string } {
  return formesAccord(mot);
}
export const jetonAccord = (f: { masculin: string; feminin: string }) => `@${f.feminin.trim()}|${f.masculin.trim()}`;

const normal = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");

/** Si les mots choisis sont une coordonnée de l'auteur (son nom, son courriel…), le champ qui les remplace. */
export function champAuteurPour(texte: string, a: Auteur | undefined): string | null {
  if (!a || !normal(texte)) return null;
  const t = normal(texte);
  const paires: [string, string][] = [
    [nomComplet(a), "Mon nom complet"],
    [`${a.nom} ${a.prenom}`, "Mon nom complet"],
    [a.prenom, "Mon prénom"],
    [a.nom, "Mon nom"],
    [a.fonction, "Ma fonction"],
    [a.telephone, "Mon téléphone"],
    [a.courriel, "Mon courriel"],
  ];
  return paires.find(([v]) => v && normal(v) === t)?.[1] ?? null;
}

/** Les trois façons d'écrire des mots : MAJUSCULES, minuscules, Première lettre. */
export function changerCasse(texte: string, casse: "majuscules" | "minuscules" | "phrase"): string {
  if (casse === "majuscules") return texte.toLocaleUpperCase("fr");
  if (casse === "minuscules") return texte.toLocaleLowerCase("fr");
  const bas = texte.toLocaleLowerCase("fr");
  const i = bas.search(/\p{L}/u);
  return i < 0 ? bas : bas.slice(0, i) + bas.charAt(i).toLocaleUpperCase("fr") + bas.slice(i + 1);
}
