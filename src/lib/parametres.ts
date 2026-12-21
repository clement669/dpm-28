/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGLAGES-PARAMETRES — Les réglages personnels de l'agent, rangés en JSON dans la colonne
 * « Parametres » de sa ligne de la table Agents.
 *
 * Seul l'agent écrit dans sa propre cellule : aucun conflit possible. Toute valeur absente ou
 * illisible prend sa valeur par défaut, si bien qu'un réglage ajouté plus tard ne casse jamais les
 * anciens. Pour ajouter un réglage : un champ dans le type Parametres, sa valeur par défaut, et sa
 * lecture prudente dans lireParametres. Rien d'autre.
 */
import { lireMaPolice, MaPolice } from "./maPolice";
import { lireRecettes, Recette } from "./boiteOutils";
import { lireStatutAuto, ReglageStatutAuto, STATUT_AUTO_PAR_DEFAUT } from "./statut";
import { LogicielPoste, lireLogiciels } from "./logiciel";
import { lireWidgets, ReglagesWidgets, WIDGETS_PAR_DEFAUT } from "./widgets";
import { EXPERIENCE_VIDE, Experience, lireExperience } from "./experience";
import { TYPES_NOTIFICATION, TypeNotification } from "./referentiels";
import { EtatTirage, lireEtat } from "./tirage";
import { REGLAGES_CORRECTEUR_PAR_DEFAUT, ReglagesCorrecteur } from "./correcteur";
import { estTeinte, lireAvatar, lireRaccourcis, lireTheme, Raccourci, ReglageAvatar, ReglageTuiles, Teinte, Theme } from "./personnalisation";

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
  /** Lot 7 : tutoiement dans les messages personnels (oui par défaut). */
  tutoiement: boolean;
  /** Ton des messages : 0 désactivé, 1 sobre, 2 chaleureux (défaut), 3 pétillant. */
  ton: number;
  /** Message du jour retenu (stable toute la journée, change avec le moment). */
  accueil: { jour: string; moment: string; id: string } | null;
  /** Dernier jour d'ouverture de l'outil (AAAA-MM-JJ), pour le résumé au retour d'absence. */
  derniereVisite: string;
  /** États du tirage sans répétition. */
  tirages: { accueil: EtatTirage; blagues: EtatTirage };
  /** Blagues que l'agent ne veut plus revoir (👎) et celles qu'il aime (👍). */
  blagues: { bof: string[]; aime: string[] };
  /** Lot 8 : visite guidée déjà vue (elle ne se lance plus d'elle-même). */
  visite: boolean;
  /** Lot 10 : avatar choisi (null : avatar par défaut, tiré une fois pour toutes). */
  avatar: ReglageAvatar | null;
  theme: Theme;
  /** Couleur d'accent personnelle (décor seulement). */
  accent: Teinte;
  tuiles: ReglageTuiles;
  raccourcis: Raccourci[];
  /** Lot 18 : le correcteur (activé, niveau, remarques ignorées, règles écartées pour soi). */
  correcteur: ReglagesCorrecteur;
  /** 0.23.0 : les widgets de l'accueil (horloge, date, compteurs, calendrier). */
  widgets: ReglagesWidgets;
  /** 0.25.0 : l'expérience (points, compteurs du jour), visible du seul agent. */
  experience: Experience;
  /** 0.31.0 : la dernière version vue dans la feuille de route (vide : jamais ouverte). */
  versionVue: string;
  /** Lot L (0.64.0) : les suggestions (zone Reprendre, Rechercher partout, dossiers voisins). Oui par défaut. */
  suggestions: boolean;
  /** Lot H (0.66.0) : les logiciels pour Windows de l'agent, leur signal de vie et l'appairage (§LOGICIEL-PROPOSER). */
  logiciels: LogicielPoste[];
  /** 0.88.0 : le statut automatique (§STATUT-AUTO), tout activé par défaut. */
  statutAuto: ReglageStatutAuto;
  /** 0.93.0 : ma police pour les nouveaux documents (§ECRITS-MA-POLICE) ; null : celle de l'outil. */
  maPolice: MaPolice | null;
  /** 0.95.0 : mes recettes de la boîte à outils (§BOITE-RECETTES). */
  recettes: Recette[];
}

