/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXPERIENCE — Version 0.25.0 : les niveaux d'expérience (décisions du 4 décembre 2026).
 *
 * Un petit jeu discret : chaque geste dans l'outil rapporte, en silence, un peu d'expérience ; un
 * clic presque rien, terminer une tâche ou boucler un dossier bien davantage. L'expérience est
 * rattachée au profil de l'agent (ses réglages, dans Grist), pas au poste. Elle n'est montrée qu'à
 * lui (clic sur son avatar), sans classement ni statistique d'équipe : l'usage de l'outil n'est pas
 * une mesure du travail, on travaille aussi sans lui.
 *
 * Gains décroissants : la même action répétée dans la journée rapporte de moins en moins (moitié
 * moins toutes les `demi` fois). Cliquer en boucle ne mène donc nulle part ; une journée ordinaire
 * rapporte une centaine de points, une journée chargée un peu plus.
 *
 * Ce fichier ne contient que les calculs (testés dans lot025.test.ts) ; le suivi des gestes et
 * l'enregistrement sont dans src/technique/experience.ts.
 */

export type ActionXp =
  | "clic"
  | "page"
  | "outil"
  | "fichier"
  | "tache-creee"
  | "tache-terminee"
  | "dossier-cree"
  | "dossier-clos"
  | "jalon"
  | "message"
  | "entraide"
  | "ecrit"
  | "redaction"
  | "courrier"
  | "publipostage"
  | "annuaire"
  | "conge"
  | "evenement"
  | "modification";

/** §EXPERIENCE-BAREME — Ce que rapporte la première action du jour, et tous les combien elle vaut moitié moins. */
export const BAREME: Record<ActionXp, { xp: number; demi: number }> = {
  clic: { xp: 1, demi: 25 },
  page: { xp: 2, demi: 15 },
  modification: { xp: 3, demi: 15 },
  redaction: { xp: 1, demi: 40 },
  outil: { xp: 10, demi: 5 },
  fichier: { xp: 8, demi: 6 },
  "tache-creee": { xp: 6, demi: 10 },
  "tache-terminee": { xp: 20, demi: 8 },
  "dossier-cree": { xp: 30, demi: 3 },
  "dossier-clos": { xp: 80, demi: 3 },
  jalon: { xp: 5, demi: 8 },
  message: { xp: 5, demi: 10 },
  entraide: { xp: 15, demi: 6 },
  ecrit: { xp: 25, demi: 3 },
  courrier: { xp: 25, demi: 4 },
  publipostage: { xp: 60, demi: 2 },
  annuaire: { xp: 8, demi: 8 },
  conge: { xp: 3, demi: 6 },
  evenement: { xp: 8, demi: 5 },
};

export interface Experience {
  /** Points gagnés depuis le début (avec décimales : les petits gains s'additionnent). */
  xp: number;
  /** Jour (AAAA-MM-JJ) des compteurs ci-dessous. */
  jour: string;
  /** Nombre de fois que chaque action a rapporté aujourd'hui. */
  compteurs: Partial<Record<ActionXp, number>>;
}

export const EXPERIENCE_VIDE: Experience = { xp: 0, jour: "", compteurs: {} };

export function lireExperience(v: unknown): Experience {
  if (!v || typeof v !== "object") return { ...EXPERIENCE_VIDE, compteurs: {} };
  const o = v as Record<string, unknown>;
  const xp = Number(o.xp);
  const compteurs: Partial<Record<ActionXp, number>> = {};
  if (o.compteurs && typeof o.compteurs === "object")
    for (const [k, n] of Object.entries(o.compteurs as Record<string, unknown>)) if (k in BAREME && Number(n) > 0) compteurs[k as ActionXp] = Math.floor(Number(n));
  return { xp: Number.isFinite(xp) && xp > 0 ? xp : 0, jour: typeof o.jour === "string" ? o.jour : "", compteurs };
}

/** Le gain d'une action, d'après le nombre de fois qu'elle a déjà rapporté aujourd'hui. */
export function gainDe(action: ActionXp, dejaAujourdhui: number): number {
  const b = BAREME[action];
  return b.xp * Math.pow(0.5, dejaAujourdhui / b.demi);
}

