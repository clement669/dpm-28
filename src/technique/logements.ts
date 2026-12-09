/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGEMENTS-SOURCE — Version 0.43.0 : la lecture des logements neufs par commune auprès du SDES.
 *
 * La plateforme DiDo du SDES (ouverte, sans clé, appelable depuis une page web) donne en une requête
 * les logements autorisés et commencés de toutes les communes d'Eure-et-Loir depuis 2002 (filtres
 * « COMM=startsWith:28 » et « TYPE_LGT=eq:Tous Logements », environ 9 000 lignes, un demi-mégaoctet).
 * Comme pour les naissances, c'est votre navigateur qui la lit ; une copie est gardée sur le poste et
 * relue au plus une fois par mois, ou sur demande. Si le réseau la refuse, le fichier téléchargé sur
 * DiDo s'importe à la main (copie sur ce poste).
 */
import { useEffect, useSyncExternalStore } from "react";
import { lireDido, Logements, logementsVides } from "../lib/logements";
import { compacterNaissances, decompacterNaissances } from "../lib/naissances";

/** Le fichier « Données annuelles communales - Logements » (DiDo). */
export const FICHIER_DIDO = "9c90a880-4ba0-49b4-b99d-d7dd6c810dd0";
export const SOURCE_LOGEMENTS = `https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles/${FICHIER_DIDO}/json?COMM=startsWith:28&TYPE_LGT=eq:Tous%20Logements&columns=ANNEE,COMM,TYPE_LGT,LOG_AUT,LOG_COM`;
export const PAGE_DIDO = "https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles/" + FICHIER_DIDO + "/csv?COMM=startsWith:28&TYPE_LGT=eq:Tous%20Logements";

export interface EtatLogements {
  logements: Logements;
  luLe: number | null;
  /** « sdes » : lus en ligne ; « fichier » : importés sur ce poste (nom du fichier). */
  source: "sdes" | "fichier" | "";
  fichier: string;
  enCours: boolean;
  erreur: string;
}

const CLE = "dpm-logements";
const UN_MOIS_MS = 30 * 86400000;
const DELAI_MS = 60000;

function lireCopie(): EtatLogements | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as { a?: unknown; c?: unknown; luLe?: number; source?: string; fichier?: string } | null;
    if (!c) return null;
    return {
      logements: { autorises: decompacterNaissances(c.a), commences: decompacterNaissances(c.c) },
      luLe: Number(c.luLe) || null,
      source: c.source === "fichier" ? "fichier" : "sdes",
      fichier: String(c.fichier ?? ""),
      enCours: false,
      erreur: "",
    };
  } catch {
    return null;
  }
}

let etat: EtatLogements = lireCopie() ?? { logements: logementsVides(), luLe: null, source: "", fichier: "", enCours: false, erreur: "" };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatLogements> | null = null;
const changer = (n: EtatLogements) => {
  etat = n;
  abonnes.forEach((f) => f());
};

function garder(n: EtatLogements) {
  try {
    localStorage.setItem(CLE, JSON.stringify({ a: compacterNaissances(n.logements.autorises), c: compacterNaissances(n.logements.commences), luLe: n.luLe, source: n.source, fichier: n.fichier }));
  } catch {
    /* stockage plein : la copie ne durera que la session */
  }
}

/** §LOGEMENTS-ACTUALISER — Relit les logements (au plus une fois par mois, sauf si l'on force). Ne lève jamais. */
export function actualiserLogements(forcer = false): Promise<EtatLogements> {
  if (!forcer && etat.luLe && Date.now() - etat.luLe < UN_MOIS_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true, erreur: "" });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  enCours = (async () => {
    try {
      const r = await fetch(SOURCE_LOGEMENTS, { signal: controle.signal, headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      const logements = lireDido(await r.json());
      if (!logements.autorises.size) throw new Error("aucune commune lisible");
      const n: EtatLogements = { logements, luLe: Date.now(), source: "sdes", fichier: "", enCours: false, erreur: "" };
      garder(n);
      changer(n);
    } catch (e) {
      const message = e instanceof Error ? (e.name === "AbortError" ? "le site du SDES n'a pas répondu à temps" : e.message === "Failed to fetch" ? "le site du SDES n'est pas joignable depuis ce poste" : e.message) : String(e);
      changer({ ...etat, enCours: false, erreur: message });
    } finally {
      clearTimeout(minuteur);
      enCours = null;
    }
    return etat;
  })();
  return enCours;
}

/** Les logements importés d'un fichier remplacent la copie du poste. */
export function importerLogements(logements: Logements, fichier: string) {
  const n: EtatLogements = { logements, luLe: Date.now(), source: "fichier", fichier, enCours: false, erreur: "" };
  garder(n);
  changer(n);
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

/** Les logements neufs par commune (lus la première fois, puis chaque mois). */
export function useLogementsSitadel(): EtatLogements {
  const e = useSyncExternalStore(abonner, () => etat, () => etat);
  useEffect(() => {
    void actualiserLogements();
  }, []);
  return e;
}
