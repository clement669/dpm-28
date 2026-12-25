/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES — La bibliothèque de procédures : ce que fait la division, écrit une fois, à plusieurs.
 *
 * Tout le monde peut modifier une procédure. Une procédure nouvelle est soumise au chef de bureau et
 * au chef de division ; le bouton « Procédure validée par la hiérarchie » est ouvert à toute
 * l'équipe : il constate un accord donné de vive voix, il ne contrôle rien. L'outil note qui l'a
 * cliqué, quand, et sur quelle version ; une modification ultérieure n'annule pas la validation,
 * elle se signale (« modifiée depuis sa validation »), et la version validée reste consultable.
 *
 * §PROCEDURES-JOURNAL — L'édition à plusieurs en direct. Chaque modification d'un texte est une
 * suite de petites « étapes » (insérer ici, supprimer là), au format de ProseMirror, l'éditeur de
 * l'outil. Chaque poste les écrit dans la table EtapesProcedures, une ligne par envoi, avec la
 * version du texte sur laquelle elles ont été faites (« Base »). Il n'y a pas de serveur pour
 * arbitrer : l'ordre des lignes dans Grist en tient lieu. Une ligne est retenue si sa base est
 * exactement la version atteinte par les lignes retenues avant elle ; sinon elle est écartée, et
 * son auteur, prévenu par la relecture, renvoie ses étapes recalées sur le texte du moment. Tous
 * les postes appliquent la même règle aux mêmes lignes : tous voient le même texte. Rien n'est
 * jamais perdu, rien n'est jamais écrasé.
 *
 * Pour ne pas relire tout le journal à l'ouverture, la ligne de la procédure garde une photo du
 * texte (Contenu), sa version, et le numéro de la dernière ligne du journal qu'elle contient
 * (Marque). Le journal, lui, n'est jamais effacé : il fait l'historique, et permet de revoir le
 * texte tel qu'il était à n'importe quel moment, la version validée comprise.
 */
import type { Agent } from "./agents";
import { estChefDivision, estCheffeBureau, normaliserEmail } from "./agents";

export const BUREAUX_PROCEDURE = ["1D", "2D", "Division"] as const;
export type BureauProcedure = (typeof BUREAUX_PROCEDURE)[number];
export const LIBELLES_BUREAU: Record<BureauProcedure, string> = { "1D": "Bureau 1D", "2D": "Bureau 2D", Division: "Toute la division" };

/**
 * §PROCEDURES-NATURES — Version 0.20.3 : la même table, le même éditeur, deux usages. Une procédure
 * a un bureau et passe par la validation de la hiérarchie ; un document est un simple écrit de
 * travail (compte rendu, note, ordre du jour…), rédigé à plusieurs, sans validation.
 */
export const NATURES_ECRIT = ["Procédure", "Document"] as const;
export type NatureEcrit = (typeof NATURES_ECRIT)[number];

export interface Validation {
  /** Secondes. */
  le: number;
  par: string;
  version: number;
}

export interface Procedure {
  id: number;
  /** « Procédure » (avec validation) ou « Document » (0.20.3). Les lignes d'avant la 0.20.3 sont des procédures. */
  nature: NatureEcrit;
  titre: string;
  resume: string;
  bureau: BureauProcedure;
  /** Photo du texte (JSON ProseMirror), à la version `version`. */
  contenu: string;
  /** Texte brut de la photo, pour la recherche. */
  texte: string;
  version: number;
  /** Dernière ligne du journal contenue dans la photo. */
  marque: number;
  validations: Validation[];
  creePar: string;
  creeLe: number;
  modifieePar: string;
  modifieeLe: number;
  archivee: boolean;
}

export type StatutProcedure = "À valider" | "Validée" | "Modifiée depuis sa validation";

/** La dernière validation, s'il y en a une. */
export function derniereValidation(p: Procedure): Validation | undefined {
  return p.validations.length ? p.validations[p.validations.length - 1] : undefined;
}

