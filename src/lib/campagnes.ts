/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CAMPAGNES — Version 0.91.0 (piste 3 du 15 déc.) : les campagnes auprès des écoles.
 *
 * La division écrit souvent à N écoles ou mairies et attend N réponses (prévisions d'effectifs,
 * enquête de rentrée, structures). Une « campagne » est rattachée à un dossier : elle garde ses
 * destinataires (des fiches de l'annuaire), et pour chacun où l'on en est : réponse reçue, pas
 * encore, relancé (combien de fois, quand). Rien ici ne touche à la page : tout se teste à part
 * (lot091.test.ts).
 *
 * Trois portes mènent à « reçue », et toutes passent par `rattacher` :
 *   - la case cochée à la main ;
 *   - un fichier déposé sur la campagne (le nom de l'école, sa commune ou son UAI dans le nom du
 *     fichier ou dans un courriel .eml suffit : §CAMPAGNES-RECONNAITRE) ;
 *   - demain, la messagerie intégrée, qui n'aura qu'à appeler `reponsesAttenduesDe` pour chaque
 *     courriel reçu (§CAMPAGNES-MESSAGERIE).
 *
 * La relance, elle, est un message par destinataire (`MessageSortant`) que l'on confie à un
 * « canal » (§CAMPAGNES-CANAL) : dans le navigateur, des brouillons .eml à ouvrir dans Thunderbird ; dans le logiciel (0.106.0),
 * l'envoi direct par la messagerie. Les messages se préparent pareil dans les deux cas.
 */
import { etablissementsCites } from "./courrielLu";
import { normaliser } from "./annuaire";
import type { Fiche } from "./annuaire";
import { dateCourte } from "./dates";
import { dateLongue } from "./courriel";
import { Destinataire, fusionner, OptionsFusion, typographie } from "./publipostage";

/** Une campagne, telle que lue dans la table Campagnes. */
export interface Campagne {
  id: number;
  dossier: number;
  titre: string;
  /** Ce que l'on attend des destinataires (une phrase, reprise dans la relance). */
  demande: string;
  /** Date de réponse attendue (secondes, minuit UTC, comme toute date Grist), ou null. */
  echeance: number | null;
  /** Campagne close : elle ne se relance plus et ne compte plus sur la carte du dossier. */
  close: boolean;
  creePar: string;
  creeLe: number | null;
}

/** Un destinataire d'une campagne et sa réponse (table ReponsesCampagnes). */
export interface ReponseCampagne {
  id: number;
  campagne: number;
  /** La clé de la fiche de l'annuaire (« uai:0280001A », « mairie:… »). */
  cle: string;
  /** Le nom de la fiche au moment de l'ajout, gardé pour le jour où elle disparaîtrait de l'annuaire. */
  nom: string;
  /** Quand la réponse est arrivée (secondes), ou null. */
  recueLe: number | null;
  /** Comment on l'a su : « à la main », « fichier », « courriel » (et demain « messagerie »). */
  source: string;
  /** La pièce jointe du dossier qui porte la réponse, ou 0. */
  piece: number;
  relances: number;
  relanceeLe: number | null;
  note: string;
}

export type EtatReponse = "recue" | "relancee" | "attendue";

export const LIBELLES_ETAT: Record<EtatReponse, string> = { recue: "Répondu", relancee: "Relancé", attendue: "Pas encore" };

/** §CAMPAGNES-ETAT — Répondu l'emporte ; sinon relancé dès la première relance ; sinon pas encore. */
export const etatDe = (r: ReponseCampagne): EtatReponse => (r.recueLe ? "recue" : r.relances > 0 ? "relancee" : "attendue");

export interface Avancement {
  total: number;
  recues: number;
  relancees: number;
  attendues: number;
}

export function avancementDe(reponses: ReponseCampagne[]): Avancement {
  const a: Avancement = { total: reponses.length, recues: 0, relancees: 0, attendues: 0 };
  for (const r of reponses) {
    const e = etatDe(r);
    if (e === "recue") a.recues++;
    else if (e === "relancee") a.relancees++;
    else a.attendues++;
  }
  return a;
}

export const reponsesDe = (c: Campagne | number, reponses: ReponseCampagne[]) => {
  const id = typeof c === "number" ? c : c.id;
  return reponses.filter((r) => r.campagne === id);
};

/** « 38 / 50 réponses » : le résumé d'une campagne, pour sa carte et celle du dossier. */
export function resumeAvancement(a: Avancement): string {
  return `${a.recues} / ${a.total} réponse${a.total > 1 ? "s" : ""}`;
}

/**
 * §CAMPAGNES-DOSSIER — L'avancement des campagnes ouvertes d'un dossier, additionnées (pour sa carte).
 * Null s'il n'en a pas.
 */
export function avancementDuDossier(dossier: number, campagnes: Campagne[], reponses: ReponseCampagne[]): (Avancement & { campagnes: number }) | null {
  const ouvertes = campagnes.filter((c) => c.dossier === dossier && !c.close);
  if (!ouvertes.length) return null;
  const ids = new Set(ouvertes.map((c) => c.id));
  return { ...avancementDe(reponses.filter((r) => ids.has(r.campagne))), campagnes: ouvertes.length };
}

/** Ordre d'affichage : ceux qui n'ont pas répondu d'abord (pas encore, puis relancés), puis par commune et nom. */
export function trierReponses(reponses: ReponseCampagne[], fiches: Map<string, Fiche>): ReponseCampagne[] {
  const rang: Record<EtatReponse, number> = { attendue: 0, relancee: 1, recue: 2 };
  const commune = (r: ReponseCampagne) => fiches.get(r.cle)?.commune ?? "";
  return [...reponses].sort((a, b) => rang[etatDe(a)] - rang[etatDe(b)] || commune(a).localeCompare(commune(b), "fr") || a.nom.localeCompare(b.nom, "fr"));
}

/**
 * §CAMPAGNES-AJOUT — Les lignes à créer pour des destinataires choisis : une par fiche, sans doublon
 * avec ceux déjà dans la campagne.
 */
export function nouveauxDestinataires(choisis: Fiche[], deja: ReponseCampagne[]): Fiche[] {
  const vus = new Set(deja.map((r) => r.cle));
  const sortie: Fiche[] = [];
  for (const f of choisis) {
    if (vus.has(f.cle)) continue;
    vus.add(f.cle);
    sortie.push(f);
  }
  return sortie;
}

// ---------------------------------------------------------------------------------------------
// Reconnaître une réponse

/** Ce qu'on sait d'une réponse arrivée : le nom du fichier, et pour un courriel, l'expéditeur, l'objet, le texte. */
export interface IndicesReponse {
  nomFichier?: string;
  de?: string;
  objet?: string;
  texte?: string;
}

export interface Reconnaissance {
  reponse: ReponseCampagne;
  /** Pourquoi : « adresse de l'expéditeur », « numéro UAI ou nom de l'établissement », « commune ». */
  raison: string;
}

/** Les adresses électroniques d'un texte (« Jeanne <ce.0280001a@ac-orleans-tours.fr> »), en minuscules. */
export const adressesDe = (s: string) => [...s.toLowerCase().matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g)].map((m) => m[0]);

