/**
 * Transport : la seule porte d'entrée vers les données.
 *
 * Aujourd'hui, une seule implémentation : le widget Grist (messages avec la page Grist).
 * Si un autre accès devient possible un jour (application autonome, serveur relais),
 * il suffira d'ajouter une implémentation de cette interface, sans toucher à l'interface.
 */
import * as grist from "app/plugin/grist-plugin-api";
import { enLignes, Ligne, TableEnColonnes } from "../lib/colonnes";
import { TransportResilient } from "./transportResilient";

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
  /** Lot 12 : envoie un fichier dans les pièces jointes Grist ; renvoie son numéro. */
  envoyerFichier(fichier: File): Promise<number>;
  /** Lot 12 : télécharge une pièce jointe Grist. */
  lireFichier(id: number): Promise<Blob>;
  /** Lot 12 : vérifie l'accès aux pièces jointes (jeton et API de Grist) ; renvoie leur nombre. */
  testerFichiers(): Promise<number>;
  /** Lot 13 : télécharge tout le document (« grist » : fichier complet ; « xlsx » : copie Excel). */
  telechargerDocument(format: "grist" | "xlsx"): Promise<Blob>;
  /** Lot 13 : vérifie que l'API de téléchargement accepte le jeton du widget. */
  testerSauvegarde(): Promise<void>;
}

/** Jeton d'accès du document (API REST de Grist), pour les pièces jointes. */
async function jeton(lectureSeule: boolean): Promise<{ token: string; baseUrl: string }> {
  const t = await grist.docApi.getAccessToken({ readOnly: lectureSeule });
  return { token: t.token, baseUrl: t.baseUrl };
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
  async envoyerFichier(fichier) {
    const { token, baseUrl } = await jeton(false);
    const corps = new FormData();
    corps.append("upload", fichier, fichier.name);
    const r = await fetch(`${baseUrl}/attachments?auth=${encodeURIComponent(token)}`, { method: "POST", body: corps });
    if (!r.ok) throw new Error(`Grist a refusé le fichier (${r.status}${r.statusText ? ` ${r.statusText}` : ""}).`);
    const ids = (await r.json()) as number[];
    if (!Array.isArray(ids) || !Number(ids[0])) throw new Error("Grist n'a pas renvoyé de numéro de pièce jointe.");
    return Number(ids[0]);
  },
  async testerFichiers() {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/attachments?auth=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`Grist a répondu ${r.status}.`);
    const corps = (await r.json()) as { records?: unknown[] };
    return corps.records?.length ?? 0;
  },
  async telechargerDocument(format) {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/download${format === "xlsx" ? "/xlsx" : ""}?auth=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`Grist a refusé le téléchargement (${r.status}${r.statusText ? ` ${r.statusText}` : ""}).`);
    return r.blob();
  },
  async testerSauvegarde() {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/download/csv?tableId=Signal&auth=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`Grist a répondu ${r.status}.`);
  },
  async lireFichier(id) {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/attachments/${id}/download?auth=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`La pièce jointe n'a pas pu être lue (${r.status}).`);
    return r.blob();
  },
};

/** Transport utilisé par toute l'application : le widget, avec la résilience hors ligne. */
export const transport: TransportResilient = new TransportResilient(transportWidget);
