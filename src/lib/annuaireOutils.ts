/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ANNUAIRE — Version 0.24.1 : la logique de la famille « Annuaire » de la boîte à outils.
 * Les données sont celles de l'annuaire de l'outil (sources officielles complétées par l'équipe,
 * §ANNUAIRE-ASSEMBLER) ; les filtres sont ceux des courriers (§PUBLIPOSTAGE-FILTRES).
 */
import { adressePostale, Fiche, formuleAppel, normaliser, rechercher } from "./annuaire";
import { cleListe } from "./listes";
import type { ZoneCommune } from "./secteurs";

export interface ChampAnnuaire {
  id: string;
  libelle: string;
  valeur: (f: Fiche) => string;
}

/** §BOITE-ANNUAIRE-CHAMPS — Les colonnes qu'on peut tirer de l'annuaire, dans l'ordre d'un tableau. */
export const CHAMPS_ANNUAIRE: ChampAnnuaire[] = [
  { id: "uai", libelle: "UAI", valeur: (f) => f.uai },
  { id: "nom", libelle: "Nom", valeur: (f) => f.nom },
  { id: "nature", libelle: "Nature", valeur: (f) => f.nature },
  { id: "statut", libelle: "Statut", valeur: (f) => f.statut },
  { id: "adresse", libelle: "Adresse", valeur: (f) => f.adresse.join(", ") },
  { id: "codePostal", libelle: "Code postal", valeur: (f) => f.codePostal },
  { id: "commune", libelle: "Commune", valeur: (f) => f.commune },
  { id: "codeCommune", libelle: "Code INSEE", valeur: (f) => f.codeCommune },
  { id: "telephone", libelle: "Téléphone", valeur: (f) => f.telephone },
  { id: "courriel", libelle: "Courriel", valeur: (f) => f.courriel },
  { id: "circonscription", libelle: "Circonscription", valeur: (f) => f.circonscription },
  { id: "bassin", libelle: "Bassin", valeur: (f) => f.bassin },
  { id: "educationPrioritaire", libelle: "Éducation prioritaire", valeur: (f) => f.educationPrioritaire },
  { id: "civilite", libelle: "Civilité", valeur: (f) => f.responsable?.civilite ?? "" },
  { id: "responsable", libelle: "Direction", valeur: (f) => f.responsable?.nom ?? "" },
  { id: "formule", libelle: "Formule d'appel", valeur: (f) => formuleAppel(f, f.responsable?.civilite ?? "") },
  { id: "blocAdresse", libelle: "Bloc d'adresse", valeur: (f) => adressePostale(f) },
];

/** Les champs proposés par défaut (ceux d'une liste de diffusion ordinaire). */
export const CHAMPS_PAR_DEFAUT = ["uai", "nom", "nature", "statut", "adresse", "codePostal", "commune", "telephone", "courriel", "circonscription"];

export const valeursAnnuaire = (f: Fiche, champs: string[]) => champs.map((id) => CHAMPS_ANNUAIRE.find((c) => c.id === id)?.valeur(f) ?? "");
export const libellesAnnuaire = (champs: string[]) => champs.map((id) => CHAMPS_ANNUAIRE.find((c) => c.id === id)?.libelle ?? id);

/** Les adresses électroniques d'une liste de fiches, sans doublon, prêtes pour le champ « Cci ». */
export const courrielsDe = (fiches: Fiche[]) => [...new Set(fiches.map((f) => f.courriel.trim().toLowerCase()).filter(Boolean))];

export const UAI = /^\d{7}[A-Za-z]$/;

/** §BOITE-ANNUAIRE-COLONNES — La colonne qui contient le plus d'UAI (au moins un tiers des lignes), ou -1. */
export function colonneUai(lignes: string[][], entete: boolean): number {
  const corps = lignes.slice(entete ? 1 : 0, 400);
  const largeur = Math.max(0, ...corps.map((l) => l.length));
  let meilleure = -1;
  let max = 0;
  for (let c = 0; c < largeur; c++) {
    const n = corps.filter((l) => UAI.test((l[c] ?? "").trim())).length;
    if (n > max) {
      max = n;
      meilleure = c;
    }
  }
  return max >= Math.max(1, corps.length / 3) ? meilleure : -1;
}

