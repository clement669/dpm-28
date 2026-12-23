/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-MAGASIN — Version 0.103.0 : la mémoire de la boîte mail, dans une fenêtre du logiciel.
 *
 * Les écrans lisent cet état (useMail) et appellent les fonctions de ce fichier ; eux ne parlent jamais au
 * serveur. L'état vit hors des écrans : quitter la boîte mail pour un dossier et y revenir la retrouve telle
 * quelle, avec ses onglets, la recherche et le message ouvert.
 *
 * Trois principes :
 *  - un geste se voit tout de suite (lu, suivi, classé), puis part au serveur ; s'il échoue, l'écran revient en
 *    arrière et le dit ;
 *  - les courriels ne sont gardés qu'en mémoire : rien n'est écrit sur le disque, rien ne va dans Grist ;
 *  - une seule fenêtre, la principale, relève le courrier et prévient Windows ; les autres l'écoutent.
 */
import { useSyncExternalStore } from "react";
import { CourrielLu, lireCourriel } from "../../lib/courrielLu";
import { arbreDossiers, Compte, DossierMail, EntreeBrute, lireResume, nomDe, parDate, Resume } from "../../lib/mail";
import { ChangementMail, ecouter, emettre, mailComptes, mailMessage, mailOperation, notifierWindows } from "../pont";

export type Filtre = "" | "non-lus" | "suivis";
export interface Lieu {
  compte: string;
  dossier: string;
}
/** Un message, désigné sans ambiguïté. */
export interface Repere extends Lieu {
  generation: number;
  uid: number;
}
export interface ErreurMail {
  code: string;
  message: string;
}
export interface Liste {
  generation: number;
  total: number;
  messages: Resume[];
  /** Tout le dossier est chargé. */
  fin: boolean;
  charge: boolean;
  erreur: ErreurMail | null;
}
export interface Onglet extends Repere {
  id: string;
  objet: string;
  /** 0.104.0 : un message en cours d'écriture (§MAIL-REDACTIONS), et non un message reçu. */
  redaction?: string;
  /** Gardé avec l'onglet : la liste d'où il vient peut avoir changé. */
  resume?: Resume;
}
export interface Annonce {
  texte: string;
  erreur?: boolean;
  annuler?: () => void;
  action?: { libelle: string; faire: () => void };
  cle: number;
}
export interface EtatMail {
  /** Null tant que les comptes ne sont pas lus. */
  comptes: Compte[] | null;
  /** L'état de chaque compte : connecté, en route, ou en échec. */
  connexions: Record<string, { phase: "connexion" | "pret" | "echec"; erreur?: ErreurMail }>;
  dossiers: Record<string, DossierMail[]>;
  compteurs: Record<string, { total: number; nonLus: number }>;
  listes: Record<string, Liste>;
  ici: Lieu | null;
  filtre: Filtre;
  texte: string;
  /** Le résultat d'une recherche ou d'un filtre : il remplace la liste du dossier. */
  resultat: (Liste & { cle: string; trouves: number }) | null;
  choisi: number | null;
  coches: ReadonlySet<number>;
  onglets: Onglet[];
  /** Vide : la liste. */
  actif: string;
  annonce: Annonce | null;
  /** L'heure de la dernière relève réussie. */
  releve: number | null;
}

let etat: EtatMail = { comptes: null, connexions: {}, dossiers: {}, compteurs: {}, listes: {}, ici: null, filtre: "", texte: "", resultat: null, choisi: null, coches: new Set(), onglets: [], actif: "", annonce: null, releve: null };
const abonnes = new Set<() => void>();
const lire = () => etat;
function poser(p: Partial<EtatMail>) {
  etat = { ...etat, ...p };
  abonnes.forEach((f) => f());
}
const sAbonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};
export const useMail = () => useSyncExternalStore(sAbonner, lire);

export const cleLieu = (l: Lieu) => `${l.compte}/${l.dossier}`;
export const memeRepere = (a: Repere, b: Repere) => a.uid > 0 && a.compte === b.compte && a.dossier === b.dossier && a.generation === b.generation && a.uid === b.uid;
const PAGE = 60;

