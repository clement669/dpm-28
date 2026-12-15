/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GLISSER-FERMER-CALCUL — Version 0.86.0 : quand un panneau poussé vers la droite (deux doigts sur le
 * pavé tactile, ou le doigt sur un téléphone) doit-il partir ? Calcul pur, testé (§TESTS-0-86).
 */

/** Seuil de départ : un tiers du panneau, sans dépasser 160 px (un grand panneau ne demande pas un long geste). */
export const seuilGlisse = (largeur: number) => Math.min(160, Math.max(60, largeur / 3));

/**
 * Le panneau part s'il a été poussé au-delà du seuil, ou lancé vite (plus de 0,6 px/ms) sur au moins
 * 40 px vers la droite. Sinon il revient à sa place.
 */
export function doitFermer(decalage: number, largeur: number, vitesse = 0): boolean {
  if (decalage <= 0) return false;
  return decalage >= seuilGlisse(largeur) || (vitesse > 0.6 && decalage >= 40);
}

/**
 * Résistance au-delà du bord gauche : un panneau tiré vers la gauche ne bouge presque pas (il est déjà
 * au bord de l'écran) ; vers la droite, il suit le geste.
 */
export const suivreGeste = (brut: number) => (brut >= 0 ? brut : -Math.min(12, Math.sqrt(-brut)));

/** Un geste est horizontal s'il l'est franchement (deux fois plus de x que de y), pour ne pas gêner le défilement. */
export const gesteHorizontal = (dx: number, dy: number) => Math.abs(dx) > 2 * Math.abs(dy);
