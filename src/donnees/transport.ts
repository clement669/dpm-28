/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-TRANSPORT — Le transport : la seule porte d'entrée vers les données du document Grist.
 *
 * Tout ce qui lit ou écrit dans Grist passe par ici, et par nulle part ailleurs. Je l'ai voulu
 * ainsi dès le premier jour : le jour où un autre accès deviendrait possible (une application
 * autonome, un petit serveur relais), il suffirait d'écrire une nouvelle implémentation de
 * l'interface Transport, sans toucher au reste de l'outil.
 *
 * Deux implémentations aujourd'hui. Celle du widget Grist, qui dialogue avec la page qui l'héberge
 * par messages (bibliothèque grist-plugin-api, copiée dans vendor/). Les pièces jointes et le
 * téléchargement passent, eux, par l'API REST de Grist, avec un jeton que le document délivre au
 * widget. Celle du logiciel pour Windows (src/poste/transportPoste.ts, depuis décembre 2026), qui
 * passe par l'API REST et une clé. Enfin, l'objet `transport` exporté en bas de fichier enveloppe ce transport dans sa
 * version résistante aux coupures de réseau (§DONNEES-HORS-LIGNE) : c'est lui qu'utilise l'outil.
 */
import * as grist from "app/plugin/grist-plugin-api";
import { enLignes, Ligne, TableEnColonnes } from "../lib/colonnes";
import { TransportResilient } from "./transportResilient";
import { transportPoste } from "../poste/transportPoste";

export type Action = unknown[];

/** Ce que tout transport doit savoir faire. Les méthodes marquées d'un lot ont été ajoutées en route. */
export interface Transport {
  connecter(): Promise<void>;
  listerTables(): Promise<string[]>;
  lireTable(tableId: string): Promise<Ligne[]>;
  appliquer(actions: Action[]): Promise<{ retValues: unknown[] }>;
  /** Appelé quand la table rattachée au widget change (voir la table « Signal ») ; renvoie de quoi se désabonner. */
  surChangement(rappel: () => void): () => void;
  /** Table à laquelle le widget est rattaché dans Grist, si connue. */
  tableRattachee(): string | undefined;
  /** Lot 12 : envoie un fichier dans les pièces jointes Grist ; renvoie son numéro. */
  envoyerFichier(fichier: File): Promise<number>;
  /** Lot 12 : télécharge une pièce jointe Grist. */
  lireFichier(id: number): Promise<Blob>;
  /** Lot 12 : vérifie l'accès aux pièces jointes (jeton et API de Grist) ; renvoie leur nombre. */
  testerFichiers(): Promise<number>;
  /**
   * Lot 13 : adresse de l'API du document (« …/api/docs/<id> »). Le téléchargement complet se fait
   * par un lien ouvert dans un nouvel onglet, avec la session Grist de l'agent : sur
   * grist.numerique.gouv.fr, le jeton du widget est refusé pour /download (403, constaté).
   */
  adresseDocument(): Promise<string>;
  /**
   * 0.20.2 : les lignes d'une table rattachées à une ligne donnée (colonne = valeur), au-delà d'un
   * numéro de ligne, dans l'ordre. Sert au journal de l'édition à plusieurs : on ne relit que le
   * nouveau, et pour la seule procédure ouverte.
   */
  lireDepuis(table: string, colonne: string, valeur: number, apresId: number): Promise<Ligne[]>;
}

/**
 * Jeton d'accès du document (API REST de Grist), pour les pièces jointes. Il expire vite : on en
 * demande un neuf à chaque usage plutôt que de le garder.
 */
async function jeton(lectureSeule: boolean): Promise<{ token: string; baseUrl: string }> {
  const t = await grist.docApi.getAccessToken({ readOnly: lectureSeule });
  return { token: t.token, baseUrl: t.baseUrl };
}

/**
 * §DONNEES-SQL — Version 0.20.2 : la lecture ciblée passe par l'API SQL de Grist (lecture seule),
 * avec le jeton du document. Si elle est refusée (instance qui l'interdit, jeton sans droit), on
 * se rabat une fois pour toutes sur la lecture de toute la table, filtrée sur le poste.
 */
