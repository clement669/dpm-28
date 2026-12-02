/**
 * Réglages personnels de l'agent, enregistrés en JSON dans la colonne « Parametres » de sa ligne
 * de la table Agents. Seul l'agent écrit dans sa propre cellule : aucun conflit possible.
 * Toute valeur absente ou illisible prend sa valeur par défaut (un réglage ajouté plus tard ne
 * casse jamais les anciens).
 */
import { TYPES_NOTIFICATION, TypeNotification } from "./referentiels";

export type Affichage = "liste" | "calendrier" | "frise";
export const AFFICHAGES: Affichage[] = ["liste", "calendrier", "frise"];

export interface Parametres {
  affichage: {
    /** Affichage proposé à l'ouverture d'une liste. */
    parDefaut: Affichage;
    /** Rouvrir le dernier affichage utilisé plutôt que l'affichage par défaut. */
    memoriser: boolean;
    /** Dernier affichage utilisé, par page (« mes-dossiers », « bureau-1D »…). */
    derniers: Record<string, Affichage>;
  };
  /** Types de notification activés (tous par défaut). */
  notifications: Record<TypeNotification, boolean>;
}

export const PARAMETRES_PAR_DEFAUT: Parametres = {
  affichage: { parDefaut: "liste", memoriser: false, derniers: {} },
  notifications: Object.fromEntries(TYPES_NOTIFICATION.map((t) => [t, true])) as Record<TypeNotification, boolean>,
};

const estAffichage = (v: unknown): v is Affichage => AFFICHAGES.includes(v as Affichage);

export function lireParametres(json: string): Parametres {
  let brut: Record<string, unknown> = {};
  try {
    const v = JSON.parse(json || "{}");
    if (v && typeof v === "object") brut = v;
  } catch {
    /* illisible : valeurs par défaut */
  }
  const a = (brut.affichage ?? {}) as Record<string, unknown>;
  const derniers: Record<string, Affichage> = {};
  if (a.derniers && typeof a.derniers === "object") {
    for (const [k, v] of Object.entries(a.derniers as Record<string, unknown>)) if (estAffichage(v)) derniers[k] = v;
  }
  return {
    ...brut,
    affichage: {
      parDefaut: estAffichage(a.parDefaut) ? a.parDefaut : PARAMETRES_PAR_DEFAUT.affichage.parDefaut,
      memoriser: typeof a.memoriser === "boolean" ? a.memoriser : PARAMETRES_PAR_DEFAUT.affichage.memoriser,
      derniers,
    },
    notifications: Object.fromEntries(
      TYPES_NOTIFICATION.map((t) => {
        const v = ((brut.notifications ?? {}) as Record<string, unknown>)[t];
        return [t, typeof v === "boolean" ? v : true];
      }),
    ) as Record<TypeNotification, boolean>,
  } as Parametres;
}

/** Affichage à ouvrir sur une page. */
export function affichageInitial(p: Parametres, page: string): Affichage {
  return (p.affichage.memoriser && p.affichage.derniers[page]) || p.affichage.parDefaut;
}

export function ecrireParametres(p: Parametres): string {
  return JSON.stringify(p);
}
