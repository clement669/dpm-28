/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-TABLEUR — Version 0.51.0 : les colonnes d'un tableur, comme champs d'un document.
 *
 * On importe un tableau (Excel ou CSV) dans un document de « Rédiger » : sa première ligne donne le
 * nom des colonnes, et chaque colonne devient un champ, au même titre que « Commune » ou « Formule
 * d'appel ». Les lignes se rattachent aux destinataires par l'UAI (de préférence) ou, à défaut, par
 * la commune (nom ou code INSEE). Le tableau est rangé dans le document lui-même : toute l'équipe le
 * voit, et il suit le document.
 */
import type { Fiche } from "./annuaire";
import { normaliser } from "./annuaire";
import { colonneParTitre, colonneUai, UAI } from "./annuaireOutils";
import { Champ, CHAMPS, cleChamp, Destinataire } from "./publipostage";
import type { Reconnaissance } from "./reconnaissance";

/** Au-delà, le document deviendrait lourd à partager : on le dit à l'import. */
export const LIGNES_MAX = 2000;
export const COLONNES_MAX = 40;

export interface TableurDocument {
  /** Le nom du fichier importé. */
  nom: string;
  colonnes: string[];
  lignes: string[][];
  /** La colonne qui rattache une ligne à un destinataire. */
  cle: number;
  mode: "uai" | "commune";
}

/** Ce que l'import a compris d'un tableau, ou pourquoi il ne peut pas servir. */
export type LectureTableur = { tableur: TableurDocument; coupees: number; dejaConnues: string[] } | { erreur: string };

/**
 * Lit un tableau brut (la première ligne est l'en-tête). Les colonnes sans titre sont laissées de
 * côté ; un titre déjà pris par un champ de l'annuaire (« Commune », « UAI »…) reste lisible pour
 * rattacher les lignes, mais n'est pas proposé comme champ : le champ de l'annuaire passe d'abord.
 */
export function lireTableurDocument(nom: string, brut: string[][]): LectureTableur {
  const lignes = brut.filter((l) => l.some((c) => (c ?? "").trim()));
  if (lignes.length < 2) return { erreur: "Ce tableau n'a pas de ligne sous son en-tête." };
  const entete = lignes[0].map((c) => (c ?? "").trim());
  const garder = entete.map((t, i) => (t ? i : -1)).filter((i) => i >= 0).slice(0, COLONNES_MAX);
  if (!garder.length) return { erreur: "La première ligne de ce tableau doit donner le nom des colonnes." };
  const colonnes = garder.map((i) => entete[i]);
  const corps = lignes.slice(1, LIGNES_MAX + 1).map((l) => garder.map((i) => String(l[i] ?? "").trim()));
  const tableau = [colonnes, ...corps];
  let cle = colonneUai(tableau, true);
  let mode: TableurDocument["mode"] = "uai";
  if (cle < 0) {
    cle = colonneParTitre(colonnes, ["uai", "rne"]);
    if (cle < 0) {
      mode = "commune";
      cle = colonneParTitre(colonnes, ["commune", "code insee", "insee", "ville", "localite"]);
    }
  }
  if (cle < 0) return { erreur: "Il faut une colonne d'UAI (ou de RNE), ou à défaut une colonne « Commune », pour savoir à qui va chaque ligne." };
  const connus = new Set(CHAMPS.map((c) => cleChamp(c.nom)));
  return {
    tableur: { nom, colonnes, lignes: corps, cle, mode },
    coupees: Math.max(0, lignes.length - 1 - LIGNES_MAX),
    dejaConnues: colonnes.filter((c) => connus.has(cleChamp(c))),
  };
}

/** Les colonnes proposées comme champs : celles dont le nom n'est pas déjà un champ de l'annuaire. */
export function colonnesChamps(t: TableurDocument | null | undefined): string[] {
  if (!t) return [];
  const connus = new Set(CHAMPS.map((c) => cleChamp(c.nom)));
  return t.colonnes.filter((c) => !connus.has(cleChamp(c)));
}

/** Un champ « colonne », pour le menu des champs (§CHAMP-MENU). */
export function champColonne(nom: string, t: TableurDocument): Champ {
  const i = t.colonnes.indexOf(nom);
  const exemple = t.lignes.find((l) => l[i])?.[i] ?? "";
  return { nom, groupe: "Tableur", aide: `Colonne du tableur « ${t.nom} »`, exemple: exemple || "(vide)", valeur: (d) => d.colonnes?.[cleChamp(nom)] ?? "" };
}