let sqlRefuse = false;
async function lireParSql(table: string, colonne: string, valeur: number, apresId: number): Promise<Ligne[] | null> {
  if (sqlRefuse) return null;
  try {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/sql?auth=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql: `SELECT * FROM ${table} WHERE ${colonne} = ? AND id > ? ORDER BY id`, args: [valeur, apresId] }),
    });
    if (!r.ok) throw new Error(String(r.status));
    const corps = (await r.json()) as { records?: { fields?: Record<string, unknown> }[] };
    if (!Array.isArray(corps.records)) throw new Error("réponse inattendue");
    return corps.records.map((x) => ({ ...(x.fields ?? {}), id: Number(x.fields?.id) }) as Ligne);
  } catch {
    sqlRefuse = true;
    return null;
  }
}

/** Indique si la lecture ciblée passe par l'API SQL (pour le diagnostic). */
export const lectureCibleeDisponible = () => !sqlRefuse;

/** Au-delà de huit secondes sans réponse de Grist, on considère que l'accès du widget est mal réglé. */
const DELAI_CONNEXION_MS = 8000;

/** Les abonnés aux changements signalés par Grist (un seul écouteur posé, §DONNEES-TRANSPORT). */
const abonnesGrist = new Set<() => void>();
let ecouteGrist = false;

/**
 * §DONNEES-TRANSPORT-WIDGET — L'implémentation par le widget Grist.
 *
 * « requiredAccess: full » : le widget a besoin de lire et d'écrire tout le document. Si l'accès
 * n'est pas accordé, Grist ne répond tout simplement pas ; d'où le délai et le message explicite.
 */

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
    // Passe qualité (0.82.0) : Grist ne sait pas retirer un écouteur ; je n'en pose donc qu'un, qui prévient
    // les abonnés du moment. Un remontage de l'outil ne double plus les rechargements.
    abonnesGrist.add(rappel);
    if (!ecouteGrist) {
      ecouteGrist = true;
      grist.on("message", (msg: { tableId?: string; dataChange?: boolean }) => {
        if (msg?.tableId && msg.dataChange) for (const r of abonnesGrist) r();
      });
    }
    return () => void abonnesGrist.delete(rappel);
  },
  tableRattachee: () => grist.getSelectedTableIdSync(),
  /*
   * §DONNEES-PIECES-ENVOI — Version 0.21.2 : Grist protège ses écritures contre les requêtes
   * forgées (CSRF) en exigeant, pour un POST, l'en-tête « X-Requested-With » (ou un corps JSON).
   * Sans lui, l'envoi d'un fichier est refusé, et le refus, parti sans en-têtes CORS, n'arrive au
   * widget que sous la forme d'un « Failed to fetch » : aucune pièce jointe ne pouvait être déposée
   * sur grist.numerique.gouv.fr. L'API SQL, elle, envoie du JSON : elle n'était pas touchée.
   */
  async envoyerFichier(fichier) {
    const { token, baseUrl } = await jeton(false);
    const corps = new FormData();
    corps.append("upload", fichier, fichier.name);
    let r: Response;
    try {
      r = await fetch(`${baseUrl}/attachments?auth=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        body: corps,
      });
    } catch {
      throw new Error("Le fichier n'a pas pu être envoyé à Grist (réseau coupé, ou envoi refusé par le serveur). Réessayez dans un instant ; si cela recommence, signalez-le avec « Un avis, un souci ? ».");
    }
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
  async adresseDocument() {
    return (await jeton(true)).baseUrl.replace(/\/+$/, "");
  },
  async lireDepuis(table, colonne, valeur, apresId) {
    const parSql = await lireParSql(table, colonne, valeur, apresId);
    if (parSql) return parSql;
    const toutes = enLignes((await grist.docApi.fetchTable(table)) as TableEnColonnes);
    return toutes.filter((l) => Number(l[colonne]) === valeur && l.id > apresId).sort((a, b) => a.id - b.id);
  },
  async lireFichier(id) {
    const { token, baseUrl } = await jeton(true);
    const r = await fetch(`${baseUrl}/attachments/${id}/download?auth=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`La pièce jointe n'a pas pu être lue (${r.status}).`);
    return r.blob();
  },
};

/**
 * Le transport qu'utilise toute l'application, avec la résilience hors ligne : le widget, ou, dans le
 * logiciel pour Windows, Grist par la clé API (§POSTE-TRANSPORT).
 */
export const transport: TransportResilient = new TransportResilient(__POSTE__ ? transportPoste : transportWidget);
