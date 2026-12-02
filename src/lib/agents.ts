import { Ligne, texte } from "./colonnes";

export type Role = "Agent" | "Cheffe de bureau" | "Chef de division";
export const ROLES: Role[] = ["Agent", "Cheffe de bureau", "Chef de division"];
export const BUREAUX = ["1D", "2D", "Division"] as const;

export interface Agent {
  id: number;
  email: string;
  prenom: string;
  nom: string;
  role: string;
  bureau: string;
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
    bureau: texte(l.Bureau),
    actif: l.Actif !== false,
  };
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

/** Découpe un nom Grist (« Clément Gagnot ») en prénom et nom, pour préremplir une fiche. */
export function decouperNom(nomComplet: string): { prenom: string; nom: string } {
  const mots = nomComplet.trim().split(/\s+/).filter(Boolean);
  if (mots.length <= 1) return { prenom: mots[0] ?? "", nom: "" };
  return { prenom: mots[0], nom: mots.slice(1).join(" ") };
}
