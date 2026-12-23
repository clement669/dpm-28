/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTILS — Version 0.22.0 : les écrans des outils, chargés seulement quand on les ouvre
 * (pdf.js, la lecture des scans et pdf-lib pèsent lourd ; le reste de l'outil n'en est pas alourdi).
 * Chaque outil reçoit les fichiers déposés sur la boîte avant son ouverture (§BOITE-COMMUN).
 */
import { ComponentType, lazy, LazyExoticComponent } from "react";
import type { ProprietesOutil } from "./commun";

export const ECRANS: Record<string, LazyExoticComponent<ComponentType<ProprietesOutil>>> = {
  cherchable: lazy(() => import("./Cherchable")),
  alleger: lazy(() => import("./Alleger")),
  assembler: lazy(() => import("./Assembler")),
  decouper: lazy(() => import("./Decouper")),
  reorganiser: lazy(() => import("./Reorganiser")),
  photos: lazy(() => import("./Photos")),
  rogner: lazy(() => import("./Rogner")),
  ameliorer: lazy(() => import("./Ameliorer")),
  drapeau: lazy(() => import("./Recolorer")),
  convertir: lazy(() => import("./Convertir")),
  retoucher: lazy(() => import("./Retoucher")),
  masquer: lazy(() => import("./Masquer")),
  annoter: lazy(() => import("./Annoter")),
  formulaire: lazy(() => import("./Formulaire")),
  tableau: lazy(() => import("./Tableau")),
  dates: lazy(() => import("./Dates")),
  texte: lazy(() => import("./Texte")),
  coordonnees: lazy(() => import("./Coordonnees")),
  "jours-ouvres": lazy(() => import("./JoursOuvres")),
  echeance: lazy(() => import("./Echeance")),
  vacances: lazy(() => import("./Vacances")),
  "age-semaine": lazy(() => import("./AgeSemaine")),
  relire: lazy(() => import("./Relire")),
  adresse: lazy(() => import("./Adresse")),
  "en-lettres": lazy(() => import("./EnLettres")),
  sigles: lazy(() => import("./Sigles")),
  noms: lazy(() => import("./Noms")),
  compter: lazy(() => import("./Compter")),
  "image-reduire": lazy(() => import("./ImageReduire")),
  "image-annoter": lazy(() => import("./AnnoterImage")),
  "image-planche": lazy(() => import("./Planche")),
  signature: lazy(() => import("./Signature")),
  "image-masquer": lazy(() => import("./ImageMasquer")),
  "convertir-tableau": lazy(() => import("./ConvertirTableau")),
  comparer: lazy(() => import("./Comparer")),
  rapprocher: lazy(() => import("./Rapprocher")),
  dedoublonner: lazy(() => import("./Dedoublonner")),
  fusionner: lazy(() => import("./Fusionner")),
  zip: lazy(() => import("./Zip")),
  "liste-etablissements": lazy(() => import("./ListeEtablissements")),
  completer: lazy(() => import("./CompleterTableau")),
  secteur: lazy(() => import("./CollegeSecteur")),
};
