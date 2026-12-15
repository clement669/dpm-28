/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-TRANSPORT — Le second transport (§DONNEES-TRANSPORT) : Grist par la clé API, pour le logiciel
 * du poste. Même interface que celui du widget ; c'est le programme qui fait les appels
 * (§POSTE-PILOTAGE-GRIST), avec la clé rangée dans le coffre de Windows.
 *
 * Une différence de fond : le widget est prévenu par Grist quand la table « Signal » change ; ici
 * personne ne prévient. Je relis donc la ligne de Signal à intervalle régulier (toutes les quatre
 * secondes quand la fenêtre est visible, rien quand elle est réduite) et je préviens l'outil quand
 * elle a bougé : c'est exactement ce que fait Grist pour le widget, à quelques secondes près.
 */
import { enLignes, Ligne, TableEnColonnes } from "../lib/colonnes";
import type { Action, Transport } from "../donnees/transport";
import { ecouter, emettre, grist, gristFichierEnvoyer, gristFichierLire, lireReglages } from "./pont";

/**
 * Lot F (§POSTE-FENETRES) : après une écriture, cette fenêtre prévient les autres, qui relisent aussitôt
 * au lieu d'attendre leur prochain tour de Signal. Chaque fenêtre se reconnaît à un numéro tiré au hasard.
 */
const EVENEMENT_DONNEES = "poste-donnees";
const MOI = Math.random().toString(36).slice(2);
const prevenirLesAutres = () => void emettre(EVENEMENT_DONNEES, { de: MOI }).catch(() => undefined);

/** Intervalle de relecture de Signal, fenêtre visible. */
export const INTERVALLE_SIGNAL_MS = 4000;
const INTERVALLE_CACHE_MS = 30000;

const appel = async <T>(methode: string, chemin: string, corps?: unknown): Promise<T> =>
  JSON.parse(await grist(methode, chemin, corps === undefined ? undefined : JSON.stringify(corps))) as T;

/** Une table du document, en colonnes (le format de fetchTable du widget). */
async function lireTable(table: string): Promise<Ligne[]> {
  return enLignes(await appel<TableEnColonnes>("GET", `tables/${encodeURIComponent(table)}/data`));
}

/** L'empreinte de la ligne de Signal : elle change à chaque écriture de l'outil, par n'importe qui. */
export const empreinteSignal = (lignes: Ligne[]) => JSON.stringify(lignes.map((l) => [l.id, l.Quand, l.Direct]));

let adresse = "";

// La relecture de Signal, partagée par tous les abonnés de la fenêtre (§POSTE-SIGNAL-UNIQUE).
const abonnesSignal = new Set<() => void>();
let minuteurSignal = 0;
let ecouteAutresFenetres = false;
let derniereEmpreinte: string | null = null;
let relectureEnCours = false;
let derniereLecture = 0;
const prevenirAbonnes = () => {
  for (const r of abonnesSignal) r();
};
async function relireSignal() {
  // 0.8.0 (lot C) : fenêtre rangée près de l'horloge ou réduite, la relecture continue, plus calme
  // (toutes les 30 s), pour que les notifications de Windows arrivent quand même (§POSTE-NOTIFICATIONS).
  if (relectureEnCours || (document.visibilityState !== "visible" && Date.now() - derniereLecture < INTERVALLE_CACHE_MS)) return;
  relectureEnCours = true;
  derniereLecture = Date.now();
  try {
    const e = empreinteSignal(await lireTable("Signal"));
    if (derniereEmpreinte !== null && e !== derniereEmpreinte) prevenirAbonnes();
    derniereEmpreinte = e;
  } catch {
    /* réseau coupé ou table absente : on réessaiera au prochain tour */
  } finally {
    relectureEnCours = false;
  }
}

export const transportPoste: Transport = {
  async connecter() {
    const r = await lireReglages();
    if (!r.serveur || !r.document || !r.cle_grist) throw new Error("Les réglages du poste sont incomplets : ouvrez « Réglages du poste ».");
    adresse = `${r.serveur}/api/docs/${r.document}`;
    await this.listerTables();
  },
  async listerTables() {
    const r = await appel<{ tables: { id: string }[] }>("GET", "tables");
    return r.tables.map((t) => t.id);
  },
  lireTable,
  async appliquer(actions: Action[]) {
    const r = await appel<{ retValues: unknown[] }>("POST", "apply", actions);
    prevenirLesAutres();
    return r;
  },
  surChangement(rappel) {
    // Passe qualité (0.82.0, §POSTE-SIGNAL-UNIQUE) : une seule relecture pour toute la fenêtre, quel que soit le
    // nombre d'abonnés ; elle s'arrête quand le dernier se désabonne. Avant, chaque abonnement lançait sa propre
    // relecture, jamais arrêtée : un remontage de l'outil doublait les lectures de Signal et les rechargements.
    abonnesSignal.add(rappel);
    if (!minuteurSignal) {
      void relireSignal();
      minuteurSignal = window.setInterval(() => void relireSignal(), INTERVALLE_SIGNAL_MS);
    }
    if (!ecouteAutresFenetres) {
      ecouteAutresFenetres = true;
      void ecouter<{ de?: string }>(EVENEMENT_DONNEES, (c) => c?.de !== MOI && prevenirAbonnes()).catch(() => (ecouteAutresFenetres = false));
    }
    return () => {
      abonnesSignal.delete(rappel);
      if (abonnesSignal.size === 0) {
        window.clearInterval(minuteurSignal);
        minuteurSignal = 0;
      }
    };
  },
  // L'outil se croit « en direct », comme un widget rattaché à Signal : la relecture ci-dessus en tient lieu.
  tableRattachee: () => "Signal",
  async envoyerFichier(fichier) {
    const ids = JSON.parse(await gristFichierEnvoyer(fichier)) as number[];
    if (!Array.isArray(ids) || !Number(ids[0])) throw new Error("Grist n'a pas renvoyé de numéro de pièce jointe.");
    prevenirLesAutres();
    return Number(ids[0]);
  },
  lireFichier: (id) => gristFichierLire(id),
  async testerFichiers() {
    const r = await appel<{ records?: unknown[] }>("GET", "attachments");
    return r.records?.length ?? 0;
  },
  async adresseDocument() {
    if (!adresse) {
      const r = await lireReglages();
      adresse = `${r.serveur}/api/docs/${r.document}`;
    }
    return adresse;
  },
  async lireDepuis(table, colonne, valeur, apresId) {
    // Les noms viennent du code de l'outil, jamais d'une saisie ; je les vérifie tout de même.
    if (!/^\w+$/.test(table) || !/^\w+$/.test(colonne)) throw new Error("Nom de table ou de colonne illisible.");
    try {
      const r = await appel<{ records?: { fields?: Record<string, unknown> }[] }>("POST", "sql", {
        sql: `SELECT * FROM ${table} WHERE ${colonne} = ? AND id > ? ORDER BY id`,
        args: [valeur, apresId],
      });
      return (r.records ?? []).map((x) => ({ ...(x.fields ?? {}), id: Number(x.fields?.id) }) as Ligne);
    } catch {
      // Comme le widget (§DONNEES-SQL) : si l'API SQL refuse, toute la table, filtrée ici.
      const toutes = await lireTable(table);
      return toutes.filter((l) => Number(l[colonne]) === valeur && l.id > apresId).sort((a, b) => a.id - b.id);
    }
  },
};
