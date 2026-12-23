/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-ECRIRE — Version 0.104.0 : composer un courriel (logique pure, testée dans lot104.test.ts).
 *
 * Le message part en deux versions, texte et mise en forme, comme tout courriel moderne : un logiciel qui
 * n'affiche pas la mise en forme montre le texte. La signature et l'historique cité restent à part du texte
 * que l'on écrit : changer de boîte change la signature sans toucher au message, et le contrôle des oublis ne
 * lit que ce que l'agent a lui-même écrit.
 */
import { base64 } from "./eml";
import { htmlEnTexte } from "./courrielLu";
import { nomDe, objetNu, Personne, Resume } from "./mail";
import { adresseExterieure } from "./mailContexte";
import { normaliser } from "./annuaire";

export interface PieceSortante {
  nom: string;
  type: string;
  octets: Uint8Array;
  /** Une image dans le texte, appelée par « cid: ». */
  cid?: string;
}

export interface MessageSortant {
  de: Personne;
  a: Personne[];
  cc: Personne[];
  cci: Personne[];
  objet: string;
  /** Le texte écrit, en HTML d'éditeur. */
  html: string;
  /** Texte brut, une information par ligne. */
  signature: string;
  citation: Citation | null;
  pieces: PieceSortante[];
  enReponseA: string;
  references: string[];
  important: boolean;
  messageId: string;
  date: Date;
}

export interface Citation {
  genre: "reponse" | "transfert";
  /** « Le lundi 21 décembre 2026 à 09:12, Hélène Morin a écrit : » ou les en-têtes d'un transfert. */
  entete: string;
  html: string;
  texte: string;
  images: PieceSortante[];
}

// ------------------------------------------------------------------------------------------- Les en-têtes

const utf8 = (s: string) => new TextEncoder().encode(s);
/** Rien, dans une valeur, ne doit pouvoir ouvrir un nouvel en-tête. */
const uneLigne = (s: string) => s.replace(/[\r\n\t\0]+/g, " ").trim();
const ASCII = /^[\x20-\x7e]*$/;

/** Un texte d'en-tête : tel quel en ASCII, sinon en mots encodés de 75 signes au plus (RFC 2047). */
export function motsEncodes(s: string): string {
  const t = uneLigne(s);
  if (ASCII.test(t) && !t.includes("=?")) return t.length < 900 ? t : t.replace(/(.{1,70}) /g, "$1\r\n ");
  const mots: string[] = [];
  let morceau = "";
  for (const c of t) {
    if (utf8(morceau + c).length > 45) {
      mots.push(morceau);
      morceau = "";
    }
    morceau += c;
  }
  if (morceau) mots.push(morceau);
  return mots.map((m) => `=?UTF-8?B?${btoa(String.fromCharCode(...utf8(m)))}?=`).join("\r\n ");
}

export function ecrirePersonne(p: Personne): string {
  const adresse = uneLigne(p.adresse).replace(/[<>\s,;]/g, "");
  const nom = uneLigne(p.nom);
  if (!nom) return adresse;
  if (!ASCII.test(nom)) return `${motsEncodes(nom)} <${adresse}>`;
  return `${/^[\w !#$%&'*+\-/=?^`{|}~]+$/.test(nom) && !nom.includes("=?") ? nom : `"${nom.replace(/[\\"]/g, "\\$&")}"`} <${adresse}>`;
}

/** « Wed, 23 Dec 2026 17:05:09 +0100 ». */
export function dateEntete(d: Date): string {
  const deux = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const e = -d.getTimezoneOffset();
  const jour = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
  const mois = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
  return `${jour}, ${deux(d.getDate())} ${mois} ${d.getFullYear()} ${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())} ${e < 0 ? "-" : "+"}${deux(Math.trunc(e / 60))}${deux(e % 60)}`;
}

const pourcent = (s: string) => encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// ------------------------------------------------------------------------------------------- Le corps

export const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Les images collées dans le texte deviennent des pièces « dans le texte » : beaucoup de logiciels n'affichent pas les « data: ». */
export function sortirImages(html: string): { html: string; images: PieceSortante[] } {
  const images: PieceSortante[] = [];
  const sortie = html.replace(/src="data:(image\/[a-z0-9.+-]+);base64,([^"]+)"/gi, (_, type: string, b: string) => {
    const cid = `image${images.length + 1}.${Math.random().toString(36).slice(2, 10)}@pilotage`;
    images.push({ nom: `image${images.length + 1}.${type.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg")}`, type, octets: Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), cid });
    return `src="cid:${cid}"`;
  });
  return { html: sortie, images };
}

