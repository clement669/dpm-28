/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPRENDRE — Lot J (0.62.0) : la zone « Reprendre », au-dessus des tuiles de l'accueil.
 *
 * Quatre cartes au plus, et seulement celles qui ont quelque chose d'utile à proposer :
 *  - le dernier document que j'ai modifié (pas s'il est parti : son courrier est « Envoyé » ou
 *    « Annulé » au registre) ;
 *  - le dernier dossier que j'ai ouvert, s'il n'est ni terminé ni archivé ;
 *  - la dernière page où j'étais, à l'état exact : la carte avec sa vue (centre, zoom, couches,
 *    sélection), ailleurs le défilement et le texte du champ en cours (une recherche dans
 *    l'annuaire, par exemple). Je reprends le format des instantanés de la reprise après
 *    redémarrage (§REPRISE), gardé ici sur la durée ;
 *  - une suggestion : un dossier dont je suis responsable ou contributeur, en retard ou à échéance
 *    dans les deux jours. Elle dit pourquoi.
 *
 * Pour ne jamais devenir pesant (§REPRENDRE-REFUS) : chaque carte se ferme d'un geste (« Pas
 * maintenant ») et ne revient pas tant qu'elle propose la même chose ; fermée trois fois de suite,
 * une sorte de carte se tait trente jours. Ouvrir une carte remet son compteur à zéro.
 *
 * Tout reste sur le poste (localStorage), par personne ; rien ne part vers Grist.
 */
import type { Dossier } from "../donnees/modele";
import type { Procedure } from "./procedures";
import type { EntreeRegistre } from "./registre";
import type { Instantane } from "./reprise";
import { echeanceRelative, joursEntre } from "./dates";
import { estClos } from "./referentiels";

export type Genre = "document" | "dossier" | "page" | "suggestion";

export interface PageNotee {
  instantane: Instantane;
  /** L'adresse qui rouvre la page à l'identique (la vue de la carte y est encodée). */
  lien: string;
  titre: string;
  detail: string;
  icone: string;
}

export interface Refus {
  /** Ce que proposait la carte fermée (elle ne revient pas tant qu'elle propose la même chose). */
  cle: string;
  /** Fermetures de suite. */
  fois: number;
  /** Silence jusqu'à… (ms). */
  jusqua: number;
}

/** Lot K : les derniers endroits visités, pour « Récents » dans « Rechercher partout ». */
export interface Visite {
  lien: string;
  titre: string;
  icone: string;
  quand: number;
}

/** Ajoute un endroit en tête des récents (sans doublon, huit au plus). */
export function ajouterVisite(recents: Visite[] | undefined, v: Visite): Visite[] {
  return [v, ...(recents ?? []).filter((r) => r.lien !== v.lien)].slice(0, 8);
}

export interface Journal {
  page?: PageNotee;
  recents?: Visite[];
  dossier?: { id: number; quand: number };
  refus: Partial<Record<Genre, Refus>>;
}

export interface Carte {
  genre: Genre;
  cle: string;
  /** Le petit titre de la carte (« Dernier document »…). */
  sur: string;
  titre: string;
  detail: string;
  icone: string;
  lien: string;
  page?: PageNotee;
}

export const SILENCE_MS = 30 * 86400_000;
export const REFUS_AVANT_SILENCE = 3;
/** Au-delà, une page ou un dossier ne sont plus « en cours ». */
const FRAICHEUR_PAGE_MS = 7 * 86400_000;
const FRAICHEUR_DOSSIER_MS = 14 * 86400_000;
const FRAICHEUR_DOCUMENT_S = 30 * 86400;
/** La suggestion : en retard, ou à échéance dans ce nombre de jours au plus. */
export const SUGGESTION_JOURS = 2;

const cle = (email: string) => `pilotage-dpm:reprendre:${email.toLowerCase()}`;

export function lireJournal(email: string): Journal {
  try {
    const v = JSON.parse(localStorage.getItem(cle(email)) ?? "null") as Journal | null;
    return v && typeof v === "object" ? { ...v, refus: v.refus ?? {} } : { refus: {} };
  } catch {
    return { refus: {} };
  }
}

export function ecrireJournal(email: string, j: Journal): void {
  try {
    localStorage.setItem(cle(email), JSON.stringify(j));
  } catch {
    /* sans stockage : la zone reste vide */
  }
}

/** Le courrier d'un document est parti (ou abandonné) : le document n'est plus « à reprendre ». */
export function documentParti(p: Pick<Procedure, "contenu">, registre: Pick<EntreeRegistre, "id" | "etat">[]): boolean {
  const n = /"registre"\s*:\s*(\d+)/.exec(p.contenu ?? "");
  if (!n || Number(n[1]) <= 0) return false;
  const e = registre.find((x) => x.id === Number(n[1]));
  return Boolean(e && (e.etat === "Envoyé" || e.etat === "Annulé"));
}

/** « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours ». */
export function ilYA(ms: number, maintenant: number): string {
  const s = Math.max(0, Math.round((maintenant - ms) / 1000));
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  const j = Math.round(s / 86400);
  return j === 1 ? "hier" : `il y a ${j} jours`;
}

