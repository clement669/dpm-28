/**
 * §COURRIERS-BROUILLONS — 0.58.0 : plusieurs brouillons de courrier, gardés sur le poste.
 *
 * Jusqu'ici, Courriers gardait un seul brouillon par agent (clé « dpm.courriers.<adresse> ») :
 * « Nouveau courrier » effaçait le précédent. Je range désormais les brouillons dans un carnet
 * (clé « dpm.courriers.carnet.<adresse> »), dont un est « en cours ». Un brouillon vide (rien de
 * choisi ni d'écrit) n'est jamais montré ni gardé à côté des autres. L'ancien brouillon unique
 * est repris une fois, à la première ouverture.
 *
 * Ces fonctions ne touchent ni à l'écran ni au stockage : vous les trouverez éprouvées dans
 * lot058.test.ts. Le fichier Word déposé n'est jamais dans le brouillon (il peut peser lourd) ; un
 * modèle Word de l'équipe, lui, se recharge tout seul.
 */

export interface EntreeBrouillon<B> {
  id: string;
  /** Dernière modification (millisecondes). */
  maj: number;
  b: B;
}

export interface Carnet<B> {
  courant: string;
  brouillons: EntreeBrouillon<B>[];
}

export const nouvelId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Lit le carnet gardé ; à défaut, part de l'ancien brouillon unique (s'il n'est pas vide), ou d'un brouillon neuf. */
export function lireCarnet<B>(brut: unknown, ancien: B | null, neuf: B, lire: (x: unknown) => B, estVide: (b: B) => boolean, maintenant = Date.now()): Carnet<B> {
  if (brut && typeof brut === "object" && Array.isArray((brut as Carnet<unknown>).brouillons)) {
    const c = brut as Carnet<unknown>;
    const brouillons = c.brouillons
      .filter((e): e is EntreeBrouillon<unknown> => !!e && typeof e === "object" && typeof e.id === "string")
      .map((e) => ({ id: e.id, maj: typeof e.maj === "number" ? e.maj : maintenant, b: lire(e.b) }));
    if (brouillons.length) return { courant: brouillons.some((e) => e.id === c.courant) ? c.courant : brouillons[0].id, brouillons };
  }
  const id = nouvelId();
  return { courant: id, brouillons: [{ id, maj: maintenant, b: ancien && !estVide(ancien) ? ancien : neuf }] };
}

export function brouillonCourant<B>(c: Carnet<B>): EntreeBrouillon<B> {
  return c.brouillons.find((e) => e.id === c.courant) ?? c.brouillons[0];
}

/** Le brouillon en cours, modifié. */
export function modifierCourant<B>(c: Carnet<B>, b: B, maintenant = Date.now()): Carnet<B> {
  return { ...c, brouillons: c.brouillons.map((e) => (e.id === c.courant ? { ...e, b, maj: maintenant } : e)) };
}

/** Sans les brouillons vides, sauf celui qu'on garde (le courant, en général). */
function sansVides<B>(liste: EntreeBrouillon<B>[], estVide: (b: B) => boolean, garder: string): EntreeBrouillon<B>[] {
  return liste.filter((e) => e.id === garder || !estVide(e.b));
}

/** Un nouveau brouillon devient le courant ; l'ancien reste dans le carnet, s'il n'est pas vide. */
export function nouveauBrouillon<B>(c: Carnet<B>, neuf: B, estVide: (b: B) => boolean, maintenant = Date.now()): Carnet<B> {
  const id = nouvelId();
  return { courant: id, brouillons: [...sansVides(c.brouillons, estVide, id), { id, maj: maintenant, b: neuf }] };
}

/** Reprendre un autre brouillon ; celui qu'on quitte disparaît s'il est vide. */
export function reprendre<B>(c: Carnet<B>, id: string, estVide: (b: B) => boolean): Carnet<B> {
  if (!c.brouillons.some((e) => e.id === id)) return c;
  return { courant: id, brouillons: sansVides(c.brouillons, estVide, id) };
}

/** Supprimer un brouillon ; si c'était le courant, on reprend le plus récent des autres, ou un neuf. */
export function supprimer<B>(c: Carnet<B>, id: string, neuf: B, maintenant = Date.now()): Carnet<B> {
  const reste = c.brouillons.filter((e) => e.id !== id);
  if (c.courant !== id && reste.length) return { ...c, brouillons: reste };
  const suivant = [...reste].sort((a, b) => b.maj - a.maj)[0];
  if (suivant) return { courant: suivant.id, brouillons: reste };
  const nid = nouvelId();
  return { courant: nid, brouillons: [{ id: nid, maj: maintenant, b: neuf }] };
}

/** Les brouillons à montrer : non vides (le courant toujours), du plus récent au plus ancien. */
export function brouillonsVisibles<B>(c: Carnet<B>, estVide: (b: B) => boolean): EntreeBrouillon<B>[] {
  return sansVides(c.brouillons, estVide, c.courant).sort((a, b) => b.maj - a.maj);
}