/** « [reseau] le serveur… » → un code et un message (§POSTE-BOITE-MAIL-SESSION). */
export function lireErreur(e: unknown): ErreurMail {
  const t = e instanceof Error ? e.message : String(e);
  const m = /^\[([a-z]+)\]\s*([\s\S]*)$/.exec(t);
  return m ? { code: m[1], message: m[2] } : { code: "", message: t };
}
/** Une phrase pour l'agent ; le détail technique reste disponible à côté. */
export function phraseErreur(e: ErreurMail): string {
  switch (e.code) {
    case "refus":
      return "Le serveur a refusé l'identifiant ou le mot de passe. Je n'ai essayé qu'une fois : retapez le mot de passe.";
    case "secret":
      return "Il manque le mot de passe de cette boîte.";
    case "reseau":
      return "Le serveur de courriel ne répond pas pour l'instant.";
    case "certificat":
      return "La connexion chiffrée n'a pas pu s'établir : votre mot de passe n'est pas parti.";
    case "generation":
      return "Le serveur a réorganisé ce dossier : je l'ai relu, recommencez.";
    case "absent":
      return "Ce message n'est plus dans ce dossier : il a été déplacé ou supprimé depuis un autre appareil.";
    case "destinataire":
      return `Le serveur d'envoi refuse l'adresse ${/[^\s<>]+@[^\s<>]+/.exec(e.message)?.[0] ?? "d'un destinataire"}. Rien n'est parti ; corrigez-la, puis renvoyez.`;
    case "taille":
      return `Le message est trop lourd pour le serveur d'envoi${/^\d+$/.test(e.message) ? ` (${Math.floor(Number(e.message) / 1.37 / 1048576)} Mo de pièces au plus)` : ""}. Allégez les pièces, ou joignez un lien.`;
    case "incertain":
      return "La connexion a lâché au moment de l'envoi : le message est peut-être parti. Vérifiez auprès d'un destinataire avant de le renvoyer.";
    case "accents":
      return "Le serveur ne sait pas chercher ce mot accentué : essayez une partie du mot sans accent.";
    default:
      return "Le serveur de courriel a refusé cette demande.";
  }
}

let numeroAnnonce = 0;
export function dire(texte: string, plus: Omit<Annonce, "texte" | "cle"> = {}) {
  poser({ annonce: { texte, ...plus, cle: ++numeroAnnonce } });
}
export const taire = () => poser({ annonce: null });

/** Une demande au serveur, qui tient à jour l'état du compte. */
export async function demander<T>(compte: string, op: Parameters<typeof mailOperation>[1]): Promise<T> {
  if (etat.connexions[compte]?.phase !== "pret") poser({ connexions: { ...etat.connexions, [compte]: { phase: "connexion" } } });
  try {
    const r = await mailOperation<T>(compte, op);
    if (etat.connexions[compte]?.phase !== "pret") poser({ connexions: { ...etat.connexions, [compte]: { phase: "pret" } } });
    return r;
  } catch (e) {
    const erreur = lireErreur(e);
    if (["refus", "secret", "reseau", "certificat"].includes(erreur.code)) poser({ connexions: { ...etat.connexions, [compte]: { phase: "echec", erreur } } });
    if (erreur.code === "refus") poser({ comptes: (etat.comptes ?? []).map((c) => (c.id === compte ? { ...c, mot_de_passe: false } : c)) });
    throw e;
  }
}

// ------------------------------------------------------------------------------------------- Comptes et dossiers

export const compteDe = (id: string) => etat.comptes?.find((c) => c.id === id);

export async function lireComptes(): Promise<Compte[]> {
  const comptes = await mailComptes();
  poser({ comptes });
  return comptes;
}

/** Un compte vient d'être créé, corrigé ou oublié : on repart de zéro pour lui. */
export async function compteChange(id: string) {
  const sans = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id && !k.startsWith(`${id}/`)));
  poser({ connexions: sans(etat.connexions), dossiers: sans(etat.dossiers), compteurs: sans(etat.compteurs), listes: sans(etat.listes), onglets: etat.onglets.filter((o) => o.compte !== id || o.redaction), actif: "", ...(etat.ici?.compte === id ? { ici: null, choisi: null, resultat: null } : {}) });
  corps.clear();
  await lireComptes();
  void emettre("mail-comptes", { de: MOI }).catch(() => undefined);
}