/** Une carte se montre-t-elle encore ? (pas fermée pour ce qu'elle propose, pas de silence en cours) */
export function carteVisible(c: Pick<Carte, "genre" | "cle">, j: Journal, maintenant: number): boolean {
  const r = j.refus[c.genre];
  if (!r) return true;
  if (r.jusqua > maintenant) return false;
  return r.cle !== c.cle;
}

/** « Pas maintenant » : la carte se ferme ; trois fois de suite, sa sorte se tait trente jours. */
export function refuser(j: Journal, c: Pick<Carte, "genre" | "cle">, maintenant: number): Journal {
  const avant = j.refus[c.genre];
  const fois = (avant && avant.jusqua <= maintenant ? avant.fois : 0) + 1;
  const silence = fois >= REFUS_AVANT_SILENCE;
  return { ...j, refus: { ...j.refus, [c.genre]: { cle: c.cle, fois: silence ? 0 : fois, jusqua: silence ? maintenant + SILENCE_MS : 0 } } };
}

/** Ouvrir une carte : elle a servi, son compteur de refus repart de zéro. */
export function accepter(j: Journal, genre: Genre): Journal {
  if (!j.refus[genre]) return j;
  const refus = { ...j.refus };
  delete refus[genre];
  return { ...j, refus };
}

export interface Contexte {
  journal: Journal;
  moi: { id: number; email: string };
  dossiers: Dossier[];
  procedures: Procedure[];
  registre: Pick<EntreeRegistre, "id" | "etat">[];
  /** Le jour (secondes, minuit UTC, comme les échéances). */
  jour: number;
  maintenant: number;
}

/** §REPRENDRE-CHOIX — Les cartes à montrer, dans l'ordre : document, dossier, page, suggestion. */
export function choisirCartes(x: Contexte): Carte[] {
  const cartes: Carte[] = [];
  const email = x.moi.email.toLowerCase();

  const doc = x.procedures
    .filter((p) => p.nature === "Document" && !p.archivee && p.modifieePar.toLowerCase() === email && p.modifieeLe * 1000 > x.maintenant - FRAICHEUR_DOCUMENT_S * 1000 && !documentParti(p, x.registre))
    .sort((a, b) => b.modifieeLe - a.modifieeLe)[0];
  if (doc)
    cartes.push({ genre: "document", cle: `document:${doc.id}`, sur: "Dernier document", titre: doc.titre || "Document sans titre", detail: `Modifié ${ilYA(doc.modifieeLe * 1000, x.maintenant)}`, icone: "fr-icon-article-line", lien: `#/documents/${doc.id}` });

  const ouvert = x.journal.dossier && x.journal.dossier.quand > x.maintenant - FRAICHEUR_DOSSIER_MS ? x.dossiers.find((d) => d.id === x.journal.dossier!.id && !d.archive && !estClos(d.avancement)) : undefined;
  if (ouvert) {
    const quand = ouvert.echeance !== null && !estClos(ouvert.avancement) ? ` · échéance ${echeanceRelative(ouvert.echeance, x.jour)}` : "";
    cartes.push({ genre: "dossier", cle: `dossier:${ouvert.id}`, sur: "Dernier dossier", titre: ouvert.titre, detail: `${ouvert.avancement || "Ouvert"}${quand}`, icone: "fr-icon-folder-2-line", lien: `#/dossiers/${ouvert.id}` });
  }

  const page = x.journal.page && x.journal.page.instantane.quand > x.maintenant - FRAICHEUR_PAGE_MS ? x.journal.page : undefined;
  // Une page qui mène déjà au document ou au dossier proposés ferait doublon.
  if (page && !cartes.some((c) => c.lien === page.lien || page.lien.startsWith(`${c.lien}/`)))
    cartes.push({ genre: "page", cle: `page:${page.lien}`, sur: "Là où vous étiez", titre: page.titre, detail: [page.detail, page.instantane.champ?.valeur ? `« ${page.instantane.champ.valeur.slice(0, 40)} »` : "", ilYA(page.instantane.quand, x.maintenant)].filter(Boolean).join(" · "), icone: page.icone, lien: page.lien, page });

  const urgent = x.dossiers
    .filter((d) => !d.archive && !estClos(d.avancement) && d.echeance !== null && (d.responsable === x.moi.id || d.contributeurs.includes(x.moi.id)) && joursEntre(x.jour, d.echeance) <= SUGGESTION_JOURS)
    .filter((d) => d.id !== ouvert?.id)
    .sort((a, b) => (a.echeance ?? 0) - (b.echeance ?? 0))[0];
  if (urgent) {
    const n = joursEntre(x.jour, urgent.echeance!);
    const pourquoi = n < 0 ? `En retard : échéance ${echeanceRelative(urgent.echeance!, x.jour)}` : `Échéance ${echeanceRelative(urgent.echeance!, x.jour)}`;
    cartes.push({ genre: "suggestion", cle: `suggestion:${urgent.id}:${urgent.echeance}`, sur: "À ne pas laisser filer", titre: urgent.titre, detail: pourquoi, icone: "fr-icon-timer-line", lien: `#/dossiers/${urgent.id}` });
  }

  return cartes.filter((c) => carteVisible(c, x.journal, x.maintenant)).slice(0, 4);
}
