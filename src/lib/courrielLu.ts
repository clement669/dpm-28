/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIEL-LU — Version 0.54.0 : lire un courriel enregistré depuis Thunderbird (.eml), sur le
 * poste, sans rien envoyer nulle part. On en tire l'en-tête (objet, expéditeur, destinataires,
 * date), le texte, les pièces jointes, les tableaux du message et les établissements cités.
 * Le HTML du message n'est jamais affiché tel quel : on n'en garde que le texte et les tableaux.
 */
import { normaliser } from "./annuaire";
import { nombreFrancais } from "./extraction";

export interface PieceCourriel {
  nom: string;
  type: string;
  octets: Uint8Array;
  /** Une image dans le corps du message (logo d'une signature, par exemple). */
  enLigne: boolean;
  /** 0.103.0 : l'identifiant par lequel le HTML du message désigne une image (« cid:… »). */
  cid?: string;
}

export interface CourrielLu {
  objet: string;
  de: string;
  a: string;
  cc: string;
  date: Date | null;
  texte: string;
  html: string;
  pieces: PieceCourriel[];
}

interface Partie {
  entetes: Map<string, string>;
  corps: string;
}

/* ------------------------------------------------------------------------------------------------
 * Octets et encodages
 * --------------------------------------------------------------------------------------------- */

/** Chaque octet devient un caractère (0 à 255) : on découpe le courriel sans rien abîmer. */
function enBinaire(octets: Uint8Array): string {
  let s = "";
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return s;
}

function versOctets(binaire: string): Uint8Array {
  const o = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) o[i] = binaire.charCodeAt(i) & 0xff;
  return o;
}

/** Des octets en texte, dans le jeu de caractères annoncé ; l'UTF-8 par défaut, le Windows-1252 en secours. */
export function decoder(octets: Uint8Array, jeu = "utf-8"): string {
  const nom = jeu.trim().toLowerCase().replace(/^"|"$/g, "") || "utf-8";
  if (nom === "utf-8" || nom === "utf8" || nom === "us-ascii") {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(octets);
    } catch {
      return new TextDecoder("windows-1252").decode(octets);
    }
  }
  try {
    return new TextDecoder(nom).decode(octets);
  } catch {
    return new TextDecoder("utf-8").decode(octets);
  }
}

function base64(texte: string): Uint8Array {
  let propre = texte.replace(/[^A-Za-z0-9+/]/g, "");
  if (propre.length % 4 === 1) propre = propre.slice(0, -1);
  try {
    return versOctets(atob(propre.padEnd(Math.ceil(propre.length / 4) * 4, "=")));
  } catch {
    return new Uint8Array();
  }
}

