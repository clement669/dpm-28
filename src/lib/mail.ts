/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-MODELE — Version 0.103.0 : la boîte mail du logiciel, côté logique (rien ici ne touche à la page ni au
 * serveur ; tout se teste à part, lot103.test.ts).
 *
 * Le programme rend, pour chaque message d'une liste, son numéro, son état et ses en-têtes bruts
 * (§POSTE-BOITE-MAIL-SESSION). J'en tire ce que l'écran montre : qui, quoi, quand, avec ou sans pièce. Le
 * corps ne se lit qu'à l'ouverture (§COURRIEL-LU).
 */
import { decoderEntete, lireValeur } from "./courrielLu";
import { nomDossierImap } from "./mailEssai";
import { normaliser } from "./annuaire";

/** Un compte de courriel du poste (§POSTE-BOITE-MAIL-COMPTES). */
export interface Compte {
  id: string;
  nom: string;
  adresse: string;
  couleur: string;
  hote: string;
  port: number;
  identifiant: string;
  envoi_hote: string;
  envoi_port: number;
  mot_de_passe: boolean;
}

export const SERVEURS = { hote: "imaps.ac-orleans-tours.fr", port: 993, envoi_hote: "smtps.ac-orleans-tours.fr", envoi_port: 465 };

/** Les teintes proposées pour reconnaître une boîte : des couleurs illustratives du DSFR. */
export const TEINTES = ["blue-ecume", "green-emeraude", "purple-glycine", "orange-terre-battue", "green-tilleul-verveine", "green-archipel", "brown-cafe-creme"];
export const NOMS_TEINTES: Record<string, string> = { "": "Sans couleur", "blue-ecume": "Bleu écume", "green-emeraude": "Vert émeraude", "purple-glycine": "Violet glycine", "orange-terre-battue": "Orange terre battue", "green-tilleul-verveine": "Vert tilleul", "green-archipel": "Vert archipel", "brown-cafe-creme": "Brun café crème" };

