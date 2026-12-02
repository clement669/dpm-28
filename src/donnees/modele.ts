/** Les objets manipulés par l'interface, lus depuis les lignes Grist. */
import { Ligne, texte } from "../lib/colonnes";
import { booleen, nombre, ref, refs } from "./valeurs";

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
  };
}
