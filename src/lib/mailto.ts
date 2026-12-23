/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAILTO — Lot 10 (0.107.0) : un lien « mailto: » cliqué ailleurs (une page web, un PDF, Word) devient
 * un message à écrire dans la boîte mail. Le lien suit la RFC 6068 : des adresses séparées par des
 * virgules, puis ?subject=…&cc=…&body=…, le tout encodé en pourcentages.
 *
 * Ce fichier ne dépend pas du navigateur (testable).
 */

export interface LienCourriel {
  a: string[];
  cc: string[];
  cci: string[];
  objet: string;
  corps: string;
}

const ADRESSE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

function decoder(t: string): string {
  try {
    return decodeURIComponent(t.replace(/\+/g, "%2B"));
  } catch {
    return t;
  }
}

const adresses = (t: string) =>
  decoder(t)
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter((x) => ADRESSE.test(x));

/** Lire un lien « mailto: » ; les adresses mal formées sont écartées, le reste gardé tel quel. */
export function lireMailto(lien: string): LienCourriel | null {
  const m = /^mailto:([^?]*)(?:\?(.*))?$/is.exec(lien.trim());
  if (!m) return null;
  const r: LienCourriel = { a: adresses(m[1]), cc: [], cci: [], objet: "", corps: "" };
  for (const morceau of (m[2] ?? "").split("&")) {
    const i = morceau.indexOf("=");
    if (i < 0) continue;
    const cle = morceau.slice(0, i).toLowerCase();
    const valeur = morceau.slice(i + 1);
    if (cle === "to") r.a.push(...adresses(valeur));
    else if (cle === "cc") r.cc.push(...adresses(valeur));
    else if (cle === "bcc") r.cci.push(...adresses(valeur));
    else if (cle === "subject") r.objet = decoder(valeur).slice(0, 500);
    else if (cle === "body") r.corps = decoder(valeur).replace(/\r\n/g, "\n").slice(0, 50_000);
  }
  return r;
}

/** Le corps d'un lien, en HTML simple pour l'éditeur (paragraphes, sauts de ligne), échappé. */
export function corpsEnHtml(t: string): string {
  const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return t
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => `<p>${e(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