const compteursDe = async (compte: string, dossiers: string[]) => {
  const l = await demander<{ nom: string; total: number; nonLus: number; suivant: number }[]>(compte, { quoi: "compteurs", dossiers });
  const compteurs = { ...etat.compteurs };
  for (const c of l) compteurs[cleLieu({ compte, dossier: c.nom })] = { total: c.total, nonLus: c.nonLus };
  poser({ compteurs });
  void emettre("mail-compteurs", { de: MOI, compte, l }).catch(() => undefined);
  return l;
};

const enRoute = new Map<string, Promise<void>>();
/** Les dossiers d'un compte, puis leurs compteurs (sans faire attendre l'arbre). */
export function chargerDossiers(compte: string, force = false): Promise<void> {
  if (etat.dossiers[compte] && !force) return Promise.resolve();
  const deja = enRoute.get(compte);
  if (deja) return deja;
  const p = (async () => {
    const bruts = await demander<{ nom: string; separateur: string; role: string; ouvrable: boolean }[]>(compte, { quoi: "dossiers" });
    const dossiers = arbreDossiers(bruts);
    poser({ dossiers: { ...etat.dossiers, [compte]: dossiers } });
    void compteursDe(compte, dossiers.filter((d) => d.ouvrable).map((d) => d.nom)).catch(() => undefined);
  })().finally(() => enRoute.delete(compte));
  enRoute.set(compte, p);
  return p;
}

/** Le dossier d'un rôle donné (« corbeille »), s'il existe dans ce compte. */
export const dossierDuRole = (compte: string, role: DossierMail["role"]) => etat.dossiers[compte]?.find((d) => d.role === role);

// ------------------------------------------------------------------------------------------- La liste

export const listeVue = (e: EtatMail): Liste | undefined => e.resultat ?? (e.ici ? e.listes[cleLieu(e.ici)] : undefined);

interface PageBrute {
  generation: number;
  total: number;
  messages: EntreeBrute[];
  fin?: boolean;
  trouves?: number;
}

/** Les messages d'une page : ceux déjà connus gardent leurs en-têtes et ne prennent que leur nouvel état. */
function completer(page: PageBrute, connus: Map<number, Resume>): Resume[] {
  return page.messages.flatMap((e) => {
    const c = connus.get(e.uid);
    if (e.entetes === null) return c ? [{ ...c, lu: e.lu, suivi: e.suivi, repondu: e.repondu, transfere: e.transfere }] : [];
    return [{ ...lireResume(e), ...(c ? { pieces: c.pieces } : {}) }];
  });
}

const poserListe = (cle: string, l: Partial<Liste>) => {
  const avant = etat.listes[cle] ?? { generation: 0, total: 0, messages: [], fin: false, charge: false, erreur: null };
  poser({ listes: { ...etat.listes, [cle]: { ...avant, ...l } } });
};

/** Charge le début d'un dossier, ou la page suivante. Rend les messages arrivés depuis la dernière fois. */
export async function chargerListe(lieu: Lieu, suite = false): Promise<Resume[]> {
  const cle = cleLieu(lieu);
  const avant = etat.listes[cle];
  if (avant?.charge || (suite && avant?.fin)) return [];
  poserListe(cle, { charge: true, erreur: null });
  try {
    const connus = new Map((avant?.messages ?? []).map((m) => [m.uid, m]));
    const page = await demander<PageBrute>(lieu.compte, { quoi: "liste", dossier: lieu.dossier, decalage: suite ? avant!.messages.length : 0, nombre: PAGE, connus: [...connus.keys()] });
    // La mémoire a pu changer pendant l'attente (un message classé) : je repars de ce qu'elle montre.
    const memeGeneration = avant && avant.generation === page.generation;
    const actuels = memeGeneration ? (etat.listes[cle]?.messages ?? []) : [];
    const recus = completer(page, memeGeneration ? connus : new Map());
    const vus = new Set(recus.map((m) => m.uid));
    // En relisant le début, un message connu de cette tranche et absent de la réponse a quitté le dossier ;
    // si tout le dossier tient dans la réponse, c'est vrai de tous.
    const plancher = recus.length ? Math.min(...vus) : 0;
    const gardes = actuels.filter((m) => !vus.has(m.uid) && (suite || (!page.fin && recus.length > 0 && m.uid < plancher)));
    const enVol = departs.get(cle);
    const messages = [...recus, ...gardes].filter((m) => !enVol?.has(m.uid)).sort(parDate);
    poserListe(cle, { generation: page.generation, total: page.total, messages, fin: suite ? Boolean(page.fin) || recus.length === 0 : Boolean(page.fin) || (Boolean(memeGeneration && avant?.fin) && gardes.length > 0), charge: false });
    return memeGeneration && !suite ? recus.filter((m) => !connus.has(m.uid)) : [];
  } catch (e) {
    poserListe(cle, { charge: false, erreur: lireErreur(e) });
    throw e;
  }
}

