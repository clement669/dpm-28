/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIEL-EML — Version 0.53.0 : un courriel prêt à partir, pièce jointe comprise, en fichier .eml.
 *
 * Un lien mailto: ne sait pas joindre de fichier. Un fichier .eml, lui, porte le destinataire,
 * l'objet, le message et la lettre en PDF ; marqué « X-Unsent: 1 », Outlook l'ouvre comme un
 * brouillon qu'il reste à envoyer (Thunderbird : « Modifier en tant que nouveau message »). Rien ne
 * part tout seul : l'agent relit, puis envoie.
 */
import { strToU8 } from "fflate";

export interface PieceJointe {
  nom: string;
  octets: Uint8Array;
  type?: string;
}

export interface CourrielEml {
  a: string[];
  objet: string;
  corps: string;
  pieces?: PieceJointe[];
}

/** Base64 d'octets, coupé en lignes de 76 caractères (RFC 2045). */
export function base64(octets: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(bin).replace(/.{76}(?=.)/g, "$&\r\n");
}

/** Un en-tête en UTF-8 (« =?UTF-8?B?…?= »), seulement s'il le faut. */
export function enTeteUtf8(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  return `=?UTF-8?B?${btoa(String.fromCharCode(...strToU8(s)))}?=`;
}

export function fichierEml(c: CourrielEml): Uint8Array {
  const frontiere = `----=_Pilotage_${Math.random().toString(36).slice(2)}`;
  const texte = c.corps.replace(/\r?\n/g, "\r\n");
  const lignes = [
    `To: ${c.a.join(", ")}`,
    `Subject: ${enTeteUtf8(c.objet)}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${frontiere}"`,
    "",
    `--${frontiere}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64(strToU8(texte)),
  ];
  for (const p of c.pieces ?? []) {
    const nom = enTeteUtf8(p.nom);
    lignes.push(
      `--${frontiere}`,
      `Content-Type: ${p.type ?? "application/pdf"}; name="${nom}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${nom}"`,
      "",
      base64(p.octets),
    );
  }
  lignes.push(`--${frontiere}--`, "");
  return strToU8(lignes.join("\r\n"));
}

/** Un nom de fichier sans caractère interdit par Windows. */
export const nomDeFichier = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