/**
 * §CAMPAGNES-RECONNAITRE — À quel destinataire de la campagne revient une réponse ? Dans l'ordre :
 *   1. l'adresse de l'expéditeur est celle de la fiche (la plus sûre) ;
 *   2. le numéro UAI, ou le nom complet de l'établissement (§COURRIEL-CITES, la règle du dépôt de
 *      courriel), dans le nom du fichier, l'objet ou le texte ;
 *   3. le nom de la commune, quand un seul destinataire de la campagne y est (« Réponse Lucé.xlsx »).
 * On ne cherche que parmi les destinataires de la campagne : 50 écoles se confondent bien moins que
 * les 400 de l'annuaire. Plusieurs candidats à la même étape : on ne choisit pas, on demande (liste
 * vide renvoyée, l'écran propose de choisir à la main).
 */
export function reconnaitre(indices: IndicesReponse, reponses: ReponseCampagne[], fiches: Map<string, Fiche>): Reconnaissance | null {
  const avecFiche = reponses.map((r) => ({ r, f: fiches.get(r.cle) })).filter((x): x is { r: ReponseCampagne; f: Fiche } => Boolean(x.f));
  // 1. L'expéditeur.
  const expediteur = adressesDe(indices.de ?? "");
  if (expediteur.length) {
    const parAdresse = avecFiche.filter((x) => x.f.courriel && expediteur.includes(x.f.courriel.toLowerCase()));
    if (parAdresse.length === 1) return { reponse: parAdresse[0].r, raison: "l'adresse de l'expéditeur" };
  }
  // 2. L'UAI ou le nom complet. Les tirets bas et points des noms de fichiers deviennent des espaces.
  const nomFichier = (indices.nomFichier ?? "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_.]+/g, " ");
  const texte = [nomFichier, indices.objet ?? "", indices.texte ?? ""].join("\n");
  const cites = etablissementsCites(texte, avecFiche.map((x) => x.f));
  if (cites.length === 1) return { reponse: avecFiche.find((x) => x.f.cle === cites[0].cle)!.r, raison: "le numéro UAI ou le nom de l'établissement" };
  if (cites.length > 1) return null;
  // 3. La commune, seulement dans le nom du fichier et l'objet (un texte de courriel cite trop de lieux).
  const court = ` ${normaliser([nomFichier, indices.objet ?? ""].join(" "))} `;
  const parCommune = avecFiche.filter((x) => x.f.commune && court.includes(` ${normaliser(x.f.commune)} `));
  if (parCommune.length === 1) return { reponse: parCommune[0].r, raison: "la commune" };
  return null;
}

/**
 * §CAMPAGNES-MESSAGERIE — Le point de branchement de la future messagerie intégrée : pour un
 * courriel reçu, les réponses encore attendues qu'il pourrait clore, dans les campagnes ouvertes.
 * La messagerie proposera alors « Marquer comme réponse à “Enquête de rentrée” » (jamais sans
 * l'accord de l'agent). Quand plusieurs campagnes attendent le même expéditeur, celle dont le titre
 * figure dans l'objet passe devant (« RE: Enquête de rentrée »).
 */
export function reponsesAttenduesDe(
  courriel: { de: string; objet: string; texte?: string; pieces?: string[] },
  campagnes: Campagne[],
  reponses: ReponseCampagne[],
  fiches: Map<string, Fiche>,
): { campagne: Campagne; reconnaissance: Reconnaissance }[] {
  const objet = ` ${normaliser(courriel.objet)} `;
  const trouves: { campagne: Campagne; reconnaissance: Reconnaissance; titreCite: boolean }[] = [];
  for (const c of campagnes) {
    if (c.close) continue;
    const attendues = reponsesDe(c, reponses).filter((r) => !r.recueLe);
    const r = reconnaitre({ de: courriel.de, objet: courriel.objet, texte: courriel.texte, nomFichier: (courriel.pieces ?? []).join(" ") }, attendues, fiches);
    if (r) trouves.push({ campagne: c, reconnaissance: r, titreCite: objet.includes(` ${normaliser(c.titre)} `) });
  }
  return trouves.sort((a, b) => Number(b.titreCite) - Number(a.titreCite)).map(({ campagne, reconnaissance }) => ({ campagne, reconnaissance }));
}

/** Les valeurs Grist qui marquent une réponse reçue (ou l'annulent). */
export function valeursReception(recue: boolean, source: string, quand: number, piece = 0): Record<string, unknown> {
  return recue ? { RecueLe: quand, Source: source, ...(piece ? { Piece: piece } : {}) } : { RecueLe: null, Source: "", Piece: 0 };
}

// ---------------------------------------------------------------------------------------------
// La relance

/** §CAMPAGNES-CANAL — Un message prêt à partir, quel que soit le canal. */
export interface MessageSortant {
  /** La réponse (le destinataire) que ce message relance. */
  reponse: number;
  a: string[];
  objet: string;
  corps: string;
  nom: string;
}

/**
 * Un canal d'envoi. Aujourd'hui « brouillons .eml » (l'agent ouvre chaque brouillon dans
 * Thunderbird, relit et envoie) ; demain la messagerie intégrée, qui enverra elle-même. Le canal dit
 * quels messages sont partis (ou préparés) : seuls ceux-là sont comptés comme relancés.
 */
export interface CanalEnvoi {
  nom: string;
  /** Envoie ou prépare les messages ; rend les identifiants des réponses relancées. */
  envoyer(messages: MessageSortant[]): Promise<number[]>;
}

export interface ModeleRelance {
  objet: string;
  corps: string;
}

/** §CAMPAGNES-RELANCE-MODELE — Le message de relance proposé, à relire et modifier avant l'envoi. */
export function modeleRelance(c: Campagne, jour: number, deja = false): ModeleRelance {
  const echeance = c.echeance ? dateLongue(c.echeance, jour) : "";
  const passee = c.echeance !== null && c.echeance < jour;
  const demande = c.demande.trim() ? ` (${c.demande.trim().replace(/[.\s]+$/, "")})` : "";
  const delai = echeance && !passee ? "d'ici là" : "dès que possible";
  return {
    objet: `${deja ? "Nouvelle relance" : "Relance"} : ${c.titre}`,
    corps: [
      "«Formule d'appel»,",
      "",
      `Sauf erreur de ma part, je n'ai pas encore reçu votre réponse à « ${c.titre} »${demande}${echeance ? `, attendue pour le ${echeance}` : ""}. Pourriez-vous me la faire parvenir ${delai} ?`,
      "",
      "Si vous l'avez déjà envoyée, je vous remercie de ne pas tenir compte de ce message.",
      "",
      "Bien cordialement,",
      "",
      "«Mon nom complet»",
      "«Ma fonction»",
      "«Mon téléphone»",
    ].join("\n"),
  };
}

/** Les messages de relance, un par destinataire ayant une adresse ; les autres sont rendus à part. */
export function messagesRelance(
  modele: ModeleRelance,
  aRelancer: { reponse: ReponseCampagne; destinataire: Destinataire }[],
  options: OptionsFusion,
): { messages: MessageSortant[]; sansAdresse: ReponseCampagne[] } {
  const messages: MessageSortant[] = [];
  const sansAdresse: ReponseCampagne[] = [];
  for (const { reponse, destinataire } of aRelancer) {
    const adresse = destinataire.fiche.courriel.trim();
    if (!adresse) {
      sansAdresse.push(reponse);
      continue;
    }
    messages.push({
      reponse: reponse.id,
      a: [adresse],
      objet: typographie(fusionner(modele.objet, destinataire, options).trim()),
      // Une ligne de signature vide (pas de téléphone connu) ne laisse pas de trou.
      corps: typographie(fusionner(modele.corps, destinataire, options)).replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "\n"),
      nom: destinataire.fiche.nom,
    });
  }
  return { messages, sansAdresse };
}