const STYLE = "font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.45";
const CITE = "margin:6pt 0 0;padding-left:10pt;border-left:2px solid #ddd";
/** Un paragraphe vide s'écrase chez certains destinataires : je lui donne une ligne. Chaque paragraphe se suit sans blanc, comme à l'écran. */
const paragraphes = (html: string) => html.replace(/<p>\s*<\/p>/g, "<p><br></p>").replace(/<p(?=[ >])(?![^>]*style=)/g, '<p style="margin:0"').replace(/<blockquote>/g, `<blockquote type="cite" style="${CITE}">`);

export const signatureHtml = (s: string) => {
  const [premiere = "", ...suite] = s.trim().split("\n");
  return premiere ? `<div class="dpm-signature" style="margin-top:14pt;color:#3a3a3a"><strong>${echapper(premiere)}</strong>${suite.map((l) => `<br>${echapper(l)}`).join("")}</div>` : "";
};

export function corpsHtml(m: Pick<MessageSortant, "html" | "signature" | "citation">): string {
  const c = m.citation;
  const entete = c && echapper(c.entete).replace(/\n/g, "<br>");
  const cite = !c ? "" : c.genre === "reponse"
    ? `<div class="dpm-citation"><br><div class="moz-cite-prefix">${entete}</div><blockquote type="cite" style="${CITE}">${c.html}</blockquote></div>`
    : `<div class="dpm-citation"><br><div id="divRplyFwdMsg">${entete}</div><br>${c.html}</div>`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"></head><body><div class="dpm-texte" style="${STYLE}">${paragraphes(m.html)}</div>${m.signature.trim() ? `<div style="${STYLE}">${signatureHtml(m.signature)}</div>` : ""}${cite}</body></html>`;
}

const CITATION_INTERIEURE = /<blockquote[^>]*>((?:(?!<blockquote)[\s\S])*?)<\/blockquote>/;
/** Sans ce qui est cité dans le texte : les oublis et les dates fausses des autres ne me regardent pas. */
export function sansCitations(html: string): string {
  let h = html;
  while (CITATION_INTERIEURE.test(h)) h = h.replace(CITATION_INTERIEURE, "");
  return h.replace(/<p[^>]*>(?:(?!<\/p>)[\s\S])* a écrit\s*:\s*<\/p>/g, "");
}

/** Le texte seul de ce qu'on a écrit. Une puce garde son tiret, un lien son adresse, une citation ses chevrons. */
export function texteDe(html: string): string {
  let h = html;
  for (let m = CITATION_INTERIEURE.exec(h); m; m = CITATION_INTERIEURE.exec(h)) h = h.replace(m[0], () => `<div>${texteDe(m![1]).split("\n").map((l) => `&gt; ${echapper(l)}`).join("<br>")}</div>`);
  return htmlEnTexte(
    h
      .replace(/<li>\s*(<p>)?/g, "<li>- ")
      .replace(/<a [^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, u: string, t: string) => (t.replace(/<[^>]*>/g, "").trim() === u.trim() ? t : `${t} (${u})`))
      .replace(/<\/p>\s*<\/li>/g, "</li>")
      .replace(/<img [^>]*>/g, "[image]"),
  ).trim();
}

export function corpsTexte(m: Pick<MessageSortant, "html" | "signature" | "citation">): string {
  const c = m.citation;
  const cite = !c ? "" : c.genre === "reponse" ? `\n\n${c.entete}\n${c.texte.split("\n").map((l) => `> ${l}`.trimEnd()).join("\n")}` : `\n\n${c.entete}\n\n${c.texte}`;
  return `${texteDe(m.html)}${m.signature.trim() ? `\n\n-- \n${m.signature.trim()}` : ""}${cite}\n`;
}

let numero = 0;
const frontiere = () => `=_dpm_${Date.now().toString(36)}_${(++numero).toString(36)}_${Math.random().toString(36).slice(2)}`;

