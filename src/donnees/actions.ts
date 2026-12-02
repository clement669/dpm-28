/**
 * Fabrique les actions Grist d'une modification, toujours accompagnées :
 * - d'une ligne d'historique par champ modifié (base des futurs indicateurs) ;
 * - d'une mise à jour de la table « Signal », qui prévient les collègues connectés.
 * Grist applique un lot d'actions d'un bloc : tout passe ou rien ne passe.
 */
import { dateGristVersSaisie } from "./valeurs";

export type Action = unknown[];

export interface Contexte {
  /** Ligne unique de la table « Signal ». */
  signal: number;
  /** Heure de la modification, en secondes. */
  quand: number;
}

const CHAMPS_DATE = new Set(["Echeance"]);
/** Champs qui désignent des personnes (références vers Agents) : tracés par leur nom. */
const CHAMPS_PERSONNES = new Set(["Responsable", "Contributeurs"]);

export type NomsAgents = (id: number) => string;

/** Valeur lisible pour l'historique (« 2026-12-15 », « 1D, 2D », « Clément Gagnot »…). */
export function valeurHistorique(champ: string, valeur: unknown, noms?: NomsAgents): string {
  if (valeur === null || valeur === undefined) return "";
  if (CHAMPS_PERSONNES.has(champ) && noms) {
    const ids = Array.isArray(valeur) ? (valeur[0] === "L" ? valeur.slice(1) : valeur) : [valeur];
    return ids.map(Number).filter((n) => n > 0).map(noms).join(", ");
  }
  if (Array.isArray(valeur)) return (valeur[0] === "L" ? valeur.slice(1) : valeur).join(", ");
  if (CHAMPS_DATE.has(champ) && typeof valeur === "number") return dateGristVersSaisie(valeur);
  return String(valeur);
}

function egal(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function actionHistorique(table: string, ligne: number, champ: string, avant: string, apres: string, quand: number): Action {
  return ["AddRecord", "Historique", null, { TableCible: table, Ligne: ligne, Champ: champ, Avant: avant, Apres: apres, Quand: quand }];
}

export function actionSignal(ctx: Contexte): Action {
  return ["UpdateRecord", "Signal", ctx.signal, { Quand: ctx.quand }];
}

/**
 * Modification de champs d'une ligne. `avant` contient les valeurs actuelles (format Grist) ;
 * seuls les champs réellement changés sont écrits et tracés.
 */
export function actionsModification(
  table: string,
  ligne: number,
  avant: Record<string, unknown>,
  apres: Record<string, unknown>,
  ctx: Contexte,
  noms?: NomsAgents,
): Action[] {
  const changes: Record<string, unknown> = {};
  const actions: Action[] = [];
  for (const [champ, valeur] of Object.entries(apres)) {
    if (egal(avant[champ], valeur)) continue;
    changes[champ] = valeur;
    actions.push(actionHistorique(table, ligne, champ, valeurHistorique(champ, avant[champ], noms), valeurHistorique(champ, valeur, noms), ctx.quand));
  }
  if (actions.length === 0) return [];
  return [["UpdateRecord", table, ligne, changes], ...actions, actionSignal(ctx)];
}

/** Création : la ligne d'abord (Grist renvoie son numéro), puis sa trace (voir donnees/magasin). */
export function actionCreation(table: string, valeurs: Record<string, unknown>, ctx: Contexte): Action[] {
  return [["AddRecord", table, null, { ...valeurs, CreeLe: ctx.quand }], actionSignal(ctx)];
}

export function actionTraceCreation(table: string, ligne: number, titre: string, ctx: Contexte): Action {
  return actionHistorique(table, ligne, "création", "", titre, ctx.quand);
}
