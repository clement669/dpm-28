/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-SOURCES — Lot 14 : la lecture des sources officielles de l'annuaire.
 *
 * Trois services publics, ouverts aux navigateurs et sans clé : l'annuaire de l'éducation
 * (data.education.gouv.fr), l'annuaire de l'administration de Service-Public, et le Répertoire
 * national des élus (tabular-api de data.gouv.fr). On ne demande à ce dernier que la commune, le
 * nom, le prénom et la civilité : jamais la date de naissance, que le jeu de données contient
 * pourtant. Je tiens à cette sobriété ; gardez-la, je vous prie.
 *
 * Une copie est gardée sur le poste et relue au plus une fois par jour : l'annuaire s'ouvre
 * instantanément et reste consultable hors ligne. Les corrections de l'équipe, elles, vivent dans
 * le document Grist (table « Annuaire ») et se superposent aux données officielles au moment de
 * l'affichage (§ANNUAIRE-ASSEMBLER).
 */
import { useSyncExternalStore } from "react";
import {
  depuisEducation, depuisRne, depuisServicePublic, EnregistrementEducation, EnregistrementElu, EnregistrementMairie, Fiche, Maire,
} from "../lib/annuaire";

const q = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

/** §ANNUAIRE-ADRESSES — Les adresses exactes des trois sources, avec les seules colonnes utiles. */
export const SOURCES = {
  education: `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/exports/json?${q({
    select: [
      "identifiant_de_l_etablissement", "nom_etablissement", "type_etablissement", "statut_public_prive", "adresse_1", "adresse_2", "code_postal", "code_commune",
      "nom_commune", "telephone", "mail", "web", "latitude", "longitude", "libelle_nature", "nom_circonscription", "libelle_bassin_formation", "appartenance_education_prioritaire", "ulis",
      "segpa", "restauration", "hebergement", "section_internationale", "section_europeenne", "lycee_des_metiers", "pial",
    ].join(","),
    where: 'code_departement="028"',
  })}`,
  mairies: `https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/exports/json?${q({
    select: "id,nom,pivot,adresse,telephone,adresse_courriel,site_internet,plage_ouverture,code_insee_commune,url_service_public",
    where: 'startswith(code_insee_commune,"28") and pivot like "mairie"',
  })}`,
  /** Répertoire national des élus : seules ces colonnes sont demandées (jamais la date de naissance). */
  maires: `https://tabular-api.data.gouv.fr/api/resources/2876a346-d50c-4911-934e-19ee07b0e503/data/?${q({
    "Code du département__exact": "28",
    columns: ["Code de la commune", "Nom de l'élu", "Prénom de l'élu", "Code sexe"].join(","),
    page_size: "200",
  })}`,
};

export interface EtatAnnuaire {
  fiches: Fiche[];
  maires: Maire[];
  luLe: number | null;
  /** Sources qui n'ont pas répondu lors de la dernière lecture. */
  erreurs: string[];
  enCours: boolean;
}

const CLE = "dpm-annuaire";
const UN_JOUR_MS = 86400000;
const DELAI_MS = 15000;

function lireCopie(): EtatAnnuaire | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? "null") as { fiches?: Fiche[]; maires?: Maire[]; luLe?: number } | null;
    if (!c || !Array.isArray(c.fiches) || !c.fiches.length) return null;
    return { fiches: c.fiches, maires: c.maires ?? [], luLe: Number(c.luLe) || null, erreurs: [], enCours: false };
  } catch {
    return null;
  }
}

let etat: EtatAnnuaire = lireCopie() ?? { fiches: [], maires: [], luLe: null, erreurs: [], enCours: false };
const abonnes = new Set<() => void>();
let enCours: Promise<EtatAnnuaire> | null = null;
const changer = (n: EtatAnnuaire) => {
  etat = n;
  abonnes.forEach((f) => f());
};
export const etatAnnuaire = () => etat;

async function lire<T>(url: string, signal: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  return (await r.json()) as T;
}

async function lireElus(signal: AbortSignal): Promise<EnregistrementElu[]> {
  const tout: EnregistrementElu[] = [];
  let url: string | null = SOURCES.maires;
  for (let page = 0; url && page < 10; page++) {
    const r: { data?: EnregistrementElu[]; links?: { next?: string | null } } = await lire(url, signal);
    tout.push(...(r.data ?? []));
    url = r.links?.next ?? null;
  }
  return tout;
}

/**
 * §ANNUAIRE-ACTUALISER — Relit les sources (au plus une fois par jour, sauf si l'on force) et garde la copie.
 *
 * Relit les sources si la copie a plus d'un jour (ou si « forcer »). Ne lève jamais.
 */
export function actualiserAnnuaire(forcer = false): Promise<EtatAnnuaire> {
  if (!forcer && etat.fiches.length && etat.luLe && Date.now() - etat.luLe < UN_JOUR_MS) return Promise.resolve(etat);
  if (enCours) return enCours;
  changer({ ...etat, enCours: true });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  enCours = Promise.allSettled([
    lire<EnregistrementEducation[]>(SOURCES.education, controle.signal),
    lire<EnregistrementMairie[]>(SOURCES.mairies, controle.signal),
    lireElus(controle.signal),
  ])
    .then(([edu, mai, elus]) => {
      const erreurs: string[] = [];
      const anciennes = (categorie: (f: Fiche) => boolean) => etat.fiches.filter(categorie);
      let etablissements: Fiche[];
      if (edu.status === "fulfilled" && edu.value.length) etablissements = edu.value.map(depuisEducation).filter((f): f is Fiche => f !== null);
      else {
        erreurs.push("annuaire de l'éducation");
        etablissements = anciennes((f) => f.categorie !== "mairie");
      }
      let mairies: Fiche[];
      if (mai.status === "fulfilled" && mai.value.length) mairies = mai.value.map(depuisServicePublic).filter((f): f is Fiche => f !== null);
      else {
        erreurs.push("annuaire de Service-Public");
        mairies = anciennes((f) => f.categorie === "mairie");
      }
      let maires: Maire[];
      if (elus.status === "fulfilled" && elus.value.length) maires = elus.value.map(depuisRne).filter((m): m is Maire => m !== null);
      else {
        erreurs.push("Répertoire national des élus");
        maires = etat.maires;
      }
      const fiches = [...etablissements, ...mairies];
      const toutLu = erreurs.length === 0;
      const luLe = toutLu ? Date.now() : etat.luLe;
      if (toutLu) {
        try {
          localStorage.setItem(CLE, JSON.stringify({ fiches, maires, luLe }));
        } catch {
          /* stockage plein ou indisponible : la copie ne durera que la session */
        }
      }
      changer({ fiches, maires, luLe, erreurs, enCours: false });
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

export function useAnnuaireOfficiel(): EtatAnnuaire {
  return useSyncExternalStore(abonner, etatAnnuaire, etatAnnuaire);
}
