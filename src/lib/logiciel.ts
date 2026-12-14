/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGICIEL-PROPOSER — Lot H (0.66.0) : proposer le logiciel pour Windows depuis le navigateur.
 *
 * Une page web ne peut pas savoir si un logiciel est installé sur le poste. Deux signaux s'y emploient,
 * rangés dans les réglages de l'agent (Grist) :
 *  - le signal de vie : à chaque ouverture (au plus deux fois par jour), le logiciel note son code
 *    d'appareil, sa version et la date. Muet depuis 60 jours, il est tenu pour absent ;
 *  - l'appairage, fait une fois (idée de Clément) : le logiciel ouvre l'outil dans le navigateur et
 *    marque sa demande ; le navigateur, sur ce poste, propose « Relier » et garde le code (stockage
 *    local). Il sait dès lors que le logiciel est là.
 *
 * Ce qu'on propose (navigateur, Windows seulement, jamais sur mobile) :
 *  - jamais téléchargé sur cet appareil : une fenêtre au lancement (Télécharger, Plus tard : 7 jours,
 *    Ne plus me demander) et le bouton de la barre ;
 *  - téléchargé, mais logiciel absent : le bouton de la barre seul, animé avec discrétion ;
 *  - logiciel présent : rien.
 */

export interface LogicielPoste {
  /** Code de l'appareil, tiré au hasard par le logiciel et gardé sur le poste. */
  code: string;
  /** Dernière ouverture (ms). */
  vu: number;
  version: string;
  /** Demande d'appairage en cours (ms), 0 sinon. */
  appairage: number;
}

export const ABSENT_APRES_MS = 60 * 86400_000;
export const PLUS_TARD_MS = 7 * 86400_000;
export const APPAIRAGE_VALABLE_MS = 15 * 60_000;
/** Le signal de vie ne s'écrit pas plus souvent. */
export const SIGNAL_TOUS_LES_MS = 12 * 3600_000;

/** L'installeur de la dernière version, sous un nom fixe (publié par la CI, §POSTE-PILOTAGE-CI). */
export const LIEN_INSTALLEUR = "https://github.com/clement669/dpm-28/releases/latest/download/Pilotage-DPM-setup.exe";

/** §LOGICIEL-COPIE-GRIST — La copie de l'installeur dans Grist (Configuration « InstalleurLogiciel »). */
export interface CopieInstalleur {
  version: string;
  /** Ligne de PiecesJointes qui la retient (sans dossier). */
  piece: number;
  /** Numéro de la pièce jointe de Grist. */
  fichier: number;
}
export const CLE_COPIE_INSTALLEUR = "InstalleurLogiciel";

export function lireCopieInstalleur(valeur: string | undefined): CopieInstalleur | null {
  try {
    const v = JSON.parse(valeur || "null") as Partial<CopieInstalleur> | null;
    return v && typeof v.version === "string" && Number(v.fichier) > 0 ? { version: v.version, piece: Number(v.piece) || 0, fichier: Number(v.fichier) } : null;
  } catch {
    return null;
  }
}

export function lireLogiciels(v: unknown): LogicielPoste[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object" && typeof (x as { code?: unknown }).code === "string")
    .map((x) => ({ code: String(x.code), vu: Number(x.vu) || 0, version: String(x.version ?? ""), appairage: Number(x.appairage) || 0 }))
    .slice(0, 10);
}

/** Le logiciel note son passage (ajouté s'il manque ; les postes muets depuis un an sont oubliés). */
export function noterPassage(liste: LogicielPoste[], code: string, version: string, maintenant: number, appairage?: number): LogicielPoste[] {
  const avant = liste.find((x) => x.code === code);
  const moi: LogicielPoste = { code, version, vu: maintenant, appairage: appairage ?? avant?.appairage ?? 0 };
  return [moi, ...liste.filter((x) => x.code !== code && x.vu > maintenant - 365 * 86400_000)];
}

/** Faut-il écrire le signal de vie ? (première fois, version changée, ou plus de douze heures) */
export function signalAEcrire(liste: LogicielPoste[], code: string, version: string, maintenant: number): boolean {
  const x = liste.find((l) => l.code === code);
  return !x || x.version !== version || x.vu < maintenant - SIGNAL_TOUS_LES_MS;
}

export type EtatLogiciel = "present" | "telecharge" | "jamais";

export interface Appareil {
  /** Code du logiciel relié à ce navigateur. */
  code: string;
  /** Date du dernier téléchargement depuis ce navigateur (ms), 0 si jamais. */
  telecharge: number;
  /** « Plus tard » : pas de fenêtre avant… (ms). */
  plusTard: number;
  /** « Ne plus me demander sur cet appareil ». */
  nePlus: boolean;
}

export function etatLogiciel(a: Appareil, liste: LogicielPoste[], maintenant: number): EtatLogiciel {
  const relie = a.code ? liste.find((x) => x.code === a.code) : undefined;
  if (relie && relie.vu > maintenant - ABSENT_APRES_MS) return "present";
  return a.telecharge > 0 ? "telecharge" : "jamais";
}

export function fenetreAuLancement(a: Appareil, liste: LogicielPoste[], maintenant: number): boolean {
  return etatLogiciel(a, liste, maintenant) === "jamais" && !a.nePlus && a.plusTard <= maintenant;
}

/** Une demande d'appairage récente, d'un logiciel qui n'est pas déjà relié à ce navigateur. */
export function appairageEnAttente(a: Appareil, liste: LogicielPoste[], maintenant: number): LogicielPoste | undefined {
  return liste.find((x) => x.appairage > maintenant - APPAIRAGE_VALABLE_MS && x.code !== a.code);
}

/** Proposer le logiciel ici ? Navigateur d'un ordinateur Windows, jamais un téléphone ni une tablette. */
export function appareilConcerne(userAgent: string, pointsTactiles: number): boolean {
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(userAgent)) return false;
  if (/Macintosh/i.test(userAgent) && pointsTactiles > 1) return false;
  return /Windows/i.test(userAgent);
}

const CLE_APPAREIL = "pilotage-dpm:logiciel:appareil";

export function lireAppareil(): Appareil {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_APPAREIL) ?? "{}") as Partial<Appareil>;
    return { code: String(v.code ?? ""), telecharge: Number(v.telecharge) || 0, plusTard: Number(v.plusTard) || 0, nePlus: v.nePlus === true };
  } catch {
    return { code: "", telecharge: 0, plusTard: 0, nePlus: false };
  }
}

export function ecrireAppareil(a: Appareil): void {
  try {
    localStorage.setItem(CLE_APPAREIL, JSON.stringify(a));
  } catch {
    /* sans stockage : la proposition revient à chaque ouverture, rien de plus */
  }
}

/**
 * §LOGICIEL-LIEN — Le lien « Ouvrir dans le logiciel » (§POSTE-LIEN-PROFOND) : la page à ouvrir et, pour un
 * logiciel pas encore réglé, l'adresse du document. Jamais de clé. Le logiciel ne garde que ce qui vient de
 * grist.numerique.gouv.fr, et en caractères simples.
 */
export function lienLogiciel(page: string, document?: string): string {
  const p = new URLSearchParams();
  p.set("page", page.startsWith("#/") ? page : "#/");
  if (document) p.set("doc", document);
  return `pilotage-dpm://ouvrir?${p.toString()}`;
}