export function statutProcedure(p: Procedure): StatutProcedure {
  const v = derniereValidation(p);
  if (!v) return "À valider";
  return p.version > v.version ? "Modifiée depuis sa validation" : "Validée";
}

export function lireValidations(json: string): Validation[] {
  try {
    const v = JSON.parse(json || "[]") as Validation[];
    return Array.isArray(v) ? v.filter((x) => x && typeof x.le === "number" && typeof x.version === "number") : [];
  } catch {
    return [];
  }
}

/** Qui reçoit la demande de validation d'une procédure nouvelle : le chef du bureau, et le chef de division. */
export function destinatairesValidation(bureau: BureauProcedure, agents: Agent[], moi?: Agent): Agent[] {
  const actifs = agents.filter((a) => a.actif && a.id !== moi?.id);
  const chefsBureau = bureau === "Division" ? [] : actifs.filter((a) => estCheffeBureau(a) && a.bureaux.includes(bureau));
  return [...chefsBureau, ...actifs.filter(estChefDivision)];
}

/* ------------------------------------------------------------------------------------------------
 * §PROCEDURES-PLIER — La règle commune à tous les postes.
 * --------------------------------------------------------------------------------------------- */

export interface LigneJournal {
  id: number;
  procedure: number;
  base: number;
  /** Étapes ProseMirror, au format JSON. */
  etapes: unknown[];
  client: string;
  auteur: string;
  /** Secondes. */
  moment: number;
}

export function versLigneJournal(l: Record<string, unknown>): LigneJournal {
  let etapes: unknown[] = [];
  try {
    const e = JSON.parse(String(l.Etapes ?? "[]"));
    if (Array.isArray(e)) etapes = e;
  } catch {
    /* ligne illisible : aucune étape */
  }
  return {
    id: Number(l.id),
    procedure: Number(l.Procedure) || 0,
    base: Number(l.Base) || 0,
    etapes,
    client: String(l.Client ?? ""),
    auteur: String(l.Auteur ?? ""),
    moment: Number(l.Moment) || 0,
  };
}

export interface Pliage {
  /** Lignes retenues, dans l'ordre, avec la version à laquelle chacune commence. */
  retenues: { ligne: LigneJournal; debut: number }[];
  /** Lignes écartées (base dépassée) : leurs étapes seront renvoyées par leur auteur. */
  ecartees: LigneJournal[];
  /** Version atteinte. */
  version: number;
  /** Plus grand numéro de ligne examiné. */
  dernierId: number;
}

/**
 * Plie le journal à partir d'une version connue : une ligne est retenue si sa base est la version
 * atteinte à ce moment-là (et, si `valider` est fourni, si ses étapes s'appliquent bien au texte :
 * une ligne abîmée est écartée de la même façon sur tous les postes). Les lignes doivent être
 * postérieures à la photo (id > marque).
 */
export function plierJournal(lignes: LigneJournal[], version: number, dernierId = 0, valider?: (l: LigneJournal) => boolean): Pliage {
  const triees = [...lignes].sort((a, b) => a.id - b.id);
  const retenues: Pliage["retenues"] = [];
  const ecartees: LigneJournal[] = [];
  let v = version;
  let dernier = dernierId;
  for (const l of triees) {
    if (l.id <= dernier) continue;
    dernier = l.id;
    if (l.base === v && l.etapes.length > 0 && (!valider || valider(l))) {
      retenues.push({ ligne: l, debut: v });
      v += l.etapes.length;
    } else ecartees.push(l);
  }
  return { retenues, ecartees, version: v, dernierId: dernier };
}

/* ------------------------------------------------------------------------------------------------
 * §PROCEDURES-HISTORIQUE — Les séances de travail : qui a écrit, quand.
 * --------------------------------------------------------------------------------------------- */

