/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-FILTRER — Version 0.105.0 : les filtres et les réponses attendues, gardés sur le poste et appliqués à la
 * relève par la fenêtre principale. Un repère par boîte dit jusqu'où j'ai déjà trié : ce qui est arrivé logiciel
 * fermé se trie au lancement suivant, et un message trié puis ramené dans la réception n'en repart pas.
 */
import { useSyncExternalStore } from "react";
import { Compte, Resume } from "../../lib/mail";
import { Attente, complete, conditionsPour, correspond, quiAttendu, Regle, repondues, trier } from "../../lib/mailRegles";
import { estPrincipale } from "../fenetres";
import { notifierWindows } from "../pont";
import { ouvrirFiltre } from "./gestes";
import { brancher, chargerListe, cleLieu, demander, dire, dossierDuRole, etatMail, Lieu, ramener, recompter } from "./magasin";

function rangement<T>(cle: string, defaut: T) {
  const relire = (): T => {
    try {
      return (JSON.parse(localStorage.getItem(cle) ?? "null") as T | null) ?? defaut;
    } catch {
      return defaut;
    }
  };
  let valeur = relire();
  const abonnes = new Set<() => void>();
  // Une autre fenêtre du logiciel a changé la valeur.
  if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === cle) { valeur = relire(); abonnes.forEach((f) => f()); } });
  return {
    lire: () => valeur,
    poser(v: T) {
      valeur = v;
      try {
        localStorage.setItem(cle, JSON.stringify(v));
      } catch {
        /* vaut pour cette fois */
      }
      abonnes.forEach((f) => f());
    },
    suivre: (f: () => void) => {
      abonnes.add(f);
      return () => void abonnes.delete(f);
    },
  };
}
const utiliser = <T,>(r: ReturnType<typeof rangement<T>>) => useSyncExternalStore(r.suivre, r.lire);

const regles = rangement<Regle[]>("dpm-mail-filtres", []);
const attentes = rangement<Attente[]>("dpm-mail-attentes", []);
const teintes = rangement<Record<string, string>>("dpm-mail-teintes", {});
const reperes = rangement<Record<string, { generation: number; suivant: number }>>("dpm-mail-reperes", {});
/** Les derniers messages triés : « Annuler » les ramène dans la réception, ils n'en repartent pas. */
const tries = rangement<string[]>("dpm-mail-tries", []);
const habitudes = rangement<Record<string, number>>("dpm-mail-habitudes", {});

// ------------------------------------------------------------------------------------------- La couleur des dossiers

export const useTeintes = () => utiliser(teintes);
export function teinter(lieu: Lieu, teinte: string) {
  const { [cleLieu(lieu)]: _, ...reste } = teintes.lire();
  teintes.poser(teinte ? { ...reste, [cleLieu(lieu)]: teinte } : reste);
}

// ------------------------------------------------------------------------------------------- Les filtres

export const useRegles = () => utiliser(regles);
export const nouvelleRegle = (compte: string, m?: Pick<Resume, "de" | "objet">, vers = ""): Regle => ({ id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, compte, active: true, si: m ? conditionsPour(m) : [{ champ: "de", texte: "" }], vers, lu: false, suivi: false });
export function garderRegle(r: Regle) {
  const l = regles.lire();
  regles.poser(l.some((x) => x.id === r.id) ? l.map((x) => (x.id === r.id ? r : x)) : [...l, r]);
}
export function oublierRegle(id: string) {
  const l = regles.lire();
  regles.poser(l.filter((x) => x.id !== id));
  dire("Filtre supprimé", { annuler: () => regles.poser(l) });
}

/** Applique des filtres à des messages d'un dossier ; rend le nombre de messages touchés. */
export async function appliquer(lieu: Lieu, generation: number, messages: Resume[], l: Regle[]): Promise<number> {
  let n = 0;
  const partis: { vers: string; identifiants: string[] }[] = [];
  for (const { regle: r, messages: vises } of trier(l, lieu.compte, messages)) {
    const vers = r.vers ? etatMail().dossiers[lieu.compte]?.find((d) => d.nom === r.vers && d.ouvrable) : undefined;
    // Le dossier a été renommé ou supprimé ailleurs : je laisse le message en vue plutôt que de deviner.
    if (r.vers && !vers) continue;
    const uids = vises.map((m) => m.uid);
    for (const [drapeau, oui] of [["lu", r.lu], ["suivi", r.suivi]] as const) if (oui) await demander(lieu.compte, { quoi: "marquer", dossier: lieu.dossier, generation, uids, drapeau, oui: true });
    if (vers && vers.nom !== lieu.dossier) {
      await demander(lieu.compte, { quoi: "deplacer", dossier: lieu.dossier, generation, uids, vers: vers.nom });
      partis.push({ vers: vers.nom, identifiants: vises.map((m) => m.messageId).filter(Boolean) });
    }
    n += uids.length;
    tries.poser([...vises.map((m) => m.messageId).filter(Boolean), ...tries.lire()].slice(0, 500));
  }
  if (n) {
    recompter(lieu.compte, [lieu.dossier, ...partis.map((p) => p.vers)]);
    const titres = [...new Set(partis.map((p) => etatMail().dossiers[lieu.compte]?.find((d) => d.nom === p.vers)?.titre))];
    dire(`${n} message${n > 1 ? "s" : ""} trié${n > 1 ? "s" : ""} par vos filtres${titres.length === 1 ? ` dans « ${titres[0]} »` : ""}`, partis.length === 1 && partis[0].identifiants.length === n ? { annuler: () => void ramener(lieu, { nom: partis[0].vers }, partis[0].identifiants) } : {});
  }
  return n;
}

