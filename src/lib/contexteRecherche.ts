/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RECHERCHE-CONTEXTE — Lot K (0.63.0) : « Rechercher partout » tient compte de ce que l'on fait.
 *
 * Pendant la frappe, à pertinence voisine, passent devant :
 *  - mes dossiers en cours (davantage s'ils sont à échéance proche, ou ouverts en dernier), et ce
 *    qui leur appartient (tâches, jalons, pièces jointes) ;
 *  - ce qui touche une recherche faite dans l'heure, où que ce soit (la barre, la carte, l'annuaire…) :
 *    après « Chartres » sur la carte, les écoles et les dossiers de Chartres remontent ;
 *  - ce qui touche une commune citée par l'un de mes dossiers en cours.
 *
 * Garde-fou : le contexte ne fait que départager. Son bonus reste sous l'écart qui sépare deux
 * niveaux du classement (§RECHERCHE-CLASSEMENT : 6, 4, 2, 1 par mot), et un titre identique à ce
 * qui est tapé l'emporte toujours.
 *
 * Les recherches récentes sont notées sur le poste, par personne (vingt au plus, une semaine).
 */
import type { Dossier } from "../donnees/modele";
import { normaliser } from "../donnees/valeurs";
import { joursEntre } from "./dates";
import { estClos } from "./referentiels";

export interface RechercheRecente {
  texte: string;
  quand: number;
}

/** Une recherche de moins d'une heure compte dans le classement. */
export const DUREE_CONTEXTE_MS = 3600_000;
const DUREE_RECENTES_MS = 7 * 86400_000;
/** Sous l'écart entre deux niveaux du classement (2) : le contexte départage, il ne renverse pas. */
export const BONUS_MAX = 1.9;
export const BONUS_EXACT = 3;

const cle = (email: string) => `pilotage-dpm:recherches:${email.toLowerCase()}`;

export function lireRecherches(email: string, maintenant = Date.now()): RechercheRecente[] {
  try {
    const v = JSON.parse(localStorage.getItem(cle(email)) ?? "[]") as RechercheRecente[];
    return Array.isArray(v) ? v.filter((r) => r && typeof r.texte === "string" && r.quand > maintenant - DUREE_RECENTES_MS) : [];
  } catch {
    return [];
  }
}

/** Ajoute une recherche en tête (sans doublon ; « Chart » puis « Chartres » ne gardent que la seconde). */
export function ajouterRecherche(liste: RechercheRecente[], texte: string, maintenant: number): RechercheRecente[] {
  const t = texte.replace(/\s+/g, " ").trim();
  if (normaliser(t).length < 3) return liste;
  const n = normaliser(t);
  const reste = liste.filter((r) => {
    const x = normaliser(r.texte);
    return x !== n && !(n.startsWith(x) && maintenant - r.quand < 60_000);
  });
  return [{ texte: t.slice(0, 80), quand: maintenant }, ...reste].slice(0, 20);
}

export function noterRecherche(email: string, texte: string, maintenant = Date.now()): void {
  try {
    localStorage.setItem(cle(email), JSON.stringify(ajouterRecherche(lireRecherches(email, maintenant), texte, maintenant)));
  } catch {
    /* sans stockage : pas de contexte */
  }
}

export interface ContexteRecherche {
  /** Recherches de moins d'une heure (normalisées). */
  recherches: string[];
  /** Mes dossiers en cours : identifiant → poids (1 ; 1,5 à échéance proche ou ouvert en dernier). */
  dossiers: Map<number, number>;
  /** Le titre normalisé de ces dossiers (pour reconnaître leurs tâches, jalons, pièces). */
  titres: string[];
  /** Les communes citées par ces dossiers (normalisées). */
  lieux: string[];
}

const mot = (texte: string, m: string) => new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(texte);

export function construireContexte(x: {
  dossiers: Dossier[];
  moi: number;
  jour: number;
  recherches: RechercheRecente[];
  communes: { nom: string }[];
  dernierDossier?: number;
  maintenant: number;
}): ContexteRecherche {
  const miens = x.dossiers.filter((d) => !d.archive && !estClos(d.avancement) && (d.responsable === x.moi || d.contributeurs.includes(x.moi)));
  const dossiers = new Map(miens.map((d) => [d.id, d.id === x.dernierDossier || (d.echeance !== null && joursEntre(x.jour, d.echeance) <= 7) ? 1.5 : 1]));
  if (x.dernierDossier && !dossiers.has(x.dernierDossier) && x.dossiers.some((d) => d.id === x.dernierDossier && !d.archive)) dossiers.set(x.dernierDossier, 1);
  const titres = x.dossiers.filter((d) => dossiers.has(d.id)).map((d) => normaliser(d.titre)).filter((t) => t.length >= 4);
  const noms = [...new Set(x.communes.map((c) => normaliser(c.nom)).filter((n) => n.length >= 3))];
  const lieux = noms.filter((n) => titres.some((t) => mot(t, n)));
  const recherches = [...new Set(x.recherches.filter((r) => r.quand > x.maintenant - DUREE_CONTEXTE_MS).map((r) => normaliser(r.texte)).filter((t) => t.length >= 3))];
  return { recherches, dossiers, titres, lieux };
}

/**
 * §RECHERCHE-BONUS — Le coup de pouce du contexte pour un résultat déjà trouvé (score > 0).
 * `dossier` : le dossier du résultat (lui-même, ou celui de sa tâche, de sa pièce…), s'il en a un.
 */
export function bonusContexte(c: ContexteRecherche, r: { titre: string; detail?: string; dossier?: number }, requete: string): number {
  const titre = normaliser(r.titre);
  if (titre && titre === normaliser(requete)) return BONUS_EXACT;
  const texte = `${titre} ${normaliser(r.detail ?? "")}`;
  let b = 0;
  if (r.dossier !== undefined && c.dossiers.has(r.dossier)) b += c.dossiers.get(r.dossier)!;
  else if (c.titres.some((t) => texte.includes(t))) b += 1;
  if (c.recherches.some((q) => mot(texte, q))) b += 1;
  if (c.lieux.some((l) => mot(texte, l))) b += 0.75;
  return Math.min(BONUS_MAX, b);
}