/** Quoted-printable : « =C3=A9 » redevient « é », « = » en fin de ligne recolle la ligne suivante. */
function quotedPrintable(binaire: string, entete = false): Uint8Array {
  const s = (entete ? binaire.replace(/_/g, " ") : binaire).replace(/=\r?\n/g, "");
  return versOctets(s.replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
}

/** « =?UTF-8?B?…?= » et « =?iso-8859-1?Q?…?= » (RFC 2047) dans un en-tête. */
export function decoderEntete(brut: string): string {
  // Un en-tête en UTF-8 sans codage (Thunderbird le fait) : on relit d'abord ses octets.
  const lu = decoder(versOctets(brut));
  return lu
    .replace(/(=\?[^?]+\?[BbQq]\?[^?]*\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=/g, (_, jeu: string, mode: string, contenu: string) =>
      decoder(mode.toUpperCase() === "B" ? base64(contenu) : quotedPrintable(contenu, true), jeu),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------------------------------------
 * Découpage
 * --------------------------------------------------------------------------------------------- */

function lirePartie(binaire: string): Partie {
  const m = /\r?\n\r?\n/.exec(binaire);
  const tete = m ? binaire.slice(0, m.index) : binaire;
  const corps = m ? binaire.slice(m.index + m[0].length) : "";
  const entetes = new Map<string, string>();
  for (const ligne of tete.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const i = ligne.indexOf(":");
    if (i <= 0) continue;
    const nom = ligne.slice(0, i).trim().toLowerCase();
    if (!entetes.has(nom)) entetes.set(nom, ligne.slice(i + 1).trim());
  }
  return { entetes, corps };
}

/** « text/plain; charset="utf-8"; name*=utf-8''r%C3%A9sum%C3%A9.pdf » → valeur et paramètres (RFC 2231 compris). */
export function lireValeur(brut: string): { valeur: string; params: Map<string, string> } {
  const morceaux: string[] = [];
  let courant = "";
  let guillemets = false;
  for (const c of brut) {
    if (c === '"') guillemets = !guillemets;
    if (c === ";" && !guillemets) {
      morceaux.push(courant);
      courant = "";
    } else courant += c;
  }
  morceaux.push(courant);
  const brutes = new Map<string, { suites: Map<number, { texte: string; code: boolean }>; code: boolean; texte?: string }>();
  for (const p of morceaux.slice(1)) {
    const i = p.indexOf("=");
    if (i <= 0) continue;
    const cle = p.slice(0, i).trim().toLowerCase();
    let v = p.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/\\(.)/g, "$1");
    const m = /^([^*]+)(?:\*(\d+))?(\*)?$/.exec(cle);
    if (!m) continue;
    const e = brutes.get(m[1]) ?? { suites: new Map<number, { texte: string; code: boolean }>(), code: false, texte: undefined as string | undefined };
    if (m[2] !== undefined) e.suites.set(Number(m[2]), { texte: v, code: Boolean(m[3]) });
    else if (m[3]) Object.assign(e, { texte: v, code: true });
    else if (e.texte === undefined) e.texte = v;
    brutes.set(m[1], e);
  }
  const params = new Map<string, string>();
  for (const [cle, e] of brutes) {
    const parts = e.suites.size ? [...e.suites.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]) : [{ texte: e.texte ?? "", code: e.code }];
    let jeu = "utf-8";
    const octets: number[] = [];
    parts.forEach((x, rang) => {
      let t = x.texte;
      if (x.code && rang === 0) {
        const m = /^([^']*)'[^']*'(.*)$/.exec(t);
        if (m) {
          jeu = m[1] || jeu;
          t = m[2];
        }
      }
      const bin = x.code ? t.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : t;
      for (const c of bin) octets.push(c.charCodeAt(0) & 0xff);
    });
    const texte = parts.some((x) => x.code) ? decoder(new Uint8Array(octets), jeu) : decoderEntete(parts.map((x) => x.texte).join(""));
    params.set(cle, texte);
  }
  return { valeur: morceaux[0].trim().toLowerCase(), params };
}

function corpsEnOctets(p: Partie): Uint8Array {
  const codage = (p.entetes.get("content-transfer-encoding") ?? "").trim().toLowerCase();
  if (codage === "base64") return base64(p.corps);
  if (codage === "quoted-printable") return quotedPrintable(p.corps);
  return versOctets(p.corps);
}

function sousParties(p: Partie, frontiere: string): Partie[] {
  const res: Partie[] = [];
  const lignes = p.corps.split(/\r?\n/);
  let courante: string[] | null = null;
  for (const l of lignes) {
    if (l.startsWith(`--${frontiere}`)) {
      if (courante) res.push(lirePartie(courante.join("\r\n")));
      courante = l.startsWith(`--${frontiere}--`) ? null : [];
      if (!courante) break;
    } else if (courante) courante.push(l);
  }
  if (courante?.length) res.push(lirePartie(courante.join("\r\n")));
  return res;
}

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "text/vcard": "vcf",
  "text/x-vcard": "vcf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "message/rfc822": "eml",
  "text/calendar": "ics",
};

/** Le courriel lu, depuis les octets d'un fichier .eml. */
export function lireCourriel(octets: Uint8Array): CourrielLu {
  const racine = lirePartie(enBinaire(octets));
  const res: CourrielLu = { objet: "", de: "", a: "", cc: "", date: null, texte: "", html: "", pieces: [] };
  const h = (nom: string) => decoderEntete(racine.entetes.get(nom) ?? "");
  res.objet = h("subject");
  res.de = h("from");
  res.a = h("to");
  res.cc = h("cc");
  const date = new Date(racine.entetes.get("date") ?? "");
  res.date = Number.isNaN(date.getTime()) ? null : date;

  const parcourir = (p: Partie, profondeur: number) => {
    const type = lireValeur(p.entetes.get("content-type") ?? "text/plain");
    const disposition = lireValeur(p.entetes.get("content-disposition") ?? "");
    const nom = disposition.params.get("filename") || type.params.get("name") || "";
    if (type.valeur.startsWith("multipart/") && type.params.get("boundary") && profondeur < 12) {
      for (const s of sousParties(p, type.params.get("boundary")!)) parcourir(s, profondeur + 1);
      return;
    }
    const estJointe = disposition.valeur === "attachment" || Boolean(nom);
    if (!estJointe && type.valeur === "text/plain" && !res.texte) {
      res.texte = decoder(corpsEnOctets(p), type.params.get("charset")).replace(/\r\n/g, "\n");
      return;
    }
    if (!estJointe && type.valeur === "text/html" && !res.html) {
      res.html = decoder(corpsEnOctets(p), type.params.get("charset"));
      return;
    }
    if (!estJointe && !p.entetes.has("content-id")) return;
    const extension = EXTENSIONS[type.valeur] ?? "bin";
    res.pieces.push({
      nom: nom || `piece-${res.pieces.length + 1}.${extension}`,
      type: type.valeur || "application/octet-stream",
      octets: type.valeur === "message/rfc822" && !p.entetes.has("content-transfer-encoding") ? versOctets(p.corps) : corpsEnOctets(p),
      ...(p.entetes.has("content-id") ? { cid: p.entetes.get("content-id")!.replace(/^<|>$/g, "") } : {}),
      enLigne: disposition.valeur === "inline" || (!disposition.valeur && p.entetes.has("content-id")),
    });
  };
  parcourir(racine, 0);
  if (!res.texte && res.html) res.texte = htmlEnTexte(res.html);
  res.texte = res.texte.replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return res;
}

/** Une pièce sans intérêt pour le dossier : carte de visite, image d'une signature. */
export const pieceAccessoire = (p: PieceCourriel) => p.enLigne || /^text\/(x-)?vcard$/.test(p.type) || /\.vcf$/i.test(p.nom);

/* ------------------------------------------------------------------------------------------------
 * HTML : texte et tableaux (sans jamais l'afficher)
 * --------------------------------------------------------------------------------------------- */

const ENTITES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", ocirc: "ô", euro: "€", rsquo: "’", laquo: "«", raquo: "»" };

function entites(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[e.toLowerCase()] ?? tout;
  });
}

const sansBalises = (s: string) => entites(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Le texte d'un message en HTML seul : paragraphes et lignes gardés. */
export function htmlEnTexte(html: string): string {
  return entites(
    html
      .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|tr|li|h\d|blockquote|table)>/gi, "\n")
      .replace(/<\/t[dh]>/gi, "\t")
      .replace(/<[^>]*>/g, ""),
  )
    .split("\n")
    .map((l) => l.replace(/[  ]+/g, " ").trim())
    .join("\n");
}

/**
 * Les vrais tableaux du message (deux lignes et deux colonnes au moins). Ceux que Thunderbird
 * dessine pour un message transféré (« Sujet : », « Date : »…) sont écartés.
 */
export function tableauxDuHtml(html: string): string[][][] {
  const res: string[][][] = [];
  const propre = html.replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, "");
  for (const t of propre.matchAll(/<table\b([^>]*)>((?:(?!<table\b)[\s\S])*?)<\/table>/gi)) {
    if (/moz-email-headers-table/i.test(t[1])) continue;
    const lignes: string[][] = [];
    for (const tr of t[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const ligne: string[] = [];
      for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)) {
        ligne.push(sansBalises(td[2]));
        const fusion = Number(/colspan\s*=\s*"?(\d+)/i.exec(td[1])?.[1] ?? 1);
        for (let k = 1; k < Math.min(fusion, 30); k++) ligne.push("");
      }
      if (ligne.some((c) => c)) lignes.push(ligne);
    }
    const largeur = Math.max(0, ...lignes.map((l) => l.length));
    if (lignes.length < 2 || largeur < 2) continue;
    if (lignes.every((l) => /:\s*$/.test(l[0]))) continue;
    res.push(lignes.map((l) => [...l, ...Array<string>(largeur - l.length).fill("")]));
  }
  return res;
}

