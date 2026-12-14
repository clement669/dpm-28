/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-COPIE-LOCALE — Version 0.29.12 : une copie des données sur le poste, pour s'ouvrir tout
 * de suite.
 *
 * Au démarrage, l'outil lisait toutes les tables de Grist avant d'afficher quoi que ce soit (« Ouverture
 * de Pilotage DPM… »). Désormais, il garde sur le poste une copie des données telles qu'il les a
 * affichées en dernier ; à l'ouverture suivante (ou après un redémarrage imprévu, §REPRISE), il
 * affiche aussitôt cette copie, relit Grist pendant ce temps, et remplace la copie par les données
 * fraîches dès qu'elles arrivent (une seconde ou deux). Une fine barre en haut de l'écran le dit.
 * Une écriture faite pendant ce court instant attend les données fraîches, puis part normalement.
 *
 * Où et comment :
 *  - dans la base de données du navigateur (IndexedDB), une copie par document Grist ;
 *  - écrite en une seule opération « tout ou rien » : une coupure pendant l'écriture laisse la copie
 *    précédente intacte (on ne tombe jamais sur une copie à moitié écrite) ;
 *  - rafraîchie au plus toutes les deux secondes, et seulement quand les données ont changé ;
 *  - ignorée si elle a plus de sept jours, si elle vient d'une autre version de l'outil, ou si elle
 *    est celle d'une autre personne : l'outil s'ouvre alors comme avant.
 *
 * Rien ne part ailleurs : la copie reste dans le navigateur du poste, comme les modifications gardées
 * pendant une coupure de réseau (§TRANSPORT-RESILIENT). Les messages de la messagerie y sont
 * chiffrés, comme dans Grist. « Effacer les données du site » dans le navigateur la supprime.
 */
import type { Session } from "../grist/session";
import type { Donnees } from "./magasin";

const BASE = "pilotage-dpm-copie";
const MAGASIN = "copies";
const DUREE_MAX_MS = 7 * 24 * 3600_000;
/** Lot G (§POSTE-HORS-LIGNE) : sans réseau, le logiciel pour Windows accepte une copie d'un mois. */
export const DUREE_MAX_HORS_LIGNE_MS = 31 * 24 * 3600_000;
const INTERVALLE_MS = 2000;

export interface Copie {
  /** Le document Grist (adresse de son API). */
  document: string;
  version: string;
  quand: number;
  session: Session;
  donnees: Donnees;
}

const versionOutil = () => (typeof __COMMIT__ === "string" ? `${__VERSION__}+${__COMMIT__}` : "dev");

let base: Promise<IDBDatabase> | null = null;
function ouvrir(): Promise<IDBDatabase> {
  base ??= new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error("base bloquée"));
  });
  base.catch(() => (base = null));
  return base;
}

/** La copie de ce document, si elle est utilisable ; sinon null (jamais d'erreur). */
export async function lireCopie(document: string, maintenant = Date.now(), dureeMax = DUREE_MAX_MS): Promise<Copie | null> {
  try {
    const db = await ouvrir();
    const copie = await new Promise<Copie | undefined>((ok, ko) => {
      const r = db.transaction(MAGASIN, "readonly").objectStore(MAGASIN).get(document);
      r.onsuccess = () => ok(r.result as Copie | undefined);
      r.onerror = () => ko(r.error);
    });
    return copieUtilisable(copie ?? null, document, maintenant, versionOutil(), dureeMax) ? copie! : null;
  } catch {
    return null;
  }
}

/** Fonction pure, testée : la copie est-elle bonne à afficher ? */
export function copieUtilisable(c: Copie | null, document: string, maintenant: number, version = versionOutil(), dureeMax = DUREE_MAX_MS): boolean {
  return Boolean(c && c.document === document && c.version === version && maintenant - c.quand >= 0 && maintenant - c.quand < dureeMax && c.session?.email && c.donnees?.agents);
}

let enCours: { document: string; session: Session; donnees: Donnees } | null = null;
let minuteur = 0;
let derniere = 0;

async function ecrireMaintenant() {
  if (!enCours) return;
  const { document, session, donnees } = enCours;
  enCours = null;
  derniere = Date.now();
  try {
    const db = await ouvrir();
    await new Promise<void>((ok, ko) => {
      const t = db.transaction(MAGASIN, "readwrite");
      t.objectStore(MAGASIN).put({ document, version: versionOutil(), quand: Date.now(), session, donnees } satisfies Copie, document);
      t.oncomplete = () => ok();
      t.onerror = () => ko(t.error);
      t.onabort = () => ko(t.error);
    });
  } catch {
    /* stockage plein ou refusé : l'outil s'ouvrira simplement comme avant */
  }
}

/**
 * Demande l'enregistrement de la copie : au plus une écriture toutes les deux secondes (la dernière
 * demande l'emporte), et tout de suite quand l'onglet se cache ou se ferme.
 */
export function garderCopie(document: string, session: Session, donnees: Donnees) {
  enCours = { document, session, donnees };
  if (minuteur) return;
  const attente = Math.max(0, INTERVALLE_MS - (Date.now() - derniere));
  minuteur = window.setTimeout(() => {
    minuteur = 0;
    void ecrireMaintenant();
  }, attente);
}

if (typeof window !== "undefined") {
  const vite = () => {
    if (!enCours) return;
    window.clearTimeout(minuteur);
    minuteur = 0;
    void ecrireMaintenant();
  };
  window.addEventListener("pagehide", vite);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && vite());
}

/** Oublie la copie d'un document (déconnexion, changement de personne). */
export async function oublierCopie(document: string) {
  try {
    const db = await ouvrir();
    db.transaction(MAGASIN, "readwrite").objectStore(MAGASIN).delete(document);
  } catch {
    /* rien */
  }
}