/** Relit la liste affichée ; si une lecture est en route, une autre la suit : elle a pu partir avant le changement. */
function relire(lieu: Lieu) {
  if (etat.listes[cleLieu(lieu)]?.charge) window.setTimeout(() => relire(lieu), 300);
  else void chargerListe(lieu).catch(() => undefined);
}

/** Ouvre un dossier : la liste gardée en mémoire s'affiche aussitôt, puis se met à jour. */
export function ouvrirDossier(lieu: Lieu) {
  poser({ ici: lieu, filtre: "", texte: "", resultat: null, choisi: null, coches: new Set(), actif: "" });
  try {
    sessionStorage.setItem("dpm-mail-ici", JSON.stringify(lieu));
  } catch {
    /* rien à retenir */
  }
  void chargerListe(lieu).catch(() => undefined);
}

/** Ouvre la réception d'un compte (ou le dossier voulu), dès que ses dossiers sont connus ; null : ne lit que l'arbre. */
export async function ouvrirCompte(id: string, vers?: Lieu | null) {
  try {
    await chargerDossiers(id);
  } catch {
    return;
  }
  if (vers === null) return;
  const d = (vers?.compte === id ? etat.dossiers[id]?.find((x) => x.nom === vers.dossier && x.ouvrable) : undefined) ?? dossierDuRole(id, "reception") ?? etat.dossiers[id]?.find((x) => x.ouvrable);
  if (d) {
    // L'onglet ouvert entre-temps (un message qu'on écrit) reste sous les yeux.
    const actif = etat.actif;
    ouvrirDossier({ compte: id, dossier: d.nom });
    poser({ actif });
  }
}

let demande = 0;
/** §MAIL-CHERCHER — Une recherche ou un filtre, faits par le serveur : il voit tout le dossier, pas seulement ce qui est chargé. */
export async function chercher(texte: string, filtre: Filtre) {
  const lieu = etat.ici;
  if (!lieu) return;
  const n = ++demande;
  if (!texte.trim() && !filtre) {
    poser({ texte, filtre, resultat: null, coches: new Set() });
    return;
  }
  const vide = { generation: 0, total: 0, messages: [], fin: true, erreur: null, trouves: 0 };
  poser({ texte, filtre, coches: new Set(), resultat: { ...(etat.resultat ?? vide), cle: cleLieu(lieu), charge: true, erreur: null } });
  try {
    const page = await demander<PageBrute>(lieu.compte, { quoi: "chercher", dossier: lieu.dossier, texte, filtre });
    if (n !== demande) return;
    poser({ resultat: { cle: cleLieu(lieu), generation: page.generation, total: page.total, messages: completer(page, new Map()).sort(parDate), fin: true, charge: false, erreur: null, trouves: page.trouves ?? 0 } });
  } catch (e) {
    if (n === demande) poser({ resultat: { ...vide, cle: cleLieu(lieu), charge: false, erreur: lireErreur(e) } });
  }
}

// ------------------------------------------------------------------------------------------- Le message

export interface Corps {
  lu: CourrielLu;
  octets: Uint8Array;
}
const corps = new Map<string, Promise<Corps>>();
const CORPS_GARDES = 40;
const cleRepere = (r: Repere) => `${r.compte}/${r.dossier}/${r.generation}/${r.uid}`;

