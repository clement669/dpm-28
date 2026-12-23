/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-MODELE — Les objets manipulés par l'interface, et leur lecture depuis les lignes Grist.
 *
 * Une ligne Grist est un sac de colonnes aux noms sans accents (Echeance, Parametres…) ; l'interface,
 * elle, manipule des objets propres et typés (echeance, parametres…). Chaque fonction « versXxx »
 * fait la traduction, une fois pour toutes, en s'appuyant sur valeurs.ts. Le jour où une colonne
 * s'ajoute, c'est ici qu'on la lit.
 */
import type { FicheClasseur } from "../lib/classeurs";
import type { CorrectionAnnuaire } from "../lib/annuaire";
import type { Secteur } from "../lib/secteurs";
import { Ligne, texte } from "../lib/colonnes";
import { booleen, liste, nombre, ref, refs } from "./valeurs";
import { EntreeRegistre, EtatRegistre, ETATS, lireCircuit, Nature, NATURES } from "../lib/registre";
import { BUREAUX_PROCEDURE, BureauProcedure, lireValidations, Procedure } from "../lib/procedures";
import { ICONES_REPERE, LigneRepere, Liste, Placement, TypeRepere } from "../lib/reperes";
import type { Conversation, Enveloppe, LectureTchat, MessageTchat, Poste } from "../lib/tchat";

export interface Dossier {
  id: number;
  titre: string;
  description: string;
  type: string;
  bureauPilote: string;
  responsable: number;
  contributeurs: number[];
  echeance: number | null;
  avancement: string;
  archive: boolean;
  creePar: string;
  creeLe: number | null;
  etiquettes: number[];
  /** Lot 10 : météo (« Ensoleillé », « Nuageux », « Orageux » ou vide). */
  meteo: string;
  /** Lot 12 : modèle d'origine et édition précédente (0 si aucun). */
  modele?: number;
  precedent?: number;
}

export interface Tache {
  id: number;
  dossier: number;
  titre: string;
  responsable: number;
  contributeurs: number[];
  echeance: number | null;
  avancement: string;
  ordre: number;
  creePar: string;
  creeLe: number | null;
}

export interface EntreeHistorique {
  id: number;
  table: string;
  ligne: number;
  champ: string;
  avant: string;
  apres: string;
  quand: number | null;
  par: string;
  dossier: number;
}

export interface Jalon {
  id: number;
  dossier: number;
  titre: string;
  date: number | null;
  note: string;
}

export interface Etiquette {
  id: number;
  nom: string;
  nomNormalise: string;
  type: string;
  portee: string;
  couleur: string;
  auteur: string;
}

export interface Message {
  id: number;
  fil: string;
  dossier: number;
  auteur: string;
  texte: string;
  quand: number;
}

export interface Lecture {
  id: number;
  lecteur: string;
  fil: string;
  dernierLu: number;
}

export function versDossier(l: Ligne): Dossier {
  return {
    id: l.id,
    titre: texte(l.Titre),
    description: texte(l.Description),
    type: texte(l.Type) || "Ponctuel",
    bureauPilote: texte(l.BureauPilote),
    responsable: ref(l.Responsable),
    contributeurs: refs(l.Contributeurs),
    echeance: nombre(l.Echeance),
    avancement: texte(l.Avancement) || "À faire",
    archive: booleen(l.Archive),
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe),
    etiquettes: refs(l.Etiquettes),
    meteo: texte(l.Meteo),
    modele: ref(l.Modele),
    precedent: ref(l.Precedent),
  };
}

export function versTache(l: Ligne): Tache {
  return {
    id: l.id,
    dossier: ref(l.Dossier),
    titre: texte(l.Titre),
    responsable: ref(l.Responsable),
    contributeurs: refs(l.Contributeurs),
    echeance: nombre(l.Echeance),
    avancement: texte(l.Avancement) || "À faire",
    ordre: nombre(l.Ordre) ?? l.id,
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe),
  };
}

export function versEntreeHistorique(l: Ligne): EntreeHistorique {
  return {
    id: l.id,
    table: texte(l.TableCible),
    ligne: Number(l.Ligne) || 0,
    champ: texte(l.Champ),
    avant: texte(l.Avant),
    apres: texte(l.Apres),
    quand: nombre(l.Quand),
    par: texte(l.Par),
    dossier: Number(l.Dossier) || 0,
  };
}

