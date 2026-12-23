/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-REDACTIONS — Version 0.104.0 : les messages en cours d'écriture, et leur départ.
 *
 * Un message s'écrit dans un onglet de la boîte mail ; quitter la page ne le perd pas. Il s'enregistre de lui-même
 * dans les « Brouillons » du serveur, donc aussi visible depuis Thunderbird. Au clic sur « Envoyer », il attend dix
 * secondes, le temps de se raviser ; le brouillon n'est effacé qu'une fois le message pris par le serveur : si le
 * logiciel se ferme entre-temps, rien n'est perdu.
 */
import { useSyncExternalStore } from "react";
import { htmlEnTexte } from "../../lib/courrielLu";
import { Compte, lirePersonnes, nomDe, objetNu, Personne, Resume } from "../../lib/mail";
import { ADRESSE, Citation, destinatairesReponse, enteteReponse, enteteTransfert, fabriquer, lireMailto, MessageSortant, nouvelIdentifiant, objetReponse, objetTransfert, PieceSortante, sansDoublons, texteCite, texteDe, texteVersHtml } from "../../lib/mailEcrire";
import { echeanceDans } from "../../lib/mailRegles";
import { empreinte } from "../../lib/mailSerie";
import { ajouterAttente, finirAttente } from "./regles";
import { mailDeposer, mailEnvoyer } from "../pont";
import { pourCiter } from "./assainir";
import { compteDe, Corps, demander, dire, dossierDuRole, ErreurMail, etatMail, fermerOnglet, lireComptes, lireErreur, lireMessage, marquer, nommerRedaction, ouvrirRedaction, phraseErreur, Repere } from "./magasin";

export interface Redaction {
  id: string;
  compte: string;
  a: Personne[];
  cc: Personne[];
  cci: Personne[];
  objet: string;
  html: string;
  /** Change quand le texte est remplacé de l'extérieur : l'éditeur le recharge alors. */
  tirage: number;
  signature: boolean;
  citation: Citation | null;
  pieces: PieceSortante[];
  important: boolean;
  enReponseA: string;
  references: string[];
  /** Le message auquel on répond, ou qu'on transfère : il sera marqué comme tel. */
  origine: (Repere & { geste: "repondu" | "transfere" }) | null;
  /** 0.105.0 : attendre une réponse, en jours ; 0 : non. */
  attendre: number;
  /** Une relance remplace l'attente du message d'avant. */
  relance: string;
  /** 0.106.0 : un message à chacun, au lieu d'un seul à tous. */
  separer: boolean;
  /** Le dossier de l'outil où garder une copie, après l'envoi. */
  garder: number;
  brouillon: { compte: string; dossier: string; identifiant: string } | null;
  /** Modifié depuis le dernier enregistrement. */
  modifie: boolean;
  enregistre: number | null;
  erreur: ErreurMail | null;
}

/** Un message parti, ou sur le point de partir. */
export interface Depart {
  redaction: Redaction;
  phase: "attente" | "envoi" | "parti" | "echec";
  /** L'heure du vrai envoi. */
  a: number;
  texte: string;
}

interface Etat {
  redactions: Record<string, Redaction>;
  departs: Depart[];
}
let etat: Etat = { redactions: {}, departs: [] };
const abonnes = new Set<() => void>();
function poser(p: Partial<Etat>) {
  etat = { ...etat, ...p };
  abonnes.forEach((f) => f());
}
const sAbonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};
export const useRedaction = (id: string): Redaction | undefined => useSyncExternalStore(sAbonner, () => etat.redactions[id]);
export const useDeparts = () => useSyncExternalStore(sAbonner, () => etat.departs);

// ------------------------------------------------------------------------------------------- Identités