/** Une cellule pour Excel : un nombre écrit à la française redevient un nombre. */
export const celluleExcel = (c: string): string | number => {
  const n = /^[\d\s.,  -]+$/.test(c) && /\d/.test(c) ? nombreFrancais(c) : null;
  return n === null ? c : n;
};

/* ------------------------------------------------------------------------------------------------
 * Établissements cités
 * --------------------------------------------------------------------------------------------- */

export interface FicheCitable {
  cle: string;
  uai: string;
  nom: string;
  commune: string;
}

/**
 * Les fiches de l'annuaire que cite le texte : par leur numéro UAI (0280808B), ou par leur nom
 * complet quand il est assez long pour ne pas prêter à confusion (la commune départage les homonymes).
 */
export function etablissementsCites<F extends FicheCitable>(texte: string, fiches: F[]): F[] {
  const trouves = new Map<string, F>();
  const uais = new Set([...texte.toUpperCase().matchAll(/\b(0\d{6}[A-Z])\b/g)].map((m) => m[1]));
  for (const f of fiches) if (f.uai && uais.has(f.uai.toUpperCase())) trouves.set(f.cle, f);
  const t = ` ${normaliser(texte)} `;
  const parNom = new Map<string, F[]>();
  for (const f of fiches) {
    const n = normaliser(f.nom);
    if (n.length < 15 || !t.includes(` ${n} `)) continue;
    parNom.set(n, [...(parNom.get(n) ?? []), f]);
  }
  for (const liste of parNom.values()) {
    const retenues = liste.length === 1 ? liste : liste.filter((f) => f.commune && t.includes(` ${normaliser(f.commune)} `));
    if (retenues.length === 1) trouves.set(retenues[0].cle, retenues[0]);
  }
  return [...trouves.values()].slice(0, 30);
}

/** « Jeanne Martin <jeanne.martin@exemple.fr> » → « Jeanne Martin ». */
export const nomExpediteur = (de: string) => de.replace(/<[^>]*>/g, "").replace(/"/g, "").trim() || de.replace(/[<>]/g, "");

/** Le nom du PDF d'archive : « Courriel du 2026-11-28 - Objet.pdf ». */
export function nomArchive(c: Pick<CourrielLu, "objet" | "date">): string {
  const jour = c.date ? `${c.date.getFullYear()}-${String(c.date.getMonth() + 1).padStart(2, "0")}-${String(c.date.getDate()).padStart(2, "0")}` : "";
  const objet = (c.objet || "sans objet").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
  return `Courriel${jour ? ` du ${jour}` : ""} - ${objet}.pdf`;
}