export function versJalon(l: Ligne): Jalon {
  return { id: l.id, dossier: ref(l.Dossier), titre: texte(l.Titre), date: nombre(l.Date), note: texte(l.Note) };
}

export function versEtiquette(l: Ligne): Etiquette {
  return {
    id: l.id,
    nom: texte(l.Nom),
    nomNormalise: texte(l.NomNormalise),
    type: texte(l.Type) || "Équipe",
    portee: texte(l.Portee),
    couleur: texte(l.Couleur) || "beige-gris-galet",
    auteur: texte(l.Auteur),
  };
}

export function versMessage(l: Ligne): Message {
  return { id: l.id, fil: texte(l.Fil), dossier: ref(l.Dossier), auteur: texte(l.Auteur), texte: texte(l.Texte), quand: nombre(l.Quand) ?? 0 };
}

export function versLecture(l: Ligne): Lecture {
  return { id: l.id, lecteur: texte(l.Lecteur), fil: texte(l.Fil), dernierLu: nombre(l.DernierLu) ?? 0 };
}

export interface Situation {
  id: number;
  dossier: number;
  /** 0 si la situation porte sur le dossier lui-même. */
  tache: number;
  type: string;
  debut: number;
  fin: number | null;
  aupresAgent: number;
  aupresExterne: string;
  demande: string;
  creePar: string;
  cloturePar: string;
}

export interface Notification {
  id: number;
  destinataire: number;
  type: string;
  titre: string;
  texte: string;
  lien: string;
  dossier: number;
  cle: string;
  nombre: number;
  lue: boolean;
  auteur: string;
  creeLe: number;
  remercie: boolean;
}

export interface Blague {
  id: number;
  debut: string;
  milieu: string;
  chute: string;
  theme: string;
  active: boolean;
  plusSouventPour: string[];
}

export function versBlague(l: Ligne): Blague {
  return {
    id: l.id,
    debut: texte(l.Debut),
    milieu: texte(l.Milieu),
    chute: texte(l.Chute),
    theme: texte(l.Theme),
    active: !booleen(l.Masquee),
    plusSouventPour: liste(l.PlusSouventPour),
  };
}

export function versSituation(l: Ligne): Situation {
  return {
    id: l.id,
    dossier: ref(l.Dossier),
    tache: ref(l.Tache),
    type: texte(l.Type),
    debut: nombre(l.Debut) ?? 0,
    fin: nombre(l.Fin),
    aupresAgent: ref(l.AupresAgent),
    aupresExterne: texte(l.AupresExterne),
    demande: texte(l.Demande),
    creePar: texte(l.CreePar),
    cloturePar: texte(l.CloturePar),
  };
}

export function versNotification(l: Ligne): Notification {
  return {
    id: l.id,
    destinataire: ref(l.Destinataire),
    type: texte(l.Type),
    titre: texte(l.Titre),
    texte: texte(l.Texte),
    lien: texte(l.Lien),
    dossier: Number(l.Dossier) || 0,
    cle: texte(l.Cle),
    nombre: Number(l.Nombre) || 1,
    lue: booleen(l.Lue),
    auteur: texte(l.Auteur),
    creeLe: nombre(l.CreeLe) ?? 0,
    remercie: booleen(l.Remercie),
  };
}

// ---------------------------------------------------------------------------
// Lot 11 : congés et calendrier de la division

/** Un tableau de congés (une période : vacances de Noël, d'hiver…). */
export interface Periode {
  id: number;
  titre: string;
  debut: number;
  fin: number;
  /** Nombre minimum de présents (0 : réglage commun). */
  seuil: number;
  /** « Ouverte » ou « Validée ». */
  statut: string;
  valideePar: string;
  valideeLe: number | null;
  creePar: string;
}

/** Une demi-journée de congé. */
export interface Conge {
  id: number;
  agent: number;
  jour: number;
  /** « Matin » ou « Après-midi ». */
  moment: string;
}

/** Indisponibilité longue (sans motif) : la personne n'est pas comptée dans les présents. */
export interface Indisponibilite {
  id: number;
  agent: number;
  debut: number;
  /** null : jusqu'à nouvel ordre. */
  fin: number | null;
}