/** §MAIL-LIRE — Le message entier, lu une fois puis gardé (les 40 derniers). Le lire ne le marque pas comme lu. */
export function lireMessage(r: Repere): Promise<Corps> {
  const cle = cleRepere(r);
  const deja = corps.get(cle);
  if (deja) {
    corps.delete(cle);
    corps.set(cle, deja);
    return deja;
  }
  const p = mailMessage(r.compte, r.dossier, r.generation, r.uid).then((octets) => ({ octets, lu: lireCourriel(octets) }));
  corps.set(cle, p);
  p.then(
    (c) => {
      // Les vraies pièces sont maintenant connues : la liste les montre juste.
      const pieces = c.lu.pieces.some((x) => !x.enLigne);
      changerMessages(r, [r.uid], (m) => (m.pieces === pieces ? m : { ...m, pieces }));
    },
    () => corps.delete(cle),
  );
  for (const k of corps.keys()) {
    if (corps.size <= CORPS_GARDES) break;
    corps.delete(k);
  }
  return p;
}

/** Le message voisin se prépare en avance (petits messages seulement) : passer de l'un à l'autre n'attend plus. */
export function anticiper(r: Repere, taille: number) {
  if (taille < 400_000 && !corps.has(cleRepere(r))) void lireMessage(r).catch(() => undefined);
}

/** Le fichier .eml d'un message, pour le joindre à un dossier ou l'enregistrer. */
export const fichierDuMessage = (c: Corps) => new File([new Uint8Array(c.octets)], `${(c.lu.objet || "Courriel").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 90)}.eml`, { type: "message/rfc822" });

export function choisir(uid: number | null) {
  poser({ choisi: uid });
}
export const cocher = (coches: ReadonlySet<number>) => poser({ coches });

/** Le résumé d'un message, s'il est dans une liste chargée. */
export const resumeDe = (e: EtatMail, r: Repere): Resume | undefined => {
  const cle = cleLieu(r);
  return e.listes[cle]?.messages.find((m) => m.uid === r.uid) ?? (e.resultat?.cle === cle ? e.resultat.messages.find((m) => m.uid === r.uid) : undefined) ?? e.onglets.find((o) => memeRepere(o, r))?.resume;
};

// ------------------------------------------------------------------------------------------- Onglets

export function ouvrirOnglet(r: Repere, objet: string) {
  const deja = etat.onglets.find((o) => memeRepere(o, r));
  if (deja) return poser({ actif: deja.id });
  const id = cleRepere(r);
  poser({ onglets: [...etat.onglets, { ...r, id, objet: objet || "(sans objet)", resume: resumeDe(etat, r) }], actif: id });
}

/** §MAIL-ADRESSE — Un message ouvert par son adresse (une autre fenêtre) : ses en-têtes se lisent dans son corps. */
export function ouvrirAdresse(r: Repere) {
  ouvrirOnglet(r, "Courriel");
  lireMessage(r).then(
    ({ lu, octets }) => {
      let tete = "";
      for (let i = 0; i < octets.length && i < 200_000; i += 4096) {
        tete += String.fromCharCode(...octets.subarray(i, i + 4096));
        if (/\r?\n\r?\n/.test(tete)) break;
      }
      const resume = lireResume({ uid: r.uid, lu: true, suivi: false, repondu: false, transfere: false, taille: octets.length, recu: null, entetes: tete.split(/\r?\n\r?\n/)[0] });
      poser({ onglets: etat.onglets.map((o) => (memeRepere(o, r) ? { ...o, objet: lu.objet || "(sans objet)", resume } : o)) });
    },
    (e) => {
      dire(phraseErreur(lireErreur(e)), { erreur: true });
      fermerOnglet(cleRepere(r));
    },
  );
}
/** Un onglet d'écriture ; son titre suit l'objet du message. */
export function ouvrirRedaction(id: string, compte: string, objet: string, devant = true) {
  const o: Onglet = { id, redaction: id, compte, dossier: "", generation: 0, uid: 0, objet };
  poser({ onglets: etat.onglets.some((x) => x.id === id) ? etat.onglets.map((x) => (x.id === id ? o : x)) : [...etat.onglets, o], ...(devant ? { actif: id } : {}) });
}
export const nommerRedaction = (id: string, compte: string, objet: string) => poser({ onglets: etat.onglets.map((x) => (x.id === id ? { ...x, compte, objet } : x)) });
export const etatMail = lire;

