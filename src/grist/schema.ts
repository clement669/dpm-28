/**
 * Structure des tables que le widget attend dans le document Grist.
 *
 * Règle de non-régression : on AJOUTE des tables ou des colonnes, on n'en supprime ni n'en
 * renomme jamais. L'installation ne crée que ce qui manque et ne touche pas aux données.
 */
import { BUREAUX, ROLES } from "../lib/agents";

export interface DefColonne {
  id: string;
  type: string;
  /** Formule de déclenchement : calculée une seule fois, à la création de la ligne. */
  formuleCreation?: string;
  choix?: readonly string[];
}

export interface DefTable {
  id: string;
  colonnes: DefColonne[];
}

export const TABLE_CONNEXIONS: DefTable = {
  id: "Connexions",
  colonnes: [
    { id: "Cle", type: "Text" },
    // Remplis par Grist lui-même au moment de la création : impossible à falsifier depuis le widget.
    { id: "Email", type: "Text", formuleCreation: "user.Email" },
    { id: "Nom", type: "Text", formuleCreation: "user.Name" },
    { id: "Debut", type: "DateTime:Europe/Paris" },
    { id: "DernierSignal", type: "DateTime:Europe/Paris" },
    { id: "Version", type: "Text" },
  ],
};

export const TABLE_AGENTS: DefTable = {
  id: "Agents",
  colonnes: [
    { id: "Email", type: "Text" },
    { id: "Prenom", type: "Text" },
    { id: "Nom", type: "Text" },
    { id: "Role", type: "Choice", choix: ROLES },
    { id: "Bureau", type: "Choice", choix: BUREAUX },
    { id: "Actif", type: "Bool" },
  ],
};

export const TABLES: DefTable[] = [TABLE_CONNEXIONS, TABLE_AGENTS];

/** Colonnes présentes dans chaque table du document ; `undefined` si la table n'existe pas. */
export type EtatDocument = Record<string, string[] | undefined>;

type Action = (string | number | null | Record<string, unknown> | Record<string, unknown>[])[];

function infoColonne(c: DefColonne): Record<string, unknown> {
  const info: Record<string, unknown> = { type: c.type, isFormula: false };
  if (c.formuleCreation) info.formula = c.formuleCreation;
  if (c.choix) info.widgetOptions = JSON.stringify({ choices: c.choix, choiceOptions: {} });
  return info;
}

/** Liste des éléments manquants, lisible par un humain (pour l'écran d'installation). */
export function elementsManquants(etat: EtatDocument, tables: DefTable[] = TABLES): string[] {
  const manquants: string[] = [];
  for (const t of tables) {
    const existantes = etat[t.id];
    if (!existantes) {
      manquants.push(`Table « ${t.id} »`);
      continue;
    }
    for (const c of t.colonnes) {
      if (!existantes.includes(c.id)) manquants.push(`Colonne « ${c.id} » de la table « ${t.id} »`);
    }
  }
  return manquants;
}

/**
 * Actions Grist qui créent ce qui manque. Une table absente est créée vide, puis chaque colonne
 * est ajoutée une par une : cette voie conserve les formules de déclenchement et les listes de
 * choix (l'action de création de table, elle, les ignore).
 */
export function actionsInstallation(etat: EtatDocument, tables: DefTable[] = TABLES): Action[] {
  const actions: Action[] = [];
  for (const t of tables) {
    const existantes = etat[t.id];
    if (!existantes) actions.push(["AddTable", t.id, []]);
    for (const c of t.colonnes) {
      if (existantes?.includes(c.id)) continue;
      actions.push(["AddColumn", t.id, c.id, infoColonne(c)]);
    }
  }
  return actions;
}