/** Fermeture de service ou pont (les jours fériés légaux sont calculés). */
export interface Fermeture {
  id: number;
  /** Premier jour de la fermeture. */
  jour: number;
  /** Lot 13 : dernier jour (null ou absent : un seul jour). */
  jourFin?: number | null;
  libelle: string;
}

/** Événement du calendrier de la division (réunion, commission, formation…). */
export interface Evenement {
  id: number;
  titre: string;
  jour: number;
  /** Dernier jour d'un événement sur plusieurs jours (null : un seul jour). */
  jourFin: number | null;
  /** « 09:30 » ou vide (journée entière). */
  heureDebut: string;
  heureFin: string;
  lieu: string;
  description: string;
  bureau: string;
  /** Personnes invitées ; vide : toute la division. */
  participants: number[];
  dossier: number;
  creePar: string;
  /** Lot 13 : lien de visioconférence (vide sinon). */
  lienVisio: string;
}

export function versPeriode(l: Ligne): Periode {
  return {
    id: l.id,
    titre: texte(l.Titre),
    debut: nombre(l.Debut) ?? 0,
    fin: nombre(l.Fin) ?? 0,
    seuil: Number(l.Seuil) || 0,
    statut: texte(l.Statut) === "Validée" ? "Validée" : "Ouverte",
    valideePar: texte(l.ValideePar),
    valideeLe: nombre(l.ValideeLe),
    creePar: texte(l.CreePar),
  };
}

export function versConge(l: Ligne): Conge {
  return { id: l.id, agent: ref(l.Agent), jour: nombre(l.Jour) ?? 0, moment: texte(l.Moment) === "Après-midi" ? "Après-midi" : "Matin" };
}

export function versIndisponibilite(l: Ligne): Indisponibilite {
  return { id: l.id, agent: ref(l.Agent), debut: nombre(l.Debut) ?? 0, fin: nombre(l.Fin) };
}

export function versFermeture(l: Ligne): Fermeture {
  return { id: l.id, jour: nombre(l.Jour) ?? 0, jourFin: nombre(l.JourFin), libelle: texte(l.Libelle) };
}

export function versEvenement(l: Ligne): Evenement {
  return {
    id: l.id,
    titre: texte(l.Titre),
    jour: nombre(l.Jour) ?? 0,
    jourFin: nombre(l.JourFin),
    heureDebut: texte(l.HeureDebut),
    heureFin: texte(l.HeureFin),
    lieu: texte(l.Lieu),
    description: texte(l.Description),
    bureau: texte(l.Bureau),
    participants: refs(l.Participants),
    dossier: ref(l.Dossier),
    creePar: texte(l.CreePar),
    lienVisio: texte(l.LienVisio),
  };
}

// ---------------------------------------------------------------------------
// Lot 12 : modèles, liens et pièces jointes

export interface Modele {
  id: number;
  titre: string;
  description: string;
  type: string;
  bureauPilote: string;
  etiquettes: number[];
  echeance: number | null;
  dossierSource: number;
  creePar: string;
  creeLe: number | null;
}

export interface ModeleTache {
  id: number;
  modele: number;
  titre: string;
  ordre: number;
  echeance: number | null;
}

export interface ModeleJalon {
  id: number;
  modele: number;
  titre: string;
  date: number | null;
  note: string;
}

export interface Lien {
  id: number;
  dossier: number;
  tache: number;
  titre: string;
  adresse: string;
  creePar: string;
  creeLe: number | null;
}

export interface PieceJointe {
  id: number;
  dossier: number;
  tache: number;
  /** Numéro de la pièce jointe Grist (0 si absente). */
  fichier: number;
  /**
   * §PIECES-VERSIONS — 0.47.0 : les versions précédentes, de la plus récente à la plus ancienne. Elles
   * suivent la version courante dans la même cellule « Fichier » (une cellule de pièces jointes de Grist
   * en accepte plusieurs) : aucune colonne à ajouter, et les versions d'avant la 0.47 restent lisibles.
   */
  versions: number[];
  nom: string;
  taille: number;
  typeMime: string;
  ajoutePar: string;
  ajouteLe: number | null;
  /** Version 0.20.1 : le texte du document et ce que l'outil en a fait (§NUMERISATION-PREPARER). */
  texte: string;
  traitement: string;
}

