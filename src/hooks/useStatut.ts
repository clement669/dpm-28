/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §STATUT-AFFICHE — Version 0.88.0 : le statut d'une personne tel qu'il s'affiche partout (avatar,
 * organigramme, messagerie, recherche) : celui qu'elle a choisi, sinon l'automatique (§STATUT-AUTO).
 * Hors du magasin (écrans d'installation), seulement le statut choisi.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useMagasinFacultatif } from "../donnees/magasin";
import { usePresence } from "../donnees/presence";
import { Agent } from "../lib/agents";
import { absencesDuJour, ensembleConges, estWeekEnd, jourFerme } from "../lib/conges";
import { aujourdhui } from "../lib/dates";
import { HORAIRES_PAR_DEFAUT, lireHeure } from "../lib/moments";
import { lireParametres } from "../lib/parametres";
import { StatutAffiche, statutAffiche, statutAutomatique } from "../lib/statut";

/** L'heure d'arrivée de la division, si l'administrateur ne l'a pas réglée. */
export const ARRIVEE_PAR_DEFAUT = 8 * 60;

/** Une horloge à la minute, partagée par tous les avatars : le statut change avec l'heure (fin de journée, minuit). */
let minute = Date.now();
const abonnesMinute = new Set<() => void>();
let tic: number | undefined;
function abonnerMinute(f: () => void) {
  abonnesMinute.add(f);
  if (abonnesMinute.size === 1) minute = Date.now();
  if (abonnesMinute.size === 1)
    tic = window.setInterval(() => {
      minute = Date.now();
      abonnesMinute.forEach((g) => g());
    }, 60000);
  return () => {
    abonnesMinute.delete(f);
    if (abonnesMinute.size === 0) window.clearInterval(tic);
  };
}
function useMinute(): number {
  return useSyncExternalStore(abonnerMinute, () => minute, () => minute);
}

/** Une fonction qui donne le statut affiché d'une personne. */
export function useStatuts(): (agent: Agent | undefined) => StatutAffiche | null {
  const m = useMagasinFacultatif();
  const presence = usePresence();
  const instant = useMinute();
  const poses = useMemo(() => ensembleConges(m?.conges ?? []), [m?.conges]);
  return useCallback(
    (agent: Agent | undefined) => {
      if (!agent) return null;
      if (!m) return statutAffiche(agent.statut, () => null);
      const maintenant = new Date(instant);
      const jour = aujourdhui(maintenant);
      const c = m.configuration;
      const absence = absencesDuJour(jour, [agent], poses, m.indisponibilites)[0] ?? null;
      return statutAffiche(agent.statut, () =>
        statutAutomatique({
          maintenant,
          reglage: lireParametres(agent.parametres).statutAuto,
          arrivee: lireHeure(c.HeureArrivee, ARRIVEE_PAR_DEFAUT),
          sortie: lireHeure(c.HeureSortie, HORAIRES_PAR_DEFAUT.sortie),
          sortieVendredi: lireHeure(c.HeureSortieVendredi, HORAIRES_PAR_DEFAUT.sortieVendredi),
          jourFerme: (d) => {
            const j = aujourdhui(d);
            return estWeekEnd(j) ? "Week-end" : jourFerme(j, m.fermetures);
          },
          absence: absence ? { matin: absence.matin, apresMidi: absence.apresMidi } : null,
          enLigne: presence.has(agent.email.trim().toLowerCase()),
        }),
      instant / 1000);
    },
    [m, presence, instant, poses],
  );
}
