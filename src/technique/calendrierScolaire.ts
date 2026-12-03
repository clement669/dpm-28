/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALENDRIER-OFFICIEL — Lot 13 : le calendrier scolaire officiel, lu sur data.education.gouv.fr.
 *
 * Le jeu de données du ministère est public, sans clé, et ouvert aux navigateurs. Une copie est
 * gardée sur le poste : l'outil reste juste hors ligne, et ne relit le site qu'une fois par jour au
 * plus. Si rien n'est disponible (premier lancement sans réseau, site muet), il se rabat sur les
 * dates intégrées dans lib/moments.ts, connues jusqu'à l'été 2028.
 *
 * Les particularités du jeu de données (dates en UTC, ponts d'un jour, fin de l'été parfois non
 * publiée…) sont traitées dans lib/calendrierScolaire.ts ; ici, seulement la lecture et la copie.
 * Note pour plus tard : quand on approchera de 2028, il faudra prolonger les dates intégrées.
 */
import { useSyncExternalStore } from "react";
import { adresseCalendrier, EnregistrementCalendrier, versVacances } from "../lib/calendrierScolaire";
import { Vacances, VACANCES_ZONE_B } from "../lib/moments";

export interface EtatCalendrier {
  vacances: Vacances[];
  /** « officiel » : dates du ministère (éventuellement gardées sur le poste) ; « integre » : secours. */
  source: "officiel" | "integre";
  /** Date de la dernière lecture réussie du site du ministère (ms). */
  luLe: number | null;
  /** Dernier échec de lecture (le site ne répond pas, réseau coupé…). */
  erreur: string | null;
}

const CLE = "dpm-calendrier-scolaire";
const UN_JOUR_MS = 86400000;
const DELAI_MS = 8000;

function lireCopie(): EtatCalendrier | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const c = JSON.parse(brut) as { vacances?: Vacances[]; luLe?: number };
    if (!Array.isArray(c.vacances) || !c.vacances.length || !Number(c.luLe)) return null;
    return { vacances: c.vacances, source: "officiel", luLe: Number(c.luLe), erreur: null };
  } catch {
    return null;
  }
}

let etat: EtatCalendrier = lireCopie() ?? { vacances: VACANCES_ZONE_B, source: "integre", luLe: null, erreur: null };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatCalendrier> | null = null;

function changer(nouveau: EtatCalendrier) {
  etat = nouveau;
  abonnes.forEach((f) => f());
}

export const etatCalendrier = () => etat;

/** Il y a un an : on garde les vacances passées récentes (calendrier, tableaux de l'année). */
function depuis(): string {
  const d = new Date(Date.now() - 365 * UN_JOUR_MS);
  return d.toISOString().slice(0, 10);
}

/**
 * §CALENDRIER-ACTUALISER — Relit le calendrier officiel (une fois par jour au plus, sauf si l'on force).
 *
 * Relit le site du ministère si la copie a plus d'un jour (ou si « forcer »). Ne lève jamais :
 * en cas d'échec, l'état garde les dates connues et note l'erreur.
 */
export function actualiserCalendrierScolaire(forcer = false): Promise<EtatCalendrier> {
  if (!forcer && etat.source === "officiel" && etat.luLe && Date.now() - etat.luLe < UN_JOUR_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  enCours = fetch(adresseCalendrier(depuis()), { signal: controle.signal })
    .then(async (r) => {
      if (!r.ok) throw new Error(`le site a répondu ${r.status}`);
      const corps = (await r.json()) as { results?: EnregistrementCalendrier[] };
      const vacances = versVacances(corps.results ?? []);
      if (!vacances.length) throw new Error("aucune date de vacances reçue");
      const luLe = Date.now();
      try {
        localStorage.setItem(CLE, JSON.stringify({ vacances, luLe }));
      } catch {
        /* stockage indisponible : la copie ne durera que le temps de la session */
      }
      changer({ vacances, source: "officiel", luLe, erreur: null });
      return etat;
    })
    .catch((e: unknown) => {
      const message = e instanceof DOMException && e.name === "AbortError" ? "le site ne répond pas" : e instanceof Error ? e.message : String(e);
      changer({ ...etat, erreur: message });
      return etat;
    })
    .finally(() => {
      clearTimeout(minuteur);
      enCours = null;
    });
  return enCours;
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

export function useCalendrierScolaire(): EtatCalendrier {
  return useSyncExternalStore(abonner, etatCalendrier, etatCalendrier);
}

export const useVacances = (): Vacances[] => useCalendrierScolaire().vacances;