/** Les valeurs Grist d'une réponse relancée. */
export const valeursRelance = (r: ReponseCampagne, quand: number) => ({ Relances: r.relances + 1, RelanceeLe: quand });

/** « relancé 2 fois, le 12 déc. » */
export function texteRelances(r: ReponseCampagne, jour: number): string {
  if (!r.relances) return "";
  const quand = r.relanceeLe ? `, le ${dateCourte(Math.floor(r.relanceeLe / 86400) * 86400, jour)}` : "";
  return r.relances > 1 ? `relancé ${r.relances} fois${quand}` : `relancé${quand}`;
}

// ---------------------------------------------------------------------------------------------
// Lecture des lignes Grist

type LigneGrist = { id: number } & Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const txt = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const refDe = (v: unknown) => (typeof v === "number" ? v : 0);

export const versCampagne = (l: LigneGrist): Campagne => ({
  id: l.id,
  dossier: refDe(l.Dossier),
  titre: txt(l.Titre),
  demande: txt(l.Demande),
  echeance: num(l.Echeance),
  close: l.Close === true,
  creePar: txt(l.CreePar),
  creeLe: num(l.CreeLe),
});

export const versReponseCampagne = (l: LigneGrist): ReponseCampagne => ({
  id: l.id,
  campagne: refDe(l.Campagne),
  cle: txt(l.Cle),
  nom: txt(l.Nom),
  recueLe: num(l.RecueLe) || null,
  source: txt(l.Source),
  piece: refDe(l.Piece),
  relances: num(l.Relances) ?? 0,
  relanceeLe: num(l.RelanceeLe) || null,
  note: txt(l.Note),
});
