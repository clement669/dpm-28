/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-POLICE-SYSTEME-LIEN — 0.73.3 : le logiciel pour Windows fournit l'Arial du poste au PDF de
 * Rédiger (§ECRITS-PDF) ; le PDF a alors exactement la police de l'écran. Ailleurs (navigateur),
 * Liberation Sans, de mêmes largeurs, la remplace. Un module à part, pour que le logiciel puisse la
 * fournir au démarrage sans charger tout le module du PDF.
 */
type Fournisseur = (style: string) => Promise<ArrayBuffer>;
let fournisseur: Fournisseur | null = null;

export function fournirPoliceSysteme(f: Fournisseur) {
  fournisseur = f;
}

export const policeDuSysteme = (): Fournisseur | null => fournisseur;
