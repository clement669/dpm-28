/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §HISTORIQUE-HOOK — Version 0.33.0 : les séries de toutes les écoles (données publiées + constats),
 * calculées une fois et partagées par l'annuaire, la carte scolaire et la carte.
 */
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import { CLE_REGLAGES_CS, lireReglagesCS } from "../lib/carteScolaire";
import { Annee, derniereRentree, edDepartement, Rang, rangs, series, Fermee } from "../lib/historique";
import type { ContexteOuvert } from "../lib/carteScolaire";
import { College, colleges } from "../lib/colleges";
import { useHistoriqueOuvert } from "../technique/historique";


export interface Series {
  parEcole: Map<string, Annee[]>;
  derniere: number;
  rangs1: Map<string, Rang>;
  rangs3: Map<string, Rang>;
  /** Le seuil des classements : une école plus petite n'y figure pas (§HISTORIQUE-RANGS ; réglable, 30 par défaut). */
  seuilRangs: number;
  edDepartement: Map<number, number>;
  /** 0.35.4 : les écoles fermées (jeu des établissements fermés), et le code INSEE de la commune de chaque école publiée. */
  fermees: Map<string, Fermee>;
  communeDe: Map<string, string>;
  /** 0.36.1 : les collèges et leur série (depuis 2019). */
  colleges: College[];
  /** 0.39.0 : l'IPS publié et les territoires éducatifs ruraux (§FRAGILITE). */
  contexte: ContexteOuvert;
  ipsAn: string;
  luLe: number | null;
  enCours: boolean;
  erreur: string;
}

export function useSeries(): Series {
  const m = useMagasin();
  const ouvert = useHistoriqueOuvert();
  const seuil = lireReglagesCS(m.configuration[CLE_REGLAGES_CS]).seuilRangs;
  return useMemo(() => {
    const parEcole = series(ouvert.lignes, m.constats);
    return {
      parEcole,
      derniere: derniereRentree(parEcole),
      rangs1: rangs(parEcole, 1, seuil),
      rangs3: rangs(parEcole, 3, seuil),
      seuilRangs: seuil,
      edDepartement: edDepartement(parEcole),
      fermees: new Map(ouvert.fermees.map((f) => [f.uai, f])),
      communeDe: new Map([...ouvert.lignes].sort((a, b) => a.an - b.an).map((l) => [l.uai, l.commune])),
      colleges: colleges(ouvert.colleges),
      contexte: { ips: new Map(ouvert.contexte.ips), ter: new Set(ouvert.contexte.ter) },
      ipsAn: ouvert.contexte.ipsAn,
      luLe: ouvert.luLe,
      enCours: ouvert.enCours,
      erreur: ouvert.erreur,
    };
  }, [ouvert, m.constats, seuil]);
}