/** La première colonne dont le titre contient l'un des mots (« nom », « école »…), ou -1. */
export function colonneParTitre(entetes: string[], mots: string[], exclure: number[] = []): number {
  const cles = entetes.map(cleListe);
  for (const m of mots) {
    const i = cles.findIndex((e, k) => !exclure.includes(k) && (e === m || e.split(" ").includes(m)));
    if (i >= 0) return i;
  }
  return -1;
}

export type Rapprochement = { fiche: Fiche; mode: "uai" | "nom" } | { fiche: null; mode: "" };

/** Les mots trop communs pour retrouver un établissement par son nom. */
const MOTS_GENERIQUES = new Set(["ecole", "ecoles", "elementaire", "maternelle", "primaire", "publique", "privee", "college", "lycee", "general", "professionnel", "technologique", "de", "du", "des", "la", "le", "les", "l", "d", "et", "groupe", "scolaire", "ep", "em", "ee", "epu", "epr", "mat", "elem", "prim"]);

/**
 * §BOITE-ANNUAIRE-RAPPROCHER — L'établissement d'une ligne de tableau : par l'UAI d'abord (sûr),
 * sinon par le nom et la commune (à vérifier : une homonymie reste possible). Les mairies ne sont
 * pas cherchées par le nom : « Mairie » seul ne dirait rien.
 */
export function rapprocher(fiches: Fiche[], index: Map<string, Fiche>, ligne: { uai?: string; nom?: string; commune?: string }): Rapprochement {
  const uai = (ligne.uai ?? "").trim().toUpperCase();
  if (UAI.test(uai)) {
    const f = index.get(uai);
    return f ? { fiche: f, mode: "uai" } : { fiche: null, mode: "" };
  }
  const nom = (ligne.nom ?? "").trim();
  if (!nom) return { fiche: null, mode: "" };
  const etablissements = new Set<Fiche["categorie"]>(["ecole", "college", "lycee", "autre"]);
  const commune = (ligne.commune ?? "").trim();
  const essais = [`${nom} ${commune}`, `${normaliser(nom).split(" ").filter((m) => !MOTS_GENERIQUES.has(m)).join(" ")} ${commune}`];
  for (const q of essais) {
    if (!normaliser(q)) continue;
    const r = rechercher(fiches, q, etablissements);
    // Avec une commune, l'établissement doit y être ; sans, seul un résultat unique est retenu.
    const dans = commune ? r.filter((f) => normaliser(f.commune) === normaliser(commune)) : r;
    if (dans.length === 1 || (dans.length > 1 && commune && normaliser(dans[0].nom) === normaliser(nom))) return { fiche: dans[0], mode: "nom" };
    if (!commune && r.length === 1) return { fiche: r[0], mode: "nom" };
  }
  return { fiche: null, mode: "" };
}

/** L'index des fiches par UAI. */
export const indexUai = (fiches: Fiche[]) => new Map(fiches.filter((f) => f.uai).map((f) => [f.uai.toUpperCase(), f]));

export interface Commune {
  code: string;
  nom: string;
}

/** Les communes de l'annuaire (d'après les mairies et les établissements), triées. */
export function communesDe(fiches: Fiche[]): Commune[] {
  const m = new Map<string, string>();
  for (const f of fiches) if (f.codeCommune && f.commune && (!m.has(f.codeCommune) || f.categorie === "mairie")) m.set(f.codeCommune, f.commune);
  return [...m].map(([code, nom]) => ({ code, nom })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** Les codes des communes d'un collège de secteur (une ville partagée compte dans chacun de ses collèges). */
export function communesDuSecteur(zones: Map<string, ZoneCommune[]>, cle: string): string[] {
  return [...zones].filter(([, l]) => l.some((z) => z.cle === cle)).map(([code]) => code);
}
