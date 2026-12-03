/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-USAGE — Les statistiques d'usage anonymes (lot 9).
 *
 * Chaque ouverture de l'outil compte ses opérations sous un identifiant tiré au hasard, jamais
 * relié à une personne ; l'espace technicien regroupe ensuite ces lignes par jour, et
 * l'identifiant disparaît. Rien n'est compté pour le bouton « Une pause ? » : c'est un engagement
 * pris auprès de l'équipe, et il ne souffre aucune exception.
 */
import { transport } from "../donnees/transport";
import { jourIso } from "../lib/moments";

interface Compteur {
  jour: string;
  operation: string;
  nombre: number;
  total: number;
  max: number;
  heures: number[];
  /** Ligne déjà écrite dans la table Usage. */
  ligne?: number;
  /** Valeurs déjà envoyées (pour ne réécrire que ce qui a changé). */
  envoye?: number;
}

const session = Math.random().toString(36).slice(2, 10);
const compteurs = new Map<string, Compteur>();
let demarre = false;
let suspendu = false;
const actif = () => demarre && !suspendu;

/** Compte une opération (et sa durée en millisecondes si elle est mesurée). */
export function compter(operation: string, dureeMs = 0) {
  if (!actif()) return;
  const maintenant = new Date();
  const jour = jourIso(maintenant);
  const cle = `${jour}|${operation}`;
  const c = compteurs.get(cle) ?? { jour, operation, nombre: 0, total: 0, max: 0, heures: new Array(24).fill(0) };
  c.nombre++;
  c.total += dureeMs;
  c.max = Math.max(c.max, dureeMs);
  c.heures[maintenant.getHours()]++;
  compteurs.set(cle, c);
}

/** Nom lisible d'un lot d'actions Grist : « Modifier Dossiers.Avancement », « Créer Taches »… */
export function operationDe(actions: unknown[][]): string {
  const a = actions[0];
  if (!a) return "Écriture";
  const [type, table] = a as [string, string];
  if (type === "UpdateRecord") return `Modifier ${table}.${Object.keys((a[3] ?? {}) as object).sort().join("+")}`;
  if (type === "AddRecord") return `Créer ${table}`;
  if (type === "RemoveRecord" || type === "BulkRemoveRecord") return `Supprimer ${table}`;
  return `${type} ${table ?? ""}`.trim();
}

export async function envoyer(): Promise<void> {
  const aEnvoyer = [...compteurs.values()].filter((c) => c.envoye !== c.nombre);
  if (!aEnvoyer.length) return;
  try {
    const r = await transport.appliquer(
      aEnvoyer.map((c) => {
        const valeurs = { Nombre: c.nombre, DureeTotale: Math.round(c.total), DureeMax: Math.round(c.max), Heures: JSON.stringify(c.heures) };
        return c.ligne ? ["UpdateRecord", "Usage", c.ligne, valeurs] : ["AddRecord", "Usage", null, { Jour: c.jour, Session: session, Operation: c.operation, ...valeurs }];
      }),
    );
    aEnvoyer.forEach((c, i) => {
      if (!c.ligne) c.ligne = Number(r.retValues[i]) || undefined;
      c.envoye = c.nombre;
    });
  } catch {
    /* table absente ou réseau : on réessaiera */
  }
}

/** Démarre le comptage (après l'installation du document). */
export function demarrerUsage() {
  if (demarre) return;
  demarre = true;
  window.setInterval(() => void envoyer(), 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void envoyer());
}

/** Coupe le comptage (mode « en tant que » : on ne compte pas une navigation de test). */
export function suspendreUsage(oui: boolean) {
  suspendu = oui;
}

export interface LigneUsage {
  id: number;
  jour: string;
  session: string;
  operation: string;
  nombre: number;
  dureeTotale: number;
  dureeMax: number;
  heures: number[];
}

export function lireHeures(v: unknown): number[] {
  try {
    const h = JSON.parse(String(v ?? "[]"));
    if (Array.isArray(h) && h.length === 24) return h.map((x) => Number(x) || 0);
  } catch {
    /* illisible */
  }
  return new Array(24).fill(0);
}

/**
 * §TECHNICIEN-REGROUPER — Regroupe les lignes de la veille et d'avant par jour, et efface les identifiants.
 *
 * Regroupement : les lignes des jours passés sont fusionnées en une ligne par jour et par
 * opération, sans identifiant de session. Les lignes de plus de 400 jours sont effacées.
 */
export function actionsRegroupement(lignes: LigneUsage[], aujourdhui: string, limite: string): unknown[][] {
  const actions: unknown[][] = [];
  const groupes = new Map<string, { agregat?: LigneUsage; sessions: LigneUsage[] }>();
  for (const l of lignes) {
    if (l.jour < limite) {
      actions.push(["RemoveRecord", "Usage", l.id]);
      continue;
    }
    if (l.jour >= aujourdhui) continue;
    const cle = `${l.jour}|${l.operation}`;
    const g = groupes.get(cle) ?? { sessions: [] };
    if (l.session) g.sessions.push(l);
    else g.agregat = l;
    groupes.set(cle, g);
  }
  for (const [cle, g] of groupes) {
    if (!g.sessions.length) continue;
    const [jour, operation] = cle.split("|");
    const tous = g.agregat ? [g.agregat, ...g.sessions] : g.sessions;
    const heures = new Array(24).fill(0) as number[];
    for (const l of tous) l.heures.forEach((n, i) => (heures[i] += n));
    const valeurs = {
      Nombre: tous.reduce((t, l) => t + l.nombre, 0),
      DureeTotale: tous.reduce((t, l) => t + l.dureeTotale, 0),
      DureeMax: Math.max(...tous.map((l) => l.dureeMax)),
      Heures: JSON.stringify(heures),
    };
    actions.push(g.agregat ? ["UpdateRecord", "Usage", g.agregat.id, valeurs] : ["AddRecord", "Usage", null, { Jour: jour, Session: "", Operation: operation, ...valeurs }]);
    for (const l of g.sessions) actions.push(["RemoveRecord", "Usage", l.id]);
  }
  return actions;
}

/** Totaux par opération sur une période. */
export function totauxParOperation(lignes: LigneUsage[], depuis: string): { operation: string; nombre: number; moyenne: number; max: number }[] {
  const t = new Map<string, { nombre: number; total: number; max: number }>();
  for (const l of lignes) {
    if (l.jour < depuis) continue;
    const x = t.get(l.operation) ?? { nombre: 0, total: 0, max: 0 };
    x.nombre += l.nombre;
    x.total += l.dureeTotale;
    x.max = Math.max(x.max, l.dureeMax);
    t.set(l.operation, x);
  }
  return [...t].map(([operation, x]) => ({ operation, nombre: x.nombre, moyenne: x.nombre ? x.total / x.nombre : 0, max: x.max })).sort((a, b) => b.nombre - a.nombre);
}

/** Carte de chaleur : opérations par jour de la semaine (lundi = 0) et par heure. */
export function carteDeChaleur(lignes: LigneUsage[], depuis: string): number[][] {
  const grille = Array.from({ length: 7 }, () => new Array(24).fill(0) as number[]);
  for (const l of lignes) {
    if (l.jour < depuis || l.operation.startsWith("Temps ")) continue;
    const [a, m, j] = l.jour.split("-").map(Number);
    const js = (new Date(a, m - 1, j).getDay() + 6) % 7;
    l.heures.forEach((n, h) => (grille[js][h] += n));
  }
  return grille;
}