/** Après chaque relève d'une réception : ce qui est arrivé depuis mon repère se trie, et peut répondre à une attente. */
async function apresReleve(c: Compte, lieu: Lieu, suivant: number) {
  if (!estPrincipale()) return;
  const cle = cleLieu(lieu);
  const repere = reperes.lire()[c.id];
  const avancer = (generation: number) => reperes.poser({ ...reperes.lire(), [c.id]: { generation, suivant } });
  const utiles = regles.lire().filter((r) => r.active && r.compte === c.id && complete(r));
  if (repere && repere.suivant === suivant) return;
  // Rien à trier, ou un premier passage : je note seulement où j'en suis.
  if (!repere || suivant < repere.suivant || (!utiles.length && !attentes.lire().length)) return avancer(etatMail().listes[cle]?.generation ?? repere?.generation ?? 0);
  while (etatMail().listes[cle]?.charge) await new Promise((r) => window.setTimeout(r, 200));
  await chargerListe(lieu);
  // Au retour de congés, les nouveaux messages tiennent sur plusieurs pages.
  for (let i = 0; i < 15; i++) {
    const l = etatMail().listes[cle];
    if (!l || l.fin || l.messages.some((m) => m.uid < repere.suivant)) break;
    await chargerListe(lieu, true);
  }
  const l = etatMail().listes[cle];
  if (!l) return;
  // Le serveur a renuméroté le dossier : mon repère ne vaut plus rien.
  if (repere.generation && l.generation !== repere.generation) return avancer(l.generation);
  const nouveaux = l.messages.filter((m) => m.uid >= repere.suivant);
  const venues = repondues(attentes.lire(), nouveaux, (etatMail().comptes ?? []).map((x) => x.adresse));
  if (venues.size) attentes.poser(attentes.lire().filter((a) => !venues.has(a.id)));
  const deja = new Set(tries.lire());
  await appliquer(lieu, l.generation, nouveaux.filter((m) => !deja.has(m.messageId)), utiles);
  avancer(l.generation);
}

const ASSEZ = 3;
/** Trois fois le même rangement à la main : je propose d'en faire un filtre. */
function apresRangement(lieu: Lieu, messages: Resume[], vers: string) {
  if (dossierDuRole(lieu.compte, "reception")?.nom !== lieu.dossier || !messages.length) return undefined;
  const [premier] = messages;
  const si = conditionsPour(premier);
  if (!si[0].texte || !messages.every((m) => correspond({ si }, m)) || regles.lire().some((r) => r.compte === lieu.compte && correspond(r, premier))) return undefined;
  const cle = `${lieu.compte}|${si[0].texte.toLowerCase()}|${vers}`;
  const n = (habitudes.lire()[cle] ?? 0) + 1;
  habitudes.poser(Object.fromEntries([[cle, n], ...Object.entries(habitudes.lire()).filter(([k]) => k !== cle)].slice(0, 200)) as Record<string, number>);
  return n >= ASSEZ ? { libelle: "Toujours ranger ici", faire: () => ouvrirFiltre({ ...nouvelleRegle(lieu.compte, premier, vers) }) } : undefined;
}
brancher({ releve: apresReleve, rangement: apresRangement });

// ------------------------------------------------------------------------------------------- Les réponses attendues

export const useAttentes = () => utiliser(attentes);
export const ajouterAttente = (a: Attente) => attentes.poser([...attentes.lire().filter((x) => x.id !== a.id), a]);
export function finirAttente(id: string, annoncer = true) {
  const l = attentes.lire();
  attentes.poser(l.filter((a) => a.id !== id));
  if (annoncer) dire("Vous n'attendez plus cette réponse", { annuler: () => attentes.poser(l) });
}
export const repousser = (id: string, echeance: number) => attentes.poser(attentes.lire().map((a) => (a.id === id ? { ...a, echeance, dite: false } : a)));

/** Prévient une fois, par Windows, des réponses qui tardent. */
export function rappelerAttentes(prevenir: boolean) {
  const tard = attentes.lire().filter((a) => !a.dite && a.echeance <= Date.now());
  if (!tard.length || !prevenir) return;
  attentes.poser(attentes.lire().map((a) => (tard.some((t) => t.id === a.id) ? { ...a, dite: true } : a)));
  void notifierWindows(tard.length > 1 ? `${tard.length} réponses se font attendre` : `Sans réponse de ${quiAttendu(tard[0])}`, tard.slice(0, 3).map((a) => a.objet || "(sans objet)").join(", ")).catch(() => undefined);
}