/** L'expérience après une action, au jour donné (les compteurs repartent de zéro chaque jour). */
export function gagner(e: Experience, action: ActionXp, jour: string, fois = 1): { experience: Experience; gain: number } {
  const compteurs = e.jour === jour ? { ...e.compteurs } : {};
  let gain = 0;
  for (let i = 0; i < fois; i++) {
    const n = compteurs[action] ?? 0;
    gain += gainDe(action, n);
    compteurs[action] = n + 1;
  }
  return { experience: { xp: Math.round((e.xp + gain) * 100) / 100, jour, compteurs }, gain };
}

/** §EXPERIENCE-NIVEAUX — Les points qu'il faut pour atteindre un niveau (niveau 1 : zéro). */
export const seuilNiveau = (n: number) => (n <= 1 ? 0 : Math.round(60 * Math.pow(n - 1, 1.7)));

export interface Niveau {
  niveau: number;
  /** Points entiers gagnés. */
  points: number;
  /** Seuils du niveau actuel et du suivant. */
  debut: number;
  fin: number;
  /** Part du chemin vers le niveau suivant (0 à 1). */
  part: number;
}

export function niveauDe(xp: number): Niveau {
  const points = Math.floor(xp);
  let n = 1;
  while (seuilNiveau(n + 1) <= points && n < 999) n++;
  const debut = seuilNiveau(n);
  const fin = seuilNiveau(n + 1);
  return { niveau: n, points, debut, fin, part: Math.min(1, Math.max(0, (points - debut) / (fin - debut))) };
}

/** Une action Grist (tableau d'une « user action ») ramenée à un geste qui compte. */
type ActionGrist = unknown[];

/**
 * §EXPERIENCE-ECRITURES — Les écritures de l'agent, traduites en gestes : une tâche passée à
 * « Terminé », un dossier créé, un message envoyé… Les écritures techniques (statistiques, journal,
 * réglages, signal entre postes) ne rapportent rien.
 */
export function gestesDesEcritures(actions: ActionGrist[]): ActionXp[] {
  const gestes: ActionXp[] = [];
  for (const a of actions) {
    const [type, table, , valeurs] = a as [string, string, unknown, Record<string, unknown> | undefined];
    if (typeof type !== "string" || typeof table !== "string") continue;
    const ajout = type === "AddRecord" || type === "BulkAddRecord";
    const maj = type === "UpdateRecord" || type === "BulkUpdateRecord";
    const v = (valeurs ?? {}) as Record<string, unknown>;
    const termine = (x: unknown) => x === "Terminé" || (Array.isArray(x) && x.includes("Terminé"));
    switch (table) {
      case "Taches":
        if (ajout) gestes.push("tache-creee");
        else if (maj && termine(v.Avancement)) gestes.push("tache-terminee");
        else if (maj) gestes.push("modification");
        break;
      case "Dossiers":
        if (ajout) gestes.push("dossier-cree");
        else if (maj && termine(v.Avancement)) gestes.push("dossier-clos");
        else if (maj) gestes.push("modification");
        break;
      case "Jalons":
        if (ajout || maj) gestes.push("jalon");
        break;
      case "Messages":
        if (ajout) gestes.push("message");
        break;
      case "Situations":
        gestes.push(ajout ? "modification" : "entraide");
        break;
      case "Procedures":
        if (ajout) gestes.push("ecrit");
        break;
      case "EtapesProcedures":
        if (ajout) gestes.push("redaction");
        break;
      case "Registre":
        gestes.push(ajout ? "courrier" : "modification");
        break;
      case "Courriers":
        if (ajout || maj) gestes.push("modification");
        break;
      case "Annuaire":
      case "Dictionnaire":
        if (ajout) gestes.push("annuaire");
        break;
      case "Conges":
        gestes.push("conge");
        break;
      case "Evenements":
        if (ajout) gestes.push("evenement");
        break;
      case "Liens":
      case "PiecesJointes":
      case "Etiquettes":
      case "Modeles":
        if (ajout) gestes.push("modification");
        break;
      default:
        // Agents (réglages), Usage, Erreurs, Signal, Historique, Notifications, Lectures, Envois,
        // PresencesProcedures, ImagesEcrits… : rien.
        break;
    }
  }
  return gestes;
}

/** Le jour local (AAAA-MM-JJ) des compteurs. */
export function aujourdhuiXp(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
