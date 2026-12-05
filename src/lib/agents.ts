/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AGENTS-FICHES — Les membres de la division : lecture de leurs fiches, rôles, noms, anniversaires.
 *
 * Les rôles sont ceux de notre organisation : agent, cheffe de bureau, chef de division, et
 * l'administrateur de l'outil, qui est une casquette et non un rôle (on peut être agent et
 * administrateur). Un agent peut être rattaché à plusieurs bureaux : c'est le cas des postes
 * partagés entre le 1D et le 2D, et l'outil en tient compte partout.
 */
import { liste } from "../donnees/valeurs";
import { Ligne, texte } from "./colonnes";

export { BUREAUX, ROLES } from "./referentiels";
export type { Role } from "./referentiels";

export interface Agent {
  id: number;
  email: string;
  prenom: string;
  nom: string;
  role: string;
  bureaux: string[];
  actif: boolean;
  administrateur: boolean;
  genre: string;
  /** « JJ/MM », ou vide. */
  anniversaire: string;
  /** Réglages personnels, en JSON (voir lib/parametres.ts). */
  parametres: string;
  /** Numéro de poste interne (MiCollab), quelques chiffres ; vide s'il n'est pas renseigné. */
  poste: string;
  /** Retiré de l'organigramme par l'administrateur (sa fiche demeure). */
  horsOrganigramme: boolean;
  /** 0.29.1 : le statut choisi par la personne, en JSON (§STATUT) ; vide : aucun. */
  statut?: string;
}

/** Normalise une adresse électronique pour la comparer (casse, espaces). */
export function normaliserEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function versAgent(l: Ligne): Agent {
  return {
    id: l.id,
    email: texte(l.Email),
    prenom: texte(l.Prenom),
    nom: texte(l.Nom),
    role: texte(l.Role),
    bureaux: liste(l.Bureau),
    actif: l.Actif !== false,
    administrateur: l.Administrateur === true,
    genre: texte(l.Genre),
    anniversaire: texte(l.Anniversaire),
    parametres: texte(l.Parametres),
    poste: texte(l.Poste),
    horsOrganigramme: l.HorsOrganigramme === true,
    statut: texte(l.Statut),
  };
}

/**
 * §AGENTS-POSTE — Le numéro de poste d'un collègue, et le lien qui l'appelle par MiCollab.
 *
 * Un poste interne se compose sans préfixe de sortie ni indicatif : quatre chiffres suffisent (à la
 * différence des numéros extérieurs, voir §ANNUAIRE-APPEL). On garde les seuls chiffres, de trois à
 * six, pour accepter « 45 12 » comme « 4512 ».
 */
export function lirePoste(saisie: string): string | null {
  const chiffres = saisie.replace(/\D/g, "");
  if (!chiffres) return "";
  return /^\d{3,6}$/.test(chiffres) ? chiffres : null;
}

export const lienPoste = (poste: string) => `tel:${poste.replace(/\D/g, "")}`;

// ---------- Rôles ----------
// Les deux graphies sont acceptées : la colonne Rôle peut contenir « Chef » ou « Cheffe ».

/** §AGENTS-ROLES — Les questions de rôle : chef de division, cheffe de bureau, encadrant, administrateur. */
export function estChefDivision(a: Agent | undefined): boolean {
  return a?.role === "Chef de division" || a?.role === "Cheffe de division";
}

export function estCheffeBureau(a: Agent | undefined): boolean {
  return a?.role === "Cheffe de bureau" || a?.role === "Chef de bureau";
}

export function estEncadrant(a: Agent | undefined): boolean {
  return estChefDivision(a) || estCheffeBureau(a);
}

/** Administrateur de l'outil : la case dans la table Agents, ou le chef de division. */
export function estAdministrateur(a: Agent | undefined): boolean {
  return Boolean(a?.administrateur) || estChefDivision(a);
}

/** Titre accordé selon le genre : « Cheffe de bureau », « Chef de bureau », « Responsable de bureau ». */
export function libelleRole(a: Agent | undefined): string {
  if (!a) return "";
  const f = a.genre === "Féminin";
  const m = a.genre === "Masculin";
  if (estChefDivision(a)) return f ? "Cheffe de division" : m ? "Chef de division" : "Responsable de la division";
  if (estCheffeBureau(a)) return f ? "Cheffe de bureau" : m ? "Chef de bureau" : "Responsable de bureau";
  return a.role || "Agent";
}

/** Lit « 25/12 » (ou « 25/12/1980 ») en { jour, mois } ; null si invalide. */
export function lireAnniversaire(saisie: string): { jour: number; mois: number } | null {
  const m = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})/.exec(saisie);
  if (!m) return null;
  const jour = Number(m[1]);
  const mois = Number(m[2]);
  if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null;
  return { jour, mois };
}

export function estAnniversaire(a: Agent | undefined, date = new Date()): boolean {
  const an = lireAnniversaire(a?.anniversaire ?? "");
  return Boolean(an && an.jour === date.getDate() && an.mois === date.getMonth() + 1);
}

export function nomAgent(a: Agent | undefined): string {
  if (!a) return "";
  return `${a.prenom} ${a.nom}`.trim() || a.email;
}

/**
 * §AGENTS-TROUVER — La fiche d'une personne d'après son adresse (sans souci des majuscules).
 *
 * Cherche l'agent correspondant à une adresse, sans tenir compte de la casse.
 */
export function trouverAgent(agents: Agent[], email: string): Agent | undefined {
  const cible = normaliserEmail(email);
  if (!cible) return undefined;
  return agents.find((a) => normaliserEmail(a.email) === cible);
}

/** Initiales pour l'avatar : « Clément Gagnot » → « CG », « clement.gagnot@… » → « CG ». */
export function initiales(nomComplet: string, email = ""): string {
  const source = nomComplet.trim() || email.split("@")[0].replace(/[._-]+/g, " ");
  const mots = source.split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  const lettres = mots.length === 1 ? mots[0].slice(0, 2) : mots[0][0] + mots[mots.length - 1][0];
  return lettres.toUpperCase();
}

function majuscule(mot: string): string {
  return mot ? mot[0].toUpperCase() + mot.slice(1) : mot;
}

/**
 * Découpe un nom Grist en prénom et nom, pour préremplir une fiche.
 * Gère « Clément Gagnot » comme « Clement.Gagnot » (format transmis par ProConnect).
 */
export function decouperNom(nomComplet: string): { prenom: string; nom: string } {
  // Les majuscules ne sont ajoutées que pour le format technique (« jean.dupont ») : un nom saisi
  // normalement (« Jean de La Fontaine ») est gardé tel quel.
  const technique = /[._]/.test(nomComplet);
  const mots = nomComplet.trim().replace(/[._]+/g, " ").split(/\s+/).filter(Boolean).map((m) => (technique ? majuscule(m) : m));
  if (mots.length <= 1) return { prenom: mots[0] ?? "", nom: "" };
  return { prenom: mots[0], nom: mots.slice(1).join(" ") };
}
