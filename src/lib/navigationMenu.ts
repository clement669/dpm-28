/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MENU-CLAVIER-CALCUL — Version 0.86.0 : se déplacer dans le menu principal au clavier (calculs purs,
 * testés en §TESTS-0-86). Le menu est une grille de quatre colonnes coupée en familles ; plutôt que de
 * compter les colonnes, je regarde où sont les entrées à l'écran : la flèche du bas va à l'entrée de la
 * ligne suivante la plus proche en largeur, quelle que soit la famille.
 */

export interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}

export type Sens = "gauche" | "droite" | "haut" | "bas";

const centreX = (b: Boite) => b.x + b.l / 2;
const centreY = (b: Boite) => b.y + b.h / 2;

/** L'entrée voisine dans un sens, ou l'entrée de départ s'il n'y en a pas (bord du menu). */
export function voisin(boites: Boite[], depuis: number, sens: Sens): number {
  const n = boites.length;
  if (!n) return -1;
  if (depuis < 0 || depuis >= n) return 0;
  // Gauche et droite suivent l'ordre de lecture, d'une ligne à l'autre, en bouclant.
  if (sens === "droite") return (depuis + 1) % n;
  if (sens === "gauche") return (depuis - 1 + n) % n;
  const ici = boites[depuis];
  const cy = centreY(ici);
  // Les entrées de la ligne la plus proche dans le sens voulu (une ligne : même hauteur à 4 px près).
  const candidates = boites
    .map((b, i) => ({ b, i, d: centreY(b) - cy }))
    .filter((c) => (sens === "bas" ? c.d > 4 : c.d < -4));
  if (!candidates.length) {
    // Au bord : on boucle vers la ligne opposée (comme une liste), à la même place en largeur.
    const extreme = sens === "bas" ? Math.min(...boites.map(centreY)) : Math.max(...boites.map(centreY));
    return plusProche(boites, boites.map((_, i) => i).filter((i) => Math.abs(centreY(boites[i]) - extreme) <= 4), centreX(ici));
  }
  const ecart = Math.min(...candidates.map((c) => Math.abs(c.d)));
  const ligne = candidates.filter((c) => Math.abs(Math.abs(c.d) - ecart) <= 4).map((c) => c.i);
  return plusProche(boites, ligne, centreX(ici));
}

function plusProche(boites: Boite[], indices: number[], x: number): number {
  let meilleur = indices[0];
  for (const i of indices) if (Math.abs(centreX(boites[i]) - x) < Math.abs(centreX(boites[meilleur]) - x)) meilleur = i;
  return meilleur;
}

/** Sans accents ni majuscules, pour comparer « É » et « e ». */
export const simplifier = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * La première lettre (ou les premières, tapées vite) : la prochaine entrée, après celle de départ et en
 * bouclant, dont le libellé commence par la saisie. Une même lettre répétée (« d », « d »…) passe d'une
 * entrée en D à la suivante. -1 si rien ne correspond.
 */
export function parSaisie(libelles: string[], depuis: number, saisie: string): number {
  const n = libelles.length;
  const s = simplifier(saisie);
  if (!n || !s) return -1;
  const repetee = s.length > 1 && [...s].every((c) => c === s[0]);
  const cherche = repetee ? s[0] : s;
  // Plusieurs lettres différentes : on reste sur l'entrée actuelle si elle convient encore.
  const debut = s.length > 1 && !repetee ? depuis : depuis + 1;
  for (let k = 0; k < n; k++) {
    const i = (((debut + k) % n) + n) % n;
    if (simplifier(libelles[i]).startsWith(cherche)) return i;
  }
  return -1;
}
