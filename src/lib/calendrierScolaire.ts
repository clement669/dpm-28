/**
 * Lot 13 : calendrier scolaire officiel (data.education.gouv.fr, jeu « fr-en-calendrier-scolaire »).
 *
 * Fonctions pures : conversion des enregistrements du ministère en vacances de l'outil.
 * Particularités du jeu de données, vérifiées sur les années 2026-2027 et 2027-2028 :
 * - les dates sont en UTC, la veille à 22 h ou 23 h : il faut les lire à l'heure de Paris ;
 * - start_date = premier jour de vacances (samedi), end_date = jour de reprise des cours ;
 * - l'été existe deux fois (« Élèves » et « Enseignants ») : on garde les élèves ;
 * - un pont peut avoir start_date = end_date : la reprise est alors le lundi suivant ;
 * - l'été de l'année la plus lointaine peut n'avoir que son début (« Début des Vacances d'Été »).
 */
import { Vacances } from "./moments";

export interface EnregistrementCalendrier {
  description: string;
  population?: string | null;
  start_date: string;
  end_date?: string | null;
  annee_scolaire?: string | null;
}

const PARIS = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });

/** « 2026-12-18T23:00:00+00:00 » → « 2026-12-19 » (date à Paris). */
export function dateParis(iso: string): string {
  return PARIS.format(new Date(iso));
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** « Vacances d'Hiver » → « d'hiver », « Pont de l'Ascension » → « de l'Ascension ». */
export function nomVacances(description: string): string {
  const s = sansAccents(description);
  if (s.includes("toussaint")) return "de la Toussaint";
  if (s.includes("noel")) return "de Noël";
  if (s.includes("hiver")) return "d'hiver";
  if (s.includes("printemps")) return "de printemps";
  if (s.includes("ascension")) return "de l'Ascension";
  if (/\bete\b/.test(s)) return "d'été";
  const reste = description.replace(/^(début des\s+)?(vacances|pont)\s+/i, "").trim();
  return reste.charAt(0).toLowerCase() + reste.slice(1);
}

const ajouterJours = (iso: string, n: number) => {
  const [a, m, j] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
};
const jourSemaine = (iso: string) => {
  const [a, m, j] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j)).getUTCDay();
};

/** Enregistrements du ministère → vacances triées, sans doublon. */
export function versVacances(enregistrements: EnregistrementCalendrier[]): Vacances[] {
  const resultat = new Map<string, Vacances>();
  for (const e of enregistrements) {
    if (!e?.description || !e.start_date) continue;
    if (sansAccents(e.population ?? "").startsWith("enseignant")) continue;
    const nom = nomVacances(e.description);
    const debut = dateParis(e.start_date);
    const fin = e.end_date ? dateParis(e.end_date) : debut;
    let reprise = fin;
    let finAConfirmer = false;
    if (fin <= debut || /^d[ée]but/i.test(e.description.trim())) {
      if (nom === "d'été") {
        // Seul le début est publié : la fin d'août sert d'estimation, signalée comme telle.
        reprise = `${debut.slice(0, 4)}-09-01`;
        finAConfirmer = true;
      } else {
        // Pont publié sur un seul jour : reprise le lundi suivant.
        reprise = ajouterJours(debut, ((8 - jourSemaine(debut)) % 7) || 7);
      }
    }
    const v: Vacances = { nom, debut, reprise, ...(e.annee_scolaire ? { annee: e.annee_scolaire } : {}), ...(finAConfirmer ? { finAConfirmer } : {}) };
    const cle = `${nom}|${debut}`;
    const deja = resultat.get(cle);
    // Deux lignes pour les mêmes vacances (élèves et « - ») : la plus longue l'emporte.
    if (!deja || v.reprise > deja.reprise) resultat.set(cle, v);
  }
  return [...resultat.values()].sort((a, b) => a.debut.localeCompare(b.debut));
}

/** Dernier jour couvert par une liste de vacances (« AAAA-MM-JJ »), pour dire jusqu'où on sait. */
export function connuJusquA(vacances: Vacances[]): string | null {
  return vacances.reduce<string | null>((max, v) => (!max || v.reprise > max ? v.reprise : max), null);
}

/** Adresse de l'API du ministère : zone B, académie d'Orléans-Tours, depuis la date donnée. */
export function adresseCalendrier(depuis: string): string {
  const where = `zones="Zone B" and location="Orléans-Tours" and end_date >= date'${depuis}'`;
  // encodeURIComponent (et non URLSearchParams, qui code les espaces en « + »).
  const p = { select: "description,population,start_date,end_date,annee_scolaire", where, order_by: "start_date", limit: "100" };
  const requete = Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records?${requete}`;
}
