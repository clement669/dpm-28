/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-REGISTRE — Version 0.111.0 : le registre des fonctions du tableur, et les trois façons d'en écrire
 * une. Pour en ajouter une, choisissez la bonne et posez-la dans le fichier de sa famille :
 *
 * - `simple("GAUCHE…", "tn?", (t, n) => …)` : elle travaille valeur par valeur. Le moteur convertit les
 *   arguments (n nombre, t texte, b logique, v tel quel, e tel quel même si c'est une erreur ; « ? »
 *   facultatif, « * » répété) et l'applique à chaque case quand on lui donne une plage ;
 * - `large("SOMME…", 1, 255, (args, x) => …)` : elle reçoit des plages entières ;
 * - `paresseuse("SI…", …)` : elle décide elle-même quels arguments calculer.
 */
import type { Arbre } from "./ast";
import type { Valeur } from "../classeur/modele";
import type { Contexte, V } from "./valeurs";

export type Calculer = (a: Arbre, x: Contexte, mat: boolean) => V;
export interface Fonction {
  min: number;
  max: number;
  /** Simple : le type de chaque argument, déjà découpé. */
  types?: string[];
  simple?: (...a: never[]) => Valeur;
  large?: (a: V[], x: Contexte) => V;
  paresseuse?: (a: Arbre[], x: Contexte, mat: boolean, ev: Calculer) => V;
  /** Ses arguments se calculent en tableau, même dans une formule ordinaire (SOMMEPROD, FILTRE…). */
  matricielle?: boolean;
  /** Son résultat peut remplir plusieurs cases. */
  multi?: boolean;
  /** Se recalcule à chaque fois (AUJOURDHUI, INDIRECT…). */
  volatile?: boolean;
}
export const FONCTIONS = new Map<string, Fonction>();

export function simple(noms: string, types: string, fn: (...a: never[]) => Valeur, plus?: Partial<Fonction>): void {
  const ts = types.match(/[a-z][?*]?/g) ?? [];
  const f: Fonction = { min: ts.filter((t) => t.length === 1).length, max: ts.some((t) => t[1] === "*") ? 255 : ts.length, types: ts, simple: fn, ...plus };
  for (const n of noms.split(" ")) FONCTIONS.set(n, f);
}
export function large(noms: string, min: number, max: number, fn: (a: V[], x: Contexte) => V, plus?: Partial<Fonction>): void {
  for (const n of noms.split(" ")) FONCTIONS.set(n, { min, max, large: fn, ...plus });
}
export function paresseuse(noms: string, min: number, max: number, fn: NonNullable<Fonction["paresseuse"]>, plus?: Partial<Fonction>): void {
  for (const n of noms.split(" ")) FONCTIONS.set(n, { min, max, paresseuse: fn, ...plus });
}
