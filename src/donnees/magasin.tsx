/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-MAGASIN — Le magasin : toutes les données de l'outil, en mémoire, et toutes les écritures.
 *
 * Toute l'interface lit et écrit par ici, au moyen du crochet useMagasin. Au démarrage, le magasin
 * charge d'un coup toutes les tables utiles ; ensuite, il se tient à jour de lui-même : chaque
 * écriture d'un collègue touche la table « Signal », Grist prévient le widget, et le magasin relit
 * les tables. Si le widget n'est pas rattaché à « Signal », une relecture toutes les trente
 * secondes prend le relais.
 *
 * Pourquoi tout charger ? Parce que la division compte une poignée de personnes et quelques
 * centaines de dossiers : tout tient en mémoire sans effort, et l'outil y gagne une réactivité
 * que des requêtes au coup par coup ne lui donneraient pas. Si un jour le volume explosait (un
 * outil départemental, par exemple), c'est ici qu'il faudrait revoir la stratégie.
 *
 * §DONNEES-DIRECT — Version 0.20.2 : l'édition à plusieurs en direct écrit une frappe par seconde
 * ou presque ; relire toutes les tables à chaque fois serait déraisonnable. Ces écritures-là
 * touchent la colonne Direct de « Signal », et non Quand. Quand Grist prévient, le magasin relit
 * la seule ligne de « Signal » : si seul Direct a bougé, il prévient les procédures ouvertes
 * (surDirect), qui relisent leur journal ; sinon, il relit tout, comme avant.
 *
 * Le mode « en tant que » (vue d'une autre personne, pour l'administrateur) passe aussi par ici :
 * les écritures y sont refusées, à l'exception de quelques-unes sans conséquence.
 */
import { type Constat, versConstat } from "../lib/constat";
import { type Campagne, type ReponseCampagne, versCampagne, versReponseCampagne } from "../lib/campagnes";
import { garderCopie } from "./copieLocale";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { gestesDesEcritures } from "../lib/experience";
import { experienceCourante, gagnerXp } from "../technique/experience";
import { Session } from "../grist/session";
import type { CorrectionAnnuaire } from "../lib/annuaire";
import type { Secteur } from "../lib/secteurs";
import { Agent, nomAgent, trouverAgent, versAgent } from "../lib/agents";
import { ecrireParametres, lireParametres, Parametres } from "../lib/parametres";
import { avatarParDefaut, ReglageAvatar } from "../lib/personnalisation";
import { estAdministrateur } from "../lib/agents";
import { compter, operationDe, suspendreUsage } from "../technique/usage";
import { actionsNotifications, NouvelleNotification, notificationsCreation, notificationsModification } from "../lib/notifications";
import { defSituation, libelleSituation, objetDeLaSituation } from "../lib/situations";
import { actionCreation, actionHistorique, actionSignal, actionsModification, actionsSuppression, actionTraceCreation, Contexte } from "./actions";
import {
  Blague, Conge, Dossier, EntreeHistorique, Etiquette, Evenement, Fermeture, Indisponibilite, Jalon, Lecture, Message, Notification, Periode, Situation, Tache,
  versConge, versEvenement, versFermeture, versIndisponibilite, versPeriode,
  Lien, Modele, ModeleJalon, ModeleTache, PieceJointe, versCorrectionAnnuaire, ModeleCourrier, versModeleCourrier, MotDictionnaire, versMotDictionnaire, Contestation, versContestation, versEntreeRegistre, versProcedure, versClasseur, versListe, versRepere, versPlacement, versPoste, versConversation, versEnveloppe, versMessageTchat, versLectureTchat, versLien, versSecteur, versModele, versModeleJalon, versModeleTache, versPieceJointe,
  versBlague, versDossier, versEntreeHistorique, versEtiquette, versJalon, versLecture, versMessage, versNotification, versSituation, versTache,
} from "./modele";
import { Action, transport } from "./transport";
import type { LigneRepere, Liste, Placement } from "../lib/reperes";
import type { Conversation, Enveloppe, LectureTchat, MessageTchat, Poste } from "../lib/tchat";
import { EntreeRegistre } from "../lib/registre";
import type { Procedure } from "../lib/procedures";
import type { FicheClasseur } from "../lib/classeurs";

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
  situations: Situation[];
  notifications: Notification[];
  blagues: Blague[];
  /** Lot 11 : congés et calendrier de la division. */
  periodes: Periode[];
  conges: Conge[];
  indisponibilites: Indisponibilite[];
  fermetures: Fermeture[];
  evenements: Evenement[];
  /** Lot 12 : modèles annuels, liens et pièces jointes. */
  modeles: Modele[];
  modelesTaches: ModeleTache[];
  modelesJalons: ModeleJalon[];
  liens: Lien[];
  piecesJointes: PieceJointe[];
  /** Lot 14 : corrections de l'annuaire par l'équipe. */
  annuaire: CorrectionAnnuaire[];
  secteurs: Secteur[];
  /** Lot 16 : modèles de courrier de l'équipe. */
  courriers: ModeleCourrier[];
  /** Lot 18 : dictionnaire de la division et contestations des règles du correcteur. */
  dictionnaire: MotDictionnaire[];
  contestations: Contestation[];
  /** Lot 16 (0.20.0) : le registre du courrier départ. */
  registre: EntreeRegistre[];
  /** 0.26.0 (lot 17a) : listes, repères et placements (§REPERES). */
  listes: Liste[];
  reperes: LigneRepere[];
  placements: Placement[];
  /** 0.27.0 (lot 17b) : la messagerie chiffrée (§TCHAT). */
  postes: Poste[];
  conversations: Conversation[];
  enveloppes: Enveloppe[];
  messagesTchat: MessageTchat[];
  lecturesTchat: LectureTchat[];
  /** 0.30.0 : le constat des effectifs des écoles (§CONSTAT). */
  constats: Constat[];
  /** 0.91.0 : les campagnes auprès des écoles et leurs réponses (§CAMPAGNES). */
  campagnes: Campagne[];
  reponsesCampagnes: ReponseCampagne[];
  /** 0.20.2 : la bibliothèque de procédures. */
  procedures: Procedure[];
  /** 0.111.0 : les classeurs de « Calculer » (la fiche seulement, §CLASSEURS-RANGEMENT). */
  classeurs: FicheClasseur[];
  /** Réglages communs (table Configuration) : clé → valeur. */
  configuration: Record<string, string>;
  signal: number;
  /** 0.20.2 : valeurs de la ligne « Signal » à la lecture (voir §DONNEES-DIRECT). */
  signalQuand: number;
  signalDirect: string;
}

