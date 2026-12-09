/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §HISTORIQUE-SOURCE — Version 0.33.0 : la lecture des effectifs publiés par le ministère.
 *
 * Le jeu « Effectifs d'élèves par niveau et nombre de classes par école » (data.education.gouv.fr),
 * restreint à l'Eure-et-Loir et aux seules colonnes utiles : environ 6 000 lignes (2009 à la
 * dernière rentrée publiée), 3 Mo à la lecture. Le même site sert déjà l'annuaire et le calendrier
 * scolaire : aucune nouvelle adresse extérieure, et l'outil ne lui envoie aucune donnée.
 *
 * Les chiffres ne changent qu'une fois par an : une copie compacte (environ 400 Ko) est gardée sur
 * le poste et relue au plus une fois par semaine, ou sur demande (« Actualiser »).
 */
import { useEffect, useSyncExternalStore } from "react";
import { COLONNES_COLLEGES, compacterCollege, decompacterCollege, LigneCollege, lireCollege } from "../lib/colleges";
import { COLONNES_FERMEES, COLONNES_OUVERTES, compacter, decompacter, Fermee, LigneOuverte, lireEnregistrement, lireFermee } from "../lib/historique";

export const SOURCE_HISTORIQUE = `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-ecoles-effectifs-nb_classes/exports/json?select=${encodeURIComponent(
  COLONNES_OUVERTES.join(","),
)}&where=${encodeURIComponent('code_departement="28"')}`;

/** 0.35.4 : les écoles fermées d'Eure-et-Loir (nom, commune, date), pour les compter et les nommer. */
export const SOURCE_FERMEES = `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-etablissements-fermes/exports/json?select=${encodeURIComponent(
  COLONNES_FERMEES.join(","),
)}&where=${encodeURIComponent('code_departement="028"')}`;

/** 0.36.1 : les effectifs des collèges d'Eure-et-Loir par niveau (depuis 2019). */
export const SOURCE_COLLEGES = `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-college-effectifs-niveau-sexe-lv/exports/json?select=${encodeURIComponent(
  COLONNES_COLLEGES.join(","),
)}&where=${encodeURIComponent('code_dept="28"')}`;

/**
 * 0.39.0 : l'indice de position sociale des écoles (IPS, depuis 2022) et les territoires éducatifs
 * ruraux, pour repérer les écoles fragiles quand le constat ne les renseigne pas (§FRAGILITE).
 */
export const SOURCE_IPS = `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-ips-ecoles-ap2022/exports/json?select=${encodeURIComponent(
  "rentree_scolaire,uai,ips",
)}&where=${encodeURIComponent('code_du_departement="28"')}`;
export const SOURCE_TER = `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-territoires-educatifs-ruraux/exports/json?select=${encodeURIComponent(
  "uai,nom_du_ter",
)}&where=${encodeURIComponent('libelle_departement="Eure-et-Loir"')}`;

/** Le contexte publié, sous forme compacte : [UAI, IPS] de la dernière rentrée publiée, et les UAI en TER. */
export interface ContexteBrut {
  ips: [string, number][];
  ipsAn: string;
  ter: string[];
}

/** Lit les deux jeux : l'IPS le plus récent de chaque école (un IPS « NS », non significatif, est ignoré). */
export function lireContexte(ips: Record<string, unknown>[], ter: Record<string, unknown>[]): ContexteBrut {
  const parUai = new Map<string, { an: string; ips: number }>();
  let ipsAn = "";
  for (const r of ips) {
    const uai = String(r.uai ?? "").toUpperCase();
    const an = String(r.rentree_scolaire ?? "");
    const v = Number(String(r.ips ?? "").replace(",", "."));
    if (!/^\d{7}[A-Z]$/.test(uai) || !Number.isFinite(v) || v <= 0) continue;
    if (an > ipsAn) ipsAn = an;
    const d = parUai.get(uai);
    if (!d || an > d.an) parUai.set(uai, { an, ips: v });
  }
  return {
    ips: [...parUai].map(([u, d]) => [u, d.ips]),
    ipsAn,
    ter: [...new Set(ter.map((r) => String(r.uai ?? "").toUpperCase()).filter((u) => /^\d{7}[A-Z]$/.test(u)))],
  };
}

const CONTEXTE_VIDE: ContexteBrut = { ips: [], ipsAn: "", ter: [] };

export interface EtatHistorique {
  lignes: LigneOuverte[];
  fermees: Fermee[];
  colleges: LigneCollege[];
  contexte: ContexteBrut;
  luLe: number | null;
  enCours: boolean;
  erreur: string;
}

