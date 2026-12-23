/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-SERIE-LOGIQUE — Version 0.106.0 : les envois en nombre par la boîte mail. Un message par personne, à son
 * nom : les champs du publipostage («Formule d'appel», «Commune»…) marchent aussi dans un courriel écrit à la main.
 */
import type { Fiche } from "./annuaire";
import { echapper } from "./mailEcrire";
import { nomDe, Personne } from "./mail";
import { bilan, Destinataire, fusionner, OptionsFusion } from "./publipostage";
import { htmlEnTexte } from "./courrielLu";

/** Le destinataire du publipostage derrière une adresse : sa fiche de l'annuaire, sinon son seul nom (sans fonction connue, la formule reste « Madame, Monsieur »). */
export function destinataireDe(p: Personne, fiches: Map<string, Fiche>): Destinataire {
  const cle = p.adresse.trim().toLowerCase();
  const f = fiches.get(cle);
  if (f) return { cle: f.cle, fiche: f, etablissements: f.categorie === "mairie" ? [] : [f] };
  const fiche = { cle: `mail:${cle}`, categorie: "service", nom: nomDe(p), nature: "", statut: "", uai: "", commune: "", codeCommune: "", codePostal: "", adresse: [], telephone: "", courriel: p.adresse, circonscription: "", bassin: "", options: [], horaires: [], responsable: { fonction: "", civilite: "", nom: p.nom }, note: "" } as unknown as Fiche;
  return { cle: fiche.cle, fiche, etablissements: [] };
}
export const fichesParAdresse = (fiches: Fiche[]) => new Map(fiches.filter((f) => f.courriel).map((f) => [f.courriel.trim().toLowerCase(), f]));

const JETON_HTML = /«([^«»<>\n]{1,120})»/g;
const lisible = (s: string) => s.replace(/&nbsp;/g, "\u00a0").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");
/** Remplit les champs d'un texte d'éditeur. Une vraie citation entre guillemets reste intacte. */
export const fusionnerHtml = (html: string, d: Destinataire, o: OptionsFusion) =>
  html.replace(JETON_HTML, (brut, dedans: string) => {
    const jeton = `«${lisible(dedans)}»`;
    const v = fusionner(jeton, d, o);
    return v === jeton ? brut : echapper(v).replace(/\n/g, "<br>");
  });

/** « «Commune» est vide pour 2 destinataires » : ce qu'il faut voir avant d'envoyer. */
export function champsVides(objet: string, html: string, l: Destinataire[], o: OptionsFusion): string[] {
  return bilan([objet, htmlEnTexte(html)], l, o).vides.map((v) => `«${v.champ}» est vide pour ${v.destinataires.length > 1 ? `${v.destinataires.length} destinataires` : v.destinataires[0].fiche.nom || v.destinataires[0].fiche.courriel}.`);
}

/** Entre deux messages : un serveur prend vite une rafale pour du courrier indésirable. */
export const PAUSE_SERIE_MS = 2_000;
export function dureeSerie(n: number): string {
  // La fabrication et le passage au serveur comptent à peu près autant que la pause.
  const min = Math.round((n * PAUSE_SERIE_MS * 2) / 60_000);
  return min < 1 ? "moins d'une minute" : min === 1 ? "environ une minute" : `environ ${min} minutes`;
}

/** L'empreinte d'un message : la même adresse, le même objet, le même texte. */
export function empreinte(a: string, objet: string, texte: string): string {
  let [h, k] = [0x811c9dc5, 0x1b873593];
  for (const c of `${a.toLowerCase()}\n${objet}\n${texte}`) {
    h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
    k = Math.imul(k ^ h, 0xcc9e2d51) >>> 0;
  }
  return h.toString(36) + k.toString(36);
}
