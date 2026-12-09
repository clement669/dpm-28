/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SCENARIOS — Version 0.40.0 (lot 22) : les scénarios de mesures, partagés par l'équipe.
 *
 * Les mesures simulées restent personnelles (sur le poste) tant qu'on les essaie. Un scénario les
 * nomme et les partage : « Hypothèse basse », « Proposition au DASEN »… Il vit dans la table Grist
 * ScenariosCarteScolaire, pour une rentrée : chacun peut le charger (ses mesures remplacent alors
 * celles du moment), le mettre à jour avec ses mesures, ou le comparer à d'autres, côte à côte.
 *
 * À la différence d'une photo (§PHOTOS), un scénario ne fige pas la projection : seulement les
 * mesures. Comparés, les scénarios sont donc recalculés sur la projection du jour.
 */
import type { Mesures } from "./projections";

export interface Scenario {
  id: number;
  nom: string;
  /** La rentrée visée (2027 pour « 2027-2028 »). */
  rentree: number;
  mesures: Mesures;
  reserve: number;
  commentaire: string;
  modifieLe: number;
  modifiePar: string;
  creePar: string;
}

/** Les mesures relues : UAI valides, nombres entiers non nuls entre −9 et 9. */
export function lireMesures(brut: unknown): Mesures {
  let o: unknown = brut;
  if (typeof brut === "string") {
    try {
      o = JSON.parse(brut || "{}");
    } catch {
      return {};
    }
  }
  const r: Mesures = {};
  if (!o || typeof o !== "object") return r;
  for (const [uai, v] of Object.entries(o as Record<string, unknown>)) {
    const n = Math.round(Number(v));
    if (/^\d{7}[A-Z]$/.test(uai) && Number.isFinite(n) && n !== 0 && Math.abs(n) <= 9) r[uai] = n;
  }
  return r;
}

export function versScenario(l: Record<string, unknown>): Scenario {
  const reserve = Math.round(Number(l.Reserve) || 0);
  return {
    id: Number(l.id) || 0,
    nom: String(l.Nom ?? "").trim() || "Scénario sans nom",
    rentree: Number(String(l.Rentree ?? "").slice(0, 4)) || 0,
    mesures: lireMesures(l.Mesures),
    reserve: Math.max(-30, Math.min(30, reserve)),
    commentaire: String(l.Commentaire ?? ""),
    modifieLe: Number(l.ModifieLe) || 0,
    modifiePar: String(l.ModifiePar ?? ""),
    creePar: String(l.CreePar ?? ""),
  };
}

/** Les champs Grist d'un scénario (création ou mise à jour). */
export function champsScenario(s: { nom: string; rentree: number; mesures: Mesures; reserve: number; commentaire: string }, email: string, creation: boolean) {
  const maintenant = Math.floor(Date.now() / 1000);
  return {
    Nom: s.nom.trim().slice(0, 80) || "Scénario sans nom",
    Rentree: `${s.rentree}-${s.rentree + 1}`,
    Mesures: JSON.stringify(lireMesures(s.mesures)),
    Reserve: s.reserve,
    Commentaire: s.commentaire.slice(0, 500),
    ModifieLe: maintenant,
    ModifiePar: email,
    ...(creation ? { CreePar: email } : {}),
  };
}

export interface BilanScenario {
  ouvertures: number;
  fermetures: number;
  solde: number;
  ecoles: number;
}

export function bilanScenario(mesures: Mesures, reserve: number): BilanScenario {
  const v = Object.values(mesures);
  const ouvertures = v.reduce((s, x) => s + Math.max(0, x), 0);
  const fermetures = v.reduce((s, x) => s + Math.max(0, -x), 0);
  return { ouvertures, fermetures, solde: ouvertures - fermetures + reserve, ecoles: v.filter((x) => x).length };
}

/** Deux jeux de mesures identiques (pour dire « vos mesures sont celles de ce scénario »). */
export const memesMesures = (a: Mesures, ra: number, b: Mesures, rb: number) =>
  ra === rb && Object.keys({ ...a, ...b }).every((k) => (a[k] ?? 0) === (b[k] ?? 0));

/** Les UAI où au moins deux colonnes de la comparaison diffèrent. */
export function uaisDifferentes(jeux: Mesures[]): string[] {
  const toutes = new Set(jeux.flatMap((m) => Object.keys(m)));
  return [...toutes].filter((u) => new Set(jeux.map((m) => m[u] ?? 0)).size > 1).sort();
}
