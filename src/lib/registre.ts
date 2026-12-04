/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGISTRE — Le registre du courrier départ : un numéro par courrier, et son circuit de signature.
 *
 * Le numéro (« DPM-2026-0042 ») est le rang du courrier dans son année, dans l'ordre où les
 * courriers ont été enregistrés. Il n'est jamais tiré d'un compteur : deux personnes qui
 * enregistrent au même instant reçoivent deux lignes distinctes, donc deux rangs distincts, et
 * chaque poste calcule le même numéro. Pour qu'il ne change jamais, une ligne du registre ne se
 * supprime pas : un courrier abandonné reste, marqué « Annulé ». La même formule est posée dans
 * Grist (colonne Numero), pour qui consulte la table directement.
 *
 * Le circuit suit l'usage de la division : le courrier se prépare, le chef de division vise le
 * papillon du parapheur, le parapheur part au cabinet pour la signature (le plus souvent l'IA-DASEN,
 * parfois la secrétaire générale), revient signé, puis part. Un courriel, que l'agent signe
 * lui-même, va directement de la préparation à l'envoi. N'importe qui dans le service fait
 * avancer le circuit : l'outil constate, il ne contrôle pas.
 */

export const PREFIXE_REGISTRE = "DPM";

export const NATURES = ["Courrier", "Note", "Arrêté", "Courriel", "Autre"] as const;
export type Nature = (typeof NATURES)[number];

export const ETATS = ["En préparation", "Au visa", "Au cabinet", "Signé", "Envoyé", "Annulé"] as const;
export type EtatRegistre = (typeof ETATS)[number];

export interface PasCircuit {
  etat: EtatRegistre;
  /** Secondes (heure de Grist). */
  le: number;
  par: string;
}

export interface EntreeRegistre {
  id: number;
  annee: number;
  objet: string;
  nature: Nature;
  destinataires: string;
  nbDestinataires: number;
  dossier: number;
  redacteur: string;
  le: number;
  /** Identifiant du signataire (Configuration « Signataires »), ou « redacteur ». */
  signataire: string;
  etat: EtatRegistre;
  circuit: PasCircuit[];
  fichier: number;
  courrier: number;
  note: string;
}

/** §REGISTRE-NUMERO — Les numéros de tout le registre : le rang de chaque ligne dans son année. */
export function numeroter(entrees: Pick<EntreeRegistre, "id" | "annee">[]): Map<number, string> {
  const parAnnee = new Map<number, number[]>();
  for (const e of entrees) {
    if (e.id <= 0) continue; // ligne pas encore enregistrée (coupure de réseau) : pas de numéro provisoire
    parAnnee.set(e.annee, [...(parAnnee.get(e.annee) ?? []), e.id]);
  }
  const res = new Map<number, string>();
  for (const [annee, ids] of parAnnee) {
    ids.sort((a, b) => a - b).forEach((id, i) => res.set(id, formatNumero(annee, i + 1)));
  }
  return res;
}

export const formatNumero = (annee: number, rang: number) => `${PREFIXE_REGISTRE}-${annee}-${String(rang).padStart(4, "0")}`;

/** La formule de la colonne Numero dans Grist : la même règle, calculée par Grist. */
export const FORMULE_NUMERO = `"${PREFIXE_REGISTRE}-%s-%04d" % ($Annee, len([r for r in Registre.lookupRecords(Annee=$Annee) if r.id <= $id]))`;

/** Les étapes du circuit selon la nature du document. */
export function etapes(nature: Nature): EtatRegistre[] {
  return nature === "Courriel" ? ["En préparation", "Envoyé"] : ["En préparation", "Au visa", "Au cabinet", "Signé", "Envoyé"];
}

export function etapeSuivante(e: Pick<EntreeRegistre, "nature" | "etat">): EtatRegistre | null {
  if (e.etat === "Annulé") return null;
  const liste = etapes(e.nature);
  const i = liste.indexOf(e.etat);
  return i >= 0 && i < liste.length - 1 ? liste[i + 1] : null;
}

