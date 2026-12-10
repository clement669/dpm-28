/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACADEMIE-SOURCES — Version 0.45.0 : la lecture des données ouvertes de la DRANE Centre-Val de Loire.
 *
 * Deux fichiers publiés sur data.gouv.fr, sans clé : les contours des circonscriptions du 1er degré et
 * les communes des territoires éducatifs ruraux (TER). L'adresse « /api/1/datasets/r/<ressource> » est
 * stable : data.gouv.fr renvoie toujours vers la dernière version du fichier. Comme les communes, ils
 * sont relus au plus une fois par mois et gardés sur le poste (seulement l'Eure-et-Loir). Si data.gouv.fr
 * ne répond pas, la carte fait comme avant : circonscriptions déduites des écoles, pas de couche TER.
 * La lecture des fichiers eux-mêmes est dans src/lib/academie.ts (§ACADEMIE-LECTURES).
 */
import { useSyncExternalStore } from "react";
import { ContourCirconscription, lireContoursCirconscriptions, lireTer } from "../lib/academie";

export const SOURCES_ACADEMIE = {
  circonscriptions: "https://www.data.gouv.fr/api/1/datasets/r/ca153127-92db-4f90-b6b1-e7890bbdfd05",
  ter: "https://www.data.gouv.fr/api/1/datasets/r/43ec0874-a884-4784-b839-5845f20d331d",
};

export interface EtatAcademie {
  circonscriptions: ContourCirconscription[];
  /** [code de la commune, nom du TER]. */
  ter: [string, string][];
  luLe: number | null;
  erreur: string | null;
  enCours: boolean;
}

const CLE = "dpm-academie";
const UN_MOIS_MS = 30 * 86400000;
const DELAI_MS = 25000;

function lireCopie(): EtatAcademie | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as Partial<EtatAcademie> | null;
    if (!c || !Array.isArray(c.circonscriptions) || !Array.isArray(c.ter)) return null;
    return { circonscriptions: c.circonscriptions, ter: c.ter, luLe: Number(c.luLe) || null, erreur: null, enCours: false };
  } catch {
    return null;
  }
}

let etat: EtatAcademie = lireCopie() ?? { circonscriptions: [], ter: [], luLe: null, erreur: null, enCours: false };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatAcademie> | null = null;
const changer = (n: EtatAcademie) => {
  etat = n;
  abonnes.forEach((f) => f());
};

async function lire(url: string, signal: AbortSignal): Promise<{ features?: [] }> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  return (await r.json()) as { features?: [] };
}

/** Relit les deux fichiers (au plus une fois par mois, sauf si l'on force). Ne lève jamais. */
export function actualiserAcademie(forcer = false): Promise<EtatAcademie> {
  if (!forcer && etat.luLe && Date.now() - etat.luLe < UN_MOIS_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  enCours = Promise.allSettled([lire(SOURCES_ACADEMIE.circonscriptions, controle.signal), lire(SOURCES_ACADEMIE.ter, controle.signal)])
    .then(([circo, ter]) => {
      const erreurs: string[] = [];
      const circonscriptions = circo.status === "fulfilled" ? lireContoursCirconscriptions(circo.value) : [];
      if (!circonscriptions.length) erreurs.push("contours des circonscriptions");
      const listeTer = ter.status === "fulfilled" ? lireTer(ter.value) : [];
      if (!listeTer.length) erreurs.push("territoires éducatifs ruraux");
      const n: EtatAcademie = {
        circonscriptions: circonscriptions.length ? circonscriptions : etat.circonscriptions,
        ter: listeTer.length ? listeTer : etat.ter,
        luLe: erreurs.length ? etat.luLe : Date.now(),
        erreur: erreurs.length ? `sans réponse : ${erreurs.join(", ")}` : null,
        enCours: false,
      };
      if (!erreurs.length) {
        try {
          localStorage.setItem(CLE, JSON.stringify({ circonscriptions: n.circonscriptions, ter: n.ter, luLe: n.luLe }));
        } catch {
          /* stockage plein : la copie ne durera que la session */
        }
      }
      changer(n);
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
export const etatAcademie = () => etat;
export const useAcademie = (): EtatAcademie => useSyncExternalStore(abonner, etatAcademie, etatAcademie);
