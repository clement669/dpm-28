/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-SERIE — Version 0.106.0 : envoyer un message à chacun, l'un après l'autre. Dix secondes pour se raviser,
 * puis un message toutes les quelques secondes ; on peut suspendre, reprendre, arrêter, et changer de page. Une
 * adresse refusée est mise de côté ; une panne suspend tout. Un message parti n'est jamais renvoyé de lui-même :
 * ce qui est parti se note aussitôt sur le poste, même si le logiciel se ferme au milieu.
 */
import { useSyncExternalStore } from "react";
import { compteDe, chargerDossiers, dossierDuRole, lireErreur } from "./magasin";
import { DELAI_ENVOI_MS, phraseEnvoi } from "./redactions";
import { PAUSE_SERIE_MS } from "../../lib/mailSerie";
import { mailEnvoyer } from "../pont";

export interface MessageSerie {
  cle: string;
  nom: string;
  adresse: string;
  /** §MAIL-SERIE-LOGIQUE : reconnaît le même message d'une fois sur l'autre. */
  empreinte: string;
  /** Au dernier moment : une lettre en PDF ne se fabrique que pour partir. */
  fabriquer: () => Promise<{ octets: Uint8Array; messageId: string }>;
}
export interface Serie {
  id: string;
  titre: string;
  compte: string;
  messages: MessageSerie[];
  phase: "attente" | "envoi" | "pause" | "fini";
  /** L'heure du premier envoi. */
  a: number;
  faits: string[];
  echecs: { cle: string; nom: string; raison: string; incertain: boolean }[];
  /** Pourquoi c'est suspendu ; vide : l'agent l'a voulu. */
  raison: string;
}
interface Suites {
  /** Après chaque message parti. Un échec ici ne change rien à l'envoi : il s'ajoute aux remarques. */
  parti?: (cle: string, messageId: string) => Promise<void> | void;
  /** À la fin, ou à l'arrêt : ceux à qui rien n'est parti. */
  fini?: (restants: string[]) => void;
}

let series: Serie[] = [];
const suites = new Map<string, Suites>();
const minuteurs = new Map<string, number>();
const abonnes = new Set<() => void>();
const poser = (l: Serie[]) => {
  series = l;
  abonnes.forEach((f) => f());
};
const changer = (id: string, p: Partial<Serie>) => poser(series.map((s) => (s.id === id ? { ...s, ...p } : s)));
const serieDe = (id: string) => series.find((s) => s.id === id);
export const useSeries = () => useSyncExternalStore((f) => { abonnes.add(f); return () => void abonnes.delete(f); }, () => series);

// ------------------------------------------------------------------------------------------- Ce qui est déjà parti

const CLE_JOURNAL = "dpm-mail-series";
const GARDE_MS = 3 * 86_400_000;
const lireJournal = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(CLE_JOURNAL) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};
function noter(empreinte: string) {
  const limite = Date.now() - GARDE_MS;
  try {
    localStorage.setItem(CLE_JOURNAL, JSON.stringify({ ...Object.fromEntries(Object.entries(lireJournal()).filter(([, t]) => t > limite)), [empreinte]: Date.now() }));
  } catch {
    /* le suivi en mémoire suffit tant que le logiciel est ouvert */
  }
}
/** Ces messages-là sont déjà partis d'ici depuis moins de trois jours. */
export function dejaPartis(l: Pick<MessageSerie, "empreinte" | "cle">[]): Set<string> {
  const j = lireJournal();
  const limite = Date.now() - GARDE_MS;
  return new Set(l.filter((m) => (j[m.empreinte] ?? 0) > limite).map((m) => m.cle));
}

// ------------------------------------------------------------------------------------------- Envoyer

let numero = 0;
export function lancerSerie(titre: string, compte: string, messages: MessageSerie[], s: Suites = {}): string {
  const id = `serie-${Date.now().toString(36)}-${++numero}`;
  suites.set(id, s);
  poser([...series, { id, titre, compte, messages, phase: "attente", a: Date.now() + DELAI_ENVOI_MS, faits: [], echecs: [], raison: "" }]);
  minuteurs.set(id, window.setTimeout(() => void derouler(id), DELAI_ENVOI_MS));
  return id;
}

