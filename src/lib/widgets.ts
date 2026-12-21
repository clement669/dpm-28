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
 *
 * §WIDGETS-0-94 — 0.94.0 (souhaits de Clément) : le compteur des vacances compte d'abord jusqu'à MES congés
 * (posés dans les tableaux de congés), et cinq widgets de plus, tirés de ce que l'outil sait déjà : Ma
 * semaine, Prochaine réunion, L'équipe aujourd'hui, À signer et à envoyer, Une liste épinglée.
 */
import type { Dossier, Evenement, Jalon, Tache } from "../donnees/modele";
import type { Horaires, Vacances } from "./moments";
import type { EntreeRegistre } from "./registre";

export type TypeSupplement = "vacances" | "weekend" | "sortie" | "date" | "calendrier" | "semaine" | "reunion" | "equipe" | "signer" | "liste";

export interface Supplement {
  id: string;
  type: TypeSupplement;
  /** Pour une date choisie : son titre et sa date (AAAA-MM-JJ). */
  titre?: string;
  date?: string;
  /** 0.94.0 : le compteur des vacances part de mes congés posés (défaut) ou des seules vacances scolaires. */
  source?: "conges" | "scolaires";
  /** 0.94.0 : la liste épinglée (table Listes). */
  liste?: number;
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
  { type: "vacances", libelle: "Avant mes congés (ou les vacances)", icone: "fr-icon-sun-line" },
  { type: "weekend", libelle: "Avant le week-end", icone: "fr-icon-cup-line" },
  { type: "sortie", libelle: "Avant l'heure de sortie", icone: "fr-icon-time-line" },
  { type: "date", libelle: "Avant une date choisie", icone: "fr-icon-flag-line" },
  { type: "calendrier", libelle: "Calendrier du mois", icone: "fr-icon-calendar-2-line" },
  { type: "semaine", libelle: "Ma semaine (échéances et jalons)", icone: "fr-icon-todo-line" },
  { type: "reunion", libelle: "Prochaine réunion", icone: "fr-icon-team-line" },
  { type: "equipe", libelle: "L'équipe aujourd'hui", icone: "fr-icon-group-line" },
  { type: "signer", libelle: "À signer, à envoyer", icone: "fr-icon-quill-pen-line" },
  { type: "liste", libelle: "Une liste épinglée", icone: "fr-icon-bookmark-line" },
];

/** 0.94.0 : six au plus (quatre avant), la colonne reste lisible. */
export const MAX_SUPPLEMENTS = 6;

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
        ...(x.type === "vacances" ? { source: x.source === "scolaires" ? ("scolaires" as const) : ("conges" as const) } : {}),
        ...(x.type === "liste" ? { liste: typeof x.liste === "number" && x.liste > 0 ? x.liste : 0 } : {}),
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

// ————————————————————————————————————————————————————————————— 0.94.0

const J = 86400;
/** Jour Grist (minuit UTC, en secondes) d'une date locale. */
const jourGrist = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000;
const DATE_COURTE = (j: number) => new Date(j * 1000).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const DATE_LONGUE = (j: number) => new Date(j * 1000).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Mes demi-journées d'absence un jour donné (congés posés ou indisponibilité). */
export type MesAbsences = (jour: number) => { matin: boolean; apresMidi: boolean };

/**
 * §WIDGETS-MES-CONGES — Jours avant MES prochains congés (souhait de Clément : les agents ne sont pas en
 * vacances avec les élèves). Le bloc de congés court par-dessus les week-ends et les jours fermés. À
 * défaut de congé posé dans l'année, les vacances scolaires, en le disant.
 */
