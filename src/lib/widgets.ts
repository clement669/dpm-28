/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §WIDGETS — Version 0.23.0 : les widgets de l'accueil (réglages et calculs).
 *
 * À droite du bandeau d'accueil, un combo horloge et date du jour, que chacun garde entier, réduit
 * à l'un des deux, ou règle à part ; dessous, des suppléments au choix : compteurs (prochaines
 * vacances, week-end, heure de sortie, une date choisie) et petit calendrier du mois. Les réglages
 * vivent dans les réglages personnels de l'agent (§REGLAGES-LIRE). Ce fichier ne dessine rien : il
 * lit les réglages et calcule ce que les widgets affichent (testé à part).
 */
import type { Horaires, Vacances } from "./moments";

export type TypeSupplement = "vacances" | "weekend" | "sortie" | "date" | "calendrier";

export interface Supplement {
  id: string;
  type: TypeSupplement;
  /** Pour une date choisie : son titre et sa date (AAAA-MM-JJ). */
  titre?: string;
  date?: string;
}

export interface ReglagesWidgets {
  horloge: { visible: boolean; style: "numerique" | "analogique"; secondes: boolean };
  date: { visible: boolean; format: "longue" | "courte"; semaine: boolean };
  supplements: Supplement[];
}

export const WIDGETS_PAR_DEFAUT: ReglagesWidgets = {
  horloge: { visible: true, style: "numerique", secondes: false },
  date: { visible: true, format: "longue", semaine: true },
  supplements: [],
};

export const SUPPLEMENTS: { type: TypeSupplement; libelle: string; icone: string }[] = [
  { type: "vacances", libelle: "Avant les prochaines vacances", icone: "fr-icon-sun-line" },
  { type: "weekend", libelle: "Avant le week-end", icone: "fr-icon-cup-line" },
  { type: "sortie", libelle: "Avant l'heure de sortie", icone: "fr-icon-time-line" },
  { type: "date", libelle: "Avant une date choisie", icone: "fr-icon-flag-line" },
  { type: "calendrier", libelle: "Calendrier du mois", icone: "fr-icon-calendar-2-line" },
];

export const MAX_SUPPLEMENTS = 4;

const estDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Lit les réglages des widgets, en remplaçant prudemment ce qui manque ou paraît douteux. */
export function lireWidgets(brut: unknown): ReglagesWidgets {
  const b = (brut && typeof brut === "object" ? brut : {}) as Record<string, Record<string, unknown> | unknown[]>;
  const h = (b.horloge ?? {}) as Record<string, unknown>;
  const d = (b.date ?? {}) as Record<string, unknown>;
  const s = Array.isArray(b.supplements) ? b.supplements : [];
  return {
    horloge: {
      visible: typeof h.visible === "boolean" ? h.visible : true,
      style: h.style === "analogique" ? "analogique" : "numerique",
      secondes: h.secondes === true,
    },
    date: {
      visible: typeof d.visible === "boolean" ? d.visible : true,
      format: d.format === "courte" ? "courte" : "longue",
      semaine: typeof d.semaine === "boolean" ? d.semaine : true,
    },
    supplements: s
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
      .filter((x) => SUPPLEMENTS.some((t) => t.type === x.type))
      .slice(0, MAX_SUPPLEMENTS)
      .map((x, i) => ({
        id: typeof x.id === "string" ? x.id : `s${i}`,
        type: x.type as TypeSupplement,
        ...(x.type === "date" ? { titre: typeof x.titre === "string" ? x.titre.slice(0, 40) : "", date: estDate(x.date) ? x.date : "" } : {}),
      })),
  };
}

// ————————————————————————————————————————————————————————————— Compteurs

