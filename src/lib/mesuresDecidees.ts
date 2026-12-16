/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESURES-DECIDEES — Version 0.89.0 (piste 3) : les mesures de carte scolaire décidées, une par
 * ligne, dans la table Grist MesuresCarteScolaire.
 *
 * Les scénarios (§SCENARIOS) restent des simulations (UAI → classes ouvertes ou fermées). Ici vivent
 * les mesures telles qu'elles sont présentées et votées, avec ce que l'arrêté imprime : la nature (qui
 * donne la partie de l'arrêté), la quantité signée (+1, −1, +0,08), le rang du poste, les classes
 * après la mesure, l'observation. Ce module est la seule source du modèle : l'arrêté (§ARRETE) et le
 * suivi des conditionnelles (§CONDITIONNELLES) le lisent tous deux.
 *
 * Une mesure est prise à une **phase** : la carte scolaire de février (Ph1), les ajustements de juin
 * (Ph2) ou le constat de rentrée. Une mesure conditionnelle porte sa condition (un seuil d'effectif,
 * ou un texte libre) et se **lève** (elle devient ferme) ou s'**annule** au constat de rentrée.
 */

/** La nature d'une mesure : elle donne la partie de l'arrêté (le signe de la quantité fait le reste). */
export type NatureMesure = "poste-pre" | "poste-ele" | "decharge-direction" | "decharge-exceptionnelle" | "decharge-ter";
export type PhaseMesure = "ph1" | "ph2" | "rentree";
/** proposée (en préparation) → votée (CDEN) → levée ou annulée (conditionnelles, au constat). */
export type StatutMesure = "proposee" | "votee" | "levee" | "annulee";

export interface MesureDecidee {
  id: number;
  /** La rentrée de la mesure (2026 pour « 2026-2027 »). */
  rentree: number;
  uai: string;
  /** Le libellé de l'arrêté, « DREUX - École maternelle Condorcet » (repris de l'annuaire, modifiable). */
  libelle: string;
  nature: NatureMesure;
  /** +1, −1 pour un poste ; la fraction imprimée pour une décharge (0,08 ; 0,25…), signée. */
  quantite: number;
  /** Le rang du poste ouvert ou fermé (« 6e poste ») ; 0 s'il ne s'applique pas. */
  rang: number;
  /** Les classes de l'école après la mesure (« école à 6 classes ») ; 0 si inconnu. */
  classesApres: number;
  /** La décharge de direction après la mesure, en valeur exacte (1/3, 0,5, 1 = totale) ; 0 si sans objet. */
  dechargeApres: number;
  /** L'observation telle qu'elle s'imprime ; vide = celle que propose l'outil. */
  observation: string;
  phase: PhaseMesure;
  conditionnelle: boolean;
  /** La condition en mots (« si 150 élèves au constat ») ; le seuil s'il y en a un (0 sinon). */
  condition: string;
  seuil: number;
  /** Une conditionnelle déjà inscrite à un arrêté (une annulation fait alors un retrait). */
  dejaArretee: boolean;
  statut: StatutMesure;
  /** Le jour du dernier changement de statut (secondes), 0 sinon. */
  statutLe: number;
  /** La mesure d'origine (une décharge qui suit une ouverture) ; 0 sinon. */
  mesureLiee: number;
  commentaire: string;
  modifieLe: number;
  modifiePar: string;
  creePar: string;
}

export const NATURES: { id: NatureMesure; nom: string; poste: boolean }[] = [
  { id: "poste-pre", nom: "Poste en préélémentaire", poste: true },
  { id: "poste-ele", nom: "Poste en élémentaire", poste: true },
  { id: "decharge-direction", nom: "Décharge de direction", poste: false },
  { id: "decharge-exceptionnelle", nom: "Décharge exceptionnelle", poste: false },
  { id: "decharge-ter", nom: "Décharge complémentaire (TER)", poste: false },
];
export const PHASES: { id: PhaseMesure; nom: string; court: string }[] = [
  { id: "ph1", nom: "Carte scolaire (phase 1)", court: "Ph1" },
  { id: "ph2", nom: "Ajustements de juin (phase 2)", court: "Ph2" },
  { id: "rentree", nom: "Constat de rentrée", court: "Rentrée" },
];
export const STATUTS: { id: StatutMesure; nom: string }[] = [
  { id: "proposee", nom: "Proposée" },
  { id: "votee", nom: "Votée" },
  { id: "levee", nom: "Levée" },
  { id: "annulee", nom: "Annulée" },
];

const choix = <T extends string>(v: unknown, liste: { id: T }[], defaut: T): T => (liste.some((x) => x.id === v) ? (v as T) : defaut);
const nombre = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const estPoste = (n: NatureMesure) => n === "poste-pre" || n === "poste-ele";

/**
 * Par défaut, une conditionnelle de phase 1 est inscrite à l'arrêté de février (son annulation fait un
 * retrait), une de phase 2 n'entre à l'arrêté qu'une fois levée. Hypothèse tirée de l'arrêté de
 * novembre 2026, à confirmer ; la case se change mesure par mesure.
 */
export const dejaArreteeParDefaut = (p: PhaseMesure) => p === "ph1";

export function versMesure(l: Record<string, unknown>): MesureDecidee {
  const phase = choix(l.Phase, PHASES, "ph1");
  return {
    id: nombre(l.id),
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    uai: String(l.UAI ?? "").trim().toUpperCase(),
    libelle: String(l.Libelle ?? "").trim(),
    nature: choix(l.Nature, NATURES, "poste-ele"),
    quantite: nombre(l.Quantite),
    rang: Math.max(0, Math.round(nombre(l.Rang))),
    classesApres: Math.max(0, Math.round(nombre(l.ClassesApres))),
    dechargeApres: Math.max(0, nombre(l.DechargeApres)),
    observation: String(l.Observation ?? ""),
    phase,
    conditionnelle: !!l.Conditionnelle,
    condition: String(l.Condition ?? ""),
    seuil: Math.max(0, nombre(l.Seuil)),
    dejaArretee: l.DejaArretee === undefined || l.DejaArretee === null ? dejaArreteeParDefaut(phase) : !!l.DejaArretee,
    statut: choix(l.Statut, STATUTS, "proposee"),
    statutLe: nombre(l.StatutLe),
    mesureLiee: nombre(l.MesureLiee),
    commentaire: String(l.Commentaire ?? ""),
    modifieLe: nombre(l.ModifieLe),
    modifiePar: String(l.ModifiePar ?? ""),
    creePar: String(l.CreePar ?? ""),
  };
}

export type ChampsMesure = Omit<MesureDecidee, "id" | "modifieLe" | "modifiePar" | "creePar">;

/** Les champs Grist d'une mesure (création ou mise à jour). */
export function champsMesure(m: ChampsMesure, email: string, creation: boolean) {
  return {
    Rentree: m.rentree ? `${m.rentree}-${m.rentree + 1}` : "",
    UAI: m.uai.trim().toUpperCase(),
    Libelle: m.libelle.trim().slice(0, 200),
    Nature: m.nature,
    Quantite: m.quantite,
    Rang: m.rang || 0,
    ClassesApres: m.classesApres || 0,
    DechargeApres: m.dechargeApres || 0,
    Observation: m.observation.slice(0, 300),
    Phase: m.phase,
    Conditionnelle: m.conditionnelle,
    Condition: m.conditionnelle ? m.condition.slice(0, 200) : "",
    Seuil: m.conditionnelle ? m.seuil || 0 : 0,
    DejaArretee: m.dejaArretee,
    Statut: m.statut,
    StatutLe: m.statutLe || null,
    MesureLiee: m.mesureLiee || 0,
    Commentaire: m.commentaire.slice(0, 500),
    ModifieLe: Math.floor(Date.now() / 1000),
    ModifiePar: email,
    ...(creation ? { CreePar: email } : {}),
  };
}

/** La partie de l'arrêté : 1 à 7, dans l'ordre du modèle réel (ajouts puis retraits pour les postes). */
export type PartieArrete = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const PARTIES_ARRETE: Record<PartieArrete, string> = {
  1: "Ajouts de postes en préélémentaire",
  2: "Retraits de postes en préélémentaire",
  3: "Ajouts de postes en élémentaire",
  4: "Retraits de postes en élémentaire",
  5: "Décharges de direction",
  6: "Décharges exceptionnelles",
  7: "Décharges complémentaires (dans le cadre du TER)",
};

/** La partie de l'arrêté d'une quantité donnée (signe compris) pour une nature. */
export function partieArrete(m: { nature: NatureMesure; quantite: number }): PartieArrete {
  switch (m.nature) {
    case "poste-pre":
      return m.quantite >= 0 ? 1 : 2;
    case "poste-ele":
      return m.quantite >= 0 ? 3 : 4;
    case "decharge-direction":
      return 5;
    case "decharge-exceptionnelle":
      return 6;
    default:
      return 7;
  }
}

/** « 1er », « 6e ». */
export const rangEnMots = (n: number) => (n === 1 ? "1er" : `${n}e`);
/** Une fraction de décharge comme l'arrêté l'écrit : « 0,33 », « 0,5 », « décharge totale ». */
export function texteDecharge(d: number): string {
  if (d >= 1) return "décharge totale";
  return `décharge à ${String(Math.round(d * 100) / 100).replace(".", ",")}`;
}

/**
 * §CONDITIONNELLES — Le mot de la condition dans l'observation : « ouverture conditionnelle Ph2 »,
 * « ouverture conditionnelle ph1 annulée », « fermeture conditionnelle Ph1 levée »…
 */
export function motConditionnelle(m: Pick<MesureDecidee, "quantite" | "phase" | "statut" | "conditionnelle">): string {
  if (!m.conditionnelle) return "";
  const sens = m.quantite < 0 ? "fermeture" : "ouverture";
  const ph = m.phase === "rentree" ? "" : ` ${PHASES.find((p) => p.id === m.phase)!.court}`;
  return `${sens} conditionnelle${ph}${m.statut === "annulee" ? " annulée" : ""}`;
}

/** L'observation que propose l'outil, au format de l'arrêté réel. */
export function observationProposee(m: Pick<MesureDecidee, "nature" | "quantite" | "rang" | "classesApres" | "dechargeApres" | "phase" | "statut" | "conditionnelle">): string {
  if (estPoste(m.nature)) {
    const rang = m.rang ? `${rangEnMots(m.rang)} poste` : m.quantite < 0 ? "Fermeture" : "Ouverture";
    const cond = motConditionnelle(m);
    // Une ouverture annulée laisse l'école à ses classes d'avant (« école à 5 classes »).
    const n = m.classesApres && m.statut === "annulee" ? m.classesApres - Math.round(m.quantite) : m.classesApres;
    const classes = n > 0 ? `école à ${n} classes` : "";
    if (cond) return [`${rang} (${cond})`, classes].filter(Boolean).join(" - ");
    return [rang, classes].filter(Boolean).join(" - ");
  }
  const q = String(Math.abs(Math.round(m.quantite * 100) / 100)).replace(".", ",");
  const apres = m.dechargeApres ? texteDecharge(m.dechargeApres) : "";
  if (m.nature === "decharge-exceptionnelle") return [`décharge exceptionnelle de ${q}`, apres].filter(Boolean).join(" - ");
  if (m.nature === "decharge-ter") return [`décharge complémentaire de ${q}`, apres].filter(Boolean).join(" - ");
  return apres;
}

/** L'observation à imprimer : celle saisie, sinon celle que propose l'outil. */
export const observationDe = (m: MesureDecidee) => m.observation.trim() || observationProposee(m);

/**
 * Ce que l'arrêté a besoin de savoir d'une mesure (branché tel quel par §ARRETE) : conditionnelle ou
 * non, sa phase, annulée ou non.
 */
export function etatConditionnelle(m: MesureDecidee): { conditionnelle: boolean; phase: PhaseMesure; annulee: boolean; levee: boolean; enAttente: boolean } {
  return {
    conditionnelle: m.conditionnelle,
    phase: m.phase,
    annulee: m.statut === "annulee",
    levee: m.statut === "levee",
    enAttente: m.conditionnelle && (m.statut === "proposee" || m.statut === "votee"),
  };
}

/**
 * §CONDITIONNELLES-ARRETE — La ligne qu'une conditionnelle tranchée met dans l'arrêté du constat de
 * rentrée : levée et pas encore arrêtée → la mesure elle-même (+1) ; annulée et déjà arrêtée → son
 * retrait (−1) ; sinon rien (la levée confirme une ligne déjà arrêtée, l'annulation défait ce qui ne
 * l'était pas). `null` si la mesure n'a rien à y faire.
 */
export function ligneArreteRentree(m: MesureDecidee): { quantite: number; partie: PartieArrete; observation: string } | null {
  if (!m.conditionnelle) return null;
  if (m.statut === "levee" && !m.dejaArretee) return { quantite: m.quantite, partie: partieArrete(m), observation: observationDe(m) };
  if (m.statut === "annulee" && m.dejaArretee) {
    const q = -m.quantite;
    return { quantite: q, partie: partieArrete({ nature: m.nature, quantite: q }), observation: observationDe(m) };
  }
  return null;
}

/**
 * §CONDITIONNELLES-CONSTAT — La décision que propose le constat de rentrée pour une conditionnelle en
 * attente qui a un seuil : une ouverture se lève si l'effectif atteint le seuil ; une fermeture
 * s'annule s'il l'atteint (l'école garde sa classe), sinon elle se lève. L'effectif est celui de
 * l'école entière au constat. Rien n'est décidé : l'outil propose, l'agent valide.
 */
export interface PropositionConstat {
  mesure: MesureDecidee;
  effectif: number | null;
  decision: "levee" | "annulee" | null;
  raison: string;
}

export function propositionConstat(m: MesureDecidee, effectif: number | null): PropositionConstat {
  if (effectif === null) return { mesure: m, effectif, decision: null, raison: "Pas encore de constat pour cette école." };
  const el = `${effectif} élève${effectif > 1 ? "s" : ""} au constat`;
  if (!m.seuil) return { mesure: m, effectif, decision: null, raison: `${el} ; condition sans seuil : à trancher.` };
  const atteint = effectif >= m.seuil;
  const pour = `pour un seuil de ${m.seuil}`;
  if (m.quantite >= 0) return { mesure: m, effectif, decision: atteint ? "levee" : "annulee", raison: `${el} ${pour} : ${atteint ? "la condition est remplie" : `il manque ${m.seuil - effectif} élève${m.seuil - effectif > 1 ? "s" : ""}`}.` };
  return { mesure: m, effectif, decision: atteint ? "annulee" : "levee", raison: `${el} ${pour} : ${atteint ? "le seuil est atteint, l'école garde sa classe" : "le seuil n'est pas atteint, la fermeture se confirme"}.` };
}

/** Les conditionnelles d'une rentrée encore à trancher, avec la proposition du constat. */
export function conditionnellesATrancher(mesures: MesureDecidee[], rentree: number, effectif: (uai: string) => number | null): PropositionConstat[] {
  return mesures
    .filter((m) => m.rentree === rentree && etatConditionnelle(m).enAttente)
    .map((m) => propositionConstat(m, effectif(m.uai)))
    .sort((a, b) => a.mesure.libelle.localeCompare(b.mesure.libelle, "fr"));
}
