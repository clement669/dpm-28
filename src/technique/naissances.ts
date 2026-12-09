/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NAISSANCES-SOURCE — Version 0.41.0 : la lecture des naissances par commune auprès de l'Insee.
 *
 * L'API Melodi de l'Insee (ouverte, sans clé) donne les naissances domiciliées de toutes les communes
 * d'Eure-et-Loir en une requête (« GEO=DEP-28*COM »), quelques milliers de lignes. Comme pour
 * l'annuaire, c'est votre navigateur qui la lit ; l'outil n'envoie rien à l'Insee. Les chiffres ne
 * changent qu'une fois par an : une copie est gardée sur le poste et relue au plus une fois par mois,
 * ou sur demande (« Actualiser »). Si le réseau la refuse, le même fichier s'importe à la main
 * (table Grist « Naissances », commune à l'équipe).
 */
import { useEffect, useSyncExternalStore } from "react";
import { compacterNaissances, decompacterNaissances, lireMelodi, Naissances } from "../lib/naissances";

export const SOURCE_NAISSANCES = "https://api.insee.fr/melodi/data/DS_ETAT_CIVIL_NAIS_COMMUNES?GEO=DEP-28*COM&maxResult=100000";

export interface EtatNaissances {
  naissances: Naissances;
  luLe: number | null;
  enCours: boolean;
  erreur: string;
}

const CLE = "dpm-naissances";
const UN_MOIS_MS = 30 * 86400000;
const DELAI_MS = 45000;

function lireCopie(): EtatNaissances | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as { n?: unknown; luLe?: number } | null;
    if (!c) return null;
    return { naissances: decompacterNaissances(c.n), luLe: Number(c.luLe) || null, enCours: false, erreur: "" };
  } catch {
    return null;
  }
}

let etat: EtatNaissances = lireCopie() ?? { naissances: new Map(), luLe: null, enCours: false, erreur: "" };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatNaissances> | null = null;
const changer = (n: EtatNaissances) => {
  etat = n;
  abonnes.forEach((f) => f());
};

/** §NAISSANCES-ACTUALISER — Relit les naissances (au plus une fois par mois, sauf si l'on force). Ne lève jamais. */
export function actualiserNaissances(forcer = false): Promise<EtatNaissances> {
  if (!forcer && etat.luLe && Date.now() - etat.luLe < UN_MOIS_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true, erreur: "" });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  enCours = (async () => {
    try {
      // Les pages suivantes, s'il y en a (« paging.next »), sont lues à la suite.
      let url: string | undefined = SOURCE_NAISSANCES;
      const lues: Naissances[] = [];
      for (let page = 0; url && page < 10; page++) {
        const r: Response = await fetch(url, { signal: controle.signal, headers: { Accept: "application/json" } });
        if (!r.ok) throw new Error(`réponse ${r.status}`);
        const json = (await r.json()) as { paging?: { next?: string } };
        lues.push(lireMelodi(json));
        url = json.paging?.next;
      }
      const naissances: Naissances = new Map();
      for (const n of lues) for (const [c, m] of n) naissances.set(c, new Map([...(naissances.get(c) ?? []), ...m]));
      if (!naissances.size) throw new Error("aucune commune lisible");
      const luLe = Date.now();
      try {
        localStorage.setItem(CLE, JSON.stringify({ n: compacterNaissances(naissances), luLe }));
      } catch {
        /* stockage plein : la copie ne durera que la session */
      }
      changer({ naissances, luLe, enCours: false, erreur: "" });
    } catch (e) {
      const message = e instanceof Error ? (e.name === "AbortError" ? "le site de l'Insee n'a pas répondu à temps" : e.message === "Failed to fetch" ? "le site de l'Insee n'est pas joignable depuis ce poste" : e.message) : String(e);
      changer({ ...etat, enCours: false, erreur: message });
    } finally {
      clearTimeout(minuteur);
      enCours = null;
    }
    return etat;
  })();
  return enCours;
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

/** Les naissances lues auprès de l'Insee (la première fois, puis chaque mois). */
export function useNaissancesInsee(): EtatNaissances {
  const e = useSyncExternalStore(abonner, () => etat, () => etat);
  useEffect(() => {
    void actualiserNaissances();
  }, []);
  return e;
}