/** L'identifiant d'une boîte nominative est « prenom.nom » : le début de l'adresse académique de l'agent. */
export function identifiantPropose(email: string, prenom = "", nom = ""): string {
  const m = /^([^@\s]+)@ac-orleans-tours\.fr$/i.exec(email.trim());
  if (m) return m[1].toLowerCase();
  const propre = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/['’\s]+/g, "-");
  return prenom && nom ? `${propre(prenom)}.${propre(nom)}` : "";
}

export type RoleDossier = "" | "reception" | "envoyes" | "brouillons" | "archives" | "indesirables" | "corbeille" | "virtuel";

export interface DossierMail {
  nom: string;
  separateur: string;
  role: RoleDossier;
  ouvrable: boolean;
  /** Le nom à montrer (le dernier morceau du chemin) et la profondeur dans l'arbre. */
  titre: string;
  niveau: number;
}

const NOMS_ROLES: [RoleDossier, RegExp][] = [
  ["envoyes", /^(sent( items| messages)?|envoyes|elements envoyes|messages envoyes)$/],
  ["brouillons", /^(drafts?|brouillons?)$/],
  ["archives", /^archives?$/],
  ["indesirables", /^(junk( e mail)?|spam|indesirables?|courrier indesirable|pourriels?)$/],
  ["corbeille", /^(trash|corbeille|deleted( items| messages)?|elements supprimes)$/],
];
const TITRES: Record<Exclude<RoleDossier, "" | "virtuel">, string> = { reception: "Réception", envoyes: "Envoyés", brouillons: "Brouillons", archives: "Archives", indesirables: "Indésirables", corbeille: "Corbeille" };
export const ICONES: Record<RoleDossier, string> = {
  "": "fr-icon-folder-2-line",
  virtuel: "fr-icon-folder-2-line",
  reception: "fr-icon-inbox-line",
  envoyes: "fr-icon-send-plane-line",
  brouillons: "fr-icon-draft-line",
  archives: "fr-icon-archive-line",
  indesirables: "fr-icon-error-warning-line",
  corbeille: "fr-icon-delete-line",
};
const ORDRE: RoleDossier[] = ["reception", "brouillons", "envoyes", "archives", "indesirables", "corbeille", "", "virtuel"];

/**
 * §MAIL-DOSSIERS — L'arbre des dossiers, dans l'ordre où on les cherche : les habituels (réception, brouillons,
 * envoyés…), puis les dossiers de l'agent par ordre alphabétique, chaque sous-dossier sous son parent. Le rôle
 * vient du serveur, sinon du nom ; un même rôle ne se donne qu'une fois.
 */
export function arbreDossiers(bruts: { nom: string; separateur: string; role: string; ouvrable: boolean }[]): DossierMail[] {
  const pris = new Set<RoleDossier>(bruts.map((d) => d.role as RoleDossier).filter((r) => r && r !== "virtuel"));
  const l = bruts.map((d): DossierMail => {
    const morceaux = d.separateur ? d.nom.split(d.separateur) : [d.nom];
    const titre = nomDossierImap(morceaux[morceaux.length - 1]);
    let role = d.role as RoleDossier;
    // Beaucoup de serveurs rangent tout sous « INBOX. » : ce premier niveau ne se compte pas.
    const sousReception = morceaux.length > 1 && morceaux[0].toUpperCase() === "INBOX";
    const niveau = Math.max(0, morceaux.length - 1 - (sousReception ? 1 : 0));
    if (d.nom.toUpperCase() === "INBOX") role = "reception";
    else if (!role && niveau === 0) {
      role = NOMS_ROLES.find(([r, re]) => !pris.has(r) && re.test(normaliser(titre)))?.[0] ?? "";
      if (role) pris.add(role);
    }
    return { ...d, role, titre: role && role !== "virtuel" ? TITRES[role] : titre, niveau };
  });
  const parNom = new Map(l.map((d) => [d.nom, d]));
  /** Le chemin de tri : chaque ancêtre par son rang et son titre, pour garder les enfants sous leur parent. */
  const cle = (d: DossierMail): [number, string][] => {
    const c: [number, string][] = [];
    const morceaux = d.separateur ? d.nom.split(d.separateur) : [d.nom];
    for (let i = morceaux.length - d.niveau; i <= morceaux.length; i++) {
      const x = parNom.get(morceaux.slice(0, i).join(d.separateur));
      c.push(x ? [ORDRE.indexOf(x.role), x.titre] : [6, nomDossierImap(morceaux[i - 1])]);
    }
    return c;
  };
  const cles = new Map(l.map((d) => [d, cle(d)]));
  return l.sort((a, b) => {
    const [x, y] = [cles.get(a)!, cles.get(b)!];
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      const c = x[i][0] - y[i][0] || x[i][1].localeCompare(y[i][1], "fr", { numeric: true, sensitivity: "base" });
      if (c) return c;
    }
    return x.length - y.length;
  });
}

/** Un nom de dossier en clair vers l'écriture du serveur (UTF-7 modifié) : l'inverse de nomDossierImap. */
export function versNomImap(nom: string): string {
  return nom.replace(/&/g, "&-").replace(/[^\x20-\x7e]+/g, (s) => {
    let o = "";
    for (let i = 0; i < s.length; i++) o += String.fromCharCode(s.charCodeAt(i) >> 8, s.charCodeAt(i) & 0xff);
    return `&${btoa(o).replace(/=+$/, "").replace(/\//g, ",")}-`;
  });
}

export interface Personne {
  nom: string;
  adresse: string;
}

