/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §VISIO-LIENS — Lot 13 : les liens de visioconférence des événements (Visio de l'État, Webconférence,
 * Teams…), vérifiés et reconnus pour afficher le bon nom.
 */

/** Visio, l'outil de visioconférence de La Suite numérique (agents de l'État, connexion ProConnect). */
export const ADRESSE_VISIO = "https://visio.numerique.gouv.fr/";

/**
 * Lien saisi → adresse propre, ou null s'il ne ressemble pas à une adresse web.
 * « visio.numerique.gouv.fr/abc » est accepté (https:// ajouté) ; un texte vide donne "".
 */
export function normaliserLienVisio(saisie: string): string | null {
  const t = saisie.trim();
  if (!t) return "";
  const avecProtocole = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(avecProtocole);
    if (!["https:", "http:"].includes(u.protocol) || !u.hostname.includes(".")) return null;
    return u.href;
  } catch {
    return null;
  }
}

const FOURNISSEURS: [RegExp, string][] = [
  [/(^|\.)visio\.numerique\.gouv\.fr$/, "Visio (La Suite numérique)"],
  [/(^|\.)webconf\.numerique\.gouv\.fr$/, "Webconférence de l'État"],
  [/(^|\.)webinaire\.numerique\.gouv\.fr$/, "Webinaire de l'État"],
  [/(^|\.)(teams\.microsoft\.com|teams\.live\.com)$/, "Microsoft Teams"],
  [/(^|\.)zoom\.us$/, "Zoom"],
  [/(^|\.)tchap\.gouv\.fr$/, "Tchap"],
];

/** « Visio (La Suite numérique) », « Microsoft Teams »… ou le nom du site. */
export function fournisseurVisio(lien: string): string {
  try {
    const hote = new URL(lien).hostname.toLowerCase();
    return FOURNISSEURS.find(([r]) => r.test(hote))?.[1] ?? hote.replace(/^www\./, "");
  } catch {
    return "";
  }
}
