/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-SOURCES — Lot 15 : les communes d'Eure-et-Loir et la recherche d'adresses.
 *
 * Deux services publics de l'État, sans clé : geo.api.gouv.fr pour les contours et la population
 * des 363 communes, la Base Adresse Nationale pour les adresses. Les contours, simplifiés à une
 * trentaine de mètres près (§CARTE-SIMPLIFIER), sont gardés sur le poste un mois : ils ne changent
 * qu'avec les fusions de communes, et ce n'est pas tous les jours.
 *
 * Seul le texte d'une adresse part vers la Base Adresse Nationale, et seulement s'il ressemble à
 * une adresse (§CARTE-ADRESSE-OU-PAS). Si une commune est reconnue dans le texte, la recherche est
 * limitée à cette commune : la BAN, livrée à elle-même, trouverait volontiers une « rue Jean
 * Moulin » dans le Finistère.
 */
import { useSyncExternalStore } from "react";
import { Commune, communeCitee, lireAdresses, lireCommunes, ResultatAdresse } from "../lib/geo";

export const ADRESSE_COMMUNES = "https://geo.api.gouv.fr/departements/28/communes?fields=nom,code,population,codesPostaux,epci&format=geojson&geometry=contour";
export const ADRESSE_BAN = "https://api-adresse.data.gouv.fr/search/";

const CLE = "dpm-communes";
const UN_MOIS_MS = 30 * 86400000;

export interface EtatCommunes {
  communes: Commune[];
  luLe: number | null;
  erreur: string | null;
  enCours: boolean;
}

function lireCopie(): EtatCommunes | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as { communes?: Commune[]; luLe?: number } | null;
    if (!c?.communes?.length) return null;
    // 0.45.0 : une copie d'avant l'intercommunalité (EPCI) sert encore, mais sera relue au premier passage.
    const avecEpci = c.communes.some((x) => "epci" in x);
    return { communes: c.communes, luLe: avecEpci ? Number(c.luLe) || null : null, erreur: null, enCours: false };
  } catch {
    return null;
  }
}

let etat: EtatCommunes = lireCopie() ?? { communes: [], luLe: null, erreur: null, enCours: false };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatCommunes> | null = null;
const changer = (n: EtatCommunes) => {
  etat = n;
  abonnes.forEach((f) => f());
};

/** §CARTE-COMMUNES — Charge les contours des communes (au plus une fois par mois, sauf si l'on force). */
export function actualiserCommunes(forcer = false): Promise<EtatCommunes> {
  if (!forcer && etat.communes.length && etat.luLe && Date.now() - etat.luLe < UN_MOIS_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 20000);
  enCours = fetch(ADRESSE_COMMUNES, { signal: controle.signal })
    .then(async (r) => {
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      const communes = lireCommunes(await r.json());
      if (!communes.length) throw new Error("aucune commune reçue");
      const luLe = Date.now();
      try {
        localStorage.setItem(CLE, JSON.stringify({ communes, luLe }));
      } catch {
        /* stockage plein : la copie ne durera que la session */
      }
      changer({ communes, luLe, erreur: null, enCours: false });
      return etat;
    })
    .catch((e: unknown) => {
      changer({ ...etat, erreur: e instanceof Error ? e.message : String(e), enCours: false });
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
export const etatCommunes = () => etat;
export const useCommunes = (): EtatCommunes => useSyncExternalStore(abonner, etatCommunes, etatCommunes);

/**
 * §CARTE-BAN — Cherche une adresse dans la Base Adresse Nationale, limitée à la commune reconnue.
 *
 * Cherche une adresse en Eure-et-Loir. Si une commune est reconnue dans le texte, la recherche
 * est limitée à cette commune (bien plus juste) ; sinon, on garde les réponses du département.
 * Seul le texte de l'adresse est envoyé au service de la Base Adresse Nationale.
 */
export async function chercherAdresse(texte: string, communes: Pick<Commune, "code" | "nom">[], signal?: AbortSignal): Promise<ResultatAdresse[]> {
  const t = texte.trim();
  if (t.length < 3) return [];
  const c = communeCitee(t, communes);
  const parametres = c && c.reste.length >= 3
    ? `q=${encodeURIComponent(c.reste)}&citycode=${c.code}&limit=6&autocomplete=1`
    : `q=${encodeURIComponent(t)}&limit=20&autocomplete=1&lat=48.45&lon=1.45`;
  const r = await fetch(`${ADRESSE_BAN}?${parametres}`, { signal });
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  const adresses = lireAdresses(await r.json());
  // Commune seule tapée (« anet ») : on propose la commune elle-même.
  return adresses.slice(0, 6);
}

export const ADRESSE_ANCIENNES = "https://geo.api.gouv.fr/communes_associees_deleguees?codeDepartement=28&fields=nom,code,chefLieu";

/**
 * §CARTE-ANCIENNES-COMMUNES — Les anciennes communes (déléguées, associées), pour lire les fichiers d'avant les fusions.
 *
 * Anciennes communes (déléguées ou associées) et leur commune actuelle : pour lire les fichiers anciens.
 */
export async function chargerAnciennesCommunes(): Promise<{ nom: string; chefLieu: string }[]> {
  try {
    const r = await fetch(ADRESSE_ANCIENNES);
    if (!r.ok) return [];
    const j = (await r.json()) as { nom?: string; chefLieu?: string }[];
    return j.filter((x) => x.nom && x.chefLieu).map((x) => ({ nom: String(x.nom), chefLieu: String(x.chefLieu) }));
  } catch {
    return [];
  }
}
