/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §JOINDRE — Version 0.103.0 : joindre un fichier à un dossier, d'où que vienne le geste (la fiche du dossier,
 * la boîte mail). Un PDF numérisé devient cherchable et léger (§NUMERISATION-PREPARER) ; l'ajout est tracé dans
 * l'historique et annoncé aux personnes du dossier.
 */
import { actionHistorique } from "../donnees/actions";
import type { Magasin } from "../donnees/magasin";
import type { Dossier } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { nomAgent } from "../lib/agents";
import { tailleLisible, TAILLE_MAX } from "../lib/documents";

/** Au-delà de 20 Mo, un PDF est quand même tenté : sa version allégée passe souvent dessous. */
const TAILLE_MAX_PREPARATION = 200 * 1024 * 1024;

/** Joint un fichier ; rend le numéro de la pièce créée, ou lève une erreur dont le texte se montre tel quel. */
export async function joindreFichier(m: Magasin, d: Dossier, f: File, annoncer: (message: string) => void = () => {}): Promise<number> {
  const tropLourd = (taille: number) => new Error(`trop lourd (${tailleLisible(taille)}, ${tailleLisible(TAILLE_MAX)} au plus)`);
  if (f.size > (/\.pdf$/i.test(f.name) ? TAILLE_MAX_PREPARATION : TAILLE_MAX)) throw tropLourd(f.size);
  // §DOCUMENTS-PREPARER — Un PDF numérisé devient cherchable et léger avant l'envoi (§NUMERISATION-PREPARER).
  const { preparerFichier } = await import("./numerisation");
  const p = await preparerFichier(f, annoncer);
  if (p.fichier.size > TAILLE_MAX) throw tropLourd(p.fichier.size);
  annoncer("Envoi en cours…");
  const id = await transport.envoyerFichier(p.fichier);
  const quand = Math.floor(Date.now() / 1000);
  const r = await m.ecrireAvecSignal([
    ["AddRecord", "PiecesJointes", null, { Dossier: d.id, Fichier: ["L", id], Nom: f.name, Taille: p.fichier.size, TypeMime: p.fichier.type || f.type, AjouteLe: quand, Texte: p.texte.slice(0, 100000), Traitement: p.traitement }],
  ]);
  const piece = Number(r[0]);
  await m.ecrireAvecSignal([actionHistorique("PiecesJointes", piece, "création", "", f.name, quand, d.id)]);
  await m.notifier([{ destinataires: [d.responsable, ...d.contributeurs], type: "modification", titre: d.titre, texte: `${nomAgent(m.moi)} a joint « ${f.name} » au dossier « ${d.titre} ».`, dossier: d.id }]);
  return piece;
}
