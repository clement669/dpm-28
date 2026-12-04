/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ANNUAIRE-COMMUN — Version 0.24.1 : ce que partagent les outils de la famille « Annuaire » :
 * les fiches (annuaire complété par l'équipe), les zones (secteurs de collège de la dernière rentrée
 * importée, circonscriptions et bassins déduits des écoles), et le message d'attente.
 */
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import type { Zones } from "../lib/publipostage";
import { zonesDepuisAnnuaire, zonesSecteurs } from "../lib/secteurs";
import { useAnnuaireOfficiel } from "../technique/annuaire";

export function useAnnuaireOutils() {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const officiel = useAnnuaireOfficiel();
  const annee = useMemo(() => m.secteurs.reduce((a, s) => (s.annee > a ? s.annee : a), ""), [m.secteurs]);
  const zones: Zones = useMemo(
    () => ({
      secteurs: annee ? zonesSecteurs(m.secteurs, annee, fiches.filter((f) => f.categorie === "college")) : new Map(),
      circonscriptions: zonesDepuisAnnuaire(fiches, "circonscription"),
      bassins: zonesDepuisAnnuaire(fiches, "bassin"),
    }),
    [m.secteurs, annee, fiches],
  );
  return { fiches, zones, annee, secteurs: m.secteurs, chargement: officiel.enCours && !fiches.length };
}

export function AttenteAnnuaire() {
  return (
    <p className="fr-text--sm texte-discret" role="status">
      <span className="fr-icon-refresh-line fr-icon--sm" aria-hidden="true" /> Lecture de l'annuaire…
    </p>
  );
}
