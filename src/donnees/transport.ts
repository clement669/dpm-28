/**
 * Transport : la seule porte d'entrée vers les données.
 *
 * Aujourd'hui, une seule implémentation : le widget Grist (messages avec la page Grist).
 * Si un autre accès devient possible un jour (application autonome, serveur relais),
 * il suffira d'ajouter une implémentation de cette interface, sans toucher à l'interface.
 */
import * as grist from "app/plugin/grist-plugin-api";
import { enLignes, Ligne, TableEnColonnes } from "../lib/colonnes";

export type Action = unknown[];

export interface Transport {
  connecter(): Promise<void>;
  listerTables(): Promise<string[]>;
  lireTable(tableId: string): Promise<Ligne[]>;
  appliquer(actions: Action[]): Promise<{ retValues: unknown[] }>;
  /** Appelé quand la table rattachée au widget change (voir la table « Signal »). */
  surChangement(rappel: () => void): void;
  /** Table à laquelle le widget est rattaché dans Grist, si connue. */
  tableRattachee(): string | undefined;
}

const DELAI_CONNEXION_MS = 8000;

export const transportWidget: Transport = {
  async connecter() {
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
    await Promise.race([grist.docApi.listTables(), delai]);
  },
  listerTables: () => grist.docApi.listTables(),
  async lireTable(tableId) {
    return enLignes((await grist.docApi.fetchTable(tableId)) as TableEnColonnes);
  },
  appliquer: (actions) => grist.docApi.applyUserActions(actions),
  surChangement(rappel) {
    grist.on("message", (msg: { tableId?: string; dataChange?: boolean }) => {
      if (msg?.tableId && msg.dataChange) rappel();
    });
  },
  tableRattachee: () => grist.getSelectedTableIdSync(),
};

/** Transport utilisé par toute l'application. */
export const transport: Transport = transportWidget;