/** « "Martin, Jeanne" <j@x.fr>, k@x.fr » → des personnes. La virgule d'un nom entre guillemets ne coupe pas. */
export function lirePersonnes(brut: string): Personne[] {
  const l: string[] = [];
  let courant = "";
  let guillemets = false;
  let chevrons = false;
  for (const c of brut) {
    if (c === '"') guillemets = !guillemets;
    else if (c === "<") chevrons = true;
    else if (c === ">") chevrons = false;
    if ((c === "," || c === ";") && !guillemets && !chevrons) {
      l.push(courant);
      courant = "";
    } else courant += c;
  }
  l.push(courant);
  return l.flatMap((x) => {
    const m = /^(.*?)<([^<>]*)>\s*$/.exec(x.trim());
    const adresse = (m ? m[2] : x).trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(adresse)) return [];
    const nom = decoderEntete((m ? m[1] : "").trim()).replace(/^["']|["']$/g, "").replace(/\\(.)/g, "$1").trim();
    return [{ nom: nom && nom.toLowerCase() !== adresse.toLowerCase() ? nom : "", adresse }];
  });
}

/** Le nom d'une personne, ou à défaut son adresse. */
export const nomDe = (p: Personne | undefined) => p?.nom || p?.adresse || "(expéditeur inconnu)";

/** Un message de la liste. */
export interface Resume {
  uid: number;
  lu: boolean;
  suivi: boolean;
  repondu: boolean;
  transfere: boolean;
  taille: number;
  de: Personne | undefined;
  a: Personne[];
  cc: Personne[];
  repondreA: Personne[];
  objet: string;
  date: Date | null;
  messageId: string;
  /** Les messages dont celui-ci est la suite (identifiants), du plus ancien au plus récent. */
  references: string[];
  /** Annoncé par le type du message : à confirmer à l'ouverture. */
  pieces: boolean;
  important: boolean;
}

export interface EntreeBrute {
  uid: number;
  lu: boolean;
  suivi: boolean;
  repondu: boolean;
  transfere: boolean;
  taille: number;
  recu: number | null;
  entetes: string | null;
}

export function lireResume(e: EntreeBrute): Resume {
  const h = new Map<string, string>();
  for (const ligne of (e.entetes ?? "").replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const i = ligne.indexOf(":");
    if (i > 0 && !h.has(ligne.slice(0, i).toLowerCase())) h.set(ligne.slice(0, i).toLowerCase(), ligne.slice(i + 1).trim());
  }
  const v = (n: string) => h.get(n) ?? "";
  const ids = (s: string) => [...s.matchAll(/<[^<>\s]+>/g)].map((m) => m[0]);
  const date = new Date(v("date"));
  const lisible = !Number.isNaN(date.getTime());
  return {
    uid: e.uid,
    lu: e.lu,
    suivi: e.suivi,
    repondu: e.repondu,
    transfere: e.transfere,
    taille: e.taille,
    de: lirePersonnes(v("from"))[0],
    a: lirePersonnes(v("to")),
    cc: lirePersonnes(v("cc")),
    repondreA: lirePersonnes(v("reply-to")),
    objet: decoderEntete(v("subject")),
    date: lisible ? date : e.recu ? new Date(e.recu * 1000) : null,
    messageId: ids(v("message-id"))[0] ?? "",
    references: [...new Set([...ids(v("references")), ...ids(v("in-reply-to"))])],
    pieces: /^multipart\/mixed/.test(lireValeur(v("content-type")).valeur),
    important: /high/i.test(v("importance")) || /^[12]\b/.test(v("x-priority")),
  };
}

/** L'objet sans ses « RE: », « TR: », « Fwd: » empilés. */
export function objetNu(objet: string): string {
  let s = objet.trim();
  for (;;) {
    const n = s.replace(/^\s*(re|ré|rép|tr|fwd?|fw)\s*(\[\d+\])?\s*:\s*/i, "");
    if (n === s) return s;
    s = n;
  }
}

/** La clé d'une conversation : l'objet nu, sans accents ni ponctuation. */
export const cleConversation = (objet: string) => normaliser(objetNu(objet));

const jourDe = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** §MAIL-PERIODES — Les messages par période : aujourd'hui, hier, cette semaine, puis par mois. */
export function parPeriode<T extends { date: Date | null }>(messages: T[], maintenant = new Date()): { titre: string; messages: T[] }[] {
  const auj = jourDe(maintenant);
  const lundi = auj - ((maintenant.getDay() + 6) % 7) * 86400000;
  const titre = (d: Date | null) => {
    if (!d) return "Sans date";
    // À 12 h près : un changement d'heure décale les minuits.
    const j = jourDe(d);
    if (j >= auj - 3600000) return "Aujourd'hui";
    if (j >= auj - 90000000) return "Hier";
    if (j >= lundi - 3600000) return "Cette semaine";
    if (j >= lundi - 7 * 86400000 - 3600000) return "La semaine dernière";
    const t = d.toLocaleDateString("fr-FR", d.getFullYear() === maintenant.getFullYear() ? { month: "long" } : { month: "long", year: "numeric" });
    return t[0].toUpperCase() + t.slice(1);
  };
  const groupes: { titre: string; messages: T[] }[] = [];
  for (const m of messages) {
    const t = titre(m.date);
    const dernier = groupes[groupes.length - 1];
    if (dernier?.titre === t) dernier.messages.push(m);
    else groupes.push({ titre: t, messages: [m] });
  }
  return groupes;
}

/** Du plus récent au plus ancien, quel que soit l'ordre d'arrivée des pages. */
export const parDate = (a: Resume, b: Resume) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || b.uid - a.uid;

/** « 14 h 05 » aujourd'hui, « mar. 15 » dans la semaine, « 3 nov. » ensuite, « 03/11/25 » une autre année. */
export function dateBreve(d: Date | null, maintenant = new Date()): string {
  if (!d) return "";
  const ecart = (jourDe(maintenant) - jourDe(d)) / 86400000;
  if (ecart < 0.5) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (ecart < 6.5) return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });
  if (d.getFullYear() === maintenant.getFullYear()) return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