/** Le nom affiché et la signature de chaque boîte, gardés sur le poste. */
export interface Identite {
  nom: string;
  signature: string;
}
const CLE_IDENTITES = "dpm-mail-identites";
const lireStockage = <T,>(cle: string, defaut: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(cle) ?? "null") as T | null) ?? defaut;
  } catch {
    return defaut;
  }
};
const ecrireStockage = (cle: string, v: unknown) => {
  try {
    localStorage.setItem(cle, JSON.stringify(v));
  } catch {
    /* vaut pour cette fois */
  }
};
let identites = lireStockage<Record<string, Identite>>(CLE_IDENTITES, {});
export const useIdentites = () => useSyncExternalStore(sAbonner, () => identites);
export function reglerIdentite(compte: string, i: Identite) {
  identites = { ...identites, [compte]: i };
  ecrireStockage(CLE_IDENTITES, identites);
  poser({});
}
/** Ce que l'outil sait de l'agent, pour une première signature. */
let auteur: { nom: string; adresse: string; signature: string } = { nom: "", adresse: "", signature: "" };
export const definirAuteur = (a: typeof auteur) => {
  auteur = a;
};
export function identiteDe(c: Compte | undefined): Identite {
  if (!c) return { nom: "", signature: "" };
  const nominative = c.adresse.toLowerCase() === auteur.adresse.toLowerCase();
  return identites[c.id] ?? { nom: nominative ? auteur.nom : c.nom, signature: auteur.signature };
}

// ------------------------------------------------------------------------------------------- Les contacts

const CLE_CONTACTS = "dpm-mail-contacts";
/** Ceux à qui l'agent a écrit, et combien de fois : ils passent devant dans les suggestions. */
let ecrits = lireStockage<Record<string, { nom: string; n: number }>>(CLE_CONTACTS, {});
export const contactsEcrits = () => ecrits;
function retenirContacts(l: Personne[]) {
  const suite = { ...ecrits };
  for (const p of l) {
    const cle = p.adresse.toLowerCase();
    suite[cle] = { nom: p.nom || suite[cle]?.nom || "", n: (suite[cle]?.n ?? 0) + 1 };
  }
  ecrits = Object.fromEntries(Object.entries(suite).sort((a, b) => b[1].n - a[1].n).slice(0, 300));
  ecrireStockage(CLE_CONTACTS, ecrits);
}

// ------------------------------------------------------------------------------------------- Ouvrir un message à écrire

let numero = 0;
const titreDe = (r: Pick<Redaction, "objet">) => r.objet.trim() || "Nouveau message";

/** Ouvre un onglet d'écriture. Sans compte précisé : celui qu'on est en train de lire. */
export function ecrire(p: Partial<Redaction> = {}): string {
  const e = etatMail();
  const utile = (id: string | undefined) => (id && compteDe(id) ? id : undefined);
  const id = `ecrire-${Date.now().toString(36)}-${++numero}`;
  const r: Redaction = {
    compte: utile(p.compte) ?? utile(e.ici?.compte) ?? e.comptes?.[0]?.id ?? "",
    a: [], cc: [], cci: [], objet: "", html: "", tirage: 0, signature: true, citation: null, pieces: [], important: false, enReponseA: "", references: [], origine: null, attendre: 0, relance: "", separer: false, garder: 0, brouillon: null, modifie: false, enregistre: null, erreur: null,
    ...p,
    id,
  };
  poser({ redactions: { ...etat.redactions, [id]: r } });
  ouvrirRedaction(id, r.compte, titreDe(r));
  return id;
}

const mesAdresses = () => (etatMail().comptes ?? []).map((c) => c.adresse).filter(Boolean);

function citer(genre: Citation["genre"], resume: Resume, corps: Corps): Citation {
  const { lu } = corps;
  return {
    genre,
    entete: genre === "reponse" ? enteteReponse(resume) : enteteTransfert(resume),
    html: lu.html ? pourCiter(lu.html) : texteCite(lu.texte),
    texte: lu.texte,
    images: lu.pieces.filter((x) => x.cid && x.enLigne).map((x) => ({ nom: x.nom, type: x.type, octets: x.octets, cid: x.cid })),
  };
}