export interface Compteur {
  /** Le grand nombre (« 15 », « 2 h 30 »), ou vide pour un message seul. */
  valeur: string;
  /** Ce qu'il compte (« jours avant les vacances de Noël »). */
  texte: string;
  /** Un compteur arrivé : c'est le moment (vacances en cours, week-end, journée finie). */
  arrive?: boolean;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const joursEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** « 2 h 05 », « 45 min ». */
export function duree(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

const DATE_REPRISE = (r: string) => new Date(`${r}T12:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

/** §WIDGETS-VACANCES — Jours avant les prochaines vacances (ou la reprise, pendant). */
export function compteurVacances(maintenant: Date, vacances: Vacances[]): Compteur {
  const j = iso(maintenant);
  const liste = [...vacances].sort((a, b) => a.debut.localeCompare(b.debut));
  const encours = liste.find((v) => v.debut <= j && j < v.reprise);
  if (encours) return { valeur: "", texte: `Vacances ${encours.nom} : reprise le ${DATE_REPRISE(encours.reprise)}`, arrive: true };
  const prochaine = liste.find((v) => v.debut > j);
  if (!prochaine) return { valeur: "", texte: "Prochaines vacances : dates pas encore publiées" };
  // Les vacances commencent le samedi : on compte jusqu'au dernier jour de classe compris.
  const n = joursEntre(j, prochaine.debut);
  return { valeur: String(n), texte: `jour${n > 1 ? "s" : ""} avant les vacances ${prochaine.nom}` };
}

/**
 * §WIDGETS-WEEKEND — Le temps avant le week-end, compté jusqu'à l'heure de sortie du vendredi.
 * Le samedi, le dimanche et après la sortie du vendredi : c'est le week-end (et seulement alors :
 * pas de « Bon week-end » avant l'heure, principe 8 de la charte).
 */
export function compteurWeekend(maintenant: Date, h: Horaires): Compteur {
  const jour = maintenant.getDay();
  const m = minutes(maintenant);
  if (jour === 0 || jour === 6 || (jour === 5 && m >= h.sortieVendredi)) return { valeur: "", texte: "C'est le week-end !", arrive: true };
  if (jour === 5) return { valeur: duree(h.sortieVendredi - m), texte: "avant le week-end" };
  const n = 5 - jour;
  return { valeur: String(n), texte: `jour${n > 1 ? "s" : ""} avant le week-end` };
}

/** §WIDGETS-SORTIE — Le temps avant l'heure de sortie de la division (réglée dans « Gérer l'équipe »). */
export function compteurSortie(maintenant: Date, h: Horaires, ferie: boolean): Compteur {
  const jour = maintenant.getDay();
  if (jour === 0 || jour === 6 || ferie) return { valeur: "", texte: "Pas de journée de travail aujourd'hui", arrive: true };
  const sortie = jour === 5 ? h.sortieVendredi : h.sortie;
  const m = minutes(maintenant);
  if (m >= sortie) return { valeur: "", texte: "La journée est finie : bonne soirée !", arrive: true };
  return { valeur: duree(sortie - m), texte: "avant l'heure de sortie" };
}

/** §WIDGETS-DATE — Jours avant une date choisie (« J-12 »). */
export function compteurDate(maintenant: Date, s: Supplement): Compteur {
  const titre = s.titre?.trim() || "la date choisie";
  if (!s.date) return { valeur: "", texte: "Choisissez une date dans « Personnaliser l'accueil »" };
  const n = joursEntre(iso(maintenant), s.date);
  if (n === 0) return { valeur: "", texte: `C'est aujourd'hui : ${titre}`, arrive: true };
  if (n < 0) return { valeur: String(-n), texte: `jour${n < -1 ? "s" : ""} depuis ${titre}` };
  return { valeur: `J-${n}`, texte: titre };
}

/** Les semaines d'un mois pour le petit calendrier : dates (AAAA-MM-JJ) ou vide, lundi en premier. */
export function grilleMois(annee: number, mois: number): (string | "")[][] {
  const premier = new Date(Date.UTC(annee, mois, 1));
  const decalage = (premier.getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const cases: (string | "")[] = [...Array(decalage).fill(""), ...Array.from({ length: total }, (_, i) => `${annee}-${String(mois + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`)];
  while (cases.length % 7) cases.push("");
  return Array.from({ length: cases.length / 7 }, (_, k) => cases.slice(k * 7, k * 7 + 7));
}