interface Partie {
  entetes: string[];
  corps: string;
}
const partie = (entetes: string[], octets: Uint8Array): Partie => ({ entetes: [...entetes, "Content-Transfer-Encoding: base64"], corps: base64(octets) });
function multi(genre: string, l: Partie[]): Partie {
  if (l.length === 1) return l[0];
  const f = frontiere();
  return { entetes: [`Content-Type: multipart/${genre};\r\n boundary="${f}"`], corps: `${l.map((p) => `--${f}\r\n${p.entetes.join("\r\n")}\r\n\r\n${p.corps}\r\n`).join("")}--${f}--` };
}
const type = (t: string) => (/^[\w.+-]+\/[\w.+-]+$/.test(t) ? t : "application/octet-stream");
const jointe = (p: PieceSortante): Partie => {
  const nom = uneLigne(p.nom) || "piece";
  const ancien = ASCII.test(nom) ? nom.replace(/[\\"]/g, "_") : `=?UTF-8?B?${btoa(String.fromCharCode(...utf8(nom)))}?=`;
  return partie([`Content-Type: ${type(p.type)};\r\n name="${ancien}"`, `Content-Disposition: ${p.cid ? "inline" : "attachment"};\r\n filename*=UTF-8''${pourcent(nom)}`, ...(p.cid ? [`Content-ID: <${uneLigne(p.cid)}>`] : [])], p.octets);
};

/** §MAIL-FABRIQUER — Le message entier, prêt pour le serveur d'envoi. « Bcc » y figure : le programme l'ôte à l'envoi. */
export function fabriquer(m: MessageSortant): Uint8Array {
  const corps = sortirImages(corpsHtml(m));
  const texte = partie(["Content-Type: text/plain; charset=utf-8"], utf8(corpsTexte(m).replace(/\r?\n/g, "\r\n")));
  const riche = partie(["Content-Type: text/html; charset=utf-8"], utf8(corps.html));
  // Seules les images encore citées partent avec le message.
  const images = [...corps.images, ...(m.citation?.images ?? []).filter((i) => i.cid && corps.html.includes(i.cid))];
  const contenu = multi("mixed", [multi("alternative", [texte, multi("related", [riche, ...images.map(jointe)])]), ...m.pieces.map(jointe)]);
  const liste = (nom: string, l: Personne[]) => (l.length ? [`${nom}: ${l.map(ecrirePersonne).join(",\r\n ")}`] : []);
  const entetes = [
    `From: ${ecrirePersonne(m.de)}`,
    ...liste("To", m.a),
    ...liste("Cc", m.cc),
    ...liste("Bcc", m.cci),
    `Subject: ${motsEncodes(m.objet)}`,
    `Date: ${dateEntete(m.date)}`,
    `Message-ID: ${uneLigne(m.messageId)}`,
    ...(m.enReponseA ? [`In-Reply-To: ${uneLigne(m.enReponseA)}`] : []),
    ...(m.references.length ? [`References: ${m.references.slice(-20).map(uneLigne).join("\r\n ")}`] : []),
    ...(m.important ? ["Importance: high", "X-Priority: 1"] : []),
    "MIME-Version: 1.0",
    ...contenu.entetes,
  ];
  return utf8(`${entetes.join("\r\n")}\r\n\r\n${contenu.corps}\r\n`);
}

export const nouvelIdentifiant = (adresse: string) => `<${crypto.randomUUID()}@${/@([\w.-]+)$/.exec(adresse)?.[1] ?? "pilotage.invalid"}>`;

// ------------------------------------------------------------------------------------------- Répondre, transférer

const memeAdresse = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const sansDoublons = (l: Personne[], sauf: string[] = []): Personne[] => l.filter((p, i) => !sauf.some((s) => memeAdresse(s, p.adresse)) && l.findIndex((x) => memeAdresse(x.adresse, p.adresse)) === i);

/** §MAIL-REPONDRE — À qui répondre. « Moi » : toutes les adresses de l'agent, pour ne pas s'écrire à soi-même. */
export function destinatairesReponse(r: Pick<Resume, "de" | "a" | "cc" | "repondreA">, moi: string[], tous: boolean): { a: Personne[]; cc: Personne[] } {
  const deMoi = r.de && moi.some((x) => memeAdresse(x, r.de!.adresse));
  // Répondre à son propre message, c'est relancer ceux à qui on l'avait écrit.
  const premier = deMoi ? r.a : r.repondreA.length ? r.repondreA : r.de ? [r.de] : [];
  const a = sansDoublons(premier, deMoi ? moi : []);
  if (!tous) return { a: a.length ? a : premier.slice(0, 1), cc: [] };
  const autres = sansDoublons(deMoi ? r.cc : [...r.a, ...r.cc], [...moi, ...a.map((p) => p.adresse)]);
  return { a: a.length ? a : premier.slice(0, 1), cc: autres };
}

export const objetReponse = (objet: string) => `RE: ${objetNu(objet)}`.trim();
export const objetTransfert = (objet: string) => `TR: ${objetNu(objet)}`.trim();
const quand = (d: Date | null) => (d ? `${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "");
const adresseLisible = (p: Personne) => (p.nom ? `${p.nom} <${p.adresse}>` : p.adresse);

export const enteteReponse = (r: Pick<Resume, "de" | "date">) => `Le ${quand(r.date) || "message précédent"}, ${nomDe(r.de)} a écrit :`;
export function enteteTransfert(r: Pick<Resume, "de" | "a" | "cc" | "objet" | "date">): string {
  return ["-------- Message transféré --------", `De : ${r.de ? adresseLisible(r.de) : ""}`, `Date : ${quand(r.date)}`, `Objet : ${r.objet}`, `À : ${r.a.map(adresseLisible).join(", ")}`, ...(r.cc.length ? [`Copie : ${r.cc.map(adresseLisible).join(", ")}`] : [])].join("\n");
}

/** « mailto:a@b.fr?subject=…&body=… » → de quoi ouvrir un message. */
export function lireMailto(href: string): { a: Personne[]; cc: Personne[]; cci: Personne[]; objet: string; corps: string } {
  const [adresses, requete = ""] = href.replace(/^mailto:/i, "").split("?");
  const lire = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  const p = new Map(requete.split("&").filter(Boolean).map((x) => [x.split("=")[0].toLowerCase(), lire(x.slice(x.indexOf("=") + 1))] as const));
  const personnes = (s: string) => lire(s).split(/[,;]/).map((x) => x.trim()).filter((x) => ADRESSE.test(x)).map((adresse) => ({ nom: "", adresse }));
  return { a: [...personnes(adresses), ...personnes(p.get("to") ?? "")], cc: personnes(p.get("cc") ?? ""), cci: personnes(p.get("bcc") ?? ""), objet: uneLigne(p.get("subject") ?? ""), corps: (p.get("body") ?? "").replace(/\r\n/g, "\n") };
}
/** Un texte cité : des sauts de ligne, et non des paragraphes, que certains logiciels écarteraient. */
export const texteCite = (t: string) => echapper(t).replace(/\n/g, "<br>");
export const texteVersHtml = (t: string) => t.split("\n").map((l) => `<p>${echapper(l)}</p>`).join("");

/** Une adresse que le serveur d'envoi acceptera d'écrire (le programme vérifie de même). */
export const ADRESSE = /^[^\s@<>()[\],;:\\"\u0080-\uffff]+@(?:[a-z0-9-]+\.)+[a-z0-9-]{2,}$/i;

// ------------------------------------------------------------------------------------------- Les oublis

/**
 * §MAIL-PIECE-OUBLIEE — Le texte annonce-t-il une pièce jointe ? Rend les mots qui le disent, ou une chaîne vide.
 * « Nous nous joignons à vous » ou « vous pouvez me joindre » n'annoncent rien.
 */
export function pieceAnnoncee(texte: string): string {
  const m = /(?<![\p{L}])(ci[- ]joint(?:e?s?)|ci[- ]annexé(?:e?s?)|(?:en )?pi[èe]ces?[- ]jointes?|en p\.?j\.?(?![\p{L}])|p\.j\.|(?:je|nous) (?:vous |te |t['’]|leur |lui )?(?:joins|joignons|transmets en annexe)(?! par| au| à)|en annexe(?: de ce (?:message|courriel|mail))?|(?:document|fichier|tableau|courrier|note|liste|compte rendu|formulaire|planning|convention|arrêté)s? (?:joint|annexé|attaché)(?:e?s?)|en attachement|vous trouverez (?:joint|annexé)(?:e?s?))(?![\p{L}])/iu.exec(texte);
  return m ? m[1].trim() : "";
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
/** §MAIL-JOUR-FAUX — « mardi 14 janvier » quand le 14 est un jeudi : l'erreur qui fait manquer un rendez-vous. */
export function joursFaux(texte: string, maintenant = new Date()): { ecrit: string; juste: string }[] {
  const faux: { ecrit: string; juste: string }[] = [];
  for (const m of texte.matchAll(/(?<![\p{L}])(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+(\d{1,2})(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)(?:\s+(\d{4}))?/giu)) {
    const mois = MOIS.indexOf(normaliser(m[3]));
    const jour = Number(m[2]);
    // Sans année, je prends la plus proche d'aujourd'hui : « 14 janvier », écrit en décembre, est dans trois semaines.
    const annees = m[4] ? [Number(m[4])] : [-1, 0, 1].map((x) => maintenant.getFullYear() + x);
    const dates = annees.map((a) => new Date(a, mois, jour)).filter((d) => d.getDate() === jour).sort((a, b) => Math.abs(a.getTime() - maintenant.getTime()) - Math.abs(b.getTime() - maintenant.getTime()));
    if (!dates.length) continue;
    const vrai = JOURS[dates[0].getDay()];
    if (vrai !== m[1].toLowerCase()) faux.push({ ecrit: m[0], juste: `${vrai} ${jour === 1 ? "1er" : jour} ${m[3].toLowerCase()}` });
  }
  return faux;
}

export type Controle =
  | { type: "piece"; mots: string }
  | { type: "objet" }
  | { type: "jour"; ecrit: string; juste: string }
  | { type: "visibles"; nombre: number }
  | { type: "lourd"; taille: number }
  | { type: "vide" };

const LOURD = 15 * 1024 * 1024;
/** §MAIL-CONTROLES — Ce qu'on regrette d'avoir laissé passer, relu avant l'envoi. */
export function controles(m: { a: Personne[]; cc: Personne[]; objet: string; html: string; pieces: { octets: Uint8Array }[]; citation?: { genre: string } | null }, maintenant = new Date()): Controle[] {
  const texte = texteDe(sansCitations(m.html));
  const l: Controle[] = [];
  const mots = m.pieces.length ? "" : pieceAnnoncee(`${m.objet}\n${texte}`);
  if (mots) l.push({ type: "piece", mots });
  if (!m.objet.trim()) l.push({ type: "objet" });
  if (!texte && m.citation?.genre !== "transfert" && !m.pieces.length) l.push({ type: "vide" });
  for (const j of joursFaux(texte, maintenant)) l.push({ type: "jour", ...j });
  const visibles = [...m.a, ...m.cc].filter((p) => ADRESSE.test(p.adresse) && adresseExterieure(p.adresse)).length;
  if (visibles >= 5) l.push({ type: "visibles", nombre: visibles });
  // En voyage, une pièce pèse un tiers de plus.
  const taille = m.pieces.reduce((s, p) => s + p.octets.length, 0);
  if (taille > LOURD) l.push({ type: "lourd", taille });
  return l;
}

// ------------------------------------------------------------------------------------------- Les destinataires

export interface Contact {
  nom: string;
  adresse: string;
  /** « Bureau 1D », « Lucé · 0289906F »… */
  detail: string;
  sorte: "agent" | "fiche" | "vu" | "groupe";
  /** Un groupe : toutes ses personnes. */
  personnes?: Personne[];
}

/** §MAIL-SUGGERER — Les contacts dont chaque mot tapé commence un mot du nom, de l'adresse ou du détail ; les plus écrits d'abord. */
export function suggerer(texte: string, contacts: Contact[], poids: ReadonlyMap<string, number>, deja: string[], max = 7): Contact[] {
  const mots = normaliser(texte).split(" ").filter(Boolean);
  if (!mots.length) return [];
  const pris = new Set(deja.map((a) => a.toLowerCase()));
  const rang = { agent: 0, groupe: 1, fiche: 2, vu: 3 };
  const vus = new Set<string>();
  const l: { c: Contact; note: number }[] = [];
  for (const c of contacts) {
    const cle = c.adresse.toLowerCase();
    if (c.sorte !== "groupe" && (pris.has(cle) || vus.has(cle))) continue;
    const nom = ` ${normaliser(c.nom)}`;
    const tout = `${nom} ${normaliser(c.adresse)} ${normaliser(c.detail)}`;
    if (!mots.every((x) => tout.includes(` ${x}`))) continue;
    if (c.sorte !== "groupe") vus.add(cle);
    l.push({ c, note: (poids.get(cle) ?? 0) * 10 + (mots.every((x) => nom.includes(` ${x}`)) ? 5 : 0) - rang[c.sorte] });
  }
  return l.sort((a, b) => b.note - a.note || a.c.nom.localeCompare(b.c.nom, "fr")).slice(0, max).map((x) => x.c);
}