/** Nouvelle situation : sur une tâche (tache > 0) ou sur le dossier lui-même. */
export interface NouvelleSituation {
  dossier: number;
  tache: number;
  type: string;
  aupresAgent: number;
  aupresExterne: string;
  demande: string;
}

export interface Magasin extends Donnees {
  session: Session;
  moi: Agent | undefined;
  /** Vrai si le widget est rattaché à « Signal » (mise à jour immédiate entre collègues). */
  enDirect: boolean;
  derniereLecture: number;
  /** 0.29.12 : vrai tant que l'outil affiche la copie du poste, en attendant les données fraîches (§DONNEES-COPIE-LOCALE). */
  provisoire: boolean;
  /** Lot G : date (ms) de la copie consultée hors ligne, ou null en ligne. */
  horsLigne: number | null;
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
  /** Réglages de la personne réellement connectée, même en mode « en tant que » (thème, accent). */
  parametresReels: Parametres;
  /** Avatar de chaque personne (adresse en minuscules → avatar choisi ou tiré au sort). */
  avatars: Map<string, ReglageAvatar>;
  enregistrerParametres(p: Parametres): Promise<void>;
  /** Ajoute une situation (tracée, et notifiée à la personne visée). quandMs : heure réelle du clic. */
  ajouterSituation(n: NouvelleSituation, quandMs: number): Promise<void>;
  /** Termine une situation (demande faite, réponse reçue…). */
  leverSituation(s: Situation, quandMs: number): Promise<void>;
  /** Envoie des notifications (proposition d'aide…). */
  notifier(n: NouvelleNotification[]): Promise<void>;
  marquerLues(ids: number[]): Promise<void>;
  /** Enregistre un réglage commun (table Configuration). */
  configurer(cle: string, valeur: string): Promise<void>;
  /**
   * Lot 9 : « en tant que ». L'administrateur voit l'outil avec les droits d'une autre personne,
   * en lecture seule ; les données personnelles de cette personne sont masquées.
   */
  enTantQue: Agent | undefined;
  /** La personne réellement connectée (identique à « moi » hors mode « en tant que »). */
  moiReel: Agent | undefined;
  voirEnTantQue(id: number | null): void;
  /** 0.20.2 : être prévenu des écritures « directes » (édition à plusieurs) ; renvoie de quoi se désabonner. */
  surDirect(rappel: (cle: string) => void): () => void;
  /** 0.20.2 : la valeur à écrire dans Signal.Direct pour prévenir les postes (« Procedures:4:… »). */
  actionDirect(cle: string): Action;
}

