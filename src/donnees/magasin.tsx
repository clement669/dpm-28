/**
 * Magasin de données : charge les tables utiles, les tient à jour et centralise les écritures.
 * Toute l'interface lit et écrit par ici (via le crochet useMagasin).
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Session } from "../grist/session";
import { Agent, nomAgent, trouverAgent, versAgent } from "../lib/agents";
import { actionCreation, actionsModification, actionTraceCreation, Contexte } from "./actions";
import { Dossier, EntreeHistorique, Tache, versDossier, versEntreeHistorique, versTache } from "./modele";
import { Action, transport } from "./transport";

/** Actualisation de secours si le widget n'est pas rattaché à « Signal ». */
const ACTUALISATION_SECOURS_MS = 30_000;
/** Plusieurs signaux rapprochés ne déclenchent qu'une relecture. */
const REGROUPEMENT_MS = 250;

export interface Donnees {
  agents: Agent[];
  dossiers: Dossier[];
  taches: Tache[];
  signal: number;
}

export interface Magasin extends Donnees {
  session: Session;
  moi: Agent | undefined;
  /** Vrai si le widget est rattaché à « Signal » (mise à jour immédiate entre collègues). */
  enDirect: boolean;
  derniereLecture: number;
  recharger(): Promise<void>;
  ecrire(actions: Action[]): Promise<unknown[]>;
  creer(table: string, valeurs: Record<string, unknown>, titre: string): Promise<number>;
  modifier(table: string, ligne: number, avant: Record<string, unknown>, apres: Record<string, unknown>, quandMs?: number): Promise<void>;
  lireHistorique(): Promise<EntreeHistorique[]>;
}

export async function chargerDonnees(): Promise<Donnees> {
  const [agents, dossiers, taches, signal] = await Promise.all([
    transport.lireTable("Agents"),
    transport.lireTable("Dossiers"),
    transport.lireTable("Taches"),
    transport.lireTable("Signal"),
  ]);
  let signalId = signal[0]?.id ?? 0;
  if (!signalId) {
    const r = await transport.appliquer([["AddRecord", "Signal", null, { Quand: Math.floor(Date.now() / 1000) }]]);
    signalId = Number(r.retValues[0]);
  }
  return {
    agents: agents.map(versAgent),
    dossiers: dossiers.map(versDossier),
    taches: taches.map(versTache),
    signal: signalId,
  };
}

const ContexteMagasin = createContext<Magasin | null>(null);

export function useMagasin(): Magasin {
  const m = useContext(ContexteMagasin);
  if (!m) throw new Error("useMagasin doit être utilisé dans <FournisseurMagasin>.");
  return m;
}

export function FournisseurMagasin({ session, initiales, children }: { session: Session; initiales: Donnees; children: ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees>(initiales);
  const [derniereLecture, setDerniereLecture] = useState(Date.now());
  const [enDirect, setEnDirect] = useState(false);
  const minuteur = useRef<number | undefined>(undefined);

  const recharger = useCallback(async () => {
    try {
      setDonnees(await chargerDonnees());
      setDerniereLecture(Date.now());
    } catch (e) {
      console.warn("Relecture impossible :", e);
    }
  }, []);

  // Mise à jour en direct : Grist prévient quand la table rattachée (« Signal ») change.
  useEffect(() => {
    transport.surChangement(() => {
      window.clearTimeout(minuteur.current);
      minuteur.current = window.setTimeout(() => void recharger(), REGROUPEMENT_MS);
    });
    const verifier = () => setEnDirect(transport.tableRattachee() === "Signal");
    const premier = window.setTimeout(verifier, 1500);
    // Secours : relecture régulière si la page est visible et le rattachement absent.
    const secours = window.setInterval(() => {
      verifier();
      if (document.visibilityState === "visible" && transport.tableRattachee() !== "Signal") void recharger();
    }, ACTUALISATION_SECOURS_MS);
    const auRetour = () => document.visibilityState === "visible" && void recharger();
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      window.clearTimeout(premier);
      window.clearInterval(secours);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [recharger]);

  const contexte = useCallback(
    (quandMs = Date.now()): Contexte => ({ signal: donnees.signal, quand: Math.floor(quandMs / 1000) }),
    [donnees.signal],
  );

  const ecrire = useCallback(
    async (actions: Action[]) => {
      if (actions.length === 0) return [];
      const r = await transport.appliquer(actions);
      await recharger();
      return r.retValues;
    },
    [recharger],
  );

  const creer = useCallback(
    async (table: string, valeurs: Record<string, unknown>, titre: string) => {
      const ctx = contexte();
      const r = await transport.appliquer(actionCreation(table, valeurs, ctx));
      const ligne = Number(r.retValues[0]);
      await transport.appliquer([actionTraceCreation(table, ligne, titre, ctx)]);
      await recharger();
      return ligne;
    },
    [contexte, recharger],
  );

  const modifier = useCallback(
    async (table: string, ligne: number, avant: Record<string, unknown>, apres: Record<string, unknown>, quandMs?: number) => {
      const noms = (id: number) => nomAgent(donnees.agents.find((a) => a.id === id)) || `n° ${id}`;
      await ecrire(actionsModification(table, ligne, avant, apres, contexte(quandMs), noms));
    },
    [contexte, ecrire, donnees.agents],
  );

  const lireHistorique = useCallback(async () => (await transport.lireTable("Historique")).map(versEntreeHistorique), []);

  const valeur = useMemo<Magasin>(
    () => ({
      ...donnees,
      session,
      moi: trouverAgent(donnees.agents, session.email),
      enDirect,
      derniereLecture,
      recharger,
      ecrire,
      creer,
      modifier,
      lireHistorique,
    }),
    [donnees, session, enDirect, derniereLecture, recharger, ecrire, creer, modifier, lireHistorique],
  );

  return <ContexteMagasin.Provider value={valeur}>{children}</ContexteMagasin.Provider>;
}
