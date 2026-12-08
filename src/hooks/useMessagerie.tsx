/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-ETAT — Version 0.27.0 (lot 17b) : la messagerie chiffrée, côté poste.
 *
 * Un seul fournisseur, posé une fois dans l'application, tient ce qui ne doit exister qu'en mémoire :
 * la clé de ce poste, les clés de conversation ouvertes, les messages déchiffrés. Il :
 *  1. prépare le poste (§MESSAGERIE-POSTE) : à la première ouverture, une paire de clés naît dans le
 *     navigateur et sa clé publique est publiée. Le tout premier poste d'un agent est confirmé
 *     d'office ; les suivants attendent qu'un de ses postes déjà confirmés les confirme (ou sa clé de
 *     secours) ;
 *  2. ouvre les enveloppes adressées à ce poste, puis déchiffre les messages ;
 *  3. complète les enveloppes manquantes (§MESSAGERIE-COMPLETER) : quand un collègue a confirmé un
 *     nouveau poste ou créé sa clé de secours, le premier membre de la conversation qui passe lui
 *     remet la clé. Personne n'a rien à faire ;
 *  4. offre les gestes : écrire, réagir, retirer un message, lire, créer une conversation, confirmer
 *     ou retirer un poste, créer ou utiliser la clé de secours.
 * En mode « en tant que », la messagerie reste fermée : les conversations des autres ne regardent
 * personne, pas même l'administrateur.
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import {
  chiffrer, ClePoste, creerSecours, dechiffrer, ecrireClePoste, envelopper, genererCleConversation, genererPaire, genererSecret, lireClePoste, nomDuPoste, oublierClePoste, ouvrirEnveloppe, ouvrirSecours,
} from "../technique/chiffrement";
import { cleRepere, lienRepere as lienDe } from "../lib/reperes";
import { lireIci } from "../lib/ici";
import { Contenu, contexteCle, directVivant, estCache, Poste, Conversation, conversationDirecte, enveloppesManquantes, MessageTchat, nonLusTchat, postesEnAttente, postesFiables, secoursDe } from "../lib/tchat";

export type StatutMessagerie = "chargement" | "indisponible" | "lecture" | "attente" | "retire" | "pret";

interface Messagerie {
  statut: StatutMessagerie;
  erreur: string;
  poste: ClePoste | null;
  cles: Map<string, CryptoKey>;
  contenus: Map<number, Contenu | null>;
  noms: Map<number, string>;
  mesConversations: Conversation[];
  nonLus: number;
  nonLusDe: (c: Conversation) => number;
  aUneCle: (c: Conversation) => boolean;
  creerConversation: (membres: number[], nom?: string) => Promise<number>;
  envoyer: (c: Conversation, contenu: Contenu, visibleLe?: number) => Promise<void>;
  reagir: (c: Conversation, cible: number, emoji: string, retire: boolean) => Promise<void>;
  /** 0.28.1 : réécrire un de mes messages (partage en direct), chiffré avec la clé du moment. */
  reecrire: (x: MessageTchat, contenu: Contenu) => Promise<void>;
  retirerMessage: (m: MessageTchat) => Promise<void>;
  publierMaintenant: (m: MessageTchat) => Promise<void>;
  marquerLu: (c: Conversation, jusqua: number) => void;
  renommer: (c: Conversation, nom: string) => Promise<void>;
  ajouterMembres: (c: Conversation, ids: number[]) => Promise<void>;
  quitter: (c: Conversation) => Promise<void>;
  confirmerPoste: (id: number) => Promise<void>;
  retirerPoste: (id: number) => Promise<void>;
  nouveauSecret: () => Promise<string>;
  restaurer: (secret: string) => Promise<void>;
  recommencerPoste: () => Promise<void>;
  /** 0.28.1 : mon partage en direct en cours (le numéro du message), s'il y en a un. */
  direct: number | null;
  demarrerDirect: (c: Conversation) => Promise<void>;
  arreterDirect: () => Promise<void>;
  /** Le partage en direct que je suis (le numéro du message). */
  suivi: number | null;
  suivre: (x: MessageTchat) => Promise<void>;
  nePlusSuivre: (silencieux?: boolean) => Promise<void>;
  /** Mes postes confirmés ailleurs depuis ma dernière visite sur ce poste. */
  nouveauxPostes: Poste[];
  reconnaitrePostes: () => void;
}