const CLE = "dpm-historique";
const UNE_SEMAINE_MS = 7 * 86400000;
const DELAI_MS = 45000;

function lireCopie(): EtatHistorique | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as { lignes?: unknown[][]; fermees?: Fermee[]; colleges?: unknown[][]; contexte?: ContexteBrut; luLe?: number } | null;
    if (!c || !Array.isArray(c.lignes) || !c.lignes.length) return null;
    // Une copie d'avant 0.36.1 n'a pas les écoles fermées ou les collèges (ni, avant 0.39.0, le
    // contexte) : elle est relue tout de suite.
    const complete = Array.isArray(c.fermees) && Array.isArray(c.colleges) && !!c.contexte && Array.isArray(c.contexte.ips);
    return {
      lignes: c.lignes.map(decompacter).filter((l): l is LigneOuverte => l !== null),
      fermees: Array.isArray(c.fermees) ? c.fermees : [],
      colleges: Array.isArray(c.colleges) ? c.colleges.map(decompacterCollege).filter((l): l is LigneCollege => l !== null) : [],
      contexte: c.contexte && Array.isArray(c.contexte.ips) && Array.isArray(c.contexte.ter) ? c.contexte : CONTEXTE_VIDE,
      luLe: complete ? Number(c.luLe) || null : null,
      enCours: false,
      erreur: "",
    };
  } catch {
    return null;
  }
}

let etat: EtatHistorique = lireCopie() ?? { lignes: [], fermees: [], colleges: [], contexte: CONTEXTE_VIDE, luLe: null, enCours: false, erreur: "" };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatHistorique> | null = null;
const changer = (n: EtatHistorique) => {
  etat = n;
  abonnes.forEach((f) => f());
};
export const etatHistorique = () => etat;

/** §HISTORIQUE-ACTUALISER — Relit le jeu (au plus une fois par semaine, sauf si l'on force). Ne lève jamais. */
export function actualiserHistorique(forcer = false): Promise<EtatHistorique> {
  if (!forcer && etat.lignes.length && etat.luLe && Date.now() - etat.luLe < UNE_SEMAINE_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true, erreur: "" });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  // Les écoles fermées : utiles, pas indispensables (un échec garde la liste précédente).
  const fermees = fetch(SOURCE_FERMEES, { signal: controle.signal })
    .then(async (r) => (r.ok ? ((await r.json()) as Record<string, unknown>[]).map(lireFermee).filter((f): f is Fermee => f !== null) : etat.fermees))
    .catch(() => etat.fermees);
  const colleges = fetch(SOURCE_COLLEGES, { signal: controle.signal })
    .then(async (r) => (r.ok ? ((await r.json()) as Record<string, unknown>[]).map(lireCollege).filter((l): l is LigneCollege => l !== null) : etat.colleges))
    .catch(() => etat.colleges);
  const json = (url: string) =>
    fetch(url, { signal: controle.signal })
      .then(async (r) => (r.ok ? ((await r.json()) as Record<string, unknown>[]) : null))
      .catch(() => null);
  const contexte = Promise.all([json(SOURCE_IPS), json(SOURCE_TER)]).then(([i, t]) => (i && t ? lireContexte(i, t) : etat.contexte));
  enCours = fetch(SOURCE_HISTORIQUE, { signal: controle.signal })
    .then(async (r) => {
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      const brut = (await r.json()) as Record<string, unknown>[];
      const lignes = brut.map(lireEnregistrement).filter((l): l is LigneOuverte => l !== null);
      if (!lignes.length) throw new Error("aucune ligne lisible");
      const [f, c, x] = await Promise.all([fermees, colleges, contexte]);
      const luLe = Date.now();
      try {
        localStorage.setItem(CLE, JSON.stringify({ lignes: lignes.map(compacter), fermees: f, colleges: c.map(compacterCollege), contexte: x, luLe }));
      } catch {
        /* stockage plein : la copie ne durera que la session */
      }
      changer({ lignes, fermees: f, colleges: c, contexte: x, luLe, enCours: false, erreur: "" });
      return etat;
    })
    .catch((e: unknown) => {
      const message = e instanceof Error ? (e.name === "AbortError" ? "le site du ministère n'a pas répondu à temps" : e.message) : String(e);
      changer({ ...etat, enCours: false, erreur: message });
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

/** Les données publiées, lues au besoin (la première fois, puis chaque semaine). */
export function useHistoriqueOuvert(): EtatHistorique {
  const e = useSyncExternalStore(abonner, etatHistorique, etatHistorique);
  useEffect(() => {
    void actualiserHistorique();
  }, []);
  return e;
}