export function compteurMesConges(maintenant: Date, absences: MesAbsences, ouvre: (jour: number) => boolean, vacances: Vacances[]): Compteur {
  const j0 = jourGrist(maintenant);
  const absent = (j: number) => {
    const a = absences(j);
    return a.matin || a.apresMidi;
  };
  const entier = (j: number) => {
    const a = absences(j);
    return a.matin && a.apresMidi;
  };
  /** Le prochain jour ouvré après j (au plus un an). */
  const suivantOuvre = (j: number) => {
    for (let k = j + J; k <= j + 366 * J; k += J) if (ouvre(k)) return k;
    return j + J;
  };
  /** Le premier jour ouvré, à partir de j, où l'on travaille (au moins le matin). */
  const reprise = (j: number) => {
    let k = j;
    while (k <= j0 + 366 * J && (!ouvre(k) || absences(k).matin)) k += J;
    return k;
  };
  const apresMidi = maintenant.getHours() * 60 + maintenant.getMinutes() >= 12 * 60 + 30;
  const aujourdhui = ouvre(j0) ? absences(j0) : { matin: false, apresMidi: false };
  if (aujourdhui.matin && (aujourdhui.apresMidi || !apresMidi)) {
    // En congé : jusqu'à quand ?
    if (!aujourdhui.apresMidi) return { valeur: "", texte: "En congé ce matin : retour cet après-midi", arrive: true };
    const r = reprise(suivantOuvre(j0));
    return { valeur: "", texte: `En congé : reprise le ${DATE_LONGUE(r)}`, arrive: true };
  }
  if (aujourdhui.apresMidi && !apresMidi) return { valeur: "", texte: "En congé cet après-midi", arrive: true };
  if (aujourdhui.apresMidi) return { valeur: "", texte: `En congé : reprise le ${DATE_LONGUE(reprise(suivantOuvre(j0)))}`, arrive: true };
  for (let j = j0 + J; j <= j0 + 366 * J; j += J) {
    if (!ouvre(j) || !absent(j)) continue;
    // Le bloc : jusqu'au dernier jour ouvré d'absence avant une reprise.
    let fin = j;
    for (let k = suivantOuvre(j); absent(k) && k <= j0 + 366 * J; k = suivantOuvre(k)) fin = k;
    const n = Math.round((j - j0) / J);
    const debut = entier(j) || !absences(j).apresMidi ? DATE_COURTE(j) : `${DATE_COURTE(j)} après-midi`;
    const quand = fin === j ? `le ${debut}` : `du ${debut} au ${DATE_COURTE(fin)}`;
    return { valeur: String(n), texte: `jour${n > 1 ? "s" : ""} avant mes congés, ${quand}` };
  }
  const v = compteurVacances(maintenant, vacances);
  return { ...v, texte: `${v.texte} (aucun congé posé)` };
}

export interface ElementSemaine {
  sorte: "dossier" | "tache" | "jalon";
  id: number;
  dossier: number;
  titre: string;
  /** Le dossier, pour une tâche ou un jalon. */
  dans: string;
  jour: number;
}

/**
 * §WIDGETS-MA-SEMAINE — Mes échéances (dossiers et tâches dont je suis responsable ou contributeur) et les
 * jalons de mes dossiers, des sept prochains jours ; et le nombre d'échéances déjà dépassées.
 */
export function maSemaine(moi: number, jour: number, dossiers: Dossier[], taches: Tache[], jalons: Jalon[]): { elements: ElementSemaine[]; enRetard: number } {
  const fin = jour + 7 * J;
  const ouverts = dossiers.filter((d) => !d.archive && d.avancement !== "Terminé");
  const parId = new Map(ouverts.map((d) => [d.id, d]));
  const mienD = (d: Dossier) => d.responsable === moi || d.contributeurs.includes(moi);
  const mesDossiers = ouverts.filter(mienD);
  const mesTaches = taches.filter((t) => t.avancement !== "Terminé" && parId.has(t.dossier) && (t.responsable === moi || t.contributeurs.includes(moi)));
  const elements: ElementSemaine[] = [];
  let enRetard = 0;
  for (const d of mesDossiers) {
    if (d.echeance === null) continue;
    if (d.echeance < jour) enRetard++;
    else if (d.echeance <= fin) elements.push({ sorte: "dossier", id: d.id, dossier: d.id, titre: d.titre, dans: "", jour: d.echeance });
  }
  for (const t of mesTaches) {
    if (t.echeance === null) continue;
    if (t.echeance < jour) enRetard++;
    else if (t.echeance <= fin) elements.push({ sorte: "tache", id: t.id, dossier: t.dossier, titre: t.titre, dans: parId.get(t.dossier)!.titre, jour: t.echeance });
  }
  const ids = new Set(mesDossiers.map((d) => d.id));
  for (const x of jalons) {
    if (x.date !== null && ids.has(x.dossier) && x.date >= jour && x.date <= fin) elements.push({ sorte: "jalon", id: x.id, dossier: x.dossier, titre: x.titre, dans: parId.get(x.dossier)!.titre, jour: x.date });
  }
  elements.sort((a, b) => a.jour - b.jour || a.titre.localeCompare(b.titre, "fr"));
  return { elements, enRetard };
}

