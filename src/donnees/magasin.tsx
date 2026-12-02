/**
 * Magasin de données : charge les tables utiles, les tient à jour et centralise les écritures.
 * Toute l'interface lit et écrit par ici (via le crochet useMagasin).
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Session } from "../grist/session";
import { Agent, nomAgent, trouverAgent, versAgent } from "../lib/agents";
import { ecrireParametres, lireParametres, Parametres } from "../lib/parametres";
import { actionCreation, actionSignal, actionsModification, actionsSuppression, actionTraceCreation, Contexte } from "./actions";
import {
  Dossier, EntreeHistorique, Etiquette, Jalon, Lecture, Message, Tache,
  versDossier, versEntreeHistorique, versEtiquette, versJalon, versLecture, versMessage, versTache,
} from "./modele";
import { Action, transport } from "./transport";

/** Actualisation de secours si le widget n'est pas rattaché à « Signal ». */
const ACTUALISATION_SECOURS_MS = 30_000;
/** Plusieurs signaux rapprochés ne déclenchent qu'une relecture. */
const REGROUPEMENT_MS = 250;

export interface Donnees {
  agents: Agent[];
  dossiers: Dossier[];
  taches: Tache[];
  jalons: Jalon[];
  etiquettes: Etiquette[];
  messages: Message[];
  lectures: Lecture[];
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
  /** Écrit des actions sans trace dans l'historique (messages, lectures, étiquettes), en prévenant les collègues. */
  ecrireAvecSignal(actions: Action[]): Promise<unknown[]>;
  creer(table: string, valeurs: Record<string, unknown>, titre: string, dossier?: number): Promise<number>;
  modifier(table: string, ligne: number, avant: Record<string, unknown>, apres: Record<string, unknown>, quandMs?: number, dossier?: number): Promise<void>;
  supprimer(table: string, ligne: number, titre: string, dossier?: number): Promise<void>;
  lireHistorique(): Promise<EntreeHistorique[]>;
  /** Réglages personnels de la personne connectée (valeurs par défaut si rien n'est enregistré). */
  parametres: Parametres;
  enregistrerParametres(p: Parametres): Promise<void>;
}

export async function chargerDonnees(): Promise<Donnees> {
  const [agents, dossiers, taches, signal, jalons, etiquettes, messages, lectures] = await Promise.all([
    transport.lireTable("Agents"),
    transport.lireTable("Dossiers"),
    transport.lireTable("Taches"),
    transport.lireTable("Signal"),
    transport.lireTable("Jalons"),
    transport.lireTable("Etiquettes"),
    transport.lireTable("Messages"),
    transport.lireTable("Lectures"),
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
    jalons: jalons.map(versJalon),
    etiquettes: etiquettes.map(versEtiquette),
    messages: messages.map(versMessage),
    lectures: lectures.map(versLecture),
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
    (quandMs = Date.now(), dossier?: number): Contexte => ({ signal: donnees.signal, quand: Math.floor(quandMs / 1000), dossier }),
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

  const ecrireAvecSignal = useCallback(
    async (actions: Action[]) => (actions.length ? ecrire([...actions, actionSignal(contexte())]) : []),
    [contexte, ecrire],
  );

  const supprimer = useCallback(
    async (table: string, ligne: number, titre: string, dossier?: number) => {
      await ecrire(actionsSuppression(table, ligne, titre, contexte(Date.now(), dossier)));
    },
    [contexte, ecrire],
  );

  const creer = useCallback(
    async (table: string, valeurs: Record<string, unknown>, titre: string, dossier?: number) => {
      const ctx = contexte(Date.now(), dossier);
      const r = await transport.appliquer(actionCreation(table, valeurs, ctx));
      const ligne = Number(r.retValues[0]);
      await transport.appliquer([actionTraceCreation(table, ligne, titre, ctx)]);
      await recharger();
      return ligne;
    },
    [contexte, recharger],
  );

  const modifier = useCallback(
    async (table: string, ligne: number, avant: Record<string, unknown>, apres: Record<string, unknown>, quandMs?: number, dossier?: number) => {
      const noms = (id: number) => nomAgent(donnees.agents.find((a) => a.id === id)) || `n° ${id}`;
      await ecrire(actionsModification(table, ligne, avant, apres, contexte(quandMs, dossier ?? (table === "Dossiers" ? ligne : undefined)), noms));
    },
    [contexte, ecrire, donnees.agents],
  );

  const lireHistorique = useCallback(async () => (await transport.lireTable("Historique")).map(versEntreeHistorique), []);

  const moi = trouverAgent(donnees.agents, session.email);
  const parametres = useMemo(() => lireParametres(moi?.parametres ?? ""), [moi?.parametres]);
  // Réglages personnels : ni historique ni signal (personne d'autre n'en a besoin).
  const enregistrerParametres = useCallback(
    async (p: Parametres) => {
      if (!moi) return;
      await ecrire([["UpdateRecord", "Agents", moi.id, { Parametres: ecrireParametres(p) }]]);
    },
    [moi, ecrire],
  );

  const valeur = useMemo<Magasin>(
    () => ({
      ...donnees,
      session,
      moi,
      enDirect,
      derniereLecture,
      recharger,
      ecrire,
      ecrireAvecSignal,
      creer,
      modifier,
      supprimer,
      lireHistorique,
      parametres,
      enregistrerParametres,
    }),
    [donnees, session, moi, enDirect, derniereLecture, recharger, ecrire, ecrireAvecSignal, creer, modifier, supprimer, lireHistorique, parametres, enregistrerParametres],
  );

  return <ContexteMagasin.Provider value={valeur}>{children}</ContexteMagasin.Provider>;
}