export interface Seance {
  /** Les personnes qui ont écrit pendant la séance, la plus active d'abord. */
  auteurs: string[];
  debut: number;
  fin: number;
  /** Version avant la séance, et après. */
  versionAvant: number;
  versionApres: number;
  envois: number;
}

/** Au-delà de ce silence, une nouvelle séance commence. */
export const SILENCE_SEANCE_S = 10 * 60;

/**
 * Regroupe les lignes retenues en séances de travail : une séance dure tant que personne ne
 * s'arrête plus de dix minutes. Deux personnes qui écrivent ensemble font une seule séance, à deux.
 */
export function seancesDuJournal(retenues: Pliage["retenues"]): Seance[] {
  const seances: (Seance & { parAuteur: Map<string, number> })[] = [];
  for (const { ligne, debut } of retenues) {
    const derniere = seances[seances.length - 1];
    const auteur = normaliserEmail(ligne.auteur);
    if (derniere && ligne.moment - derniere.fin <= SILENCE_SEANCE_S) {
      derniere.fin = Math.max(derniere.fin, ligne.moment);
      derniere.versionApres = debut + ligne.etapes.length;
      derniere.envois += 1;
      derniere.parAuteur.set(auteur, (derniere.parAuteur.get(auteur) ?? 0) + 1);
    } else {
      seances.push({ auteurs: [], debut: ligne.moment, fin: ligne.moment, versionAvant: debut, versionApres: debut + ligne.etapes.length, envois: 1, parAuteur: new Map([[auteur, 1]]) });
    }
  }
  return seances.map(({ parAuteur, ...s }) => ({ ...s, auteurs: [...parAuteur.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e) }));
}

/* ------------------------------------------------------------------------------------------------
 * §PROCEDURES-PRESENCE — Qui a la procédure ouverte, et où est son curseur.
 * --------------------------------------------------------------------------------------------- */

export interface Presence {
  id: number;
  procedure: number;
  email: string;
  client: string;
  /** Position du curseur (ancre et tête), à la version indiquée. */
  ancre: number;
  tete: number;
  version: number;
  /** Secondes. */
  moment: number;
}

/** Une présence sans nouvelles depuis 45 secondes est considérée comme partie. */
export const PRESENCE_EXPIREE_S = 45;

export function versPresence(l: Record<string, unknown>): Presence {
  let s: { ancre?: number; tete?: number; version?: number } = {};
  try {
    s = JSON.parse(String(l.Selection ?? "{}")) ?? {};
  } catch {
    /* sélection illisible */
  }
  return {
    id: Number(l.id),
    procedure: Number(l.Procedure) || 0,
    email: String(l.Email ?? ""),
    client: String(l.Client ?? ""),
    ancre: Number(s.ancre) || 0,
    tete: Number(s.tete) || 0,
    version: Number(s.version) || 0,
    moment: Number(l.Moment) || 0,
  };
}

/** Les autres personnes présentes (une par adresse : la plus récente), hors mon propre poste. */
export function presencesActives(presences: Presence[], procedure: number, monClient: string, maintenant: number): Presence[] {
  const parEmail = new Map<string, Presence>();
  for (const p of presences) {
    if (p.procedure !== procedure || p.client === monClient || maintenant - p.moment > PRESENCE_EXPIREE_S) continue;
    const cle = normaliserEmail(p.email);
    const deja = parEmail.get(cle);
    if (!deja || deja.moment < p.moment) parEmail.set(cle, p);
  }
  return [...parEmail.values()].sort((a, b) => a.email.localeCompare(b.email));
}

