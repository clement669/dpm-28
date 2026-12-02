/**
 * Point d'entrée unique vers Grist. Le reste de l'application ne parle à Grist que par ici :
 * si l'API évolue, une seule fiche est à adapter.
 *
 * L'API de Grist est intégrée au widget (copie dans vendor/grist-plugin-api) au lieu d'être
 * chargée depuis un serveur extérieur.
 */
import * as grist from "app/plugin/grist-plugin-api";
import { enLignes, Ligne, TableEnColonnes } from "../lib/colonnes";
import { EtatDocument, TABLES } from "./schema";

/** Délai au-delà duquel on considère que le widget n'est pas affiché dans Grist. */
const DELAI_CONNEXION_MS = 8000;

/** Annonce le widget à Grist et attend la confirmation que le document répond. */
export async function connecter(): Promise<void> {
  if (window.parent === window) {
    throw new Error("Le widget doit être ouvert depuis un document Grist (vue « Widget personnalisé »).");
  }
  grist.ready({ requiredAccess: "full", allowSelectBy: false });
  const delai = new Promise<never>((_, rejeter) =>
    setTimeout(
      () =>
        rejeter(
          new Error(
            "Grist ne répond pas. Vérifiez que l'accès du widget est réglé sur « Accès complet au document » (panneau de droite).",
          ),
        ),
      DELAI_CONNEXION_MS,
    ),
  );
  // Lister les tables nécessite l'accès complet : c'est le premier vrai test de la liaison.
  await Promise.race([grist.docApi.listTables(), delai]);
}

export async function lireTable(tableId: string): Promise<Ligne[]> {
  return enLignes((await grist.docApi.fetchTable(tableId)) as TableEnColonnes);
}

export async function appliquer(actions: unknown[][]): Promise<{ retValues: unknown[] }> {
  return grist.docApi.applyUserActions(actions);
}

/** Décrit les tables utiles au widget : existent-elles, et avec quelles colonnes ? */
export async function etatDocument(): Promise<EtatDocument> {
  const existantes = new Set(await grist.docApi.listTables());
  const etat: EtatDocument = {};
  for (const t of TABLES) {
    if (!existantes.has(t.id)) {
      etat[t.id] = undefined;
      continue;
    }
    const contenu = (await grist.docApi.fetchTable(t.id)) as TableEnColonnes;
    etat[t.id] = Object.keys(contenu ?? {});
  }
  return etat;
}