/** §MAIL-REPONDRE-ONGLET — Répondre, répondre à tous ou transférer. La réponse part de la boîte qui a reçu le message. */
export function repondre(repere: Repere, resume: Resume, corps: Corps, geste: "repondre" | "tous" | "transferer"): string {
  const transfert = geste === "transferer";
  // Un onglet déjà ouvert pour le même geste se rouvre, au lieu d'en commencer un second.
  const genre = transfert ? "transfere" : "repondu";
  const deja = Object.values(etat.redactions).find((r) => r.origine?.geste === genre && r.origine.uid === repere.uid && r.origine.dossier === repere.dossier && r.origine.compte === repere.compte);
  if (deja && (transfert || (geste === "tous") === deja.cc.length > 0)) {
    ouvrirRedaction(deja.id, deja.compte, titreDe(deja));
    return deja.id;
  }
  const { a, cc } = transfert ? { a: [], cc: [] } : destinatairesReponse(resume, mesAdresses(), geste === "tous");
  return ecrire({
    compte: repere.compte, a, cc,
    objet: transfert ? objetTransfert(resume.objet) : objetReponse(resume.objet),
    citation: citer(transfert ? "transfert" : "reponse", resume, corps),
    // Un transfert emporte les pièces ; une réponse, non.
    pieces: transfert ? corps.lu.pieces.filter((x) => !x.enLigne).map((x) => ({ nom: x.nom, type: x.type, octets: x.octets })) : [],
    enReponseA: transfert ? "" : resume.messageId,
    references: transfert ? [] : [...resume.references, resume.messageId].filter(Boolean),
    origine: { compte: repere.compte, dossier: repere.dossier, generation: repere.generation, uid: repere.uid, geste: genre },
  });
}

/** §MAIL-BROUILLON-REPRENDRE — Rouvre un brouillon, écrit ici ou dans un autre logiciel. */
export function reprendre(repere: Repere, resume: Resume, corps: Corps) {
  const deja = Object.values(etat.redactions).find((r) => r.brouillon?.identifiant && r.brouillon.identifiant === resume.messageId);
  if (deja) return ouvrirRedaction(deja.id, deja.compte, titreDe(deja));
  const { lu, octets } = corps;
  const tete = new TextDecoder("latin1").decode(octets.subarray(0, 60_000)).split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, " ");
  const enReponseA = /^in-reply-to:\s*(<[^>]+>)/im.exec(tete)?.[1] ?? "";
  const enLigne = lu.pieces.filter((x) => x.cid && x.enLigne);
  let html = lu.html ? "" : texteVersHtml(lu.texte);
  let citation: Citation | null = null;
  let signature = false;
  if (lu.html) {
    const doc = new DOMParser().parseFromString(lu.html, "text/html");
    const mien = doc.querySelector(".dpm-texte");
    const cite = doc.querySelector(".dpm-citation");
    signature = Boolean(doc.querySelector(".dpm-signature"));
    if (mien) html = mien.innerHTML;
    else html = pourCiter(lu.html);
    if (mien && cite) {
      const transfert = cite.querySelector("#divRplyFwdMsg");
      const entete = transfert ?? cite.querySelector(".moz-cite-prefix");
      const corpsCite = transfert ? cite : cite.querySelector("blockquote");
      const titre = htmlEnTexte(entete?.innerHTML ?? "").trim();
      entete?.remove();
      citation = { genre: transfert ? "transfert" : "reponse", entete: titre, html: pourCiter(corpsCite?.innerHTML ?? "").replace(/^(\s*<br>)+/, ""), texte: htmlEnTexte(corpsCite?.innerHTML ?? "").trim(), images: enLigne.map((x) => ({ nom: x.nom, type: x.type, octets: x.octets, cid: x.cid })) };
    }
    // Les images du texte redeviennent visibles dans l'éditeur.
    for (const x of enLigne) {
      let s = "";
      for (let i = 0; i < x.octets.length; i += 0x8000) s += String.fromCharCode(...x.octets.subarray(i, i + 0x8000));
      html = html.split(`cid:${x.cid}`).join(`data:${x.type};base64,${btoa(s)}`);
    }
  }
  ecrire({
    compte: repere.compte, a: resume.a, cc: resume.cc, cci: lirePersonnes(/^bcc:(.*)$/im.exec(tete)?.[1] ?? ""), objet: resume.objet, html, citation, signature,
    pieces: lu.pieces.filter((x) => !x.enLigne).map((x) => ({ nom: x.nom, type: x.type, octets: x.octets })),
    enReponseA, references: resume.references, important: resume.important, enregistre: resume.date?.getTime() ?? null,
    brouillon: resume.messageId ? { compte: repere.compte, dossier: repere.dossier, identifiant: resume.messageId } : null,
  });
}