export function versModele(l: Ligne): Modele {
  return {
    id: l.id,
    titre: texte(l.Titre),
    description: texte(l.Description),
    type: texte(l.Type) || "Annuel",
    bureauPilote: texte(l.BureauPilote),
    etiquettes: refs(l.Etiquettes),
    echeance: nombre(l.Echeance),
    dossierSource: Number(l.DossierSource) || 0,
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe),
  };
}

export function versModeleTache(l: Ligne): ModeleTache {
  return { id: l.id, modele: ref(l.Modele), titre: texte(l.Titre), ordre: Number(l.Ordre) || 0, echeance: nombre(l.Echeance) };
}

export function versModeleJalon(l: Ligne): ModeleJalon {
  return { id: l.id, modele: ref(l.Modele), titre: texte(l.Titre), date: nombre(l.Date), note: texte(l.Note) };
}

export function versLien(l: Ligne): Lien {
  return { id: l.id, dossier: ref(l.Dossier), tache: ref(l.Tache), titre: texte(l.Titre), adresse: texte(l.Adresse), creePar: texte(l.CreePar), creeLe: nombre(l.CreeLe) };
}

export function versPieceJointe(l: Ligne): PieceJointe {
  return {
    id: l.id,
    dossier: ref(l.Dossier),
    tache: ref(l.Tache),
    fichier: refs(l.Fichier)[0] ?? 0,
    versions: refs(l.Fichier).slice(1),
    nom: texte(l.Nom),
    taille: Number(l.Taille) || 0,
    typeMime: texte(l.TypeMime),
    ajoutePar: texte(l.AjoutePar),
    ajouteLe: nombre(l.AjouteLe),
    texte: texte(l.Texte),
    traitement: texte(l.Traitement),
  };
}

// ---------------------------------------------------------------------------
// Lot 14 : annuaire

export function versCorrectionAnnuaire(l: Ligne): CorrectionAnnuaire {
  return { id: l.id, cle: texte(l.Cle), champ: texte(l.Champ), valeur: texte(l.Valeur), majLe: nombre(l.MajLe) ?? 0, majPar: texte(l.MajPar) };
}

// ---------------------------------------------------------------------------
// Lot 16 : modèles de courrier

export interface ModeleCourrier {
  id: number;
  titre: string;
  /** « Document » (0.71.0, §ECRITS-MODELES-DOCUMENT) : un document de Rédiger entier, gardé dans Texte (JSON). */
  source: "Texte" | "Word" | "Document";
  destinataires: string;
  parCommune: boolean;
  objet: string;
  texte: string;
  signature: string;
  /** Numéro de la pièce jointe Grist (modèle Word), 0 sinon. */
  fichier: number;
  nomFichier: string;
  correspondances: Record<string, string>;
  creePar: string;
  majLe: number | null;
  majPar: string;
}

export function versModeleCourrier(l: Ligne): ModeleCourrier {
  let correspondances: Record<string, string> = {};
  try {
    const v = JSON.parse(texte(l.Correspondances) || "{}");
    if (v && typeof v === "object" && !Array.isArray(v)) correspondances = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Record<string, string>;
  } catch {
    // Correspondances illisibles : on fait comme s'il n'y en avait pas, l'écran les redemandera.
  }
  return {
    id: l.id,
    titre: texte(l.Titre),
    source: texte(l.Source) === "Word" ? "Word" : texte(l.Source) === "Document" ? "Document" : "Texte",
    destinataires: texte(l.Destinataires),
    parCommune: l.ParCommune === true,
    objet: texte(l.Objet),
    texte: texte(l.Texte),
    signature: texte(l.Signature),
    fichier: refs(l.Fichier)[0] ?? 0,
    nomFichier: texte(l.NomFichier),
    correspondances,
    creePar: texte(l.CreePar),
    majLe: nombre(l.MajLe),
    majPar: texte(l.MajPar),
  };
}

// ---------------------------------------------------------------------------
// Lot 15 : secteurs de collège

export function versSecteur(l: Ligne): Secteur {
  return {
    id: l.id,
    annee: texte(l.Annee),
    codeCommune: texte(l.CodeCommune),
    commune: texte(l.Commune),
    college: texte(l.College),
    uai: texte(l.UAI),
    effectif: nombre(l.Effectif),
    origine: texte(l.Origine) === "hors-secteur" ? "hors-secteur" : "secteur",
  };
}