const Contexte = createContext<Messagerie | null>(null);
export const useMessagerie = () => useContext(Contexte);

const maintenant = () => Math.floor(Date.now() / 1000);
/** Une seule préparation de poste à la fois par agent (le mode strict de React lance deux fois les effets). */
const preparations = new Map<string, Promise<ClePoste>>();

/** Le nom d'un groupe s'écrit « version|texte chiffré ». */
const lireNomChiffre = (s: string) => {
  const i = s.indexOf("|");
  return i > 0 ? { version: Number(s.slice(0, i)) || 1, chiffre: s.slice(i + 1) } : null;
};

export function FournisseurMessagerie({ children }: { children: ReactNode }) {
  const m = useMagasin();
  const moi = m.moi;
  const email = moi?.email ?? "";
  const [poste, setPoste] = useState<ClePoste | null>(null);
  const [erreur, setErreur] = useState("");
  const [cles, setClesEtat] = useState<Map<string, CryptoKey>>(new Map());
  // Les clés sont aussi tenues dans une référence : un geste qui crée une conversation puis y écrit
  // aussitôt (« Envoyer à… ») trouve la nouvelle clé sans attendre le rendu suivant.
  const clesRef = useRef(cles);
  const setCles = (f: Map<string, CryptoKey> | ((avant: Map<string, CryptoKey>) => Map<string, CryptoKey>)) => {
    clesRef.current = typeof f === "function" ? f(clesRef.current) : f;
    setClesEtat(clesRef.current);
  };
  const [contenus, setContenus] = useState<Map<number, Contenu | null>>(new Map());
  const [noms, setNoms] = useState<Map<number, string>>(new Map());
  const essayees = useRef(new Set<number>());
  // Le dernier contenu chiffré lu pour chaque message : un message réécrit (partage en direct) se relit.
  const dechiffres = useRef(new Map<number, string>());
  const enCours = useRef(new Set<string>());
  const lecturesEnCours = useRef(new Set<number>());
  const disponible = typeof globalThis.crypto?.subtle !== "undefined" && typeof indexedDB !== "undefined";
  const lecture = Boolean(m.enTantQue);
  const ligne = poste ? m.postes.find((p) => p.id === poste.id) : undefined;

  // §MESSAGERIE-POSTE — La clé de ce poste : relue, ou créée et publiée.
  useEffect(() => {
    // 0.29.12 : jamais sur la copie du poste (§DONNEES-COPIE-LOCALE) : la clé se prépare sur les données fraîches.
    if (!moi || lecture || !disponible || m.provisoire) return;
    let actif = true;
    const cleAgent = email.toLowerCase();
    const preparer = async (): Promise<ClePoste> => {
      const lue = await lireClePoste(email);
      const sa = lue ? m.postes.find((p) => p.id === lue.id) : undefined;
      if (lue && sa && sa.publique?.x === lue.publique.x && sa.etat !== "retire") return lue;
      if (lue && sa?.etat === "retire") return lue; // retiré : l'agent décide de recommencer
      const paire = await genererPaire();
      const premier = postesFiables(m.postes, moi).filter((p) => p.nature === "poste").length === 0;
      const quand = maintenant();
      const [id] = await m.ecrireAvecSignal([
        ["AddRecord", "ClesPostes", null, { Agent: moi.id, Nature: "poste", Nom: nomDuPoste(), Publique: JSON.stringify(paire.publique), Etat: premier ? "confirme" : "attente", CreeLe: quand, ConfirmePar: premier ? "premier" : "", ConfirmeLe: premier ? quand : null }],
      ]);
      const c: ClePoste = { id: Number(id), email, privee: paire.privee, publique: paire.publique };
      await ecrireClePoste(c);
      return c;
    };
    let p = preparations.get(cleAgent);
    if (!p) {
      p = preparer();
      preparations.set(cleAgent, p);
      void p.catch(() => preparations.delete(cleAgent));
    }
    p.then((c) => actif && setPoste(c)).catch((e) => actif && setErreur(e instanceof Error ? e.message : "La messagerie n'a pas pu préparer ce poste."));
    return () => {
      actif = false;
    };
    // m.postes est lu une fois : le poste ne se recrée pas à chaque relecture.
  }, [email, lecture, disponible, moi?.id, m.provisoire]); // eslint-disable-line react-hooks/exhaustive-deps

  // Les enveloppes adressées à ce poste.
  useEffect(() => {
    if (!poste) return;
    const a = m.enveloppes.filter((e) => e.poste === poste.id && !essayees.current.has(e.id));
    if (!a.length) return;
    a.forEach((e) => essayees.current.add(e.id));
    void Promise.all(a.map(async (e) => [contexteCle(e.conversation, e.version), await ouvrirEnveloppe(e.contenu, poste.privee, contexteCle(e.conversation, e.version)).catch(() => null)] as const)).then((r) => {
      const ok = r.filter((x): x is readonly [string, CryptoKey] => Boolean(x[1]));
      if (ok.length) setCles((avant) => new Map([...avant, ...ok]));
    });
  }, [m.enveloppes, poste]);

  // Les messages et les noms de groupe, déchiffrés dès que leur clé est là.
  useEffect(() => {
    const a = m.messagesTchat.filter((x) => dechiffres.current.get(x.id) !== `${x.version}|${x.contenu}` && (x.supprime || cles.has(contexteCle(x.conversation, x.version))));
    if (a.length) {
      a.forEach((x) => dechiffres.current.set(x.id, `${x.version}|${x.contenu}`));
      void Promise.all(
        a.map(async (x) => [x.id, x.supprime || !x.contenu ? null : await dechiffrer<Contenu>(x.contenu, cles.get(contexteCle(x.conversation, x.version))!, contexteCle(x.conversation, x.version)).catch(() => null)] as const),
      ).then((r) => setContenus((avant) => new Map([...avant, ...r])));
    }
    const n = m.conversations.filter((c) => c.nature === "groupe" && c.nomChiffre);
    if (n.length)
      void Promise.all(
        n.map(async (c) => {
          const x = lireNomChiffre(c.nomChiffre);
          const k = x && cles.get(contexteCle(c.id, x.version));
          return [c.id, k ? ((await dechiffrer<string>(x!.chiffre, k, `nom:${c.id}`).catch(() => "")) as string) : ""] as const;
        }),
      ).then((r) => setNoms(new Map(r.filter((x) => x[1]))));
  }, [m.messagesTchat, m.conversations, cles]);

  // Un message retiré par son auteur est relu (il devient « message retiré »).
  useEffect(() => {
    const retires = m.messagesTchat.filter((x) => x.supprime && contenus.get(x.id));
    if (retires.length) setContenus((avant) => new Map([...avant, ...retires.map((x) => [x.id, null] as const)]));
  }, [m.messagesTchat]); // eslint-disable-line react-hooks/exhaustive-deps

  const mesConversations = useMemo(
    () => (moi ? m.conversations.filter((c) => c.membres.includes(moi.id)).sort((a, b) => (b.dernierMessage || b.creeLe) - (a.dernierMessage || a.creeLe)) : []),
    [m.conversations, moi],
  );
  const fiable = Boolean(moi && ligne && postesFiables(m.postes, moi).some((p) => p.id === ligne.id));
  const statut: StatutMessagerie = !disponible ? "indisponible" : lecture ? "lecture" : !poste || !ligne ? "chargement" : ligne.etat === "retire" ? "retire" : fiable ? "pret" : "attente";

  // §MESSAGERIE-COMPLETER — Remettre les clés que je tiens aux postes fiables qui ne les ont pas.
  useEffect(() => {
    if (statut !== "pret" || !moi || m.provisoire) return;
    let annule = false;
    const minuteur = window.setTimeout(async () => {
      const actions: unknown[][] = [];
      for (const c of mesConversations) {
        for (let v = 1; v <= c.version; v++) {
          const k = cles.get(contexteCle(c.id, v));
          if (!k) continue;
          for (const p of enveloppesManquantes(c, v, m.agents, m.postes, m.enveloppes)) {
            const id = `${c.id}:${v}:${p.id}`;
            if (enCours.current.has(id) || !p.publique) continue;
            enCours.current.add(id);
            actions.push(["AddRecord", "Enveloppes", null, { Conversation: c.id, Version: v, Poste: p.id, Contenu: await envelopper(k, p.publique, contexteCle(c.id, v)) }]);
          }
        }
      }
      if (!annule && actions.length) await m.ecrireAvecSignal(actions).catch(() => actions.forEach((a) => enCours.current.delete(`${(a[3] as { Conversation: number }).Conversation}:${(a[3] as { Version: number }).Version}:${(a[3] as { Poste: number }).Poste}`)));
    }, 800);
    return () => {
      annule = true;
      window.clearTimeout(minuteur);
    };
  }, [statut, mesConversations, m.postes, m.enveloppes, cles, m.provisoire]); // eslint-disable-line react-hooks/exhaustive-deps

  // §MESSAGERIE-ALERTE — Les postes déjà connus de ce navigateur ; un nouveau venu est signalé.
  const cleConnus = `dpm-postes-connus:${email.toLowerCase()}`;
  const fiablesMiens = useMemo(() => (moi ? postesFiables(m.postes, moi).filter((p) => p.nature === "poste") : []), [m.postes, moi]);
  const [connus, setConnus] = useState<number[] | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(cleConnus) ?? "null");
    } catch {
      return null;
    }
  });
  const memoriserConnus = (ids: number[]) => {
    setConnus(ids);
    try {
      localStorage.setItem(cleConnus, JSON.stringify(ids));
    } catch {
      /* stockage indisponible : pas d'alerte */
    }
  };
  useEffect(() => {
    if (statut === "pret" && !connus && !m.provisoire) memoriserConnus(fiablesMiens.map((p) => p.id));
  }, [statut, connus, fiablesMiens]); // eslint-disable-line react-hooks/exhaustive-deps
  const nouveauxPostes = statut === "pret" && connus ? fiablesMiens.filter((p) => !connus.includes(p.id) && p.id !== poste?.id) : [];

  const [instant, setInstant] = useState(maintenant());
  useEffect(() => {
    const t = window.setInterval(() => setInstant(maintenant()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const nonLusDe = useCallback((c: Conversation) => (moi ? nonLusTchat(m.messagesTchat, m.lecturesTchat, c, moi, instant, contenus) : 0), [m.messagesTchat, m.lecturesTchat, moi, instant, contenus]);
  const nonLus = useMemo(() => mesConversations.reduce((s, c) => s + nonLusDe(c), 0), [mesConversations, nonLusDe]);

  /** Les enveloppes d'une clé pour tous les postes fiables des membres. */
  const enveloppesPour = async (convId: number, version: number, cle: CryptoKey, membres: number[]) => {
    const actions: unknown[][] = [];
    for (const a of m.agents.filter((x) => membres.includes(x.id)))
      for (const p of postesFiables(m.postes, a)) if (p.publique) actions.push(["AddRecord", "Enveloppes", null, { Conversation: convId, Version: version, Poste: p.id, Contenu: await envelopper(cle, p.publique, contexteCle(convId, version)) }]);
    return actions;
  };
  const cleCourante = (c: Conversation) => {
    const k = clesRef.current.get(contexteCle(c.id, c.version));
    if (!k) throw new Error("La clé de cette conversation n'est pas encore arrivée sur ce poste.");
    return k;
  };

  // §MESSAGERIE-DIRECT — 0.28.1 : « en direct, jusqu'à l'arrêt ». Le message du partage est réécrit
  // (chiffré) quand l'endroit change, au plus une fois par seconde et demie, et au moins toutes les
  // 45 secondes pour dire « je suis toujours là » ; sans nouvelles depuis deux minutes, les autres le
  // voient interrompu (outil fermé, poste en veille). Le partage survit au rechargement de la page.
  const CLE_DIRECT = `dpm-direct:${email.toLowerCase()}`;
  const [direct, setDirectEtat] = useState<number | null>(() => {
    try {
      return Number(sessionStorage.getItem(CLE_DIRECT)) || null;
    } catch {
      return null;
    }
  });
  const setDirect = (n: number | null) => {
    setDirectEtat(n);
    try {
      if (n) sessionStorage.setItem(CLE_DIRECT, String(n));
      else sessionStorage.removeItem(CLE_DIRECT);
    } catch {
      /* sans stockage : le partage s'arrête au rechargement */
    }
  };
  const dernierEnvoi = useRef({ cle: "", le: 0 });
  const messagesRef = useRef(m.messagesTchat);
  messagesRef.current = m.messagesTchat;
  const contenusRef = useRef(contenus);
  contenusRef.current = contenus;
  useEffect(() => {
    if (!direct || statut !== "pret") return;
    let occupe = false;
    const battement = async () => {
      const x = messagesRef.current.find((y) => y.id === direct);
      const c = contenusRef.current.get(direct);
      if (!x || x.supprime || c?.t !== "repere" || !c.direct?.actif) {
        if (x && c && c.t === "repere" && !c.direct?.actif) setDirect(null);
        return;
      }
      const ici = lireIci();
      const cle = cleRepere(ici);
      const t = Date.now();
      const change = cle !== (dernierEnvoi.current.cle || cleRepere(c.repere));
      if (occupe || (!change && t - Math.max(dernierEnvoi.current.le, c.direct.le * 1000) < 45000) || t - dernierEnvoi.current.le < 1500) return;
      occupe = true;
      dernierEnvoi.current = { cle, le: t };
      await valeur.reecrire(x, { ...c, repere: ici, direct: { ...c.direct, le: Math.floor(t / 1000) } }).catch(() => undefined);
      occupe = false;
    };
    const minuteur = window.setInterval(() => void battement(), 1000);
    return () => window.clearInterval(minuteur);
  }, [direct, statut]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suivre : mon écran va là où en est la personne, à chaque changement.
  const CLE_SUIVI = `dpm-suivi:${email.toLowerCase()}`;
  const [suivi, setSuiviEtat] = useState<number | null>(() => {
    try {
      return Number(sessionStorage.getItem(CLE_SUIVI)) || null;
    } catch {
      return null;
    }
  });
  const setSuivi = (n: number | null) => {
    setSuiviEtat(n);
    try {
      if (n) sessionStorage.setItem(CLE_SUIVI, String(n));
      else sessionStorage.removeItem(CLE_SUIVI);
    } catch {
      /* sans stockage : le suivi s'arrête au rechargement */
    }
  };
  const contenuSuivi = suivi ? contenus.get(suivi) : undefined;
  useEffect(() => {
    if (!suivi || !contenuSuivi || contenuSuivi.t !== "repere") return;
    if (!directVivant(contenuSuivi, maintenant())) {
      void valeur.nePlusSuivre(true);
      return;
    }
    const lien = lienDe(contenuSuivi.repere);
    if (lien && decodeURIComponent(window.location.hash) !== decodeURIComponent(lien)) window.location.hash = lien;
  }, [suivi, contenuSuivi]); // eslint-disable-line react-hooks/exhaustive-deps

  const valeur: Messagerie = {
    statut,
    erreur,
    poste,
    cles,
    contenus,
    noms,
    mesConversations,
    nonLus,
    nonLusDe,
    aUneCle: (c) => cles.has(contexteCle(c.id, c.version)),
    nouveauxPostes,
    reconnaitrePostes: () => memoriserConnus(fiablesMiens.map((p) => p.id)),

    async creerConversation(membres, nom) {
      if (!moi) throw new Error("Agent inconnu.");
      const tous = [...new Set([moi.id, ...membres])];
      if (tous.length === 2 && !nom) {
        const existante = conversationDirecte(m.conversations, tous[0], tous[1]);
        if (existante) return existante.id;
      }
      const cle = await genererCleConversation();
      const quand = maintenant();
      const groupe = tous.length > 2 || Boolean(nom);
      const [id] = await m.ecrire([["AddRecord", "Conversations", null, { Nature: groupe ? "groupe" : "directe", Membres: ["L", ...tous], Version: 1, CreeLe: quand, DernierMessage: quand }]]);
      const cid = Number(id);
      const actions = await enveloppesPour(cid, 1, cle, tous);
      if (groupe && nom?.trim()) actions.push(["UpdateRecord", "Conversations", cid, { NomChiffre: `1|${await chiffrer(nom.trim(), cle, `nom:${cid}`)}` }]);
      setCles((avant) => new Map(avant).set(contexteCle(cid, 1), cle));
      await m.ecrireAvecSignal(actions);
      return cid;
    },

    async envoyer(c, contenu, visibleLe) {
      const cle = cleCourante(c);
      const quand = maintenant();
      await m.ecrireAvecSignal([
        ["AddRecord", "MessagesTchat", null, { Conversation: c.id, Version: c.version, Quand: quand, VisibleLe: visibleLe ?? null, Contenu: await chiffrer(contenu, cle, contexteCle(c.id, c.version)), Supprime: false }],
        ...(!estCache(contenu) ? [["UpdateRecord", "Conversations", c.id, { DernierMessage: visibleLe ?? quand }]] : []),
      ]);
    },
    async reagir(c, cible, emoji, retire) {
      await valeur.envoyer(c, { t: "reaction", cible, emoji, retire });
    },
    async reecrire(x, contenu) {
      const c = m.conversations.find((y) => y.id === x.conversation);
      if (!c) return;
      const cle = cleCourante(c);
      await m.ecrireAvecSignal([["UpdateRecord", "MessagesTchat", x.id, { Version: c.version, Contenu: await chiffrer(contenu, cle, contexteCle(c.id, c.version)) }]]);
    },
    async retirerMessage(x) {
      await m.ecrireAvecSignal([["UpdateRecord", "MessagesTchat", x.id, { Supprime: true, Contenu: "" }]]);
    },
    async publierMaintenant(x) {
      await m.ecrireAvecSignal([["UpdateRecord", "MessagesTchat", x.id, { VisibleLe: null, Quand: maintenant() }], ["UpdateRecord", "Conversations", x.conversation, { DernierMessage: maintenant() }]]);
    },
    marquerLu(c, jusqua) {
      if (!moi || lecture) return;
      const l = m.lecturesTchat.find((x) => x.conversation === c.id && x.agent === moi.id);
      if (l && l.dernierLu >= jusqua) return;
      // Une seule ligne de lecture par conversation : pas de seconde création avant le retour de la première.
      if (!l && lecturesEnCours.current.has(c.id)) return;
      if (!l) lecturesEnCours.current.add(c.id);
      void m.ecrireAvecSignal([l ? ["UpdateRecord", "LecturesTchat", l.id, { DernierLu: jusqua, Quand: maintenant() }] : ["AddRecord", "LecturesTchat", null, { Conversation: c.id, Agent: moi.id, DernierLu: jusqua, Quand: maintenant() }]]).catch(() => undefined);
    },
    async renommer(c, nom) {
      const cle = cleCourante(c);
      await m.ecrireAvecSignal([["UpdateRecord", "Conversations", c.id, { NomChiffre: nom.trim() ? `${c.version}|${await chiffrer(nom.trim(), cle, `nom:${c.id}`)}` : "" }]]);
    },
    async ajouterMembres(c, ids) {
      const nouveaux = ids.filter((x) => !c.membres.includes(x));
      if (!nouveaux.length) return;
      // Les nouveaux reçoivent les clés de toutes les versions : ils lisent l'historique du groupe.
      const actions: unknown[][] = [["UpdateRecord", "Conversations", c.id, { Membres: ["L", ...c.membres, ...nouveaux], Nature: "groupe" }]];
      for (let v = 1; v <= c.version; v++) {
        const k = cles.get(contexteCle(c.id, v));
        if (k) actions.push(...(await enveloppesPour(c.id, v, k, nouveaux)));
      }
      await m.ecrireAvecSignal(actions);
    },
    async quitter(c) {
      if (!moi) return;
      // Ceux qui restent passent à une nouvelle clé : la personne partie ne lira pas la suite.
      const restants = c.membres.filter((x) => x !== moi.id);
      const cle = await genererCleConversation();
      await m.ecrireAvecSignal([["UpdateRecord", "Conversations", c.id, { Membres: ["L", ...restants], Version: c.version + 1 }], ...(await enveloppesPour(c.id, c.version + 1, cle, restants))]);
    },

    async confirmerPoste(id) {
      if (!moi || statut !== "pret") return;
      const cible = m.postes.find((p) => p.id === id);
      if (!cible?.publique) return;
      const actions: unknown[][] = [];
      for (const [cv, k] of cles) {
        const [c, v] = cv.split(":").map(Number);
        actions.push(["AddRecord", "Enveloppes", null, { Conversation: c, Version: v, Poste: id, Contenu: await envelopper(k, cible.publique, cv) }]);
      }
      actions.push(["UpdateRecord", "ClesPostes", id, { Etat: "confirme", ConfirmePar: `poste:${poste!.id}`, ConfirmeLe: maintenant() }]);
      await m.ecrireAvecSignal(actions);
      memoriserConnus([...(connus ?? []), id]);
    },
    async retirerPoste(id) {
      if (!moi) return;
      // Un poste en attente n'a jamais rien reçu : inutile de changer les clés pour lui.
      const avaitDesCles = postesFiables(m.postes, moi).some((p) => p.id === id);
      await m.ecrireAvecSignal([["UpdateRecord", "ClesPostes", id, { Etat: "retire" }]]);
      // Mes conversations changent de clé : le poste retiré ne lira pas la suite.
      if (avaitDesCles && statut === "pret" && id !== poste?.id) {
        const postesRestants = m.postes.map((p) => (p.id === id ? { ...p, etat: "retire" as const } : p));
        const actions: unknown[][] = [];
        for (const c of mesConversations) {
          const cle = await genererCleConversation();
          const v = c.version + 1;
          actions.push(["UpdateRecord", "Conversations", c.id, { Version: v }]);
          for (const a of m.agents.filter((x) => c.membres.includes(x.id)))
            for (const p of postesFiables(postesRestants, a)) if (p.publique) actions.push(["AddRecord", "Enveloppes", null, { Conversation: c.id, Version: v, Poste: p.id, Contenu: await envelopper(cle, p.publique, contexteCle(c.id, v)) }]);
          setCles((avant) => new Map(avant).set(contexteCle(c.id, v), cle));
        }
        if (actions.length) await m.ecrireAvecSignal(actions);
      }
    },
    async nouveauSecret() {
      if (!moi || statut !== "pret") throw new Error("Seul un poste confirmé peut créer la clé de secours.");
      const secret = genererSecret();
      const s = await creerSecours(secret, moi.email);
      const ancienne = secoursDe(m.postes, moi);
      await m.ecrireAvecSignal([
        ...(ancienne ? [["UpdateRecord", "ClesPostes", ancienne.id, { Etat: "retire" }]] : []),
        ["AddRecord", "ClesPostes", null, { Agent: moi.id, Nature: "secours", Nom: "Clé de secours", Publique: JSON.stringify(s.publique), PriveeChiffree: s.priveeChiffree, Etat: "confirme", CreeLe: maintenant(), ConfirmePar: `poste:${poste!.id}`, ConfirmeLe: maintenant() }],
      ]);
      return secret;
    },
    async restaurer(secret) {
      if (!moi || !poste) return;
      const s = secoursDe(m.postes, moi);
      if (!s) throw new Error("Vous n'avez pas encore de clé de secours : confirmez ce poste depuis un de vos postes déjà confirmés.");
      let privee: CryptoKey;
      try {
        privee = await ouvrirSecours(s.priveeChiffree, secret, moi.email);
      } catch {
        throw new Error("Ce n'est pas la bonne clé de secours. Vérifiez les 40 caractères (les tirets et les espaces ne comptent pas).");
      }
      const actions: unknown[][] = [];
      const ouvertes: [string, CryptoKey][] = [];
      for (const e of m.enveloppes.filter((x) => x.poste === s.id)) {
        const cv = contexteCle(e.conversation, e.version);
        const k = await ouvrirEnveloppe(e.contenu, privee, cv).catch(() => null);
        if (!k) continue;
        ouvertes.push([cv, k]);
        actions.push(["AddRecord", "Enveloppes", null, { Conversation: e.conversation, Version: e.version, Poste: poste.id, Contenu: await envelopper(k, poste.publique, cv) }]);
      }
      actions.push(["UpdateRecord", "ClesPostes", poste.id, { Etat: "confirme", ConfirmePar: "secours", ConfirmeLe: maintenant() }]);
      setCles((avant) => new Map([...avant, ...ouvertes]));
      await m.ecrireAvecSignal(actions);
      // Ce poste arrive : il connaît d'emblée tous les autres.
      memoriserConnus(postesFiables(m.postes, moi).map((p) => p.id));
    },
    direct,
    suivi,
    async demarrerDirect(c) {
      if (direct) await valeur.arreterDirect();
      const quand = maintenant();
      const ici = lireIci();
      const avant = new Set(m.messagesTchat.map((x) => x.id));
      await valeur.envoyer(c, { t: "repere", repere: ici, ici: true, direct: { actif: true, depuis: quand, le: quand } });
      dernierEnvoi.current = { cle: cleRepere(ici), le: Date.now() };
      // Le numéro du message vient de l'écriture : on le retrouve parmi les messages arrivés.
      const id = await new Promise<number | null>((ok) => {
        let n = 0;
        const t = window.setInterval(() => {
          const x = messagesRef.current.find((y) => !avant.has(y.id) && y.conversation === c.id && y.auteur.toLowerCase() === email.toLowerCase());
          if (x || ++n > 40) {
            window.clearInterval(t);
            ok(x?.id ?? null);
          }
        }, 100);
      });
      if (id) setDirect(id);
    },
    async arreterDirect() {
      const id = direct;
      setDirect(null);
      const x = m.messagesTchat.find((y) => y.id === id);
      const c = id ? contenus.get(id) : undefined;
      if (x && c?.t === "repere" && c.direct) await valeur.reecrire(x, { ...c, direct: { ...c.direct, actif: false, le: maintenant() } }).catch(() => undefined);
    },
    async suivre(x) {
      const c = m.conversations.find((y) => y.id === x.conversation);
      if (suivi && suivi !== x.id) await valeur.nePlusSuivre();
      setSuivi(x.id);
      if (c) await valeur.envoyer(c, { t: "suivi", cible: x.id, actif: true }).catch(() => undefined);
    },
    async nePlusSuivre(silencieux) {
      const id = suivi;
      setSuivi(null);
      const x = m.messagesTchat.find((y) => y.id === id);
      const c = x && m.conversations.find((y) => y.id === x.conversation);
      // Silencieux : le partage s'est arrêté de lui-même, inutile de le dire.
      if (c && id && !silencieux) await valeur.envoyer(c, { t: "suivi", cible: id, actif: false }).catch(() => undefined);
    },
    async recommencerPoste() {
      await oublierClePoste(email);
      preparations.delete(email.toLowerCase());
      essayees.current.clear();
      setPoste(null);
      setCles(new Map());
      window.location.reload();
    },
  };

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

/** Les postes d'un agent qui attendent d'être confirmés (pour l'avertir sur ses postes confirmés). */
export function usePostesEnAttente() {
  const m = useMagasin();
  return m.moi ? postesEnAttente(m.postes, m.moi) : [];
}
