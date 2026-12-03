/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-JOURNAL-ERREURS — Le journal des erreurs (lot 9), anonyme : aucune personne n'y figure.
 *
 * Une même erreur (même message, même page, même version) est regroupée sur une seule ligne, avec
 * son nombre d'occurrences. Le journal ne doit jamais provoquer d'erreur lui-même : tout échec y
 * est ignoré en silence, et l'on ne note pas plus de dix erreurs par ouverture, pour qu'une
 * cascade ne remplisse pas le document. Le bruit habituel des navigateurs est écarté d'office.
 */
import { transport } from "../donnees/transport";
import { texte } from "../lib/colonnes";

const MAX_PAR_SESSION = 10;
let notees = 0;
const recentes: { message: string; page: string; quand: string }[] = [];

/** Erreurs sans intérêt (bruit des navigateurs). */
const BRUIT = [/ResizeObserver loop/i, /^Script error\.?$/i, /Non-Error promise rejection captured/i];

export function messageDe(erreur: unknown): string {
  if (erreur instanceof Error) return erreur.message || erreur.name;
  if (typeof erreur === "string") return erreur;
  try {
    return JSON.stringify(erreur);
  } catch {
    return String(erreur);
  }
}

/** Page sans identifiant (« #/dossiers/12 » → « #/dossiers/… ») : regroupe les erreurs semblables. */
export function pageGenerique(hash: string): string {
  return (hash || "#/").replace(/\/\d+(?=\/|$)/g, "/…");
}

export function cleErreur(message: string, page: string, version: string): string {
  let h = 0;
  for (const c of `${message}|${page}|${version}`) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return `e${(h >>> 0).toString(36)}`;
}

/** Dernières erreurs de cette ouverture (jointes aux retours des agents). */
export function erreursRecentes() {
  return [...recentes];
}

/** §TECHNICIEN-JOURNALISER — Note une erreur (regroupée avec ses semblables), sans jamais en provoquer une. */
export async function journaliser(erreur: unknown): Promise<void> {
  try {
    const message = messageDe(erreur).slice(0, 500);
    if (!message || BRUIT.some((b) => b.test(message))) return;
    const page = pageGenerique(window.location.hash);
    recentes.push({ message, page, quand: new Date().toLocaleTimeString("fr-FR") });
    if (recentes.length > 5) recentes.shift();
    if (notees >= MAX_PAR_SESSION) return;
    notees++;
    const version = `${__VERSION__} (${__COMMIT__})`;
    const cle = cleErreur(message, page, version);
    const maintenant = Math.floor(Date.now() / 1000);
    const lignes = await transport.lireTable("Erreurs");
    const existante = lignes.find((l) => texte(l.Cle) === cle);
    const pile = erreur instanceof Error && erreur.stack ? erreur.stack.split("\n").slice(0, 8).join("\n") : "";
    await transport.appliquer([
      existante
        ? ["UpdateRecord", "Erreurs", existante.id, { Derniere: maintenant, Nombre: (Number(existante.Nombre) || 1) + 1 }]
        : ["AddRecord", "Erreurs", null, { Cle: cle, Message: message, Pile: pile, Page: page, Version: version, Navigateur: navigator.userAgent, Premiere: maintenant, Derniere: maintenant, Nombre: 1 }],
    ]);
  } catch {
    /* le journal ne doit jamais gêner l'agent */
  }
}

let installe = false;

export function installerJournal() {
  if (installe) return;
  installe = true;
  window.addEventListener("error", (e) => void journaliser(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => void journaliser(e.reason));
}
