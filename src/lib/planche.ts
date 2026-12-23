/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §IMAGE-PLANCHE — Version 0.101.0 : une planche de plusieurs images sur une page A4 (des photos d'une
 * visite d'école, les captures d'une procédure), en PDF. La grille suit le nombre d'images par page
 * et l'orientation ; chaque image tient dans sa case sans être déformée, sa légende dessous.
 *
 * Ce fichier ne dépend pas du navigateur (testable).
 */

export type ParPage = 1 | 2 | 4 | 6 | 9;
export type Orientation = "portrait" | "paysage";

const MM = 72 / 25.4;
export const A4 = { l: 210 * MM, h: 297 * MM };
export const MARGE = 15 * MM;
/** L'espace entre deux cases. */
export const ECART = 6 * MM;
/** La hauteur d'une légende (une ligne sous l'image). */
export const LEGENDE = 7 * MM;
/** La hauteur du titre de la planche, en haut de chaque page. */
export const TITRE = 12 * MM;

/** Colonnes et lignes d'une grille : en paysage, plus de colonnes. */
export function grille(parPage: ParPage, orientation: Orientation): { colonnes: number; lignes: number } {
  const g: Record<ParPage, [number, number]> = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3] };
  const [c, l] = g[parPage];
  return orientation === "paysage" ? { colonnes: l, lignes: c } : { colonnes: c, lignes: l };
}

export interface Case {
  /** La case entière (image et légende), en points, depuis le coin bas gauche de la page (PDF). */
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Les cases d'une page. */
export function cases(parPage: ParPage, orientation: Orientation, avecTitre: boolean, avecLegendes: boolean): { page: { l: number; h: number }; cases: Case[]; image: number } {
  const page = orientation === "paysage" ? { l: A4.h, h: A4.l } : A4;
  const { colonnes, lignes } = grille(parPage, orientation);
  const haut = page.h - MARGE - (avecTitre ? TITRE : 0);
  const largeur = (page.l - 2 * MARGE - (colonnes - 1) * ECART) / colonnes;
  const hauteur = (haut - MARGE - (lignes - 1) * ECART) / lignes;
  const r: Case[] = [];
  for (let j = 0; j < lignes; j++)
    for (let i = 0; i < colonnes; i++) r.push({ x: MARGE + i * (largeur + ECART), y: haut - (j + 1) * hauteur - j * ECART, l: largeur, h: hauteur });
  return { page, cases: r, image: avecLegendes ? hauteur - LEGENDE : hauteur };
}

/**
 * L'image dans sa case : la plus grande possible sans déformation, centrée en largeur, calée en haut,
 * et sa légende juste dessous (ligne de base en `legende`), pas au fond de la case.
 */
export function ajuster(c: Case, hauteurImage: number, l: number, h: number): { x: number; y: number; l: number; h: number; legende: number } {
  const f = Math.min(c.l / l, hauteurImage / h);
  const il = l * f;
  const ih = h * f;
  const y = c.y + c.h - ih;
  return { x: c.x + (c.l - il) / 2, y, l: il, h: ih, legende: y - LEGENDE + 7 };
}

/** La légende d'une image : son nom de fichier, sans extension ni tirets bas. */
export const legendeDe = (nom: string) => nom.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
