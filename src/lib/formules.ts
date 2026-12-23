/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FORMULES — Version 0.109.0 : une même formule, dans ses trois écritures.
 *
 * Je les compose dans l'écriture commune des tableurs (noms anglais, virgules) : c'est celle du moteur de
 * calcul (§CALCUL). Excel en veut une variante dans ses fichiers, où les fonctions récentes portent un
 * préfixe (sans lui, la cellule affiche #NOM?) ; et la personne lit la version française, celle qu'elle
 * verra dans la barre de formule et peut recopier dans un autre classeur.
 */

const FRANCAIS: Record<string, string> = {
  XLOOKUP: "RECHERCHEX", IF: "SI", COUNTIFS: "NB.SI.ENS", SUMIFS: "SOMME.SI.ENS", TEXTJOIN: "JOINDRE.TEXTE", IFERROR: "SIERREUR", UNIQUE: "UNIQUE", FILTER: "FILTRE", TRUE: "VRAI", FALSE: "FAUX",
};
/** Les fonctions arrivées après Excel 2016, et leur nom dans un fichier .xlsx. */
const FICHIER: Record<string, string> = {
  XLOOKUP: "_xlfn.XLOOKUP", TEXTJOIN: "_xlfn.TEXTJOIN", UNIQUE: "_xlfn.UNIQUE", FILTER: "_xlfn._xlws.FILTER",
};

/** Applique `faire` hors des textes ("…") et des noms de feuille ('…'), qui ne se traduisent pas. */
function horsTextes(formule: string, faire: (morceau: string) => string): string {
  return formule
    .split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/)
    .map((m, i) => (i % 2 ? m : faire(m)))
    .join("");
}
const renommer = (t: string, noms: Record<string, string>) => t.replace(/\b[A-Z][A-Z.]+\b/g, (n) => noms[n] ?? n);

export const formuleFichier = (f: string) => horsTextes(f, (m) => renommer(m, FICHIER));

/** « =RECHERCHEX($B2;Effectifs!$A:$A;…) » : point-virgule, noms français, apostrophes seulement où il en faut. */
export const formuleFrancaise = (f: string) =>
  `=${horsTextes(f, (m) => renommer(m, FRANCAIS).replace(/,/g, ";")).replace(/'([A-Za-zÀ-ÖØ-öø-ÿ]{4,})'!/g, "$1!")}`;

export const texteFormule = (t: string) => `"${t.replace(/"/g, '""')}"`;
export const nomFeuilleFormule = (nom: string) => `'${nom.replace(/'/g, "''")}'`;