export const PARAMETRES_PAR_DEFAUT: Parametres = {
  affichage: { parDefaut: "liste", memoriser: false, derniers: {} },
  notifications: Object.fromEntries(TYPES_NOTIFICATION.map((t) => [t, true])) as Record<TypeNotification, boolean>,
  tutoiement: true,
  ton: 2,
  accueil: null,
  derniereVisite: "",
  tirages: { accueil: { poids: {}, historique: [] }, blagues: { poids: {}, historique: [] } },
  blagues: { bof: [], aime: [] },
  visite: false,
  avatar: null,
  theme: "clair",
  accent: "blue-ecume",
  tuiles: { ordre: [], masquees: [] },
  raccourcis: [],
  correcteur: REGLAGES_CORRECTEUR_PAR_DEFAUT,
  widgets: WIDGETS_PAR_DEFAUT,
  experience: EXPERIENCE_VIDE,
  versionVue: "",
  suggestions: true,
  logiciels: [],
  statutAuto: STATUT_AUTO_PAR_DEFAUT,
  maPolice: null,
  recettes: [],
};

const chaines = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const estAffichage = (v: unknown): v is Affichage => AFFICHAGES.includes(v as Affichage);

/** §REGLAGES-LIRE — Lit les réglages, en remplaçant prudemment tout ce qui manque ou paraît douteux. */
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
    tutoiement: typeof brut.tutoiement === "boolean" ? brut.tutoiement : true,
    ton: typeof brut.ton === "number" && brut.ton >= 0 && brut.ton <= 3 ? Math.round(brut.ton) : 2,
    accueil: (() => {
      const a = brut.accueil as Record<string, unknown> | null | undefined;
      return a && typeof a.jour === "string" && typeof a.id === "string" ? { jour: a.jour, moment: String(a.moment ?? ""), id: a.id } : null;
    })(),
    derniereVisite: typeof brut.derniereVisite === "string" ? brut.derniereVisite : "",
    versionVue: typeof brut.versionVue === "string" && /^\d+(\.\d+)*$/.test(brut.versionVue) ? brut.versionVue : "",
    tirages: {
      accueil: lireEtat((brut.tirages as Record<string, unknown> | undefined)?.accueil),
      blagues: lireEtat((brut.tirages as Record<string, unknown> | undefined)?.blagues),
    },
    blagues: {
      bof: chaines((brut.blagues as Record<string, unknown> | undefined)?.bof),
      aime: chaines((brut.blagues as Record<string, unknown> | undefined)?.aime),
    },
    visite: brut.visite === true,
    suggestions: brut.suggestions !== false,
    statutAuto: lireStatutAuto(brut.statutAuto),
    maPolice: lireMaPolice(brut.maPolice),
    recettes: lireRecettes(brut.recettes),
    logiciels: lireLogiciels(brut.logiciels),
    avatar: lireAvatar(brut.avatar),
    theme: lireTheme(brut.theme),
    accent: estTeinte(brut.accent) ? brut.accent : "blue-ecume",
    tuiles: {
      ordre: chaines((brut.tuiles as Record<string, unknown> | undefined)?.ordre),
      masquees: chaines((brut.tuiles as Record<string, unknown> | undefined)?.masquees),
    },
    raccourcis: lireRaccourcis(brut.raccourcis),
    correcteur: (() => {
      const c = (brut.correcteur ?? {}) as Record<string, unknown>;
      return {
        actif: typeof c.actif === "boolean" ? c.actif : true,
        niveau: c.niveau === "langue" ? "langue" : "complet",
        // Bornes : ces listes vivent dans une cellule ; les plus anciennes s'effacent d'elles-mêmes.
        ignores: chaines(c.ignores).slice(-400),
        regles: chaines(c.regles),
        albert: typeof c.albert === "boolean" ? c.albert : true,
        completion: typeof c.completion === "boolean" ? c.completion : true,
      } as ReglagesCorrecteur;
    })(),
    widgets: lireWidgets(brut.widgets),
    experience: lireExperience(brut.experience),
  } as Parametres;
}

/** Affichage à ouvrir sur une page. */
export function affichageInitial(p: Parametres, page: string): Affichage {
  return (p.affichage.memoriser && p.affichage.derniers[page]) || p.affichage.parDefaut;
}

export function ecrireParametres(p: Parametres): string {
  return JSON.stringify(p);
}