/** §MAIL-FILTRER se branche ici : il a besoin de ce magasin, qui ne peut donc pas l'importer. */
let suites: { releve?: (c: Compte, lieu: Lieu, suivant: number) => Promise<void>; rangement?: (lieu: Lieu, messages: Resume[], vers: string) => Annonce["action"] } = {};
export const brancher = (s: typeof suites) => {
  suites = s;
};
export const activer = (id: string) => poser({ actif: id });
export function fermerOnglet(id: string) {
  const i = etat.onglets.findIndex((o) => o.id === id);
  if (i < 0) return;
  const onglets = etat.onglets.filter((o) => o.id !== id);
  // On retombe sur l'onglet voisin, sinon sur la liste.
  poser({ onglets, actif: etat.actif === id ? (onglets[Math.min(i, onglets.length - 1)]?.id ?? "") : etat.actif });
}

// ------------------------------------------------------------------------------------------- Changer

/** Applique un changement à un message, partout où il est montré. */
function changerMessages(lieu: Lieu, uids: number[], f: (m: Resume) => Resume | null) {
  const cle = cleLieu(lieu);
  const vises = new Set(uids);
  let ecart = 0;
  const appliquer = (l: Resume[], compter: boolean) =>
    l.flatMap((m) => {
      if (!vises.has(m.uid)) return [m];
      const n = f(m);
      if (compter) ecart += (n && !n.lu ? 1 : 0) - (m.lu ? 0 : 1);
      return n ? [n] : [];
    });
  const suite: Partial<EtatMail> = {};
  const l = etat.listes[cle];
  if (l) suite.listes = { ...etat.listes, [cle]: { ...l, messages: appliquer(l.messages, true) } };
  if (etat.resultat?.cle === cle) suite.resultat = { ...etat.resultat, messages: appliquer(etat.resultat.messages, !l) };
  if (etat.onglets.some((o) => cleLieu(o) === cle && vises.has(o.uid))) suite.onglets = etat.onglets.map((o) => (cleLieu(o) === cle && vises.has(o.uid) && o.resume ? { ...o, resume: f(o.resume) ?? o.resume } : o));
  const c = etat.compteurs[cle];
  if (c && ecart) suite.compteurs = { ...etat.compteurs, [cle]: { ...c, nonLus: Math.max(0, c.nonLus + ecart) } };
  poser(suite);
}

let minuteurCompteurs = 0;
const aRecompter = new Map<string, Set<string>>();
/** Les vrais compteurs, un instant après une série de gestes. */
export function recompter(compte: string, dossiers: string[]) {
  const s = aRecompter.get(compte) ?? new Set<string>();
  dossiers.forEach((d) => s.add(d));
  aRecompter.set(compte, s);
  window.clearTimeout(minuteurCompteurs);
  minuteurCompteurs = window.setTimeout(() => {
    for (const [c, d] of aRecompter) void compteursDe(c, [...d]).catch(() => undefined);
    aRecompter.clear();
  }, 1500);
}

const poserDrapeau = (drapeau: "lu" | "suivi" | "repondu" | "transfere", oui: boolean) => (m: Resume): Resume => ({ ...m, [drapeau]: oui });

export async function marquer(lieu: Lieu, generation: number, uids: number[], drapeau: "lu" | "suivi" | "repondu" | "transfere", oui: boolean) {
  if (!uids.length) return;
  changerMessages(lieu, uids, poserDrapeau(drapeau, oui));
  try {
    await demander(lieu.compte, { quoi: "marquer", dossier: lieu.dossier, generation, uids, drapeau, oui });
    if (drapeau === "lu") recompter(lieu.compte, [lieu.dossier]);
  } catch (e) {
    changerMessages(lieu, uids, poserDrapeau(drapeau, !oui));
    echec(e, lieu);
  }
}

function echec(e: unknown, lieu: Lieu) {
  const x = lireErreur(e);
  dire(phraseErreur(x), { erreur: true });
  if (x.code === "generation" || x.code === "absent") void chargerListe(lieu).catch(() => undefined);
}

/** Les messages en train de partir : une liste relue entre-temps ne doit pas les faire réapparaître. */
const departs = new Map<string, Set<number>>();

/**
 * §MAIL-CLASSER — Déplace des messages (classer, archiver, mettre à la corbeille). L'annonce propose
 * d'annuler : les messages sont alors retrouvés dans leur nouveau dossier et ramenés.
 */
