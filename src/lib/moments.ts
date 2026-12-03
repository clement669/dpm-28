/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MOMENTS-TEMPS — Le temps qui passe : vacances scolaires (zone B, académie d'Orléans-Tours), jours
 * fériés, horaires de la division, et « moments » de la journée qui colorent les messages d'accueil.
 *
 * Depuis le lot 13, les vacances viennent du calendrier officiel du ministère (§CALENDRIER-OFFICIEL).
 * La liste intégrée ci-dessous n'est plus qu'une solution de secours, utilisée si le site du
 * ministère ne répond pas et qu'aucune copie récente n'est gardée sur le poste. Elle court jusqu'à
 * l'été 2028 ; prolongez-la le moment venu, par prudence.
 *
 * Les horaires suivent la règle de la maison : pas de « Bon week-end » avant l'heure de sortie, fût-ce
 * un vendredi à 16 h 30.
 */

export interface Vacances {
  nom: string;
  /** Premier jour de vacances (samedi), AAAA-MM-JJ. */
  debut: string;
  /** Jour de reprise des cours, AAAA-MM-JJ. */
  reprise: string;
  /** Année scolaire (« 2026-2027 »), connue avec le calendrier officiel. */
  annee?: string;
  /** Seul le début est publié : la reprise est une estimation (fin août). */
  finAConfirmer?: boolean;
}

export const VACANCES_ZONE_B: Vacances[] = [
  { nom: "de la Toussaint", debut: "2026-10-17", reprise: "2026-11-02", annee: "2026-2027" },
  { nom: "de Noël", debut: "2026-12-19", reprise: "2027-01-04", annee: "2026-2027" },
  { nom: "d'hiver", debut: "2027-02-20", reprise: "2027-03-08", annee: "2026-2027" },
  { nom: "de printemps", debut: "2027-04-17", reprise: "2027-05-03", annee: "2026-2027" },
  { nom: "de l'Ascension", debut: "2027-05-07", reprise: "2027-05-10", annee: "2026-2027" },
  { nom: "d'été", debut: "2027-07-03", reprise: "2027-09-02", annee: "2026-2027" },
  { nom: "de la Toussaint", debut: "2027-10-23", reprise: "2027-11-08", annee: "2027-2028" },
  { nom: "de Noël", debut: "2027-12-18", reprise: "2028-01-03", annee: "2027-2028" },
  { nom: "d'hiver", debut: "2028-02-05", reprise: "2028-02-21", annee: "2027-2028" },
  { nom: "de printemps", debut: "2028-04-08", reprise: "2028-04-24", annee: "2027-2028" },
  { nom: "de l'Ascension", debut: "2028-05-25", reprise: "2028-05-29", annee: "2027-2028" },
  { nom: "d'été", debut: "2028-07-04", reprise: "2028-09-01", annee: "2027-2028", finAConfirmer: true },
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const jourIso = iso;

/**
 * §MOMENTS-PAQUES — La date de Pâques (algorithme de Meeus), dont dépendent trois jours fériés.
 *
 * Dimanche de Pâques (algorithme de Meeus).
 */
export function paques(annee: number): Date {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(annee, mois - 1, jour);
}

export function joursFeries(annee: number): Set<string> {
  const p = paques(annee);
  const plus = (n: number) => iso(new Date(p.getFullYear(), p.getMonth(), p.getDate() + n));
  return new Set([
    `${annee}-01-01`, plus(1), `${annee}-05-01`, `${annee}-05-08`, plus(39), plus(50),
    `${annee}-07-14`, `${annee}-08-15`, `${annee}-11-01`, `${annee}-11-11`, `${annee}-12-25`,
  ]);
}

export function estOuvre(d: Date): boolean {
  const j = d.getDay();
  return j !== 0 && j !== 6 && !joursFeries(d.getFullYear()).has(iso(d));
}

/** Jours ouvrés strictement entre deux dates (exclues). */
export function joursOuvresEntre(a: Date, b: Date): number {
  let n = 0;
  const d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
  while (d < new Date(b.getFullYear(), b.getMonth(), b.getDate())) {
    if (estOuvre(d)) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

/** Prochaines vacances scolaires (début à venir ou en cours) et nombre de jours avant leur début. */
export function prochainesVacances(d: Date, liste = VACANCES_ZONE_B): { vacances: Vacances; jours: number; enCours: boolean } | null {
  const aujourdhui = iso(d);
  for (const v of liste) {
    if (aujourdhui >= v.debut && aujourdhui < v.reprise) return { vacances: v, jours: 0, enCours: true };
    if (aujourdhui < v.debut) {
      const [y, m, j] = v.debut.split("-").map(Number);
      const jours = Math.round((new Date(y, m - 1, j).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
      return { vacances: v, jours, enCours: false };
    }
  }
  return null;
}

/** Horaires de la division (réglés par l'administrateur, table Configuration). */
export interface Horaires {
  /** Heure de sortie du lundi au jeudi, en minutes depuis minuit. */
  sortie: number;
  /** Heure de sortie le vendredi. */
  sortieVendredi: number;
}

export const HORAIRES_PAR_DEFAUT: Horaires = { sortie: 17 * 60, sortieVendredi: 17 * 60 };

export function lireHeure(texte: string | undefined, parDefaut: number): number {
  const m = /^(\d{1,2})[:h](\d{2})$/.exec((texte ?? "").trim());
  if (!m) return parDefaut;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v > 0 && v < 24 * 60 ? v : parDefaut;
}

export const ecrireHeure = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Moment de la journée, qui choisit la famille de messages :
 * - « vendredi » : le vendredi, de 16 h à l'heure de sortie (« Bientôt le week-end ! », jamais avant l'heure) ;
 * - « soir » : un jour ouvré, après l'heure de sortie (droit à la déconnexion) ;
 * - « weekend » : samedi, dimanche ou jour férié ;
 * - « journee » : le reste du temps.
 */
export type Moment = "journee" | "vendredi" | "soir" | "weekend";

/** §MOMENTS-JOURNEE — Le moment de la journée : matin, midi, après-midi, vendredi, après l'heure, week-end… */
export function moment(d: Date, h: Horaires = HORAIRES_PAR_DEFAUT): Moment {
  if (!estOuvre(d)) return "weekend";
  const minutes = d.getHours() * 60 + d.getMinutes();
  const sortie = d.getDay() === 5 ? h.sortieVendredi : h.sortie;
  if (minutes >= sortie) return "soir";
  if (d.getDay() === 5 && minutes >= 16 * 60) return "vendredi";
  return "journee";
}

/** « Bonjour » ou « Bonsoir » (à partir de 18 h). */
export function salutation(d: Date): string {
  return d.getHours() >= 18 ? "Bonsoir" : "Bonjour";
}