/** §MODELE-CORRECTEUR — Lot 18 : un mot du dictionnaire de la division. */
export interface MotDictionnaire {
  id: number;
  mot: string;
  ajoutePar: string;
  ajouteLe: number;
}

export function versMotDictionnaire(l: Ligne): MotDictionnaire {
  return { id: l.id, mot: texte(l.Mot).trim(), ajoutePar: texte(l.AjoutePar), ajouteLe: nombre(l.AjouteLe) ?? 0 };
}

export type DecisionContestation = "" | "Règle écartée" | "Règle maintenue";

/** Lot 18 : une règle du correcteur contestée par un agent. */
export interface Contestation {
  id: number;
  regle: string;
  titre: string;
  extrait: string;
  passage: string;
  motif: string;
  commentaire: string;
  par: string;
  le: number;
  decision: DecisionContestation;
  reponse: string;
  decidePar: string;
  decideLe: number;
}

export function versContestation(l: Ligne): Contestation {
  const d = texte(l.Decision);
  return {
    id: l.id,
    regle: texte(l.Regle),
    titre: texte(l.Titre),
    extrait: texte(l.Extrait),
    passage: texte(l.Passage),
    motif: texte(l.Motif),
    commentaire: texte(l.Commentaire),
    par: texte(l.Par),
    le: nombre(l.Le) ?? 0,
    decision: d === "Règle écartée" || d === "Règle maintenue" ? d : "",
    reponse: texte(l.Reponse),
    decidePar: texte(l.DecidePar),
    decideLe: nombre(l.DecideLe) ?? 0,
  };
}

/** §MODELE-CLASSEUR — Version 0.111.0 : la fiche d'un classeur de « Calculer ». */
export function versClasseur(l: Ligne): FicheClasseur {
  return {
    id: l.id,
    nature: texte(l.Nature) === "Modèle" ? "Modèle" : "Classeur",
    titre: texte(l.Titre),
    feuilles: texte(l.Feuilles).split("\n").filter(Boolean),
    cases: nombre(l.Cases) ?? 0,
    marque: nombre(l.Marque) ?? 0,
    photo: nombre(l.Photo) ?? 0,
    origine: refs(l.Origine)[0] ?? 0,
    origineNom: texte(l.OrigineNom),
    reserves: texte(l.Reserves).split("\n").filter(Boolean),
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe) ?? 0,
    modifieePar: texte(l.ModifieePar),
    modifieeLe: nombre(l.ModifieeLe) ?? 0,
    archivee: Boolean(l.Archivee),
  };
}

/** §MODELE-REGISTRE — Lot 16 (0.20.0) : une ligne du registre du courrier départ. */
/** §MODELE-PROCEDURE — Version 0.20.2 : une procédure de la bibliothèque. */
export function versProcedure(l: Ligne): Procedure {
  const bureau = texte(l.Bureau);
  return {
    id: l.id,
    nature: texte(l.Nature) === "Document" ? "Document" : "Procédure",
    titre: texte(l.Titre),
    resume: texte(l.Resume),
    bureau: (BUREAUX_PROCEDURE as readonly string[]).includes(bureau) ? (bureau as BureauProcedure) : "Division",
    contenu: texte(l.Contenu),
    texte: texte(l.Texte),
    version: nombre(l.Version) ?? 0,
    marque: nombre(l.Marque) ?? 0,
    validations: lireValidations(texte(l.Validations)),
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe) ?? 0,
    modifieePar: texte(l.ModifieePar),
    modifieeLe: nombre(l.ModifieeLe) ?? 0,
    archivee: Boolean(l.Archivee),
  };
}

export function versEntreeRegistre(l: Ligne): EntreeRegistre {
  const nature = texte(l.Nature);
  const etat = texte(l.Etat);
  return {
    id: l.id,
    annee: nombre(l.Annee) ?? new Date().getFullYear(),
    objet: texte(l.Objet),
    nature: (NATURES as readonly string[]).includes(nature) ? (nature as Nature) : "Courrier",
    destinataires: texte(l.Destinataires),
    nbDestinataires: nombre(l.NbDestinataires) ?? 0,
    dossier: ref(l.Dossier),
    redacteur: texte(l.Redacteur),
    le: nombre(l.Le) ?? 0,
    signataire: texte(l.Signataire),
    etat: (ETATS as readonly string[]).includes(etat) ? (etat as EtatRegistre) : "En préparation",
    circuit: lireCircuit(texte(l.Circuit)),
    fichier: refs(l.Fichier)[0] ?? 0,
    courrier: ref(l.Courrier),
    note: texte(l.Note),
  };
}

