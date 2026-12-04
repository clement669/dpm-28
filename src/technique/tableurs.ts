/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-TABLEURS — Version 0.24.0 : lire un tableau déposé dans la boîte à outils, qu'il soit un
 * classeur Excel (.xlsx, .xlsm : toutes ses feuilles) ou un CSV (séparateur et encodage devinés,
 * §BOITE-CSV-DECODER). Le vieux format .xls n'est pas lu : la zone de dépôt le dit.
 */
import { decoderTexte, lireCsv, separateurProbable } from "../lib/listes";
import { lireClasseurBrut } from "./importConges";

export interface FeuilleLue {
  nom: string;
  lignes: string[][];
}

export interface TableauLu {
  feuilles: FeuilleLue[];
  /** Pour un CSV : l'encodage et le séparateur reconnus. */
  csv?: { encodage: "UTF-8" | "ANSI"; separateur: string };
}

export const NOMS_SEPARATEURS: Record<string, string> = { ";": "point-virgule", ",": "virgule", "\t": "tabulation", "|": "barre verticale" };

/**
 * Les colonnes vides à gauche retirées : la lecture brute d'un classeur numérote les colonnes à
 * partir de 1 (la case 0 reste vide), et un tableau qui commence en colonne B en aurait une de plus.
 */
function sansColonnesVidesAGauche(lignes: string[][]): string[][] {
  let n = 0;
  while (lignes.length && lignes.every((l) => !(l[n] ?? "").trim()) && lignes.some((l) => l.length > n + 1)) n++;
  return n ? lignes.map((l) => l.slice(n)) : lignes;
}

export async function lireTableauFichier(f: File): Promise<TableauLu> {
  const octets = new Uint8Array(await f.arrayBuffer());
  if (/\.(csv|tsv|txt)$/i.test(f.name) || /text\/csv/i.test(f.type)) {
    const { texte, encodage } = decoderTexte(octets);
    const separateur = /\.tsv$/i.test(f.name) ? "\t" : separateurProbable(texte);
    return { feuilles: [{ nom: f.name.replace(/\.[a-z]+$/i, ""), lignes: lireCsv(texte, separateur) }], csv: { encodage, separateur } };
  }
  try {
    const feuilles = lireClasseurBrut(octets).map((x) => ({ nom: x.nom, lignes: sansColonnesVidesAGauche(x.lignes.filter((l) => l.some((c) => c.trim()))) }));
    return { feuilles };
  } catch {
    throw new Error("Ce classeur ne se lit pas : est-il protégé par un mot de passe, ou abîmé ? Ouvrez-le dans Excel et enregistrez-en une copie au format .xlsx.");
  }
}

/** Le nom du fichier sans son extension. */
export const sansExtension = (nom: string) => nom.replace(/\.[a-z0-9]+$/i, "");