/** Depuis la liste ou un raccourci : le message se lit d'abord (il est le plus souvent déjà là). */
export async function repondreA(repere: Repere, resume: Resume, geste: "repondre" | "tous" | "transferer" | "reprendre") {
  try {
    const corps = await lireMessage(repere);
    if (geste === "reprendre") reprendre(repere, resume, corps);
    else repondre(repere, resume, corps, geste);
  } catch (e) {
    dire(`Le message n'a pas pu être ouvert : ${phraseErreur(lireErreur(e))}`, { erreur: true });
  }
}

/** Un lien « mailto: » de l'outil (annuaire, courriers, dossiers…) s'écrit ici. Faux : aucune boîte n'est reliée. */
export async function ecrireDepuisLien(href: string): Promise<boolean> {
  const comptes = etatMail().comptes ?? (await lireComptes().catch(() => []));
  if (!comptes.some((c) => c.mot_de_passe && c.envoi_hote)) return false;
  const l = lireMailto(href);
  const html = texteVersHtml(l.corps);
  ecrire({ a: l.a, cc: l.cc, cci: l.cci, objet: l.objet, html: l.corps ? html : "" });
  location.hash = "#/boite-mail";
  return true;
}

// ------------------------------------------------------------------------------------------- Modifier, enregistrer

const DELAI_BROUILLON_MS = 12_000;
const minuteurs = new Map<string, number>();

export function modifier(id: string, p: Partial<Redaction>) {
  const r = etat.redactions[id];
  if (!r) return;
  const n = { ...r, ...p, modifie: true, erreur: null };
  poser({ redactions: { ...etat.redactions, [id]: n } });
  if (titreDe(n) !== titreDe(r) || n.compte !== r.compte) nommerRedaction(id, n.compte, titreDe(n));
  window.clearTimeout(minuteurs.get(id));
  minuteurs.set(id, window.setTimeout(() => void enregistrer(id).catch(() => undefined), DELAI_BROUILLON_MS));
}
export const remplacerTexte = (id: string, html: string, p: Partial<Redaction> = {}) => modifier(id, { ...p, html, tirage: (etat.redactions[id]?.tirage ?? 0) + 1 });

function versMessage(r: Redaction): MessageSortant {
  const c = compteDe(r.compte);
  const i = identiteDe(c);
  return { de: { nom: i.nom, adresse: c?.adresse ?? "" }, a: r.a, cc: r.cc, cci: r.cci, objet: r.objet, html: r.html, signature: r.signature ? i.signature : "", citation: r.citation, pieces: r.pieces, enReponseA: r.enReponseA, references: r.references, important: r.important, messageId: nouvelIdentifiant(c?.adresse ?? ""), date: new Date() };
}
/** §MAIL-COMPOSER — Un message simple, sans onglet : un envoi en nombre en fabrique un par personne. */
export function composer(compte: string, x: { a: Personne; objet: string; html: string; pieces: PieceSortante[]; messageId: string }): Uint8Array {
  const c = compteDe(compte);
  return fabriquer({ de: { nom: identiteDe(c).nom, adresse: c?.adresse ?? "" }, a: [x.a], cc: [], cci: [], objet: x.objet, html: x.html, signature: "", citation: null, pieces: x.pieces, enReponseA: "", references: [], important: false, messageId: x.messageId, date: new Date() });
}
export const vide = (r: Redaction) => !texteDe(r.html) && !r.pieces.length && !(r.origine ? false : r.a.length + r.cc.length + r.cci.length || r.objet.trim());

