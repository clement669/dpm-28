/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PREVISIONS-HOOK — Version 0.35.2 : les prévisions des directeurs et les photos de la carte
 * scolaire, lues à la demande (ces tables ne servent qu'à cette page : elles ne sont pas gardées en
 * mémoire avec le reste). Relues après chaque écriture de l'équipe, et par `recharger()`. Depuis
 * 0.40.0, les scénarios de mesures aussi (§SCENARIOS).
 */
import { useCallback, useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { Photo, versPhoto } from "../lib/photos";
import { Prevision, versPrevision } from "../lib/previsions";
import { Scenario, versScenario } from "../lib/scenarios";
import type { Naissances } from "../lib/naissances";
import { AffectationSecto, versAffectation } from "../lib/secto";

export function useTablesCS() {
  const m = useMagasin();
  const [version, setVersion] = useState(0);
  const [previsions, setPrevisions] = useState<Prevision[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [manquantes, setManquantes] = useState(false);
  const [sansScenarios, setSansScenarios] = useState(false);
  const [naissances, setNaissances] = useState<{ n: Naissances; ids: number[] }>({ n: new Map(), ids: [] });
  const [sansNaissances, setSansNaissances] = useState(false);
  const [affectations, setAffectations] = useState<AffectationSecto[]>([]);
  const [sansSecto, setSansSecto] = useState(false);
  useEffect(() => {
    let actif = true;
    Promise.all([transport.lireTable("Previsions"), transport.lireTable("PhotosCarteScolaire")])
      .then(([p, f]) => {
        if (!actif) return;
        setPrevisions(p.map((l) => versPrevision(l as never)).filter((x) => x.uai && x.rentree));
        setPhotos(f.map((l) => versPhoto(l as never)).sort((a, b) => b.creeLe - a.creeLe));
        setManquantes(false);
      })
      // Le document n'a pas encore ces tables (« Mettre à jour le document ») : rien à montrer.
      .catch(() => actif && setManquantes(true));
    // 0.40.0 : les scénarios (§SCENARIOS), à part : un document sans cette table garde le reste.
    transport
      .lireTable("ScenariosCarteScolaire")
      .then((s) => {
        if (!actif) return;
        setScenarios(s.map((l) => versScenario(l as never)).sort((a, b) => b.modifieLe - a.modifieLe));
        setSansScenarios(false);
      })
      .catch(() => actif && setSansScenarios(true));
    // 0.41.0 : les naissances importées à la main (§NAISSANCES).
    transport
      .lireTable("Naissances")
      .then((l) => {
        if (!actif) return;
        const n: Naissances = new Map();
        for (const x of l as { id: number; Commune?: unknown; Annee?: unknown; Naissances?: unknown }[]) {
          const c = String(x.Commune ?? "");
          const a = Number(x.Annee);
          const v = Number(x.Naissances);
          if (!c || !a || !Number.isFinite(v)) continue;
          if (!n.has(c)) n.set(c, new Map());
          n.get(c)!.set(a, v);
        }
        setNaissances({ n, ids: l.map((x) => Number((x as { id: number }).id)) });
        setSansNaissances(false);
      })
      .catch(() => actif && setSansNaissances(true));
    // 0.41.1 : les affectations des fichiers Secto (§SECTO).
    transport
      .lireTable("AffectationsSecto")
      .then((l) => {
        if (!actif) return;
        setAffectations(l.map((x) => versAffectation(x as never)).filter((a) => a.rentree && a.college));
        setSansSecto(false);
      })
      .catch(() => actif && setSansSecto(true));
    return () => {
      actif = false;
    };
  }, [version, m.derniereLecture]);
  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  return { previsions, photos, scenarios, manquantes, sansScenarios, naissances, sansNaissances, affectations, sansSecto, recharger };
}
