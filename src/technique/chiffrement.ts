/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHIFFREMENT — Version 0.27.0 (lot 17b) : le chiffrement de bout en bout de la messagerie.
 *
 * Tout repose sur la cryptographie du navigateur (WebCrypto), sans bibliothèque ni serveur :
 *  - chaque poste (un navigateur, sur un ordinateur ou un téléphone) a sa paire de clés ECDH P-256.
 *    La clé privée naît dans le navigateur, n'en sort jamais (non exportable), et reste rangée dans
 *    sa base locale (IndexedDB, §CHIFFREMENT-POSTE) ; la clé publique est publiée dans Grist ;
 *  - chaque conversation a sa clé AES-GCM de 256 bits, tirée au hasard. Elle est remise à chaque
 *    poste de chaque membre dans une « enveloppe » : ECDH entre une clé éphémère et la clé publique
 *    du poste, HKDF-SHA-256, puis AES-GCM (le schéma dit ECIES). Seul ce poste peut l'ouvrir ;
 *  - un message est chiffré en AES-GCM (vecteur de 12 octets tiré au hasard) avec la clé de sa
 *    conversation ; les données associées lient le texte chiffré à sa conversation et à la version
 *    de la clé : un texte déplacé d'une conversation à l'autre ne s'ouvre pas ;
 *  - la clé de secours (§CHIFFREMENT-SECOURS) est une paire de clés comme un poste, dont la clé
 *    privée est rangée dans Grist chiffrée par un secret de 200 bits que seul l'agent connaît
 *    (40 caractères, à garder en lieu sûr). Elle reçoit les enveloppes comme un poste ; avec le
 *    secret, un nouveau poste les rouvre quand aucun autre poste n'est là pour le confirmer.
 *
 * Grist ne voit passer que des textes chiffrés, et qui a écrit quand (son historique le garde) :
 * jamais ce qui est écrit. Le fichier ne dépend pas de la page : il se teste dans Node
 * (lot027.test.ts), qui a la même WebCrypto.
 */

const sub = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();
const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

export function enBase64(o: Uint8Array): string {
  let s = "";
  for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s);
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
}
const aleatoire = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export interface PaireDeCles {
  privee: CryptoKey;
  publique: JsonWebKey;
}

/** §CHIFFREMENT-PAIRE — Une paire de clés de poste ; `exportable` seulement pour la clé de secours. */
export async function genererPaire(exportable = false): Promise<PaireDeCles> {
  const p = (await sub().generateKey(ECDH, exportable, ["deriveKey", "deriveBits"])) as CryptoKeyPair;
  const publique = await sub().exportKey("jwk", p.publicKey);
  return { privee: p.privateKey, publique: { kty: publique.kty, crv: publique.crv, x: publique.x, y: publique.y } };
}

const importerPublique = (jwk: JsonWebKey) => sub().importKey("jwk", { ...jwk, key_ops: [], ext: true }, ECDH, true, []);

/** La clé AES qui scelle une enveloppe : ECDH, puis HKDF-SHA-256. */
async function cleEnveloppe(privee: CryptoKey, publique: CryptoKey, sel: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const secret = await sub().deriveBits({ name: "ECDH", public: publique }, privee, 256);
  const base = await sub().importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return sub().deriveKey({ name: "HKDF", hash: "SHA-256", salt: sel, info: enc.encode("dpm-enveloppe-v1") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Une nouvelle clé de conversation (exportable : elle voyage dans les enveloppes). */
export const genererCleConversation = () => sub().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]) as Promise<CryptoKey>;

/**
 * §CHIFFREMENT-ENVELOPPE — La clé d'une conversation, scellée pour un poste. Format (base64 de
 * JSON) : clé publique éphémère, sel, vecteur, texte chiffré. `contexte` (« 12:1 » : conversation
 * et version) est lié au scellement : une enveloppe recopiée ailleurs ne s'ouvre pas.
 */
export async function envelopper(cle: CryptoKey, pour: JsonWebKey, contexte: string): Promise<string> {
  const eph = await genererPaire();
  const sel = aleatoire(16);
  const iv = aleatoire(12);
  const k = await cleEnveloppe(eph.privee, await importerPublique(pour), sel);
  const brute = new Uint8Array(await sub().exportKey("raw", cle));
  const c = new Uint8Array(await sub().encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(contexte) }, k, brute));
  return btoa(JSON.stringify({ e: eph.publique, s: enBase64(sel), i: enBase64(iv), c: enBase64(c) }));
}

export async function ouvrirEnveloppe(enveloppe: string, privee: CryptoKey, contexte: string): Promise<CryptoKey> {
  const o = JSON.parse(atob(enveloppe)) as { e: JsonWebKey; s: string; i: string; c: string };
  const k = await cleEnveloppe(privee, await importerPublique(o.e), deBase64(o.s));
  const brute = await sub().decrypt({ name: "AES-GCM", iv: deBase64(o.i), additionalData: enc.encode(contexte) }, k, deBase64(o.c));
  return sub().importKey("raw", brute, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

/** §CHIFFREMENT-MESSAGE — Un contenu (objet JSON) chiffré : « vecteur.texte », en base64. */
export async function chiffrer(contenu: unknown, cle: CryptoKey, contexte: string): Promise<string> {
  const iv = aleatoire(12);
  const c = new Uint8Array(await sub().encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(contexte) }, cle, enc.encode(JSON.stringify(contenu))));
  return `${enBase64(iv)}.${enBase64(c)}`;
}