const chaines = new Map<string, Promise<unknown>>();
/** Un enregistrement à la fois par message : le nouveau brouillon d'abord, puis l'ancien s'efface. */
export function enregistrer(id: string, force = false): Promise<void> {
  const p = (chaines.get(id) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const r = etat.redactions[id];
    if (!r || (!r.modifie && !force) || vide(r)) return;
    const d = dossierDuRole(r.compte, "brouillons");
    if (!d) return;
    const m = versMessage(r);
    // Ce qui se tape pendant l'enregistrement comptera pour le suivant.
    poser({ redactions: { ...etat.redactions, [id]: { ...r, modifie: false } } });
    try {
      await mailDeposer(r.compte, d.nom, fabriquer(m));
    } catch (e) {
      const x = etat.redactions[id];
      if (x) poser({ redactions: { ...etat.redactions, [id]: { ...x, modifie: true } } });
      throw e;
    }
    const x = etat.redactions[id];
    // Jeté pendant l'enregistrement : ce brouillon-là aussi doit partir.
    if (!x) return void (await effacerBrouillon({ compte: r.compte, dossier: d.nom, identifiant: m.messageId }));
    poser({ redactions: { ...etat.redactions, [id]: { ...x, brouillon: { compte: r.compte, dossier: d.nom, identifiant: m.messageId }, enregistre: Date.now() } } });
    if (r.brouillon) await effacerBrouillon(r.brouillon);
  });
  chaines.set(id, p);
  return p;
}
const effacerBrouillon = (b: NonNullable<Redaction["brouillon"]>) => demander(b.compte, { quoi: "effacer-brouillon", dossier: b.dossier, identifiant: b.identifiant }).then(() => undefined, () => undefined);

function retirer(id: string) {
  window.clearTimeout(minuteurs.get(id));
  minuteurs.delete(id);
  const { [id]: _, ...reste } = etat.redactions;
  poser({ redactions: reste });
  fermerOnglet(id);
}

/** Ferme un onglet d'écriture : le message reste dans les Brouillons, s'il y a de quoi le garder. */
export async function fermerRedaction(id: string) {
  const r = etat.redactions[id];
  if (!r) return fermerOnglet(id);
  if (vide(r) || (!r.modifie && !r.brouillon)) {
    if (r.brouillon) void effacerBrouillon(r.brouillon);
    return retirer(id);
  }
  try {
    await enregistrer(id);
    if (!etat.redactions[id]?.brouillon) throw new Error("cette boîte n'a pas de dossier « Brouillons »");
    const garde = etat.redactions[id];
    retirer(id);
    dire("Brouillon enregistré", { action: { libelle: "Rouvrir", faire: () => rouvrir(garde) } });
  } catch (e) {
    // Jamais de fermeture qui perdrait le texte.
    dire(`Le brouillon n'a pas pu être enregistré : je garde l'onglet ouvert. ${phraseErreur(lireErreur(e))}`, { erreur: true });
  }
}
/** Ferme un onglet, qu'on y lise ou qu'on y écrive. */
export const fermer = (o: { id: string; redaction?: string }) => (o.redaction ? void fermerRedaction(o.redaction) : fermerOnglet(o.id));
function rouvrir(r: Redaction, erreur: ErreurMail | null = null) {
  poser({ redactions: { ...etat.redactions, [r.id]: { ...r, tirage: r.tirage + 1, erreur } } });
  // Après un échec, l'onglet revient sans prendre la place de ce qu'on fait : l'annonce y mène.
  ouvrirRedaction(r.id, r.compte, titreDe(r), !erreur);
}

