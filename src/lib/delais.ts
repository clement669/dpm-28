/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-DELAIS — Version 0.22.1 : les calculs de dates de la boîte à outils (jours ouvrés,
 * échéances, âge, semaine). Les dates sont des chaînes « AAAA-MM-JJ », calculées en temps
 * universel : aucun changement d'heure ne peut décaler un jour.
 */
import { feriesNommes, versIso } from "./conges";
import type { Vacances } from "./moments";

const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
const versChaine = (d: Date) => d.toISOString().slice(0, 10);

export function ajouterJours(iso: string, n: number): string {
  const d = date(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return versChaine(d);
}

/** Les jours fériés d'une année : date → nom. */
const cacheFeries = new Map<number, Map<string, string>>();
export function feriesDe(annee: number): Map<string, string> {
  let m = cacheFeries.get(annee);
  if (!m) {
    m = new Map([...feriesNommes(annee)].map(([j, nom]) => [versIso(j), nom]));
    cacheFeries.set(annee, m);
  }
  return m;
}

export const ferie = (iso: string) => feriesDe(Number(iso.slice(0, 4))).get(iso);
export const jourDeLaSemaine = (iso: string) => date(iso).getUTCDay();
export const estWeekEnd = (iso: string) => [0, 6].includes(jourDeLaSemaine(iso));
export const estOuvre = (iso: string) => !estWeekEnd(iso) && !ferie(iso);
/** Les vacances scolaires qui couvrent ce jour (du premier jour à la veille de la reprise). */
export const enVacances = (iso: string, vacances: Vacances[]) => vacances.find((v) => v.debut <= iso && iso < v.reprise);

export interface DetailJours {
  calendaires: number;
  ouvres: number;
  weekEnds: number;
  feries: { date: string; nom: string }[];
  /** Jours ouvrés tombant pendant les vacances scolaires (si on les donne). */
  ouvresEnVacances: number;
}

/** §BOITE-JOURS-OUVRES — Les jours entre deux dates, bornes comprises, détaillés. */
export function compterJours(debut: string, fin: string, vacances: Vacances[] = []): DetailJours {
  const [a, b] = debut <= fin ? [debut, fin] : [fin, debut];
  const r: DetailJours = { calendaires: 0, ouvres: 0, weekEnds: 0, feries: [], ouvresEnVacances: 0 };
  for (let j = a; j <= b; j = ajouterJours(j, 1)) {
    r.calendaires++;
    if (estWeekEnd(j)) {
      r.weekEnds++;
      continue;
    }
    const f = ferie(j);
    if (f) {
      r.feries.push({ date: j, nom: f });
      continue;
    }
    r.ouvres++;
    if (enVacances(j, vacances)) r.ouvresEnVacances++;
    if (r.calendaires > 40000) break; // plus d'un siècle : on s'arrête là.
  }
  return r;
}

export type Unite = "jours" | "jours-ouvres" | "semaines" | "mois";

export interface Echeance {
  date: string;
  /** La date avant report, si elle tombait un jour non ouvré. */
  avantReport?: string;
  /** Pourquoi le report : « samedi », « dimanche », « Lundi de Pâques »… */
  raison?: string;
}

/** + N mois, de date à date ; un jour qui n'existe pas (31 avril) devient le dernier du mois. */
export function ajouterMois(iso: string, n: number): string {
  const [a, m, j] = iso.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  const an = Math.floor(total / 12);
  const mois = total - an * 12;
  const dernier = new Date(Date.UTC(an, mois + 1, 0)).getUTCDate();
  return versChaine(new Date(Date.UTC(an, mois, Math.min(j, dernier))));
}

const NOMS_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/**
 * §BOITE-ECHEANCE — Une date à N jours, jours ouvrés, semaines ou mois d'une autre, après ou
 * avant. Les jours se comptent à partir du lendemain (un délai de 15 jours qui part du 1er finit le
 * 16). Un délai qui finit un samedi, un dimanche ou un jour férié peut être reporté au premier jour
 * ouvré suivant (règle usuelle des délais de procédure) ; à rebours (« au plus tard N jours avant »),
 * au jour ouvré précédent.
 */
export function calculerEcheance(depart: string, nombre: number, unite: Unite, sens: "apres" | "avant", reporter: boolean): Echeance {
  const s = sens === "apres" ? 1 : -1;
  let d: string;
  if (unite === "jours-ouvres") {
    d = depart;
    let compte = 0;
    while (compte < nombre) {
      d = ajouterJours(d, s);
      if (estOuvre(d)) compte++;
    }
    return { date: d };
  }
  d = unite === "mois" ? ajouterMois(depart, s * nombre) : ajouterJours(depart, s * nombre * (unite === "semaines" ? 7 : 1));
  if (!reporter || estOuvre(d)) return { date: d };
  const raison = ferie(d) ?? NOMS_JOURS[jourDeLaSemaine(d)];
  let r = d;
  while (!estOuvre(r)) r = ajouterJours(r, s);
  return { date: r, avantReport: d, raison };
}

/** Âge à une date : années, mois et jours révolus. */
export function age(naissance: string, le: string): { ans: number; mois: number; jours: number } {
  const [a1, m1, j1] = naissance.split("-").map(Number);
  const [a2, m2, j2] = le.split("-").map(Number);
  let mois = (a2 - a1) * 12 + (m2 - m1);
  let jours = j2 - j1;
  if (jours < 0) {
    mois--;
    // Jours du mois précédent la date de calcul.
    jours += new Date(Date.UTC(a2, m2 - 1, 0)).getUTCDate();
  }
  return { ans: Math.floor(mois / 12), mois: mois % 12, jours };
}

/** Le numéro de semaine ISO (celle qui contient le premier jeudi de janvier est la semaine 1). */
export function semaineIso(iso: string): { semaine: number; annee: number } {
  const d = date(iso);
  const jour = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - jour);
  const debut = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { semaine: Math.ceil(((d.getTime() - debut.getTime()) / 86400000 + 1) / 7), annee: d.getUTCFullYear() };
}

export const dateLongue = (iso: string) => date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
