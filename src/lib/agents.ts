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
  };
}

export function nomAgent(a: Agent | undefined): string {
  if (!a) return "";
  return `${a.prenom} ${a.nom}`.trim() || a.email;
}

/** Cherche l'agent correspondant à une adresse, sans tenir compte de la casse. */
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