/** Couleur de curseur stable pour une personne, prise dans la palette illustrative du DSFR. */
const COULEURS_CURSEUR = ["#6a6af4", "#c3992a", "#009081", "#ce614a", "#a558a0", "#3558a2", "#60e0eb", "#e18b76"];
export function couleurCurseur(email: string): string {
  let h = 0;
  for (const c of normaliserEmail(email)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COULEURS_CURSEUR[h % COULEURS_CURSEUR.length];
}

/* ------------------------------------------------------------------------------------------------
 * §PROCEDURES-TEXTE — Le texte brut d'une procédure, sa recherche, et le modèle de départ.
 * --------------------------------------------------------------------------------------------- */

interface NoeudJson {
  type?: string;
  text?: string;
  content?: NoeudJson[];
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

const BLOCS = new Set(["paragraph", "heading", "listItem", "blockquote", "codeBlock", "horizontalRule"]);

/** Texte brut d'un document ProseMirror (JSON), un bloc par ligne. */
export function texteDuDocument(doc: NoeudJson | string | null | undefined): string {
  let racine: NoeudJson | null = null;
  try {
    racine = typeof doc === "string" ? (doc ? (JSON.parse(doc) as NoeudJson) : null) : doc ?? null;
  } catch {
    return "";
  }
  if (!racine) return "";
  const lignes: string[] = [];
  let courante = "";
  const parcourir = (n: NoeudJson) => {
    // 0.117.0 : une ligne de tableau tient sur une ligne, cases séparées.
    if (n.type === "tableRow") {
      const cases = (n.content ?? []).map((x) => texteDuDocument(x).replace(/\n/g, " ")).filter(Boolean);
      if (cases.length) lignes.push(cases.join(" | "));
      return;
    }
    if (n.type === "text") courante += n.text ?? "";
    else if (n.type === "hardBreak") courante += " ";
    for (const e of n.content ?? []) parcourir(e);
    if (n.type && BLOCS.has(n.type) && courante.trim()) {
      lignes.push(courante.trim());
      courante = "";
    }
  };
  parcourir(racine);
  if (courante.trim()) lignes.push(courante.trim());
  return lignes.join("\n");
}

export function sansAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export interface Trouvaille {
  procedure: Procedure;
  /** Extrait autour du premier mot trouvé dans le texte (vide si seul le titre correspond). */
  extrait: string;
  score: number;
}

/** Recherche : tous les mots doivent figurer (titre, résumé ou texte) ; le titre compte davantage. */
export function rechercherProcedures(procedures: Procedure[], requete: string): Trouvaille[] {
  const mots = sansAccents(requete).split(/[^\p{L}\p{N}]+/u).filter((m) => m.length > 1);
  if (!mots.length) return procedures.map((p) => ({ procedure: p, extrait: "", score: 0 }));
  const resultats: Trouvaille[] = [];
  for (const p of procedures) {
    const titre = sansAccents(p.titre);
    const resume = sansAccents(p.resume);
    const texte = sansAccents(p.texte);
    let score = 0;
    let ok = true;
    for (const m of mots) {
      const t = titre.includes(m), r = resume.includes(m), x = texte.includes(m);
      if (!t && !r && !x) {
        ok = false;
        break;
      }
      score += (t ? 10 : 0) + (r ? 4 : 0) + (x ? 1 : 0);
    }
    if (!ok) continue;
    let extrait = "";
    const i = texte.indexOf(mots[0]);
    if (i >= 0) {
      const debut = Math.max(0, i - 50);
      extrait = `${debut > 0 ? "…" : ""}${p.texte.slice(debut, i + 90).replace(/\s+/g, " ").trim()}${i + 90 < p.texte.length ? "…" : ""}`;
    }
    resultats.push({ procedure: p, extrait, score });
  }
  return resultats.sort((a, b) => b.score - a.score || a.procedure.titre.localeCompare(b.procedure.titre, "fr"));
}

const titreJson = (niveau: number, texte: string): NoeudJson => ({ type: "heading", attrs: { level: niveau }, content: [{ type: "text", text: texte }] });
const paraJson = (texte: string): NoeudJson => ({ type: "paragraph", content: texte ? [{ type: "text", text: texte }] : [] });

/**
 * Le plan proposé pour une procédure nouvelle : les questions qu'un collègue se pose en la
 * découvrant. Chaque rubrique se supprime d'un geste si elle ne sert pas.
 */
export const PLAN_PROCEDURE: NoeudJson = {
  type: "doc",
  content: [
    titreJson(2, "À quoi sert cette procédure"),
    paraJson(""),
    titreJson(2, "Quand"),
    paraJson(""),
    titreJson(2, "Qui fait quoi"),
    { type: "bulletList", content: [{ type: "listItem", content: [paraJson("")] }] },
    titreJson(2, "Étapes"),
    { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [paraJson("")] }] },
    titreJson(2, "Textes de référence et documents utiles"),
    paraJson(""),
    titreJson(2, "Contacts"),
    paraJson(""),
  ],
};

