/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-MAIRES — Version 0.92.0 : les courriers aux maires, tirés des mesures de l'arrêté.
 *
 * Un document de « Rédiger » tout prêt : un courrier par commune (le maire reçoit, en une lettre,
 * les mesures de toutes ses écoles), les écoles concernées déjà choisies comme destinataires, et un
 * tableur rangé dans le document (§CHAMP-TABLEUR) dont la colonne « Mesures de carte scolaire »
 * devient un champ : chaque lettre porte les mesures de sa commune, une par ligne. On relit, on
 * ajuste le texte une fois pour toutes les lettres, puis « Publiposter » fait le reste (Word, PDF,
 * courriels, registre). Les décharges de direction ne regardent pas la mairie : elles n'y sont pas.
 */
import type { JSONContent } from "@tiptap/core";
import type { Fiche } from "./annuaire";
import { normaliser } from "./annuaire";
import { documentDepuisCourrier } from "./courrierVersEcrit";
import { estPoste } from "./mesuresDecidees";
import type { LigneDeMesure } from "./arreteMesures";
import { ecoleDe } from "./arreteMesures";
import { FILTRES_VIDES } from "./publipostage";
import type { TableurDocument } from "./tableurDocument";

export const CHAMP_MESURES = "Mesures de carte scolaire";

/** « ouverture d'un poste en préélémentaire (6e poste, école à 6 classes) ». */
export function phraseMesure(l: LigneDeMesure): string {
  const m = l.mesure;
  const plus = l.quantite > 0;
  const n = Math.abs(Math.round(l.quantite));
  const objet = `${n > 1 ? `de ${n} postes` : "d'un poste"} en ${m.nature === "poste-pre" ? "préélémentaire" : "élémentaire"}`;
  if (l.annulation) return `l'ouverture conditionnelle ${n > 1 ? `de ${n} postes` : "d'un poste"} n'est pas confirmée au vu des effectifs constatés à la rentrée`;
  const classes = m.classesApres ? `école à ${m.classesApres} classes` : "";
  const rang = m.rang ? `${m.rang === 1 ? "1er" : `${m.rang}e`} poste` : "";
  const precision = [rang, classes].filter(Boolean).join(", ");
  let phrase = `${plus ? "ouverture" : "fermeture"} ${objet}${precision ? ` (${precision})` : ""}`;
  if (m.conditionnelle && m.statut === "levee") phrase += `, confirmée au vu des effectifs constatés à la rentrée`;
  else if (m.conditionnelle) phrase += `, sous condition : elle sera confirmée ou non au vu des effectifs constatés à la rentrée${m.condition.trim() ? ` (${m.condition.trim()})` : ""}`;
  return phrase;
}

export interface CourriersMaires {
  /** Une ligne par commune : la commune et ses mesures. */
  communes: { commune: string; codeCommune: string; mesures: string[] }[];
  /** Les écoles (clés de l'annuaire) à cocher comme destinataires, regroupées par commune. */
  choisis: string[];
  /** Les UAI des mesures absentes de l'annuaire (leur commune ne recevra rien). */
  introuvables: string[];
  tableur: TableurDocument;
}

/** Les mesures de postes de l'arrêté, regroupées par commune, et le tableur du document. */
export function courriersMaires(lignes: LigneDeMesure[], fiches: Map<string, Fiche>, rentree: number): CourriersMaires {
  const parCommune = new Map<string, { commune: string; codeCommune: string; mesures: { ecole: string; texte: string }[] }>();
  const choisis = new Set<string>();
  const introuvables: string[] = [];
  for (const l of lignes) {
    if (!estPoste(l.mesure.nature)) continue;
    const f = fiches.get(l.mesure.uai.toUpperCase());
    if (!f) {
      introuvables.push(l.mesure.uai);
      continue;
    }
    choisis.add(f.cle);
    const { ecole } = ecoleDe(l.mesure.uai, l.mesure.libelle, fiches);
    const cle = f.codeCommune || normaliser(f.commune);
    const c = parCommune.get(cle) ?? { commune: f.commune, codeCommune: f.codeCommune, mesures: [] };
    c.mesures.push({ ecole, texte: `${ecole} : ${phraseMesure(l)}` });
    parCommune.set(cle, c);
  }
  const communes = [...parCommune.values()]
    .map((c) => ({ commune: c.commune, codeCommune: c.codeCommune, mesures: c.mesures.sort((a, b) => a.ecole.localeCompare(b.ecole, "fr")).map((x) => x.texte) }))
    .sort((a, b) => normaliser(a.commune).localeCompare(normaliser(b.commune), "fr"));
  const tableur: TableurDocument = {
    nom: `Mesures de la rentrée ${rentree}`,
    colonnes: ["Commune", CHAMP_MESURES, "Nombre de mesures", "Rentrée"],
    lignes: communes.map((c) => [c.codeCommune || c.commune, c.mesures.map((x) => `– ${x}`).join("\n"), String(c.mesures.length), `${rentree}-${rentree + 1}`]),
    cle: 0,
    mode: "commune",
  };
  return { communes, choisis: [...choisis], introuvables, tableur };
}

/** Le texte de départ du courrier (modifiable dans Rédiger, une fois pour toutes les lettres). */
export function texteCourrierMaire(rentree: number, definitif: boolean): { objet: string; texte: string; signature: string } {
  return {
    objet: `Carte scolaire du premier degré – rentrée ${rentree}`,
    texte: [
      "«Formule d'appel»,",
      "",
      definitif
        ? `J'ai l'honneur de vous faire connaître les mesures de carte scolaire arrêtées pour la rentrée scolaire ${rentree}, après avis du conseil départemental de l'Éducation nationale, qui concernent les écoles de votre commune :`
        : `J'ai l'honneur de vous faire connaître les mesures de carte scolaire envisagées pour la rentrée scolaire ${rentree}, qui concernent les écoles de votre commune. Elles seront soumises à l'avis du conseil départemental de l'Éducation nationale :`,
      "",
      `«${CHAMP_MESURES}»`,
      "",
      "L'inspecteur ou l'inspectrice de l'Éducation nationale de la circonscription, ainsi que mes services, restent à votre disposition pour tout complément d'information.",
      "",
      "«Formule de politesse»",
    ].join("\n"),
    signature: "L'inspecteur d'académie,\nDirecteur académique des services\nde l'Éducation nationale d'Eure-et-Loir,",
  };
}

/** Le document de Rédiger : le courrier, ses destinataires (par commune), son tableur ; l'affaire suivie par `suivis` (courriels). */
export function documentCourriersMaires(c: CourriersMaires, rentree: number, definitif: boolean, suivis: string[] = []): JSONContent {
  const doc = documentDepuisCourrier({ ...texteCourrierMaire(rentree, definitif), choisis: c.choisis, parCommune: true, filtres: FILTRES_VIDES, suivis });
  return { ...doc, attrs: { ...(doc.attrs ?? {}), tableur: c.tableur } };
}