const cleCommune = (s: string) => normaliser(s).replace(/^(saint|sainte) /, (m) => m.replace(" ", "-")).replace(/[\s-]+/g, " ").trim();

/** La ligne du tableur qui revient à une fiche, s'il y en a une. */
function ligneDe(t: TableurDocument, f: Fiche): string[] | undefined {
  if (t.mode === "uai") {
    const uai = f.uai.toUpperCase();
    return uai ? t.lignes.find((l) => (l[t.cle] ?? "").trim().toUpperCase() === uai) : undefined;
  }
  const nom = cleCommune(f.commune);
  return t.lignes.find((l) => {
    const v = (l[t.cle] ?? "").trim();
    return v === f.codeCommune || cleCommune(v) === nom;
  });
}

/**
 * Les valeurs du tableur pour un destinataire. Pour un courrier au maire qui regroupe plusieurs
 * établissements, c'est la ligne du premier établissement qui en a une, puis celle de la mairie.
 */
export function valeursTableur(t: TableurDocument | null | undefined, d: Destinataire): Record<string, string> | undefined {
  if (!t) return undefined;
  const ligne = [d.fiche, ...d.etablissements].map((f) => ligneDe(t, f)).find(Boolean);
  if (!ligne) return undefined;
  return Object.fromEntries(t.colonnes.map((c, i) => [cleChamp(c), ligne[i] ?? ""]));
}

/** Le destinataire, complété des valeurs du tableur. */
export const avecTableur = (t: TableurDocument | null | undefined, d: Destinataire): Destinataire => {
  const colonnes = valeursTableur(t, d);
  return colonnes ? { ...d, colonnes } : d;
};

/** Les fiches de l'annuaire que désignent les lignes du tableur, et les lignes restées sans fiche. */
export function fichesDuTableur(t: TableurDocument, fiches: Fiche[]): { fiches: Fiche[]; introuvables: string[] } {
  const r = new Map<string, Fiche>();
  const introuvables: string[] = [];
  const parUai = new Map(fiches.filter((f) => f.uai).map((f) => [f.uai.toUpperCase(), f]));
  for (const l of t.lignes) {
    const v = (l[t.cle] ?? "").trim();
    if (!v) continue;
    let f: Fiche | undefined;
    if (t.mode === "uai") f = UAI.test(v) ? parUai.get(v.toUpperCase()) : undefined;
    else {
      const nom = cleCommune(v);
      // Une commune désigne sa mairie.
      f = fiches.find((x) => x.categorie === "mairie" && (x.codeCommune === v || cleCommune(x.commune) === nom));
    }
    if (f) r.set(f.cle, f);
    else introuvables.push(v);
  }
  return { fiches: [...r.values()], introuvables };
}

/**
 * §CHAMP-EN-DUR — Les valeurs d'un tableur écrites en toutes lettres dans un texte (« 24 élèves »
 * quand la colonne « Effectif » vaut 24 pour ce destinataire) : on propose d'en faire le champ.
 * Seules les valeurs d'au moins deux caractères comptent, aux limites de mots.
 */
export function reconnaitreColonnes(paragraphes: string[], colonnes: Record<string, string>, noms: string[]): Reconnaissance[] {
  const r: Reconnaissance[] = [];
  const lettre = /[\p{L}\p{N}]/u;
  for (const nom of noms) {
    const valeur = (colonnes[cleChamp(nom)] ?? "").trim();
    if (valeur.length < 2) continue;
    const occurrences: Reconnaissance["occurrences"] = [];
    paragraphes.forEach((p, i) => {
      for (let k = p.indexOf(valeur); k >= 0; k = p.indexOf(valeur, k + 1)) {
        if (!lettre.test(p[k - 1] ?? "") && !lettre.test(p[k + valeur.length] ?? "")) occurrences.push({ paragraphe: i, debut: k, fin: k + valeur.length });
      }
    });
    if (occurrences.length) r.push({ cle: `tableur:${cleChamp(nom)}`, champ: nom, valeur, raison: "colonne du tableur", parDefaut: false, occurrences });
  }
  return r;
}