export async function deplacer(lieu: Lieu, generation: number, uids: number[], vers: DossierMail, quoi = "") {
  if (!uids.length || vers.nom === lieu.dossier) return;
  const cle = cleLieu(lieu);
  const avant = { liste: etat.listes[cle], resultat: etat.resultat, choisi: etat.choisi };
  const partis = [...(avant.liste?.messages ?? []), ...(avant.resultat?.cle === cle ? avant.resultat.messages : [])].filter((m, i, l) => uids.includes(m.uid) && l.findIndex((x) => x.uid === m.uid) === i);
  // Le message suivant prend la place de celui qui part, comme on tourne une page.
  const l = listeVue(etat)?.messages ?? [];
  let choisi = etat.choisi;
  if (choisi !== null && uids.includes(choisi)) {
    const i = l.findIndex((m) => m.uid === choisi);
    choisi = (l.slice(i + 1).find((m) => !uids.includes(m.uid)) ?? l.slice(0, i).reverse().find((m) => !uids.includes(m.uid)))?.uid ?? null;
  }
  const enVol = departs.get(cle) ?? new Set<number>();
  uids.forEach((u) => enVol.add(u));
  departs.set(cle, enVol);
  changerMessages(lieu, uids, () => null);
  const partisIds = new Set(etat.onglets.filter((o) => cleLieu(o) === cle && uids.includes(o.uid)).map((o) => o.id));
  poser({ choisi, coches: new Set(), onglets: etat.onglets.filter((o) => !partisIds.has(o.id)), actif: partisIds.has(etat.actif) ? "" : etat.actif });
  try {
    await demander(lieu.compte, { quoi: "deplacer", dossier: lieu.dossier, generation, uids, vers: vers.nom });
    const n = uids.length;
    const identifiants = partis.map((m) => m.messageId).filter(Boolean);
    const texte = `${n > 1 ? `${n} messages ${quoi || "classés"}` : `Message ${quoi || "classé"}`}${quoi ? "" : ` dans « ${vers.titre} »`}`;
    // Rangé à la main dans un dossier (ni archivé, ni jeté) : cela peut devenir une habitude.
    const action = quoi ? undefined : suites.rangement?.(lieu, partis, vers.nom);
    dire(texte, { ...(identifiants.length === n ? { annuler: () => void ramener(lieu, vers, identifiants) } : {}), ...(action ? { action } : {}) });
    recompter(lieu.compte, [lieu.dossier, vers.nom]);
  } catch (e) {
    // Rien n'est parti : on remet tout en place.
    poser({ listes: avant.liste ? { ...etat.listes, [cle]: { ...avant.liste, charge: false } } : etat.listes, resultat: avant.resultat, choisi: avant.choisi });
    echec(e, lieu);
  } finally {
    uids.forEach((u) => enVol.delete(u));
  }
}

export async function ramener(lieu: Lieu, depuis: Pick<DossierMail, "nom">, identifiants: string[]) {
  taire();
  try {
    const n = await demander<number>(lieu.compte, { quoi: "ramener", dossier: depuis.nom, vers: lieu.dossier, identifiants });
    dire(n === identifiants.length ? (n > 1 ? "Messages remis à leur place" : "Message remis à sa place") : "Certains messages n'ont pas été retrouvés", { erreur: n !== identifiants.length });
    recompter(lieu.compte, [lieu.dossier, depuis.nom]);
    await chargerListe(lieu);
  } catch (e) {
    echec(e, lieu);
  }
}

export async function creerDossier(compte: string, nom: string) {
  await demander(compte, { quoi: "creer-dossier", nom });
  await chargerDossiers(compte, true);
}

// ------------------------------------------------------------------------------------------- La relève

const MOI = Math.random().toString(36).slice(2);
const suivants = new Map<string, number>();
/** Après un échec : combien de fois de suite, et l'heure avant laquelle ne pas réessayer. */
const attentes = new Map<string, number>();
const echecs = new Map<string, number>();
export const INTERVALLE_RELEVE_MS = 60_000;