export const DOCUMENT_VIDE: NoeudJson = { type: "doc", content: [{ type: "paragraph" }] };

/** Les modèles de départ d'un document (0.20.3) : de quoi ne pas commencer devant une page blanche. */
export const MODELES_DOCUMENT: { id: string; titre: string; description: string; doc: NoeudJson }[] = [
  { id: "vierge", titre: "Page blanche", description: "Rien que le texte.", doc: DOCUMENT_VIDE },
  {
    id: "compte-rendu",
    titre: "Compte rendu de réunion",
    description: "Présents, ordre du jour, ce qui a été dit, décisions, suites à donner.",
    doc: {
      type: "doc",
      content: [
        paraJson("Date, lieu :"),
        paraJson("Présents :"),
        paraJson("Excusés :"),
        titreJson(2, "Ordre du jour"),
        { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [paraJson("")] }] },
        titreJson(2, "Échanges"),
        paraJson(""),
        titreJson(2, "Décisions"),
        { type: "bulletList", content: [{ type: "listItem", content: [paraJson("")] }] },
        titreJson(2, "Suites à donner"),
        { type: "bulletList", content: [{ type: "listItem", content: [paraJson("Qui, quoi, pour quand.")] }] },
      ],
    },
  },
  {
    id: "ordre-du-jour",
    titre: "Ordre du jour",
    description: "Les points à aborder, dans l'ordre, avec qui les présente.",
    doc: {
      type: "doc",
      content: [
        paraJson("Date, heure, lieu :"),
        { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [paraJson("")] }] },
        titreJson(2, "Documents à lire avant la réunion"),
        paraJson(""),
      ],
    },
  },
  {
    // 0.52.0 : un courrier de la division (Courriers rejoint Rédiger), prêt à publiposter.
    id: "courrier",
    titre: "Courrier",
    description: "En-tête et adresse du destinataire, objet, formule d'appel, formule de politesse, signature : à publiposter.",
    doc: {
      type: "doc",
      content: [
        { type: "enTete", attrs: { date: "", ville: "", suivis: [], suiviTexte: null, service: null, adresse: true } },
        { type: "paragraph", content: [{ type: "text", text: "Objet : ", marks: [{ type: "bold" }] }] },
        paraJson(""),
        { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "Formule d'appel" } }, { type: "text", text: "," }] },
        paraJson(""),
        paraJson(""),
        { type: "paragraph", content: [{ type: "champ", attrs: { jeton: "Formule de politesse" } }] },
        paraJson(""),
        { type: "paragraph", attrs: { retrait: 9 }, content: [] },
      ],
    },
  },
  {
    id: "note",
    titre: "Note",
    description: "Objet, contexte, analyse, propositions : pour éclairer une décision.",
    doc: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Objet : ", marks: [{ type: "bold" }] }] }, // 0.93.0 (§OBJET-GRAS)
        titreJson(2, "Contexte"),
        paraJson(""),
        titreJson(2, "Analyse"),
        paraJson(""),
        titreJson(2, "Propositions"),
        paraJson(""),
      ],
    },
  },
];