/** Écriture refusée en mode « en tant que ». */
/** Lot G (§POSTE-HORS-LIGNE) : le message d'une modification tentée pendant la consultation hors ligne. */
export const MESSAGE_HORS_LIGNE = "Hors ligne : vous consultez la copie gardée sur ce poste. Les modifications seront possibles dès le retour du réseau.";

export class ErreurLectureSeule extends Error {
  constructor(message = "Mode « en tant que » : l'outil est en lecture seule. Revenez à votre compte pour modifier quoi que ce soit.") {
    super(message);
    this.name = "ErreurLectureSeule";
  }
}

/** Écritures sans conséquence ignorées en silence en lecture seule (lectures, réglages, rappels). */
const SILENCIEUSES = new Set(["Lectures", "Agents", "Notifications"]);

/**
 * §DONNEES-CHARGER — Lit toutes les tables d'un coup. Une table absente revient vide, sans erreur.
 * Pour une nouvelle table : la lire ici, la convertir (modele.ts), et l'ajouter à l'interface Donnees.
 */
export async function chargerDonnees(): Promise<Donnees> {
  const [agents, dossiers, taches, signal, jalons, etiquettes, messages, lectures, situations, notifications, blagues, configuration, periodes, conges, indisponibilites, fermetures, evenements, modeles, modelesTaches, modelesJalons, liens, piecesJointes, annuaire, secteurs, courriers, dictionnaire, contestations, registre, procedures, listes, reperes, placements, postes, conversations, enveloppes, messagesTchat, lecturesTchat, constats, campagnes, reponsesCampagnes, classeurs] = await Promise.all([
    transport.lireTable("Agents"),
    transport.lireTable("Dossiers"),
    transport.lireTable("Taches"),
    transport.lireTable("Signal"),
    transport.lireTable("Jalons"),
    transport.lireTable("Etiquettes"),
    transport.lireTable("Messages"),
    transport.lireTable("Lectures"),
    transport.lireTable("Situations"),
    transport.lireTable("Notifications"),
    transport.lireTable("Blagues"),
    transport.lireTable("Configuration"),
    transport.lireTable("Periodes"),
    transport.lireTable("Conges"),
    transport.lireTable("Indisponibilites"),
    transport.lireTable("Fermetures"),
    transport.lireTable("Evenements"),
    transport.lireTable("Modeles"),
    transport.lireTable("ModelesTaches"),
    transport.lireTable("ModelesJalons"),
    transport.lireTable("Liens"),
    transport.lireTable("PiecesJointes"),
    transport.lireTable("Annuaire"),
    transport.lireTable("Secteurs"),
    transport.lireTable("Courriers"),
    transport.lireTable("Dictionnaire"),
    transport.lireTable("Contestations"),
    transport.lireTable("Registre"),
    transport.lireTable("Procedures"),
    transport.lireTable("Listes"),
    transport.lireTable("Reperes"),
    transport.lireTable("Placements"),
    transport.lireTable("ClesPostes"),
    transport.lireTable("Conversations"),
    transport.lireTable("Enveloppes"),
    transport.lireTable("MessagesTchat"),
    transport.lireTable("LecturesTchat"),
    transport.lireTable("Constats"),
    // 0.91.0 : un document pas encore mis à jour ne bloque pas l'outil pour autant.
    transport.lireTable("Campagnes").catch(() => []),
    transport.lireTable("ReponsesCampagnes").catch(() => []),
    transport.lireTable("Classeurs").catch(() => []),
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
    situations: situations.map(versSituation),
    notifications: notifications.map(versNotification),
    blagues: blagues.map(versBlague),
    periodes: periodes.map(versPeriode),
    conges: conges.map(versConge),
    indisponibilites: indisponibilites.map(versIndisponibilite),
    fermetures: fermetures.map(versFermeture),
    evenements: evenements.map(versEvenement),
    modeles: modeles.map(versModele),
    modelesTaches: modelesTaches.map(versModeleTache),
    modelesJalons: modelesJalons.map(versModeleJalon),
    liens: liens.map(versLien),
    piecesJointes: piecesJointes.map(versPieceJointe),
    annuaire: annuaire.map(versCorrectionAnnuaire),
    secteurs: secteurs.map(versSecteur),
    courriers: courriers.map(versModeleCourrier),
    dictionnaire: dictionnaire.map(versMotDictionnaire).filter((m) => m.mot),
    contestations: contestations.map(versContestation),
    registre: registre.map(versEntreeRegistre),
    procedures: procedures.map(versProcedure),
    classeurs: classeurs.map(versClasseur),
    listes: listes.map(versListe),
    reperes: reperes.map(versRepere),
    placements: placements.map(versPlacement),
    postes: postes.map(versPoste),
    conversations: conversations.map(versConversation),
    enveloppes: enveloppes.map(versEnveloppe),
    messagesTchat: messagesTchat.map(versMessageTchat),
    lecturesTchat: lecturesTchat.map(versLectureTchat),
    constats: constats.map((l) => versConstat(l as never)),
    campagnes: campagnes.map((l) => versCampagne(l as never)),
    reponsesCampagnes: reponsesCampagnes.map((l) => versReponseCampagne(l as never)),
    configuration: Object.fromEntries(configuration.map((l) => [String(l.Cle ?? ""), String(l.Valeur ?? "")])),
    signal: signalId,
    signalQuand: Number(signal[0]?.Quand) || 0,
    signalDirect: String(signal[0]?.Direct ?? ""),
  };
}

const ContexteMagasin = createContext<Magasin | null>(null);

/** 0.29.1 : les agents, ou null hors du magasin (pour la pastille de statut des avatars). */
export function useAgentsSiDispo(): Agent[] | null {
  return useContext(ContexteMagasin)?.agents ?? null;
}

/** Avatars de l'équipe, ou null hors du magasin (écrans d'installation). */
export function useAvatars(): Map<string, ReglageAvatar> | null {
  return useContext(ContexteMagasin)?.avatars ?? null;
}

/**
 * §DONNEES-MAGASIN-HORS-ARBRE — 0.72.1 : les réglages du logiciel s'affichent par-dessus l'outil, hors
 * de son fournisseur (§POSTE-REGLAGES). Ce qui s'y sert du magasin (« Relier ce navigateur ») prend le
 * dernier connu, ou null si l'outil n'est pas encore ouvert. useMagasin, lui, aurait fait planter la
 * page entière (page blanche, 0.66.0 à 0.72.0).
 */
let magasinCourant: Magasin | null = null;
export function useMagasinFacultatif(): Magasin | null {
  return useContext(ContexteMagasin) ?? magasinCourant;
}

export function useMagasin(): Magasin {
  const m = useContext(ContexteMagasin);
  if (!m) throw new Error("useMagasin doit être utilisé dans <FournisseurMagasin>.");
  return m;
}

/** §DONNEES-FOURNISSEUR — Le composant qui porte le magasin et le met à disposition de tous les écrans. */
export function FournisseurMagasin({ session, initiales, provisoire = false, horsLigne = null, document: idDocument = "", children }: { session: Session; initiales: Donnees; provisoire?: boolean; horsLigne?: number | null; document?: string; children: ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees>(initiales);
  const [derniereLecture, setDerniereLecture] = useState(Date.now());
  /*
   * §DONNEES-COPIE-RELAIS — 0.29.12 : l'outil peut s'ouvrir sur la copie du poste (provisoire) ; les
   * données fraîches arrivent ensuite par les mêmes « initiales ». Une écriture demandée entre-temps
   * attend les données fraîches (et la vraie session), puis part.
   */
  // Les données fraîches remplacent la copie dans le même rendu que la fin du « provisoire » : aucun
  // composant ne voit jamais « provisoire = faux » avec les données de la copie.
  const [initialesSuivies, setInitialesSuivies] = useState(initiales);
  if (initialesSuivies !== initiales) {
    setInitialesSuivies(initiales);
    setDonnees(initiales);
    setDerniereLecture(Date.now());
  }
  const provisoireRef = useRef(provisoire);
  provisoireRef.current = provisoire;
  const initialesRef = useRef(initiales);
  initialesRef.current = initiales;
  const attenteReel = useRef<{ promesse: Promise<void>; resoudre: () => void } | null>(null);
  if (!attenteReel.current) {
    let resoudre = () => {};
    const promesse = new Promise<void>((ok) => (resoudre = ok));
    attenteReel.current = { promesse, resoudre };
  }
  useEffect(() => {
    if (!provisoire) attenteReel.current?.resoudre();
  }, [provisoire]);
  // La copie du poste suit les données affichées (au plus toutes les deux secondes).
  // Lot G (§POSTE-HORS-LIGNE) : hors ligne, on consulte la copie ; on ne la réécrit pas (sa date doit rester vraie).
  const horsLigneRef = useRef(horsLigne);
  horsLigneRef.current = horsLigne;
  useEffect(() => {
    if (!provisoire && !horsLigne && idDocument) garderCopie(idDocument, session, donnees);
  }, [provisoire, horsLigne, idDocument, session, donnees]);
  const [enDirect, setEnDirect] = useState(false);
  const minuteur = useRef<number | undefined>(undefined);

  const recharger = useCallback(async () => {
    try {
      const debut = performance.now();
      setDonnees(await chargerDonnees());
      compter("Lecture des données", performance.now() - debut);
      setDerniereLecture(Date.now());
    } catch (e) {
      console.warn("Relecture impossible :", e);
    }
  }, []);

  // Lot 12 : modifications gardées pendant une coupure, puis enregistrées → relecture.
  useEffect(() => {
    transport.definirIdentite(session.email, session.nom);
    return transport.surSynchronise(() => void recharger());
  }, [session.email, session.nom, recharger]);

  // §DONNEES-DIRECT : une écriture « directe » (seul Signal.Direct a bougé) ne relit pas tout.
  const dernierSignal = useRef({ quand: initiales.signalQuand, direct: initiales.signalDirect });
  useEffect(() => {
    dernierSignal.current = { quand: donnees.signalQuand, direct: donnees.signalDirect };
  }, [donnees.signalQuand, donnees.signalDirect]);
  const abonnesDirect = useRef(new Set<(cle: string) => void>());
  const trierChangement = useCallback(async () => {
    try {
      const ligne = (await transport.lireTable("Signal"))[0];
      const quand = Number(ligne?.Quand) || 0;
      const direct = String(ligne?.Direct ?? "");
      const avant = dernierSignal.current;
      if (quand === avant.quand && direct !== avant.direct) {
        dernierSignal.current = { quand, direct };
        for (const r of abonnesDirect.current) r(direct);
        return;
      }
      // 0.112.0 : les deux ont bougé presque ensemble (un collègue quitte un classeur). On relit tout, et l'on prévient aussi.
      if (direct !== avant.direct) for (const r of abonnesDirect.current) r(direct);
    } catch {
      /* lecture impossible : on relit tout */
    }
    await recharger();
  }, [recharger]);
  const surDirect = useCallback((rappel: (cle: string) => void) => {
    abonnesDirect.current.add(rappel);
    return () => void abonnesDirect.current.delete(rappel);
  }, []);
  const actionDirect = useCallback(
    (cle: string): Action => ["UpdateRecord", "Signal", donnees.signal, { Direct: `${cle}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }],
    [donnees.signal],
  );

  // Mise à jour en direct : Grist prévient quand la table rattachée (« Signal ») change.
  useEffect(() => {
    const desabonner = transport.surChangement(() => {
      window.clearTimeout(minuteur.current);
      minuteur.current = window.setTimeout(() => void trierChangement(), REGROUPEMENT_MS);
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
      desabonner();
      window.clearTimeout(premier);
      window.clearInterval(secours);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [trierChangement, recharger]);

  const contexte = useCallback(
    (quandMs = Date.now(), dossier?: number): Contexte => ({ signal: donnees.signal, quand: Math.floor(quandMs / 1000), dossier }),
    [donnees.signal],
  );

  // Mode « en tant que » (lot 9) : identité affichée, écritures bloquées.
  const [enTantQueId, setEnTantQueId] = useState<number | null>(null);
  const enTantQueRef = useRef<number | null>(null);
  enTantQueRef.current = enTantQueId;

  /** Toutes les écritures passent ici : garde de lecture seule et mesure anonyme de la durée. */
  const appliquer = useCallback(async (actions: Action[]) => {
    if (enTantQueRef.current || horsLigneRef.current) {
      if (actions.every((a) => SILENCIEUSES.has(String(a[1])))) return { retValues: [] as unknown[] };
      throw horsLigneRef.current ? new ErreurLectureSeule(MESSAGE_HORS_LIGNE) : new ErreurLectureSeule();
    }
    if (provisoireRef.current) await attenteReel.current?.promesse;
    const debut = performance.now();
    const r = await transport.appliquer(actions);
    compter(operationDe(actions), performance.now() - debut);
    return r;
  }, []);

  const ecrire = useCallback(
    async (actions: Action[]) => {
      if (actions.length === 0) return [];
      const r = await appliquer(actions);
      // 0.25.0 : les gestes de l'agent rapportent de l'expérience (§EXPERIENCE-ECRITURES).
      for (const g of gestesDesEcritures(actions as unknown[][])) gagnerXp(g);
      await recharger();
      return r.retValues;
    },
    [recharger, appliquer],
  );

  const ecrireAvecSignal = useCallback(
    async (actions: Action[]) => (actions.length ? ecrire([...actions, actionSignal(contexte())]) : []),
    [contexte, ecrire],
  );

  const moiReel = trouverAgent(donnees.agents, session.email);
  const enTantQue = enTantQueId && estAdministrateur(moiReel) ? donnees.agents.find((a) => a.id === enTantQueId) : undefined;
  const sessionEffective = useMemo(() => (enTantQue ? { ...session, email: enTantQue.email, nom: `${enTantQue.prenom} ${enTantQue.nom}` } : session), [session, enTantQue]);
  const moi = enTantQue ?? moiReel;
  const voirEnTantQue = useCallback(
    (id: number | null) => {
      const autorise = id !== null && estAdministrateur(moiReel) && id !== moiReel?.id;
      setEnTantQueId(autorise ? id : null);
      suspendreUsage(autorise);
      window.location.hash = "#/";
    },
    [moiReel],
  );
  /** Notifications à écrire avec une modification (même lot d'actions : tout passe ou rien). */
  const notifs = useCallback(
    (n: NouvelleNotification[], quand: number) => actionsNotifications(n, moi?.id ?? 0, donnees.agents, donnees.notifications, quand),
    [moi?.id, donnees.agents, donnees.notifications],
  );

  const supprimer = useCallback(
    async (table: string, ligne: number, titre: string, dossier?: number) => {
      const ctx = contexte(Date.now(), dossier);
      const d = donnees.dossiers.find((x) => x.id === dossier);
      const quoi = table === "Jalons" ? "le jalon" : table === "Taches" ? "la tâche" : "l'élément";
      const n: NouvelleNotification[] = d
        ? [{ destinataires: [d.responsable, ...d.contributeurs], type: "modification", titre: d.titre, texte: `${nomAgent(moi) || "Quelqu'un"} a supprimé ${quoi} « ${titre} ».`, dossier: d.id }]
        : [];
      await ecrire([...actionsSuppression(table, ligne, titre, ctx), ...notifs(n, ctx.quand)]);
    },
    [contexte, ecrire, donnees.dossiers, moi, notifs],
  );

  const creer = useCallback(
    async (table: string, valeurs: Record<string, unknown>, titre: string, dossier?: number) => {
      const ctx = contexte(Date.now(), dossier);
      const r = await appliquer(actionCreation(table, valeurs, ctx));
      const ligne = Number(r.retValues[0]);
      const n = notificationsCreation(table, valeurs, titre, moi, donnees, ligne);
      await appliquer([actionTraceCreation(table, ligne, titre, ctx), ...notifs(n, ctx.quand)]);
      await recharger();
      return ligne;
    },
    [contexte, recharger, moi, donnees, notifs, appliquer],
  );

  const modifier = useCallback(
    async (table: string, ligne: number, avant: Record<string, unknown>, apres: Record<string, unknown>, quandMs?: number, dossier?: number) => {
      const noms = (id: number) => nomAgent(donnees.agents.find((a) => a.id === id)) || `n° ${id}`;
      const ctx = contexte(quandMs, dossier ?? (table === "Dossiers" ? ligne : undefined));
      const actions = actionsModification(table, ligne, avant, apres, ctx, noms);
      if (!actions.length) return;
      await ecrire([...actions, ...notifs(notificationsModification(table, ligne, avant, apres, moi, donnees), ctx.quand)]);
    },
    [contexte, ecrire, donnees, moi, notifs],
  );

  const ajouterSituation = useCallback(
    async (n: NouvelleSituation, quandMs: number) => {
      const ctx = contexte(quandMs, n.dossier);
      const valeurs: Record<string, unknown> = { Dossier: n.dossier, Type: n.type, Debut: ctx.quand, AupresExterne: n.aupresExterne, Demande: n.demande };
      if (n.tache) valeurs.Tache = n.tache;
      if (n.aupresAgent) valeurs.AupresAgent = n.aupresAgent;
      const r = await appliquer([["AddRecord", "Situations", null, valeurs]]);
      const ligne = Number(r.retValues[0]);
      const situation: Situation = { id: ligne, dossier: n.dossier, tache: n.tache, type: n.type, debut: ctx.quand, fin: null, aupresAgent: n.aupresAgent, aupresExterne: n.aupresExterne, demande: n.demande, creePar: sessionEffective.email, cloturePar: "" };
      const libelle = libelleSituation(situation, donnees.agents);
      const objet = objetDeLaSituation(situation, donnees.dossiers, donnees.taches);
      const d = donnees.dossiers.find((x) => x.id === n.dossier);
      const notif: NouvelleNotification[] =
        n.aupresAgent && defSituation(n.type).cible === "agent"
          ? [{
              destinataires: [n.aupresAgent],
              type: "demande",
              titre: n.type === "En attente de signature" ? "Signature demandée" : n.type === "En attente de validation" ? "Validation demandée" : "Un collègue a besoin de vous",
              texte: `${nomAgent(moi) || "Quelqu'un"} : « ${objet} »${n.tache && d ? ` (${d.titre})` : ""}${n.demande ? `. ${n.demande}` : "."}`,
              dossier: n.dossier,
            }]
          : [];
      await ecrire([
        actionHistorique("Situations", ligne, "situation", "", n.tache ? `${libelle} (tâche « ${objet} »)` : libelle, ctx.quand, n.dossier),
        ...notifs(notif, ctx.quand),
        actionSignal(ctx),
      ]);
    },
    [contexte, ecrire, donnees, moi, notifs, sessionEffective.email, appliquer],
  );

  const leverSituation = useCallback(
    async (s: Situation, quandMs: number) => {
      const ctx = contexte(quandMs, s.dossier);
      const libelle = libelleSituation(s, donnees.agents);
      const objet = objetDeLaSituation(s, donnees.dossiers, donnees.taches);
      const demandeur = trouverAgent(donnees.agents, s.creePar);
      const def = defSituation(s.type);
      const notif: NouvelleNotification[] =
        def.cible === "agent" && demandeur
          ? [{
              destinataires: [demandeur.id],
              type: "demandeTraitee",
              titre: s.type === "En attente de signature" ? "C'est signé" : s.type === "En attente de validation" ? "C'est validé" : "Demande traitée",
              texte: `${nomAgent(moi) || "Quelqu'un"} a traité votre demande sur « ${objet} ».`,
              dossier: s.dossier,
            }]
          : [];
      await ecrire([
        ["UpdateRecord", "Situations", s.id, { Fin: ctx.quand, CloturePar: sessionEffective.email }],
        actionHistorique("Situations", s.id, "situation", s.tache ? `${libelle} (tâche « ${objet} »)` : libelle, "", ctx.quand, s.dossier),
        ...notifs(notif, ctx.quand),
        actionSignal(ctx),
      ]);
    },
    [contexte, ecrire, donnees, moi, notifs, sessionEffective.email, appliquer],
  );

  const notifier = useCallback(
    async (n: NouvelleNotification[]) => {
      const ctx = contexte();
      const actions = notifs(n, ctx.quand);
      if (actions.length) await ecrire([...actions, actionSignal(ctx)]);
    },
    [contexte, ecrire, notifs],
  );

  // Lecture des notifications : seule la personne concernée en a besoin (pas de signal).
  const marquerLues = useCallback(
    async (ids: number[]) => {
      if (ids.length) await ecrire(ids.map((id) => ["UpdateRecord", "Notifications", id, { Lue: true }]));
    },
    [ecrire],
  );

  const lireHistorique = useCallback(async () => (await transport.lireTable("Historique")).map(versEntreeHistorique), []);

  // En mode « en tant que », les réglages de la personne restent privés : réglages par défaut.
  const parametres = useMemo(() => (enTantQue ? { ...lireParametres(""), visite: true } : lireParametres(moi?.parametres ?? "")), [moi?.parametres, enTantQue]);
  const parametresReels = useMemo(() => lireParametres(moiReel?.parametres ?? ""), [moiReel?.parametres]);
  // Avatars : visibles de toute l'équipe (ils sont faits pour ça).
  const avatars = useMemo(
    () => new Map(donnees.agents.map((a) => [a.email.trim().toLowerCase(), lireParametres(a.parametres ?? "").avatar ?? avatarParDefaut(a.email)])),
    [donnees.agents],
  );
  // Réglages personnels : ni historique ni signal (personne d'autre n'en a besoin).
  const enregistrerParametres = useCallback(
    async (p: Parametres) => {
      if (!moi || enTantQueRef.current || horsLigneRef.current) return;
      /*
       * §DONNEES-COPIE-REGLAGES — 0.29.12 : des réglages enregistrés pendant que la copie du poste est
       * affichée partent d'une version peut-être ancienne (un réglage changé depuis sur un autre poste).
       * On attend les données fraîches, puis l'on n'y reporte que ce qui a changé par rapport à la copie.
       */
      if (provisoireRef.current) {
        const avant = lireParametres(moi.parametres ?? "") as unknown as Record<string, unknown>;
        await attenteReel.current?.promesse;
        const frais = trouverAgent(initialesRef.current.agents, session.email);
        if (!frais) return;
        const changes = Object.fromEntries(Object.entries(p).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(avant[k])));
        p = { ...lireParametres(frais.parametres ?? ""), ...changes } as Parametres;
        const xp = experienceCourante();
        await ecrire([["UpdateRecord", "Agents", frais.id, { Parametres: ecrireParametres(xp ? { ...p, experience: xp } : p) }]]);
        return;
      }
      // 0.25.0 : l'expérience part toujours à jour, quel que soit le réglage enregistré (§EXPERIENCE-SUIVI).
      const xp = experienceCourante();
      await ecrire([["UpdateRecord", "Agents", moi.id, { Parametres: ecrireParametres(xp ? { ...p, experience: xp } : p) }]]);
    },
    [moi, ecrire, session.email],
  );

  const configurer = useCallback(
    async (cle: string, valeur: string) => {
      const lignes = await transport.lireTable("Configuration");
      const existante = lignes.find((l) => String(l.Cle) === cle);
      await ecrireAvecSignal([existante ? ["UpdateRecord", "Configuration", existante.id, { Valeur: valeur }] : ["AddRecord", "Configuration", null, { Cle: cle, Valeur: valeur }]]);
    },
    [ecrireAvecSignal],
  );

  const valeur = useMemo<Magasin>(
    () => ({
      ...donnees,
      // Données personnelles de la personne « vue en tant que » : masquées.
      ...(enTantQue ? { notifications: [], lectures: [], etiquettes: donnees.etiquettes.filter((e) => e.type !== "Personnelle") } : {}),
      session: sessionEffective,
      moi,
      moiReel,
      enTantQue,
      voirEnTantQue,
      enDirect,
      derniereLecture,
      provisoire,
      horsLigne,
      recharger,
      ecrire,
      ecrireAvecSignal,
      creer,
      modifier,
      supprimer,
      lireHistorique,
      parametres,
      parametresReels,
      avatars,
      enregistrerParametres,
      ajouterSituation,
      leverSituation,
      notifier,
      marquerLues,
      configurer,
      surDirect,
      actionDirect,
    }),
    [surDirect, actionDirect, donnees, sessionEffective, moi, moiReel, enTantQue, voirEnTantQue, enDirect, derniereLecture, provisoire, horsLigne, recharger, ecrire, ecrireAvecSignal, creer, modifier, supprimer, lireHistorique, parametres, parametresReels, avatars, enregistrerParametres, ajouterSituation, leverSituation, notifier, marquerLues, configurer],
  );

  magasinCourant = valeur;
  return <ContexteMagasin.Provider value={valeur}>{children}</ContexteMagasin.Provider>;
}
