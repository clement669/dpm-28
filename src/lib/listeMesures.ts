/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LISTE-MESURES — Version 0.40.0 (lot 22) : la liste des mesures, pour le CTSD et le CDEN.
 *
 * Les mesures simulées dans l'onglet Projections (ouvertures et fermetures de classes), présentées
 * comme dans un document de séance : une ligne par école, regroupées par circonscription, avec ce
 * qui justifie la mesure (élèves projetés, classes et élèves par classe avant et après, seuil,
 * fragilité, prévision du directeur, structure des classes après la mesure). On peut y ajouter les
 * écoles à un seuil sans mesure, pour mémoire.
 *
 * La liste se télécharge en classeur Excel, se copie pour un tableur, ou s'imprime en PDF.
 */
import type { Feuille } from "../technique/xlsx";
import { texteCriteres } from "./fragilite";
import type { LigneProj } from "./projections";
import { texteDiagnostic } from "./seuils";
import { texteStructure } from "./structures";

export interface LigneMesure {
  cle: string;
  circonscription: string;
  commune: string;
  ecole: string;
  uai: string;
  type: string;
  /** +1, −1… ; 0 pour une école à un seuil sans mesure (pour mémoire). */
  mesure: number;
  eleves: number;
  classesAvant: number | null;
  classesApres: number | null;
  edAvant: number | null;
  edApres: number | null;
  seuil: string;
  fragilite: string;
  prevision: number | null;
  structure: string;
}

const TYPES: Record<string, string> = { maternelle: "Maternelle", elementaire: "Élémentaire", primaire: "Primaire", "": "" };

/** Les lignes de la liste : les mesures, puis (si demandé) les écoles à un seuil sans mesure. */
export function lignesMesures(lignes: LigneProj[], prevision: (l: LigneProj) => number | null, avecSignalees: boolean): LigneMesure[] {
  const r: LigneMesure[] = [];
  for (const l of lignes) {
    if (!l.mesure && !(avecSignalees && l.diag)) continue;
    r.push({
      cle: l.cle,
      circonscription: [...new Set(l.ecoles.map((e) => e.circonscription).filter(Boolean))].join(", ") || "Sans circonscription",
      commune: l.commune,
      ecole: l.nom,
      uai: l.ecoles.map((e) => e.uai).join(", "),
      type: TYPES[l.type] ?? "",
      mesure: l.mesure,
      eleves: l.projete,
      classesAvant: l.divisionsAvant,
      classesApres: l.divisions,
      edAvant: l.edAvant,
      edApres: l.ed,
      seuil: l.diag ? texteDiagnostic(l.diag).court : "",
      fragilite: l.fragilite.criteres.length ? texteCriteres(l.fragilite.criteres) : "",
      prevision: prevision(l),
      structure: l.structure ? texteStructure(l.structure) : l.divisions ? `impossible en ${l.divisions} classes` : "",
    });
  }
  return r.sort((a, b) => a.circonscription.localeCompare(b.circonscription, "fr") || Number(!a.mesure) - Number(!b.mesure) || a.mesure - b.mesure || a.commune.localeCompare(b.commune, "fr") || a.ecole.localeCompare(b.ecole, "fr"));
}

export interface BilanMesures {
  ouvertures: number;
  fermetures: number;
  ecoles: number;
}

export function bilanMesures(l: LigneMesure[]): BilanMesures {
  return {
    ouvertures: l.reduce((s, x) => s + Math.max(0, x.mesure), 0),
    fermetures: l.reduce((s, x) => s + Math.max(0, -x.mesure), 0),
    ecoles: l.filter((x) => x.mesure).length,
  };
}

/** La mesure en mots : « Ouverture », « Fermeture de 2 », « Pour mémoire ». */
export const texteMesure = (m: number) => (m > 0 ? `Ouverture${m > 1 ? ` de ${m}` : ""}` : m < 0 ? `Fermeture${m < -1 ? ` de ${-m}` : ""}` : "Pour mémoire");

export const COLONNES_MESURES = [
  "Circonscription", "Commune", "École", "UAI", "Type", "Mesure", "Élèves projetés", "Classes avant", "Classes après", "E/D avant", "E/D après", "Seuil", "Fragilité", "Prévision du directeur", "Structure après la mesure",
];

const arrondi = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

function rangee(x: LigneMesure): (string | number | null)[] {
  return [x.circonscription, x.commune, x.ecole, x.uai, x.type, texteMesure(x.mesure), x.eleves, x.classesAvant, x.classesApres, arrondi(x.edAvant), arrondi(x.edApres), x.seuil, x.fragilite, x.prevision, x.structure];
}

/** Le classeur : la liste, puis une feuille « Bilan » (rentrée, ouvertures, fermetures, ajustement, mention). */
export function feuillesMesures(l: LigneMesure[], infos: { rentree: number; reserve: number; mention: string; ensemble: string }): Feuille[] {
  const b = bilanMesures(l);
  return [
    { nom: `Mesures ${infos.rentree}`, colonnes: COLONNES_MESURES, lignes: l.map(rangee) },
    {
      nom: "Bilan",
      colonnes: ["Rubrique", "Valeur"],
      lignes: [
        ["Rentrée", infos.rentree],
        ["Ensemble", infos.ensemble],
        ["Ouvertures", b.ouvertures],
        ["Fermetures", b.fermetures],
        ["Ajustement global", infos.reserve],
        ["Solde", b.ouvertures - b.fermetures + infos.reserve],
        ["Écoles concernées", b.ecoles],
        ["Mention", infos.mention],
      ],
    },
  ];
}

/** La liste en texte tabulé, pour la coller dans un tableur (Excel, Calc, Grist). */
export function tsvMesures(l: LigneMesure[]): string {
  const cell = (v: string | number | null) => (v === null ? "" : typeof v === "number" ? String(v).replace(".", ",") : v.replace(/[\t\r\n]+/g, " "));
  return [COLONNES_MESURES, ...l.map(rangee)].map((r) => r.map(cell).join("\t")).join("\r\n");
}