/** Le libellé du bouton qui fait passer à l'étape suivante. */
export const ACTIONS: Record<EtatRegistre, string> = {
  "En préparation": "Prêt",
  "Au visa": "Déposer au visa du chef",
  "Au cabinet": "Visé : déposer au cabinet",
  Signé: "Revenu signé",
  Envoyé: "Envoyé",
  Annulé: "Annuler",
};

/** Ce que dit chaque état, en clair. */
export const DESCRIPTIONS: Record<EtatRegistre, string> = {
  "En préparation": "En cours de rédaction",
  "Au visa": "Au visa du chef de division",
  "Au cabinet": "Au cabinet, pour signature",
  Signé: "Signé, prêt à partir",
  Envoyé: "Parti",
  Annulé: "Abandonné (le numéro reste réservé)",
};

/** Le circuit enregistré : illisible ou absent, il devient vide (jamais d'erreur). */
export function lireCircuit(json: string): PasCircuit[] {
  try {
    const v = JSON.parse(json || "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((p) => p && ETATS.includes(p.etat) && typeof p.le === "number")
      .map((p) => ({ etat: p.etat as EtatRegistre, le: p.le as number, par: String(p.par ?? "") }));
  } catch {
    return [];
  }
}

/** Le moment où l'entrée est passée par un état (le dernier passage), ou null. */
export function passage(e: Pick<EntreeRegistre, "circuit">, etat: EtatRegistre): PasCircuit | null {
  return [...e.circuit].reverse().find((p) => p.etat === etat) ?? null;
}

// ————————————————————————————————————————————————————————————— Signataires

/**
 * §REGISTRE-SIGNATAIRES — Les signataires habituels, réglés par l'administrateur dans
 * Configuration (« Signataires », en JSON). Leurs noms ne vivent que dans le document Grist :
 * jamais dans le code publié.
 */
export interface Signataire {
  id: string;
  /** Ce qu'on lit dans les listes : « Le DASEN », « La secrétaire générale par intérim ». */
  libelle: string;
  /** Le bloc de signature, tel qu'il figure au bas du courrier (plusieurs lignes). */
  bloc: string;
}

export const CLE_SIGNATAIRES = "Signataires";
export const SIGNATAIRE_REDACTEUR: Signataire = { id: "redacteur", libelle: "Le rédacteur (courriel)", bloc: "" };

export function lireSignataires(json: string | undefined): Signataire[] {
  try {
    const v = JSON.parse(json || "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((s) => s && typeof s.libelle === "string" && s.libelle.trim())
      .map((s, i) => ({ id: String(s.id || `s${i + 1}`), libelle: String(s.libelle).trim(), bloc: String(s.bloc ?? "") }));
  } catch {
    return [];
  }
}

export function ecrireSignataires(s: Signataire[]): string {
  return JSON.stringify(s.map(({ id, libelle, bloc }) => ({ id, libelle, bloc })));
}

/** Un résumé des destinataires d'un publipostage, pour le registre (« 12 écoles : Chartres, Lucé… »). */
export function resumeDestinataires(noms: string[], max = 3): string {
  const uniques = [...new Set(noms.map((n) => n.trim()).filter(Boolean))];
  if (uniques.length <= max) return uniques.join(", ");
  return `${uniques.slice(0, max).join(", ")} et ${uniques.length - max} autre${uniques.length - max > 1 ? "s" : ""}`;
}

/** Recherche dans le registre : numéro, objet, destinataires, note (sans accents ni casse). */
export function correspond(e: EntreeRegistre, numero: string, requete: string): boolean {
  const n = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = n(requete.trim());
  if (!q) return true;
  return q.split(/\s+/).every((mot) => n(`${numero} ${e.objet} ${e.destinataires} ${e.note} ${e.nature}`).includes(mot));
}