/**
 * §MAIL-CITATION — Le texte neuf d'un message, et l'historique cité en dessous (« Le … a écrit : »,
 * « -----Message d'origine----- », « De : … Envoyé : … », lignes en « > »).
 */
export function separerCitation(texte: string): { neuf: string; cite: string } {
  const lignes = texte.split("\n");
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i].trim();
    const suite = lignes.slice(i, i + 6).join("\n");
    const debut =
      /^-{2,}\s*(message (d'origine|d’origine|original|transféré)|original message|forwarded message)/i.test(l) ||
      /^(le|on)\s.{6,200}\s(a écrit|wrote)\s*:$/i.test(`${l} ${/:$/.test(l) ? "" : (lignes[i + 1] ?? "").trim()}`.trim()) ||
      (/^\*?(de|from)\s*:\*?\s/i.test(l) && /\n\s*\*?(envoyé|sent|date)\s*:/i.test(suite)) ||
      (l.startsWith(">") && lignes.slice(i).every((x) => !x.trim() || x.trim().startsWith(">")));
    // Un message qui n'est qu'un transfert n'a pas de texte neuf : on ne replie rien.
    if (debut) return i > 0 && lignes.slice(0, i).some((x) => x.trim()) ? { neuf: lignes.slice(0, i).join("\n").trim(), cite: lignes.slice(i).join("\n") } : { neuf: texte, cite: "" };
  }
  return { neuf: texte, cite: "" };
}

/** Le domaine d'une adresse web, pour montrer où mène vraiment un lien. */
export function domaineLien(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === "mailto:" ? u.pathname : u.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * §MAIL-LIEN-TROMPEUR — Un lien dont le texte affiche une adresse et qui mène ailleurs : le procédé habituel de
 * l'hameçonnage. Rend le domaine annoncé, ou une chaîne vide si tout va bien.
 */
export function lienTrompeur(texte: string, url: string): string {
  const m = /(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#:]|\s*$)/i.exec(texte.trim());
  const reel = domaineLien(url).toLowerCase();
  if (!m || !reel || url.startsWith("mailto:")) return "";
  const annonce = m[1].toLowerCase().replace(/^www\./, "");
  if (texte.trim().includes("@") && !/https?:/i.test(texte)) return "";
  const racine = (d: string) => d.split(".").slice(-2).join(".");
  // « gouv.fr » et « ac-….fr » : la racine commune ne prouve rien pour gouv.fr, je compare un cran de plus.
  const memes = racine(annonce) === "gouv.fr" ? annonce.split(".").slice(-3).join(".") === reel.split(".").slice(-3).join(".") : racine(annonce) === racine(reel);
  return memes ? "" : annonce;
}