/** Relève un compte : ses non lus, et les nouveaux messages de la réception, que Windows annonce. */
async function relever(c: Compte, prevenir: boolean) {
  await chargerDossiers(c.id);
  const d = dossierDuRole(c.id, "reception");
  if (!d) return;
  const lieu = { compte: c.id, dossier: d.nom };
  const [r] = await compteursDe(c.id, [d.nom]);
  if (!r) return;
  const avant = suivants.get(c.id);
  suivants.set(c.id, r.suivant);
  await annoncerArrivees(c, lieu, r, avant, prevenir);
  await suites.releve?.(c, lieu, r.suivant);
}
async function annoncerArrivees(c: Compte, lieu: Lieu, r: { total: number; suivant: number }, avant: number | undefined, prevenir: boolean) {
  const arrives = avant !== undefined && r.suivant > avant;
  const chargee = etat.listes[cleLieu(lieu)];
  if (!arrives && chargee && chargee.total === r.total) return;
  if (!arrives && !chargee) return;
  await chargerListe(lieu);
  if (!arrives || !prevenir) return;
  const nouveaux = (etat.listes[cleLieu(lieu)]?.messages ?? []).filter((m) => m.uid >= avant! && !m.lu);
  if (!nouveaux.length) return;
  const boite = (etat.comptes?.length ?? 0) > 1 ? ` · ${c.nom}` : "";
  if (nouveaux.length > 3) void notifierWindows(`${nouveaux.length} nouveaux courriels${boite}`, nouveaux.slice(0, 3).map((m) => nomDe(m.de)).join(", ")).catch(() => undefined);
  else for (const m of nouveaux) void notifierWindows(`${nomDe(m.de)}${boite}`, m.objet || "(sans objet)").catch(() => undefined);
}

/** Relève tous les comptes. Un compte en échec attend de plus en plus longtemps (jusqu'à 15 minutes). */
export async function releverTout(prevenir: () => boolean, force = false) {
  const comptes = etat.comptes ?? (await lireComptes());
  let bon = false;
  await Promise.all(
    comptes
      .filter((c) => c.mot_de_passe && etat.connexions[c.id]?.erreur?.code !== "refus")
      .map(async (c) => {
        if (!force && Date.now() < (attentes.get(c.id) ?? 0)) return;
        try {
          await relever(c, prevenir());
          attentes.delete(c.id);
          echecs.delete(c.id);
          bon = true;
        } catch {
          const n = (echecs.get(c.id) ?? 0) + 1;
          echecs.set(c.id, n);
          attentes.set(c.id, Date.now() + Math.min(15 * 60_000, INTERVALLE_RELEVE_MS * 2 ** (n - 1)));
        }
      }),
  );
  if (bon) poser({ releve: Date.now() });
}

/** Le nombre de non lus des réceptions, pour l'enveloppe de l'en-tête. */
export function nonLusTotal(e: EtatMail): number {
  let n = 0;
  for (const c of e.comptes ?? []) {
    const d = e.dossiers[c.id]?.find((x) => x.role === "reception");
    n += e.compteurs[cleLieu({ compte: c.id, dossier: d?.nom ?? "INBOX" })]?.nonLus ?? 0;
  }
  return n;
}

let ecoute = false;
/** Suivre ce que font les autres fenêtres du logiciel. */
export function installerEcoute() {
  if (ecoute) return;
  ecoute = true;
  void ecouter<ChangementMail>("mail-change", (c) => {
    if (c.drapeau) changerMessages(c, c.uids, poserDrapeau(c.drapeau, Boolean(c.oui)));
    else if (c.vers) {
      // 0.104.0 : un envoi ou un brouillon arrive dans un dossier ; ses compteurs changent.
      if (!c.dossier) recompter(c.compte, [c.vers]);
      if (c.uids.length) changerMessages(c, c.uids, () => null);
      // Le dossier d'arrivée, s'il est en mémoire, se relira à sa prochaine ouverture ; s'il est affiché, tout de suite.
      const arrivee = { compte: c.compte, dossier: c.vers };
      if (etat.ici && cleLieu(etat.ici) === cleLieu(arrivee)) relire(arrivee);
    }
  });
  void ecouter<{ de: string; compte: string; l: { nom: string; total: number; nonLus: number }[] }>("mail-compteurs", ({ de, compte, l }) => {
    if (de === MOI) return;
    const compteurs = { ...etat.compteurs };
    for (const c of l) compteurs[cleLieu({ compte, dossier: c.nom })] = { total: c.total, nonLus: c.nonLus };
    poser({ compteurs });
  });
  void ecouter<{ de: string }>("mail-comptes", ({ de }) => {
    if (de !== MOI) void lireComptes().catch(() => undefined);
  });
}
