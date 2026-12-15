/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROTECTION-DOCUMENT — Reconnaître un document de l'outil, et demander un mot de passe avant
 * d'installer l'outil sur un document inconnu.
 *
 * L'outil sait s'installer sur n'importe quel document Grist (§SCHEMA-INSTALLATION). Pour qu'il ne
 * s'installe pas n'importe où sans l'accord de son auteur, je distingue trois cas :
 *   - « complet » : rien ne manque ;
 *   - « retard » : le document est bien une base de l'outil, simplement restée quelques versions
 *     en arrière ; la mise à jour se fait comme toujours, sans mot de passe ;
 *   - « inconnu » : document vierge, ou dont la structure n'est pas celle de l'outil ; avant de
 *     créer quoi que ce soit, on demande le mot de passe de l'auteur.
 *
 * Un document est reconnu s'il contient toutes les tables du SOCLE : la liste des tables telle
 * qu'elle était à la version 0.41.1. Les tables ne font que s'ajouter (§SCHEMA-REGLE) : une base
 * en retard de 5, 10 ou 30 versions les a toutes. Je vous demande de ne JAMAIS allonger cette liste
 * avec une table récente, faute de quoi les bases un peu en retard deviendraient « inconnues ».
 *
 * Le mot de passe n'est stocké nulle part en clair : seule son empreinte figure ici (PBKDF2-SHA256,
 * 600 000 tours, avec un sel), et Grist n'en garde rien. Pour changer le mot de passe, calculez la
 * nouvelle empreinte avec la page « empreinte.html » (dossier public/), puis remplacez la constante
 * REFERENCE_SOCLE ci-dessous. Limite assumée : le code est public et libre (AGPL), donc la protection
 * arrête les personnes, pas un développeur décidé, qui peut retirer ce contrôle d'une version modifiée.
 */
import type { EtatDocument } from "./schema";
import { elementsManquants } from "./schema";

/** Les tables présentes depuis la version 0.41.1 au moins. Liste figée : ne pas l'allonger. */
export const SOCLE: readonly string[] = [
  "Connexions", "Agents", "Etiquettes", "Modeles", "Dossiers", "Taches", "Jalons", "Historique", "Signal",
  "Messages", "Lectures", "Configuration", "Situations", "Notifications", "Blagues", "Retours", "Erreurs",
  "Usage", "Archives", "Periodes", "Conges", "Indisponibilites", "Fermetures", "Evenements", "ModelesTaches",
  "ModelesJalons", "Liens", "PiecesJointes", "Envois", "Annuaire", "Secteurs", "Courriers", "Dictionnaire",
  "Contestations", "Registre", "Procedures", "EtapesProcedures", "PresencesProcedures", "ImagesEcrits", "Listes",
  "Reperes", "Placements", "ClesPostes", "Conversations", "Enveloppes", "MessagesTchat", "LecturesTchat",
  "Constats", "FeuilleDeRoute", "Soutiens", "Previsions", "PhotosCarteScolaire", "ScenariosCarteScolaire", "Naissances", "AffectationsSecto",
];

/** Empreinte du mot de passe : algorithme $ tours $ sel (base64) $ empreinte (base64). */
const REFERENCE_SOCLE = "pbkdf2-sha256$600000$awOK9Bl1rzKYujNEgBoS3Q==$yLpszRAQpoVnIqr0gNHbIx8w2Ewj/owB3Iy3Uwh2luQ=";

export type NatureDocument = "complet" | "retard" | "inconnu";

/** §PROTECTION-NATURE — Complet, en retard (mise à jour libre) ou inconnu (mot de passe). */
export function natureDocument(etat: EtatDocument): NatureDocument {
  if (elementsManquants(etat).length === 0) return "complet";
  return SOCLE.every((id) => etat[id] !== undefined) ? "retard" : "inconnu";
}

const enc = new TextEncoder();

function versBase64(octets: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(octets)));
}

function depuisBase64(texte: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));
}

/** Empreinte d'un mot de passe, au même format que REFERENCE_SOCLE (calcul lent : ~0,5 s). */
export async function empreinte(motDePasse: string, sel: Uint8Array<ArrayBuffer>, tours = 600000): Promise<string> {
  const cle = await crypto.subtle.importKey("raw", enc.encode(motDePasse.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: tours }, cle, 256);
  return `pbkdf2-sha256$${tours}$${versBase64(sel.buffer)}$${versBase64(bits)}`;
}

/** §PROTECTION-VERIFIER — Le mot de passe donne-t-il l'empreinte attendue ? */
export async function verifierMotDePasse(motDePasse: string, reference = REFERENCE_SOCLE): Promise<boolean> {
  const [algo, tours, sel] = reference.split("$");
  if (algo !== "pbkdf2-sha256" || !motDePasse) return false;
  const calcule = await empreinte(motDePasse, depuisBase64(sel), Number(tours));
  // Comparaison à temps constant : par principe, même si l'enjeu est faible ici.
  let diff = calcule.length ^ reference.length;
  for (let i = 0; i < Math.min(calcule.length, reference.length); i++) diff |= calcule.charCodeAt(i) ^ reference.charCodeAt(i);
  return diff === 0;
}