/** Jette le message et son brouillon ; l'annonce permet de le retrouver. */
export function jeter(id: string) {
  const r = etat.redactions[id];
  if (!r) return;
  retirer(id);
  void (chaines.get(id) ?? Promise.resolve()).catch(() => undefined).then(() => r.brouillon && effacerBrouillon(r.brouillon));
  if (!vide(r)) dire("Message supprimé", { annuler: () => rouvrir({ ...r, brouillon: null, modifie: true }) });
}

// ------------------------------------------------------------------------------------------- Envoyer

export const DELAI_ENVOI_MS = 10_000;
const attentes = new Map<string, { minuteur: number; apres?: (message: File) => Promise<void> }>();
const poserDepart = (id: string, p: Partial<Depart>) => poser({ departs: etat.departs.map((d) => (d.redaction.id === id ? { ...d, ...p } : d)) });
export const oublierDepart = (id: string) => poser({ departs: etat.departs.filter((d) => d.redaction.id !== id) });

/** Les adresses qui empêchent l'envoi : mal écrites. */
export const illisibles = (r: Redaction) => [...r.a, ...r.cc, ...r.cci].filter((p) => !ADRESSE.test(p.adresse));

/** §MAIL-ENVOYER — Le message part dans dix secondes, sauf si l'agent se ravise. « apres » reçoit le message envoyé (la copie pour un dossier). */
export function envoyer(id: string, apres?: (message: File) => Promise<void>) {
  const r = etat.redactions[id];
  if (!r) return;
  const nombre = sansDoublons([...r.a, ...r.cc, ...r.cci]).length;
  const texte = nombre === 1 ? nomDe([...r.a, ...r.cc, ...r.cci][0]) : `${nombre} destinataires`;
  // Le brouillon, d'abord : si le logiciel se ferme pendant l'attente, le message y sera.
  void enregistrer(id).catch(() => undefined);
  window.clearTimeout(minuteurs.get(id));
  fermerOnglet(id);
  poser({ departs: [...etat.departs.filter((d) => d.redaction.id !== id), { redaction: r, phase: "attente", a: Date.now() + DELAI_ENVOI_MS, texte }] });
  attentes.set(id, { minuteur: window.setTimeout(() => void partir(id, apres), DELAI_ENVOI_MS), apres });
}

/**
 * §MAIL-SEPARER — Un message à chacun, champs remplis. L'onglet se ferme ; s'il reste des personnes à qui rien n'est
 * parti (arrêt, adresse refusée), il revient avec elles seules.
 */
export function envoyerSepares(id: string, remplir: (p: Personne, t: string, html: boolean) => string, lancer: (titre: string, compte: string, l: { cle: string; nom: string; adresse: string; empreinte: string; fabriquer: () => Promise<{ octets: Uint8Array; messageId: string }> }[], s: { parti: (cle: string, messageId: string) => void; fini: (restants: string[]) => void }) => void) {
  const r = etat.redactions[id];
  if (!r) return;
  const vers = sansDoublons(r.a);
  void enregistrer(id).catch(() => undefined);
  window.clearTimeout(minuteurs.get(id));
  fermerOnglet(id);
  lancer(titreDe(r), r.compte, vers.map((p) => {
    const objet = remplir(p, r.objet, false);
    const html = remplir(p, r.html, true);
    return { cle: p.adresse, nom: nomDe(p), adresse: p.adresse, empreinte: empreinte(p.adresse, objet, html), fabriquer: async () => {
      const m = versMessage({ ...r, a: [p], objet, html });
      return { octets: fabriquer(m), messageId: m.messageId };
    } };
  }), {
    parti: (cle, messageId) => {
      const p = vers.filter((x) => x.adresse === cle);
      retenirContacts(p);
      if (r.attendre) ajouterAttente({ id: messageId, compte: r.compte, a: p, objet: r.objet, references: r.references, envoye: Date.now(), echeance: echeanceDans(r.attendre, Date.now()), dite: false });
    },
    fini: (restants) => {
      const x = etat.redactions[id] ?? r;
      if (restants.length) return rouvrir({ ...x, a: vers.filter((p) => restants.includes(p.adresse)), modifie: true });
      void (chaines.get(id) ?? Promise.resolve()).catch(() => undefined).then(() => {
        const brouillon = etat.redactions[id]?.brouillon ?? r.brouillon;
        retirer(id);
        if (brouillon) void effacerBrouillon(brouillon);
      });
    },
  });
}

