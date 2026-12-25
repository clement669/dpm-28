/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-PUBLIPOSTAGE — Version 0.51.0 : publiposter un document de « Rédiger ».
 *
 * Le document lui-même est le modèle : ses champs (§CHAMP-NOEUD) prennent la valeur de chaque
 * destinataire, choisi dans l'annuaire comme dans « Courriers » (filtres, listes, courrier par
 * commune). Le choix des destinataires est rangé dans le document, pour toute l'équipe, comme
 * « Remplir pour » (§CHAMP-REMPLIR).
 */
import type { Noeud } from "./exportWord";
import { Filtres, FILTRES_VIDES } from "./publipostage";

export interface EtatPublipostage {
  filtres: Filtres;
  /** Les fiches cochées (clés de l'annuaire). */
  choisis: string[];
  parCommune: boolean;
  /** « Madame le Maire » au lieu de « Madame la Maire », dans tout le document. */
  maireAuMasculin: boolean;
  /** La ligne du registre du courrier départ (0 : pas encore enregistré). */
  registre: number;
  /** Les courriels déjà ouverts (envoi un par un). */
  ouverts: string[];
  /** 0.53.0 (§CHAMP-COURRIELS) : l'objet et le message des courriels, champs compris (vides : ceux par défaut). */
  courrielObjet?: string;
  courrielTexte?: string;
  /** La lettre part en PDF jointe (par défaut), ou dans le corps du message. */
  courrielTexteSeul?: boolean;
}

/** Le message par défaut d'un courriel qui accompagne la lettre en PDF. */
export const MESSAGE_PAR_DEFAUT = "«Formule d'appel»,\n\nVeuillez trouver ci-joint le courrier « {titre} ».\n\n«Formule de politesse»";

export const PUBLIPOSTAGE_NEUF: EtatPublipostage = { filtres: FILTRES_VIDES, choisis: [], parCommune: false, maireAuMasculin: false, registre: 0, ouverts: [] };

export const lirePublipostage = (x: unknown): EtatPublipostage => ({ ...PUBLIPOSTAGE_NEUF, ...((x as Partial<EtatPublipostage> | null) ?? {}) });

/**
 * Le texte d'un document, champs compris (« «Commune» »), un paragraphe par ligne : pour le
 * courriel, les mentions obligatoires et le bilan des champs. L'en-tête de courrier est laissé de
 * côté (il a sa propre place), sauf sa date et son suivi qui ne servent pas ici.
 */
export function texteDuDocument(doc: Noeud, champ: (jeton: string) => string = (j) => `«${j}»`): string {
  const lignes: string[] = [];
  const enLigne = (n: Noeud): string => {
    if (n.type === "text") return n.text ?? "";
    if (n.type === "champ") return champ(String(n.attrs?.jeton ?? ""));
    if (n.type === "hardBreak") return "\n";
    return (n.content ?? []).map(enLigne).join("");
  };
  const parcourir = (n: Noeud, puce: string) => {
    if (n.type === "enTete") return;
    if (n.type === "paragraph" || n.type === "heading") {
      lignes.push(puce + enLigne(n));
      return;
    }
    // 0.117.0 : une ligne de tableau tient sur une ligne, cases séparées.
    if (n.type === "tableRow") {
      lignes.push((n.content ?? []).map((x) => (x.content ?? []).map(enLigne).join(" ").trim()).join(" | "));
      return;
    }
    const p = n.type === "bulletList" || n.type === "orderedList" ? "- " : puce;
    for (const e of n.content ?? []) parcourir(e, p);
  };
  for (const n of doc.content ?? []) parcourir(n, "");
  while (lignes.length && !lignes[lignes.length - 1].trim()) lignes.pop();
  return lignes.join("\n");
}

/** Les jetons des champs d'un document, dans l'ordre. */
export function jetonsDuDocument(doc: Noeud): string[] {
  const r: string[] = [];
  const parcourir = (n: Noeud) => {
    if (n.type === "champ") r.push(String(n.attrs?.jeton ?? ""));
    for (const e of n.content ?? []) parcourir(e);
  };
  parcourir(doc);
  return r;
}