/** « Aujourd'hui », « Demain », « jeu. 24 déc. ». */
export function quandCourt(jour: number, aujourdhui: number): string {
  if (jour === aujourdhui) return "Aujourd'hui";
  if (jour === aujourdhui + J) return "Demain";
  return DATE_COURTE(jour).replace(/^./, (c) => c.toUpperCase());
}

/**
 * §WIDGETS-REUNION — Le prochain événement du calendrier où je suis attendu (invité, ou toute la division),
 * pas encore fini : en cours ou à venir. Un événement d'une journée entière compte toute la journée.
 */
export function prochaineReunion(evenements: Evenement[], moi: number, maintenant: Date): Evenement | null {
  const j0 = jourGrist(maintenant);
  const mn = maintenant.getHours() * 60 + maintenant.getMinutes();
  const lire = (h: string) => (/^\d{1,2}:\d{2}$/.test(h) ? Number(h.split(":")[0]) * 60 + Number(h.split(":")[1]) : null);
  const pasFini = (e: Evenement) => {
    const dernier = e.jourFin ?? e.jour;
    if (dernier > j0) return true;
    if (dernier < j0) return false;
    const fin = lire(e.heureFin) ?? (lire(e.heureDebut) !== null ? lire(e.heureDebut)! + 60 : 24 * 60);
    return fin > mn;
  };
  const debut = (e: Evenement) => e.jour * 1440 + (lire(e.heureDebut) ?? 0);
  return (
    evenements
      .filter((e) => (!e.participants.length || e.participants.includes(moi)) && pasFini(e))
      .sort((a, b) => debut(a) - debut(b))[0] ?? null
  );
}

/** « Aujourd'hui, 14 h – 15 h 30 », « Jeu. 24 déc., 9 h 30 », « Lun. 4 janv. (journée) ». */
export function quandReunion(e: Evenement, maintenant: Date): string {
  const heure = (h: string) => (h ? h.replace(/^0?(\d{1,2}):(\d{2})$/, (_, a, b) => `${a} h${b === "00" ? "" : ` ${b}`}`) : "");
  const jour = quandCourt(e.jour, jourGrist(maintenant));
  if (!e.heureDebut) return `${jour}${e.jourFin && e.jourFin !== e.jour ? ` au ${DATE_COURTE(e.jourFin)}` : " (journée)"}`;
  return `${jour}, ${heure(e.heureDebut)}${e.heureFin ? ` – ${heure(e.heureFin)}` : ""}`;
}

/** §WIDGETS-SIGNER — Mes courriers du registre en route : au visa, au cabinet, signés et pas encore partis. */
export function aSigner(registre: EntreeRegistre[], email: string): { visa: number; cabinet: number; signe: number } {
  const e = email.trim().toLowerCase();
  const miens = registre.filter((x) => x.redacteur.trim().toLowerCase() === e);
  return {
    visa: miens.filter((x) => x.etat === "Au visa").length,
    cabinet: miens.filter((x) => x.etat === "Au cabinet").length,
    signe: miens.filter((x) => x.etat === "Signé").length,
  };
}
