/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-ACTIONS — La fabrique des actions Grist d'une modification.
 *
 * Toute modification faite dans l'outil est traduite ici en « actions » Grist, et toujours
 * accompagnée :
 *   - d'une ligne d'historique par champ modifié (c'est la mémoire des dossiers, et la base des
 *     indicateurs) ;
 *   - d'une mise à jour de la table « Signal », qui prévient les collègues connectés.
 * Grist applique un lot d'actions d'un seul bloc : tout passe, ou rien ne passe. On n'a donc
 * jamais une modification sans sa trace, ni une trace sans sa modification.
 */
import { Etiquette } from "./modele";
import { dateGristVersSaisie, versListeGrist } from "./valeurs";

export type Action = unknown[];

export interface Contexte {
  /** Ligne unique de la table « Signal ». */
  signal: number;
  /** Heure de la modification, en secondes. */
  quand: number;
  /** Dossier concerné, noté dans l'historique (retrouve aussi les éléments supprimés). */
  dossier?: number;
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

export function actionHistorique(table: string, ligne: number, champ: string, avant: string, apres: string, quand: number, dossier?: number): Action {
  const valeurs: Record<string, unknown> = { TableCible: table, Ligne: ligne, Champ: champ, Avant: avant, Apres: apres, Quand: quand };
  if (dossier) valeurs.Dossier = dossier;
  return ["AddRecord", "Historique", null, valeurs];
}

export function actionSignal(ctx: Contexte): Action {
  return ["UpdateRecord", "Signal", ctx.signal, { Quand: ctx.quand }];
}

/**
 * §DONNEES-MODIFIER — La modification ordinaire d'une ligne, et sa trace champ par champ.
 *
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
    actions.push(actionHistorique(table, ligne, champ, valeurHistorique(champ, avant[champ], noms), valeurHistorique(champ, valeur, noms), ctx.quand, ctx.dossier));
  }
  if (actions.length === 0) return [];
  return [["UpdateRecord", table, ligne, changes], ...actions, actionSignal(ctx)];
}

/** Création : la ligne d'abord (Grist renvoie son numéro), puis sa trace (voir donnees/magasin). */
export function actionCreation(table: string, valeurs: Record<string, unknown>, ctx: Contexte): Action[] {
  return [["AddRecord", table, null, { ...valeurs, CreeLe: ctx.quand }], actionSignal(ctx)];
}

export function actionTraceCreation(table: string, ligne: number, titre: string, ctx: Contexte): Action {
  return actionHistorique(table, ligne, "création", "", titre, ctx.quand, ctx.dossier ?? (table === "Dossiers" ? ligne : undefined));
}

/** Suppression d'une ligne (jalon…), tracée avec son titre. */
export function actionsSuppression(table: string, ligne: number, titre: string, ctx: Contexte): Action[] {
  return [["RemoveRecord", table, ligne], actionHistorique(table, ligne, "suppression", titre, "", ctx.quand, ctx.dossier), actionSignal(ctx)];
}

/**
 * Pose ou retrait d'étiquettes sur un dossier. L'historique ne mentionne que les étiquettes
 * d'équipe et officielles : une étiquette personnelle reste invisible des autres, journal compris.
 */
export function actionsEtiquettesDossier(dossier: number, avant: number[], apres: number[], toutes: Etiquette[], ctx: Contexte): Action[] {
  if (JSON.stringify(avant) === JSON.stringify(apres)) return [];
  const parId = new Map(toutes.map((e) => [e.id, e]));
  const publiques = (ids: number[]) =>
    ids.map((id) => parId.get(id)).filter((e) => e && e.type !== "Personnelle").map((e) => e!.nom).sort().join(", ");
  const actions: Action[] = [["UpdateRecord", "Dossiers", dossier, { Etiquettes: versListeGrist(apres) }]];
  const [a, b] = [publiques(avant), publiques(apres)];
  if (a !== b) actions.push(actionHistorique("Dossiers", dossier, "Etiquettes", a, b, ctx.quand, dossier));
  actions.push(actionSignal(ctx));
  return actions;
}
