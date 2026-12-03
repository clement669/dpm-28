/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-HORS-LIGNE — La résilience hors ligne (lot 12) : le principe.
 *
 * Si le réseau coupe alors que l'outil est ouvert, les modifications sont gardées sur le poste,
 * avec leur heure réelle, affichées tout de suite comme si elles étaient enregistrées, puis
 * envoyées dans l'ordre au retour du réseau. Elles survivent même à la fermeture de la page.
 *
 * Chaque envoi porte une clé unique, écrite dans la table « Envois » dans le même lot d'actions
 * Grist (tout ou rien). Avant de renvoyer une modification gardée, l'outil vérifie que sa clé n'y
 * figure pas : un renvoi ne crée jamais de doublon, même si la réponse s'était perdue en route.
 *
 * Les lignes créées hors ligne reçoivent un numéro provisoire (négatif), remplacé par le vrai
 * numéro dans les modifications suivantes dès que Grist l'a attribué.
 *
 * Ce fichier contient les règles, sans aucun effet de bord ; la mécanique (file d'attente,
 * envois, état affiché) est dans transportResilient.ts. Les tests du lot 12 couvrent l'ensemble ;
 * si vous touchez à ceci, lancez-les deux fois plutôt qu'une.
 */
import { Ligne } from "../lib/colonnes";

export type Action = unknown[];

export interface Envoi {
  cle: string;
  actions: Action[];
  /** Numéro provisoire de chaque action AddRecord (null pour les autres). */
  temporaires: (number | null)[];
  creeLe: number;
}

/** §DONNEES-NUMEROS-PROVISOIRES — Numéros provisoires : négatifs et très grands, impossibles à confondre avec une vraie ligne. */
export const BASE_TEMPORAIRE = -1_000_000_000;
export const estTemporaire = (n: unknown): n is number => typeof n === "number" && n <= BASE_TEMPORAIRE;

/** Tables dont les écritures se perdent sans dommage hors ligne (statistiques, journal, connexions). */
export const TABLES_ACCESSOIRES = new Set(["Usage", "Erreurs", "Connexions"]);

export function nouvelleCle(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** Attribue un numéro provisoire à chaque création (AddRecord). */
export function idsTemporaires(actions: Action[], prochain: () => number): (number | null)[] {
  return actions.map((a) => (a[0] === "AddRecord" ? prochain() : null));
}

/** Remplace les numéros provisoires connus par les vrais, partout (valeurs, listes, liens « #/dossiers/-… »). */
export function remplacerIds<T>(valeur: T, correspondance: Map<number, number>): T {
  if (!correspondance.size) return valeur;
  const r = (v: unknown): unknown => {
    if (typeof v === "number") return estTemporaire(v) && correspondance.has(v) ? correspondance.get(v) : v;
    if (typeof v === "string") return v.replace(/-1\d{9}/g, (t) => String(correspondance.get(Number(t)) ?? t));
    if (Array.isArray(v)) return v.map(r);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r(x)]));
    return v;
  };
  return r(valeur) as T;
}

/**
 * Applique des envois en attente sur les lignes d'une table, pour que l'affichage reflète tout de
 * suite ce qui n'est pas encore enregistré. `remplissage` : valeurs des colonnes que Grist
 * remplirait lui-même (auteur…), pour les lignes créées.
 */
export function appliquerSurTable(table: string, lignes: Ligne[], envois: Envoi[], remplissage: Record<string, unknown> = {}): Ligne[] {
  if (!envois.some((e) => e.actions.some((a) => a[1] === table))) return lignes;
  const parId = new Map(lignes.map((l) => [l.id, { ...l }]));
  for (const e of envois) {
    e.actions.forEach((a, i) => {
      if (a[1] !== table) return;
      const [type, , id, valeurs] = a as [string, string, unknown, unknown];
      if (type === "AddRecord" && e.temporaires[i] !== null) {
        parId.set(e.temporaires[i]!, { ...remplissage, ...(valeurs as Record<string, unknown>), id: e.temporaires[i]! } as Ligne);
      } else if (type === "UpdateRecord" && parId.has(Number(id))) {
        parId.set(Number(id), { ...parId.get(Number(id))!, ...(valeurs as Record<string, unknown>) });
      } else if (type === "RemoveRecord") {
        parId.delete(Number(id));
      } else if (type === "BulkRemoveRecord" && Array.isArray(id)) {
        for (const x of id) parId.delete(Number(x));
      } else if (type === "BulkUpdateRecord" && Array.isArray(id)) {
        const colonnes = valeurs as Record<string, unknown[]>;
        id.forEach((x, k) => {
          const l = parId.get(Number(x));
          if (l) parId.set(Number(x), { ...l, ...Object.fromEntries(Object.entries(colonnes).map(([c, vs]) => [c, vs[k]])) });
        });
      }
    });
  }
  return [...parId.values()];
}

/** Une erreur due au réseau (et non à un refus de Grist) ? */
export function erreurReseau(e: unknown, enLigne = typeof navigator === "undefined" || navigator.onLine !== false): boolean {
  if (!enLigne) return true;
  const message = e instanceof Error ? e.message : String(e ?? "");
  return /network|disconnect|connexion|connection|réseau|timeout|timed out|socket|failed to fetch|offline|hors ligne/i.test(message);
}

/** Action qui marque un envoi comme enregistré (même lot d'actions : tout ou rien). */
export const actionMarqueur = (cle: string, quand: number): Action => ["AddRecord", "Envois", null, { Cle: cle, Quand: quand }];

/** Résumé lisible d'un envoi refusé par Grist (affiché à la personne). */
export function descriptionEnvoi(e: Envoi): string {
  const tables = [...new Set(e.actions.map((a) => String(a[1])).filter((t) => !["Signal", "Historique", "Envois", "Notifications"].includes(t)))];
  const quand = new Date(e.creeLe).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return `Modification du ${quand} (${tables.join(", ") || "divers"})`;
}
