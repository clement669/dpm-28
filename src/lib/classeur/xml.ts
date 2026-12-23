/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-XML — Version 0.110.0 : un petit lecteur de XML, pour les fichiers d'un classeur (le navigateur a le
 * sien, mais pas les essais automatiques, et il est lent sur une grande feuille). Il ne connaît ni les entités
 * déclarées ni les DTD : un classeur n'en contient pas.
 */
export interface Noeud {
  /** Le nom, sans son préfixe (« x14:formula1 » → « formula1 »). */
  n: string;
  a: Record<string, string>;
  e: Noeud[];
  /** Le texte directement dedans. */
  t: string;
}

export const decoder = (t: string) =>
  t.includes("&") ? t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (tout, hex, dec, nom) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[nom as string] ?? tout)) : t;
/** Excel écrit un caractère interdit en XML « _x000D_ ». */
export const decoderExcel = (t: string) => decoder(t.includes("\r") ? t.replace(/\r\n?/g, "\n") : t).replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

export const coder = (t: string) => t.replace(/[&<>"\n\t]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\n": "&#10;", "\t": "&#9;" })[c]!).replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g, "");
/** Un texte posé entre deux balises (les retours à la ligne y restent tels quels). */
export const coderTexte = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/_(?=x[0-9A-F]{4}_)/g, "_x005F_");

const sansPrefixe = (n: string) => n.slice(n.indexOf(":") + 1);
export function attributs(t: string): Record<string, string> {
  const r: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (let m = re.exec(t); m; m = re.exec(t)) r[m[1]] = decoder(m[2] ?? m[3]);
  return r;
}

export function lireXml(xml: string): Noeud {
  const racine: Noeud = { n: "", a: {}, e: [], t: "" };
  const pile = [racine];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!(?:[^>]*)>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const haut = pile[pile.length - 1];
    if (m[6] !== undefined) haut.t += decoder(m[6]);
    else if (m[1] !== undefined) haut.t += m[1];
    else if (m[2] !== undefined) {
      if (pile.length > 1) pile.pop();
    } else if (m[3] !== undefined) {
      const noeud: Noeud = { n: sansPrefixe(m[3]), a: m[4] ? attributs(m[4]) : {}, e: [], t: "" };
      haut.e.push(noeud);
      if (!m[5]) pile.push(noeud);
    }
  }
  return racine;
}

export const fils = (x: Noeud | undefined, n: string) => x?.e.find((k) => k.n === n);
export const tous = (x: Noeud | undefined, n: string) => x?.e.filter((k) => k.n === n) ?? [];
/** Suit un chemin (« styleSheet/fonts »). */
export const chemin = (x: Noeud | undefined, c: string) => c.split("/").reduce<Noeud | undefined>((k, n) => fils(k, n), x);
export const vrai = (v: string | undefined) => v === "1" || v === "true";

/** Un attribut écrit s'il a une valeur. */
export const attr = (n: string, v: string | number | boolean | undefined | null) => (v === undefined || v === null || v === false ? "" : ` ${n}="${v === true ? 1 : typeof v === "number" ? v : coder(v)}"`);
export const attrs = (o: Record<string, string | number | boolean | undefined>) => Object.entries(o).map(([n, v]) => attr(n, v)).join("");