/** §DONNEES-REPERES — Version 0.26.0 : listes, repères et placements (§REPERES). */
export function versListe(l: Ligne): Liste {
  return {
    id: l.id,
    nom: texte(l.Nom),
    proprietaire: texte(l.Proprietaire),
    partagee: booleen(l.Partagee),
    favoris: booleen(l.Favoris),
    ordre: nombre(l.Ordre) ?? 0,
    description: texte(l.Description),
    creeLe: nombre(l.CreeLe),
  };
}

export function versRepere(l: Ligne): LigneRepere {
  let cible: Record<string, unknown> = {};
  try {
    const o = JSON.parse(texte(l.Cible) || "{}");
    if (o && typeof o === "object") cible = o;
  } catch {
    /* cible illisible : le repère s'affiche avec ce qu'il a gardé */
  }
  const type = texte(l.Type) as TypeRepere;
  return { id: l.id, cle: texte(l.Cle), type: type in ICONES_REPERE ? type : "dossier", cible, titre: texte(l.Titre), detail: texte(l.Detail), creePar: texte(l.CreePar), creeLe: nombre(l.CreeLe) };
}

export function versPlacement(l: Ligne): Placement {
  return {
    id: l.id,
    repere: ref(l.Repere),
    liste: ref(l.Liste),
    dossier: ref(l.Dossier),
    tache: ref(l.Tache),
    jalon: ref(l.Jalon),
    modele: ref(l.Modele),
    note: texte(l.Note),
    ordre: nombre(l.Ordre) ?? 0,
    ajoutePar: texte(l.AjoutePar),
    ajouteLe: nombre(l.AjouteLe),
  };
}

/** §DONNEES-TCHAT — Version 0.27.0 : la messagerie chiffrée (§TCHAT). */
function jwk(v: unknown): JsonWebKey | null {
  try {
    const o = JSON.parse(texte(v) || "null");
    return o && typeof o === "object" && o.kty === "EC" ? (o as JsonWebKey) : null;
  } catch {
    return null;
  }
}
export function versPoste(l: Ligne): Poste {
  const etat = texte(l.Etat);
  return {
    id: l.id,
    agent: ref(l.Agent),
    email: texte(l.Email),
    nature: texte(l.Nature) === "secours" ? "secours" : "poste",
    nom: texte(l.Nom),
    publique: jwk(l.Publique),
    priveeChiffree: texte(l.PriveeChiffree),
    etat: etat === "confirme" || etat === "retire" ? etat : "attente",
    creeLe: nombre(l.CreeLe) ?? 0,
    confirmePar: texte(l.ConfirmePar),
    confirmeLe: nombre(l.ConfirmeLe) ?? 0,
  };
}
export function versConversation(l: Ligne): Conversation {
  return {
    id: l.id,
    nature: texte(l.Nature) === "groupe" ? "groupe" : "directe",
    nomChiffre: texte(l.NomChiffre),
    membres: refs(l.Membres),
    version: nombre(l.Version) || 1,
    creePar: texte(l.CreePar),
    creeLe: nombre(l.CreeLe) ?? 0,
    dernierMessage: nombre(l.DernierMessage) ?? 0,
  };
}
export function versEnveloppe(l: Ligne): Enveloppe {
  return { id: l.id, conversation: ref(l.Conversation), version: nombre(l.Version) || 1, poste: ref(l.Poste), contenu: texte(l.Contenu) };
}
export function versMessageTchat(l: Ligne): MessageTchat {
  return {
    id: l.id,
    conversation: ref(l.Conversation),
    version: nombre(l.Version) || 1,
    auteur: texte(l.Auteur),
    quand: nombre(l.Quand) ?? 0,
    visibleLe: nombre(l.VisibleLe) ?? 0,
    contenu: texte(l.Contenu),
    supprime: booleen(l.Supprime),
  };
}
export function versLectureTchat(l: Ligne): LectureTchat {
  return { id: l.id, conversation: ref(l.Conversation), agent: ref(l.Agent), dernierLu: nombre(l.DernierLu) ?? 0, quand: nombre(l.Quand) ?? 0 };
}
