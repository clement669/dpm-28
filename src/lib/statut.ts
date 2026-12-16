/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §STATUT — Version 0.29.1 (lot 19) : le statut que chacun choisit, s'il le veut.
 *
 * Décision du cadrage (lot 19) : un statut choisi par chacun, jamais une présence automatique.
 * 0.88.0 (décision de Clément, 15 déc. 2026) : un statut automatique s'affiche quand personne n'en a
 * choisi (§STATUT-AUTO) : « Pas joignable » le week-end, les jours fériés et en dehors des horaires,
 * « Absence » un jour de congé (jamais le motif), « En ligne » quand l'outil est ouvert. Chacun le règle ou
 * le coupe dans Mes réglages, et un statut choisi l'emporte toujours. Toujours rien de type « vu à 14 h 03 ». Un statut a une fin, choisie en même temps (dans une heure, ce
 * soir, demain matin…) ; passé ce moment, il disparaît de lui-même, sans que personne n'ait à y
 * penser. Il est rangé dans la colonne Statut de la table Agents, en JSON :
 * { "etat": "reunion", "mot": "Commission jusqu'à midi", "jusqua": 1765000000 }.
 */

export type EtatStatut = "disponible" | "reunion" | "concentration" | "deplacement" | "teletravail" | "absence" | "pasJoignable";

export interface DefStatut {
  id: EtatStatut;
  libelle: string;
  icone: string;
  /** Classe de couleur de la pastille (voir §STYLE-STATUT). */
  couleur: "vert" | "rouge" | "violet" | "orange" | "bleu" | "gris";
  /** Une suggestion de mot, pour aider à l'écrire. */
  exemple: string;
}

export const STATUTS: DefStatut[] = [
  { id: "disponible", libelle: "Disponible", icone: "fr-icon-checkbox-circle-line", couleur: "vert", exemple: "N'hésitez pas à m'appeler" },
  { id: "reunion", libelle: "En réunion", icone: "fr-icon-team-line", couleur: "rouge", exemple: "Commission jusqu'à midi" },
  { id: "concentration", libelle: "Concentration", icone: "fr-icon-headphone-line", couleur: "violet", exemple: "Je boucle la carte scolaire" },
  { id: "deplacement", libelle: "En déplacement", icone: "fr-icon-car-line", couleur: "orange", exemple: "Visite d'école à Lucé" },
  { id: "teletravail", libelle: "Télétravail", icone: "fr-icon-home-4-line", couleur: "bleu", exemple: "Joignable sur mon portable" },
  { id: "absence", libelle: "Absence", icone: "fr-icon-calendar-line", couleur: "gris", exemple: "De retour lundi" },
  { id: "pasJoignable", libelle: "Pas joignable", icone: "fr-icon-moon-line", couleur: "gris", exemple: "Je reprends demain matin" },
];

/** §STATUT-EN-LIGNE — « En ligne » ne se choisit pas : l'outil le constate (outil ouvert). */
export const DEF_EN_LIGNE: DefStatut = { id: "disponible", libelle: "En ligne", icone: "fr-icon-checkbox-circle-line", couleur: "vert", exemple: "" };

export interface Statut {
  etat: EtatStatut;
  mot: string;
  /** Fin du statut, en secondes ; 0 : jusqu'à ce que je le change. */
  jusqua: number;
}

/** Le statut en cours, ou null (rien choisi, illisible, ou échu). */
export function statutEnCours(brut: string | undefined, maintenant = Date.now() / 1000): (Statut & { def: DefStatut }) | null {
  if (!brut) return null;
  try {
    const s = JSON.parse(brut) as Statut;
    const def = STATUTS.find((x) => x.id === s.etat);
    if (!def || (s.jusqua && s.jusqua <= maintenant)) return null;
    return { etat: s.etat, mot: String(s.mot ?? "").slice(0, 80), jusqua: Number(s.jusqua) || 0, def };
  } catch {
    return null;
  }
}