export async function dechiffrer<T = unknown>(texte: string, cle: CryptoKey, contexte: string): Promise<T> {
  const [iv, c] = texte.split(".");
  const clair = await sub().decrypt({ name: "AES-GCM", iv: deBase64(iv), additionalData: enc.encode(contexte) }, cle, deBase64(c));
  return JSON.parse(dec.decode(clair)) as T;
}

/* ———————————————————————————————————————————— §CHIFFREMENT-SECOURS */

/** L'alphabet de Crockford : sans I, L, O ni U, pour éviter les confusions à la saisie. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Un secret de secours : 25 octets aléatoires, écrits en 40 caractères (8 groupes de 5). */
export function genererSecret(): string {
  const o = aleatoire(25);
  let bits = 0;
  let valeur = 0;
  let s = "";
  for (const b of o) {
    valeur = (valeur << 8) | b;
    bits += 8;
    while (bits >= 5) {
      s += ALPHABET[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return s.match(/.{5}/g)!.join("-");
}

/** Le secret tel que tapé : majuscules, sans tirets ni espaces, O lu 0, I et L lus 1. */
export function normaliserSecret(saisi: string): string {
  return saisi.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
}

export const secretValide = (saisi: string) => new RegExp(`^[${ALPHABET}]{40}$`).test(normaliserSecret(saisi));

async function cleDuSecret(secret: string, email: string): Promise<CryptoKey> {
  const base = await sub().importKey("raw", enc.encode(normaliserSecret(secret)), "HKDF", false, ["deriveKey"]);
  return sub().deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("dpm-secours-v1"), info: enc.encode(email.trim().toLowerCase()) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Une clé de secours : sa clé publique, et sa clé privée chiffrée par le secret (à ranger dans Grist). */
export async function creerSecours(secret: string, email: string): Promise<{ publique: JsonWebKey; priveeChiffree: string }> {
  const p = await genererPaire(true);
  const pkcs8 = new Uint8Array(await sub().exportKey("pkcs8", p.privee));
  const iv = aleatoire(12);
  const c = new Uint8Array(await sub().encrypt({ name: "AES-GCM", iv }, await cleDuSecret(secret, email), pkcs8));
  return { publique: p.publique, priveeChiffree: `${enBase64(iv)}.${enBase64(c)}` };
}

/** La clé privée de secours, rouverte avec le secret ; une erreur si le secret ne convient pas. */
export async function ouvrirSecours(priveeChiffree: string, secret: string, email: string): Promise<CryptoKey> {
  const [iv, c] = priveeChiffree.split(".");
  const pkcs8 = await sub().decrypt({ name: "AES-GCM", iv: deBase64(iv) }, await cleDuSecret(secret, email), deBase64(c));
  return sub().importKey("pkcs8", pkcs8, ECDH, false, ["deriveKey", "deriveBits"]);
}

/** L'empreinte courte d'une clé publique (pour reconnaître un poste à l'œil : « 7KQ2-M9XA »). */
export async function empreinte(jwk: JsonWebKey): Promise<string> {
  const h = new Uint8Array(await sub().digest("SHA-256", enc.encode(`${jwk.x}.${jwk.y}`)));
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[h[i] & 31];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/* ———————————————————————————————————————————— §CHIFFREMENT-POSTE : la clé du poste, dans le navigateur */

export interface ClePoste {
  /** Numéro de la ligne ClesPostes. */
  id: number;
  email: string;
  privee: CryptoKey;
  publique: JsonWebKey;
}

const BASE = "dpm-messagerie";
const RAYON = "postes";

function base(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(RAYON);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

/** La clé de ce poste pour cet agent (plusieurs agents peuvent partager un navigateur : une clé chacun). */
export async function lireClePoste(email: string): Promise<ClePoste | null> {
  if (typeof indexedDB === "undefined") return null;
  const b = await base();
  return new Promise((ok) => {
    const r = b.transaction(RAYON).objectStore(RAYON).get(email.toLowerCase());
    r.onsuccess = () => ok((r.result as ClePoste | undefined) ?? null);
    r.onerror = () => ok(null);
  });
}

export async function ecrireClePoste(c: ClePoste): Promise<void> {
  const b = await base();
  await new Promise<void>((ok, ko) => {
    const t = b.transaction(RAYON, "readwrite");
    t.objectStore(RAYON).put(c, c.email.toLowerCase());
    t.oncomplete = () => ok();
    t.onerror = () => ko(t.error);
  });
  // Demande au navigateur de ne pas effacer cette base pour faire de la place.
  void navigator.storage?.persist?.().catch(() => undefined);
}

export async function oublierClePoste(email: string): Promise<void> {
  const b = await base();
  await new Promise<void>((ok) => {
    const t = b.transaction(RAYON, "readwrite");
    t.objectStore(RAYON).delete(email.toLowerCase());
    t.oncomplete = () => ok();
    t.onerror = () => ok();
  });
}

/** Un nom lisible pour le poste : « Chrome sur Windows », « Safari sur iPhone »… */
export function nomDuPoste(ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): string {
  const nav = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) && !/Chromium/.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navigateur";
  const sys = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return sys ? `${nav} sur ${sys}` : nav;
}