const restants = (s: Serie) => s.messages.filter((m) => !s.faits.includes(m.cle) && !s.echecs.some((e) => e.cle === m.cle));
const enRoute = new Set<string>();
/** À arrêter dès que le message en route aura abouti : on saura alors s'il est parti. */
const arrets = new Set<string>();

async function derouler(id: string) {
  // Reprendre pendant que le dernier message d'avant la pause part encore ne doit pas ouvrir une seconde file.
  if (enRoute.has(id)) return;
  enRoute.add(id);
  changer(id, { phase: "envoi", raison: "" });
  try {
    for (;;) {
      const s = serieDe(id);
      if (!s || s.phase !== "envoi") return;
      const m = restants(s)[0];
      if (!m) return finir(id);
      const suspendre = (raison: string) => {
        if (serieDe(id)?.phase === "envoi") changer(id, { phase: "pause", raison });
      };
      let messageId = "";
      try {
        if (!compteDe(s.compte)) return suspendre("Cette boîte n'est plus reliée à l'outil.");
        const x = await m.fabriquer();
        messageId = x.messageId;
        // Arrêté pendant qu'une lettre se fabriquait : elle ne part pas.
        if (serieDe(id)?.phase !== "envoi") return;
        await chargerDossiers(s.compte).catch(() => undefined);
        await mailEnvoyer(s.compte, [m.adresse], dossierDuRole(s.compte, "envoyes")?.nom ?? "", x.octets);
      } catch (e) {
        const x = lireErreur(e);
        const erreur = x.code === "refus" ? { code: "serveur-envoi", message: x.message } : x;
        const ici = serieDe(id);
        if (!ici) return;
        // Propre à ce message : les autres peuvent partir. Un envoi douteux ne se retente pas.
        if (["destinataire", "taille", "incertain"].includes(x.code) || (!messageId && !x.code)) {
          const raison = x.code === "destinataire" ? "adresse refusée par le serveur" : x.code === "taille" ? "message trop lourd" : x.code === "incertain" ? "peut-être parti : la connexion a lâché au moment de l'envoi" : `préparation impossible (${x.message})`;
          changer(id, { echecs: [...ici.echecs, { cle: m.cle, nom: m.nom, raison, incertain: x.code === "incertain" }] });
          if (x.code === "incertain") noter(m.empreinte);
          await pause();
          continue;
        }
        return suspendre(phraseEnvoi(erreur));
      }
      noter(m.empreinte);
      changer(id, { faits: [...(serieDe(id)?.faits ?? []), m.cle] });
      try {
        await suites.get(id)?.parti?.(m.cle, messageId);
      } catch {
        /* parti quand même ; le suivi de l'écran se complètera à la main */
      }
      const apres = serieDe(id);
      if (apres && restants(apres).length) await pause();
    }
  } finally {
    enRoute.delete(id);
    if (arrets.delete(id) && serieDe(id)?.phase !== "fini") finir(id);
    // Repris pendant que la file se refermait.
    if (serieDe(id)?.phase === "envoi") void derouler(id);
  }
}
const pause = () => new Promise((r) => window.setTimeout(r, PAUSE_SERIE_MS));

function finir(id: string) {
  const s = serieDe(id);
  if (!s) return;
  changer(id, { phase: "fini" });
  // Un envoi incertain n'est pas « à refaire » : l'agent vérifie d'abord.
  suites.get(id)?.fini?.([...restants(s).map((m) => m.cle), ...s.echecs.filter((e) => !e.incertain).map((e) => e.cle)]);
  suites.delete(id);
  if (!s.echecs.length) window.setTimeout(() => oublierSerie(id), 8_000);
}

export const suspendreSerie = (id: string) => changer(id, { phase: "pause", raison: "" });
export function reprendreSerie(id: string) {
  changer(id, { phase: "envoi", raison: "" });
  void derouler(id);
}
/** Arrête tout : ce qui est parti l'est, le reste ne partira pas. */
export function arreterSerie(id: string) {
  window.clearTimeout(minuteurs.get(id));
  const s = serieDe(id);
  if (!s || s.phase === "fini") return;
  if (enRoute.has(id)) {
    arrets.add(id);
    return changer(id, { phase: "pause", raison: "Arrêt après le message en route…" });
  }
  finir(id);
  if (!s.faits.length && !s.echecs.length) oublierSerie(id);
}
export const oublierSerie = (id: string) => poser(series.filter((s) => s.id !== id));
