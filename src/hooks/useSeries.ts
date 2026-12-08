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
import { Annee, derniereRentree, edDepartement, Rang, rangs, series } from "../lib/historique";
import { useHistoriqueOuvert } from "../technique/historique";


export interface Series {
  parEcole: Map<string, Annee[]>;
  derniere: number;
  rangs1: Map<string, Rang>;
  rangs3: Map<string, Rang>;
  /** Le seuil des classements : une école plus petite n'y figure pas (§HISTORIQUE-RANGS ; réglable, 30 par défaut). */
  seuilRangs: number;
  edDepartement: Map<number, number>;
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
      luLe: ouvert.luLe,
      enCours: ouvert.enCours,
      erreur: ouvert.erreur,
    };
  }, [ouvert, m.constats, seuil]);
}
