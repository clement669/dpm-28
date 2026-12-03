/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACCUEIL-TIRAGE — Le tirage au sort sans répétition, pour les messages d'accueil et les blagues.
 *
 * La recette, que j'ai mise au point pour que rien ne revienne trop vite sans que tout devienne
 * prévisible :
 *   - chaque élément a un poids, de 1 au départ ;
 *   - à chaque tirage, le poids de l'élément tiré est divisé par deux ;
 *   - son poids revient à 1 dès que tous les autres ont été tirés au moins une fois depuis ;
 *   - en outre, les éléments tirés le plus récemment (un tiers de la liste, cinq au plus) sont
 *     exclus d'office : jamais deux fois de suite, ni à peu d'intervalle.
 * L'état est un petit objet JSON, gardé dans les réglages de l'agent ; il le suit donc d'un
 * appareil à l'autre.
 */
export interface EtatTirage {
  /** Poids des éléments déjà tirés (absent = 1). */
  poids: Record<string, number>;
  /** Derniers tirages, le plus récent en dernier. */
  historique: string[];
}

export const ETAT_VIDE: EtatTirage = { poids: {}, historique: [] };

export function lireEtat(v: unknown): EtatTirage {
  const o = (v && typeof v === "object" ? v : {}) as Partial<EtatTirage>;
  const poids: Record<string, number> = {};
  for (const [k, p] of Object.entries(o.poids ?? {})) if (typeof p === "number" && p > 0 && p <= 1) poids[k] = p;
  const historique = Array.isArray(o.historique) ? o.historique.filter((x): x is string => typeof x === "string") : [];
  return { poids, historique };
}

/** Nombre de tirages récents exclus d'office. */
export function tailleExclusion(n: number): number {
  return Math.min(5, Math.floor(n / 3));
}

export interface Candidat {
  id: string;
  /** Multiplicateur (rôle, ton, contexte…). 1 par défaut. */
  bonus?: number;
}

/**
 * Tire un élément. `hasard` renvoie un nombre dans [0, 1[ (remplaçable dans les tests).
 * Renvoie l'élément tiré et le nouvel état, ou null si la liste est vide.
 */
export function tirer(candidats: Candidat[], etat: EtatTirage, hasard: () => number = Math.random): { id: string; etat: EtatTirage } | null {
  if (!candidats.length) return null;
  const ids = candidats.map((c) => c.id);
  const exclus = new Set(etat.historique.filter((h) => ids.includes(h)).slice(-tailleExclusion(ids.length)));
  let possibles = candidats.filter((c) => !exclus.has(c.id));
  if (!possibles.length) possibles = candidats;
  const poids = possibles.map((c) => (etat.poids[c.id] ?? 1) * (c.bonus ?? 1));
  const total = poids.reduce((a, b) => a + b, 0);
  let r = hasard() * total;
  let choisi = possibles[possibles.length - 1].id;
  for (let i = 0; i < possibles.length; i++) {
    r -= poids[i];
    if (r < 0) {
      choisi = possibles[i].id;
      break;
    }
  }
  return { id: choisi, etat: apresTirage(etat, choisi, ids) };
}

/** Met à jour l'état après le tirage de `id` parmi `ids`. */
export function apresTirage(etat: EtatTirage, id: string, ids: string[]): EtatTirage {
  const historique = [...etat.historique, id].slice(-Math.max(10, ids.length * 3));
  const poids = { ...etat.poids, [id]: (etat.poids[id] ?? 1) / 2 };
  // Remise à 1 : tous les autres ont été tirés depuis le dernier tirage de l'élément.
  for (const autre of Object.keys(poids)) {
    if (autre === id || !ids.includes(autre)) continue;
    const dernier = historique.lastIndexOf(autre);
    const depuis = new Set(historique.slice(dernier + 1));
    if (ids.every((x) => x === autre || depuis.has(x))) delete poids[autre];
  }
  // Éléments disparus de la liste : on oublie leur poids.
  for (const k of Object.keys(poids)) if (!ids.includes(k)) delete poids[k];
  return { poids, historique };
}