/** Se raviser : l'onglet revient tel qu'il était. */
export function annulerEnvoi(id: string) {
  const d = etat.departs.find((x) => x.redaction.id === id);
  if (!d || d.phase !== "attente") return;
  window.clearTimeout(attentes.get(id)?.minuteur);
  oublierDepart(id);
  rouvrir(etat.redactions[id] ?? d.redaction);
}
/** Ne pas attendre les dix secondes. */
export function partirMaintenant(id: string) {
  const d = etat.departs.find((x) => x.redaction.id === id);
  if (d?.phase !== "attente") return;
  window.clearTimeout(attentes.get(id)?.minuteur);
  void partir(id, attentes.get(id)?.apres);
}

async function partir(id: string, apres?: (message: File) => Promise<void>) {
  const r = etat.redactions[id];
  if (!r) return;
  poserDepart(id, { phase: "envoi" });
  await (chaines.get(id) ?? Promise.resolve()).catch(() => undefined);
  const m = versMessage(r);
  const octets = fabriquer(m);
  const vers = sansDoublons([...r.a, ...r.cc, ...r.cci]);
  let copie: boolean;
  try {
    copie = await mailEnvoyer(r.compte, vers.map((p) => p.adresse), dossierDuRole(r.compte, "envoyes")?.nom ?? "", octets);
  } catch (e) {
    const x = lireErreur(e);
    // Le refus vient ici du serveur d'envoi : la lecture, elle, marche avec ce même mot de passe.
    const erreur = x.code === "refus" ? { code: "serveur-envoi", message: x.message } : x;
    poserDepart(id, { phase: "echec", texte: phraseEnvoi(erreur), redaction: { ...r, erreur } });
    rouvrir(etat.redactions[id] ?? r, erreur);
    return;
  }
  // Parti. La suite est du rangement : un échec se dit, sans jamais faire croire que le message n'est pas parti.
  const brouillon = etat.redactions[id]?.brouillon ?? r.brouillon;
  retirer(id);
  if (brouillon) void effacerBrouillon(brouillon);
  retenirContacts(vers);
  if (r.relance) finirAttente(r.relance, false);
  if (r.attendre) ajouterAttente({ id: m.messageId, compte: r.compte, a: r.a.length ? r.a : vers, objet: r.objet, references: r.references, envoye: Date.now(), echeance: echeanceDans(r.attendre, Date.now()), dite: false });
  if (r.origine) void marquer(r.origine, r.origine.generation, [r.origine.uid], r.origine.geste, true);
  let reste = copie ? "" : "Sa copie n'a pas pu être rangée dans « Envoyés ».";
  if (apres) {
    const nom = `${(objetNu(r.objet) || "Courriel").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 90)}.eml`;
    await apres(new File([new Uint8Array(octets)], nom, { type: "message/rfc822" })).catch((e: Error) => {
      reste = `${reste} La copie pour le dossier n'a pas pu être jointe : ${e.message}`.trim();
    });
  }
  poserDepart(id, { phase: "parti", ...(reste ? { texte: reste } : {}) });
  window.setTimeout(() => oublierDepart(id), reste ? 15_000 : 4_000);
}

export const phraseEnvoi = (e: ErreurMail) => (e.code === "serveur-envoi" ? "Le serveur d'envoi a refusé l'identifiant ou le mot de passe de cette boîte." : e.code === "reseau" ? "Le serveur d'envoi ne répond pas. Rien n'est parti." : phraseErreur(e));
