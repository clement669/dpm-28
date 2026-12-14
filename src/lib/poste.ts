/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-LECTURES — Pour le logiciel du poste (poste/pilotage) : lire l'adresse d'un document Grist, et
 * dire en clair ce que signifie la réponse d'une vérification (clé Grist, document, Albert).
 *
 * Logique pure, sans réseau : le programme fait l'appel et rend la réponse brute ; c'est ici qu'on la
 * traduit pour l'agent. Les tests sont dans src/lib/poste.test.ts.
 */

/** Une adresse de document Grist, ramenée au serveur et à l'identifiant du document. */
export interface AdresseDocument {
  /** « https://grist.numerique.gouv.fr » */
  serveur: string;
  /** « jxzibkQQRb19 » */
  document: string;
}

/**
 * L'adresse d'un document, tirée de ce que l'agent colle : l'adresse affichée par le navigateur
 * (…/o/équipe/IDENTIFIANT/Nom-du-document/p/3, …/doc/IDENTIFIANT), une adresse de l'API
 * (…/api/docs/IDENTIFIANT/…), avec ou sans « https:// ». Renvoie null si elle n'est pas lisible.
 */
export function analyserAdresseDocument(saisie: string): AdresseDocument | null {
  let s = saisie.trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !u.hostname.includes(".")) return null;
  const p = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  let i = 0;
  if (p[i] === "o") i += 2;
  if (p[i] === "api" && p[i + 1] === "docs") i += 2;
  else if (p[i] === "doc") i += 1;
  const document = p[i] ?? "";
  // Un identifiant Grist : lettres et chiffres, assez long pour ne pas être un nom de page.
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(document)) return null;
  return { serveur: u.origin, document };
}

/**
 * §POSTE-CLE-FORME — Une clé Grist a-t-elle la bonne forme ? 40 caractères hexadécimaux (chiffres, a à f).
 * « incomplete » : ce qui est collé y ressemble, mais pas en entier ; null : ce n'en est visiblement pas une.
 */
export function lireCleGrist(saisie: string): "ok" | "incomplete" | null {
  const s = saisie.trim();
  if (/^[0-9a-f]{40}$/i.test(s)) return "ok";
  if (/^[0-9a-f]+$/i.test(s)) return "incomplete";
  return null;
}

/** La réponse brute du programme (§POSTE-PILOTAGE-VERIFIER). */
export interface ReponsePoste {
  statut: number;
  corps: string;
  erreur: string;
  chemin: string;
  duree_ms: number;
}

export type Verification = "profil" | "document" | "albert";

/** Ce que l'agent lit : un niveau (pour la couleur), une phrase, et un détail technique éventuel. */
export interface Lecture {
  niveau: "ok" | "ko" | "attention";
  texte: string;
  detail?: string;
}

function json(corps: string): unknown {
  try {
    return JSON.parse(corps);
  } catch {
    return null;
  }
}

/** Une page de la protection anti-robots (Imperva) au lieu de la réponse attendue. */
const antiRobot = (r: ReponsePoste) => /^\s*</.test(r.corps) && /incapsula|imperva|_incap_|captcha|robot/i.test(r.corps);

/** Le pluriel le plus simple : « 1 table », « 56 tables ». */
const nombre = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** §POSTE-LECTURES-VERDICT — Ce que veut dire la réponse d'une vérification. */
export function lireVerification(quoi: Verification, r: ReponsePoste): Lecture {
  if (r.statut === 0) {
    if (/manquante$/.test(r.erreur)) return { niveau: "attention", texte: `Pas vérifié : ${r.erreur}.` };
    return { niveau: "ko", texte: "Pas de réponse : le réseau ou le proxy bloque l'appel.", detail: [r.erreur, r.chemin].filter(Boolean).join(" — ") };
  }
  if (antiRobot(r)) return { niveau: "ko", texte: "La protection anti-robots du site a bloqué l'appel.", detail: `Code ${r.statut}` };
  const corps = json(r.corps) as Record<string, unknown> | null;
  if (quoi === "albert") {
    if (r.statut === 401 || r.statut === 403) return { niveau: "ko", texte: "Albert refuse la clé : vérifiez-la, ou créez-en une nouvelle." };
    const modeles = Array.isArray(corps?.data) ? corps.data.length : 0;
    if (r.statut === 200 && modeles) return { niveau: "ok", texte: `Albert répond (${nombre(modeles, "modèle")} disponible${modeles > 1 ? "s" : ""}).` };
    return { niveau: "ko", texte: `Albert a répondu de façon inattendue (code ${r.statut}).`, detail: r.corps.slice(0, 300) };
  }
  if (r.statut === 401) return { niveau: "ko", texte: "Grist ne reconnaît pas la clé : vérifiez-la dans votre profil Grist." };
  if (quoi === "profil") {
    const nom = typeof corps?.name === "string" ? corps.name : "";
    const email = typeof corps?.email === "string" ? corps.email : "";
    if (r.statut === 200 && (nom || email)) return { niveau: "ok", texte: `Grist reconnaît la clé : vous êtes ${nom || email}${nom && email ? ` (${email})` : ""}.` };
    return { niveau: "ko", texte: `Grist a répondu de façon inattendue (code ${r.statut}).`, detail: r.corps.slice(0, 300) };
  }
  if (r.statut === 403) return { niveau: "ko", texte: "Grist refuse l'accès à ce document pour ce compte." };
  if (r.statut === 404) return { niveau: "ko", texte: "Grist ne trouve pas ce document : vérifiez son adresse." };
  const tables = Array.isArray(corps?.tables) ? corps.tables.length : 0;
  if (r.statut === 200 && tables) return { niveau: "ok", texte: `Le document est lisible (${nombre(tables, "table")}).` };
  return { niveau: "ko", texte: `Grist a répondu de façon inattendue (code ${r.statut}).`, detail: r.corps.slice(0, 300) };
}