/** « jusqu'à 14 h 30 », « jusqu'à demain 9 h », « jusqu'à lundi » : la fin, lisible. */
export function finLisible(jusqua: number, maintenant = new Date()): string {
  if (!jusqua) return "";
  const d = new Date(jusqua * 1000);
  const h = `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, "0")}` : ""}`;
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 86400000);
  if (ecart === 0) return `jusqu'à ${h}`;
  if (ecart === 1) return `jusqu'à demain ${h}`;
  if (ecart < 7) return `jusqu'à ${d.toLocaleDateString("fr-FR", { weekday: "long" })} ${h}`;
  return `jusqu'au ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

/** Le statut en une ligne : « En réunion jusqu'à 14 h · Commission ». */
export function statutLisible(s: Statut & { def: DefStatut }, maintenant = new Date()): string {
  return [s.def.libelle + (s.jusqua ? ` ${finLisible(s.jusqua, maintenant)}` : ""), s.mot].filter(Boolean).join(" · ");
}

/** Le prochain jour ouvré (lundi à vendredi) après d, à l'heure dite. */
function prochainOuvre(d: Date, heure: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, heure);
  while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1);
  return x;
}

/** Les fins proposées, selon l'heure qu'il est et l'heure de sortie de la division (en minutes). */
export function finsProposees(maintenant: Date, sortie = 17 * 60): { libelle: string; jusqua: number }[] {
  const s = (d: Date) => Math.floor(d.getTime() / 1000);
  const dans = (min: number) => new Date(maintenant.getTime() + min * 60000);
  const r: { libelle: string; jusqua: number }[] = [
    { libelle: "30 minutes", jusqua: s(dans(30)) },
    { libelle: "1 heure", jusqua: s(dans(60)) },
    { libelle: "2 heures", jusqua: s(dans(120)) },
  ];
  const soir = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), Math.floor(sortie / 60), sortie % 60);
  if (soir.getTime() - maintenant.getTime() > 2.5 * 3600000) r.push({ libelle: "Jusqu'à ce soir", jusqua: s(soir) });
  r.push({ libelle: "Jusqu'au prochain jour ouvré", jusqua: s(prochainOuvre(maintenant, 8)) });
  // Fin de semaine : vendredi soir (ou lundi matin, si c'est déjà vendredi soir ou le week-end).
  const vendredi = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + ((5 - maintenant.getDay() + 7) % 7), Math.floor(sortie / 60), sortie % 60);
  if (vendredi.getTime() - maintenant.getTime() > 24 * 3600000) r.push({ libelle: "Jusqu'à la fin de la semaine", jusqua: s(vendredi) });
  r.push({ libelle: "Jusqu'à ce que je le change", jusqua: 0 });
  return r;
}

// ---------------------------------------------------------------------------
// §STATUT-AUTO — Version 0.88.0 : le statut automatique, quand rien n'est choisi.

/** Ce que chacun règle dans Mes réglages (tout activé par défaut). Les heures, en minutes ; null : celles de la division. */
export interface ReglageStatutAuto {
  actif: boolean;
  /** Week-ends, jours fériés et fermetures du service : « Pas joignable ». */
  joursNonOuvres: boolean;
  /** Avant l'heure d'arrivée et après l'heure de sortie : « Pas joignable ». */
  horsHoraires: boolean;
  /** Un congé posé ou une indisponibilité : « Absence » (sans motif). */
  absences: boolean;
  /** L'outil ouvert : « En ligne ». */
  enLigne: boolean;
  arrivee: number | null;
  sortie: number | null;
}

export const STATUT_AUTO_PAR_DEFAUT: ReglageStatutAuto = { actif: true, joursNonOuvres: true, horsHoraires: true, absences: true, enLigne: true, arrivee: null, sortie: null };

/** Lit le réglage (JSON des paramètres), prudemment. */
export function lireStatutAuto(v: unknown): ReglageStatutAuto {
  const b = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const heure = (x: unknown) => (typeof x === "number" && x > 0 && x < 24 * 60 ? Math.round(x) : null);
  return {
    actif: b.actif !== false,
    joursNonOuvres: b.joursNonOuvres !== false,
    horsHoraires: b.horsHoraires !== false,
    absences: b.absences !== false,
    enLigne: b.enLigne !== false,
    arrivee: heure(b.arrivee),
    sortie: heure(b.sortie),
  };
}

/** Un statut tel qu'il s'affiche : choisi par la personne, ou automatique (auto). */
export type StatutAffiche = Statut & { def: DefStatut; auto: boolean };

export interface ContexteStatutAuto {
  maintenant: Date;
  reglage: ReglageStatutAuto;
  /** Horaires de la division, en minutes. */
  arrivee: number;
  sortie: number;
  sortieVendredi: number;
  /** Le nom du jour fermé (« Week-end », « Noël », « Fermeture du service »), ou null pour un jour ouvré. */
  jourFerme: (d: Date) => string | null;
  /** Absente ou absent ce jour : la demi-journée concernée, ou null. */
  absence: { matin: boolean; apresMidi: boolean } | null;
  /** L'outil est ouvert sur au moins un poste de la personne. */
  enLigne: boolean;
}

/** Le prochain moment où la personne est de nouveau là : la prochaine arrivée un jour ouvré. */
function prochaineArrivee(c: ContexteStatutAuto, arrivee: number): number {
  const d = new Date(c.maintenant.getFullYear(), c.maintenant.getMonth(), c.maintenant.getDate(), Math.floor(arrivee / 60), arrivee % 60);
  if (d.getTime() <= c.maintenant.getTime()) d.setDate(d.getDate() + 1);
  for (let i = 0; i < 40 && c.jourFerme(d); i++) d.setDate(d.getDate() + 1);
  return Math.floor(d.getTime() / 1000);
}

/** Le statut automatique d'une personne, ou null (rien à dire). */
export function statutAutomatique(c: ContexteStatutAuto): StatutAffiche | null {
  const r = c.reglage;
  if (!r.actif) return null;
  const def = (id: EtatStatut) => STATUTS.find((x) => x.id === id)!;
  const arrivee = r.arrivee ?? c.arrivee;
  const vendredi = c.maintenant.getDay() === 5;
  const sortie = r.sortie ?? (vendredi ? c.sortieVendredi : c.sortie);
  const minutes = c.maintenant.getHours() * 60 + c.maintenant.getMinutes();
  const ferme = c.jourFerme(c.maintenant);
  if (ferme && r.joursNonOuvres) return { etat: "pasJoignable", mot: ferme, jusqua: prochaineArrivee(c, arrivee), def: def("pasJoignable"), auto: true };
  if (!ferme && r.absences && c.absence) {
    const matin = minutes < 12 * 60 + 30;
    if (matin ? c.absence.matin : c.absence.apresMidi) {
      // Absente le matin seulement : de retour à 13 h 30 ; sinon, à la prochaine arrivée.
      const retour = matin && !c.absence.apresMidi
        ? Math.floor(new Date(c.maintenant.getFullYear(), c.maintenant.getMonth(), c.maintenant.getDate(), 13, 30).getTime() / 1000)
        : 0;
      return { etat: "absence", mot: "", jusqua: retour, def: def("absence"), auto: true };
    }
  }
  if (!ferme && r.horsHoraires && (minutes < arrivee || minutes >= sortie))
    return { etat: "pasJoignable", mot: "En dehors des horaires", jusqua: prochaineArrivee(c, arrivee), def: def("pasJoignable"), auto: true };
  if (r.enLigne && c.enLigne) return { etat: "disponible", mot: "", jusqua: 0, def: DEF_EN_LIGNE, auto: true };
  return null;
}

/** Le statut à afficher : celui que la personne a choisi l'emporte toujours ; sinon l'automatique. */
export function statutAffiche(brut: string | undefined, auto: () => StatutAffiche | null, maintenant = Date.now() / 1000): StatutAffiche | null {
  const choisi = statutEnCours(brut, maintenant);
  return choisi ? { ...choisi, auto: false } : auto();
}
