/** Les objets manipulés par l'interface, lus depuis les lignes Grist. */
import { Ligne, texte } from "../lib/colonnes";
import { booleen, liste, nombre, ref, refs } from "./valeurs";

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
