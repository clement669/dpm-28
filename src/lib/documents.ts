/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOCUMENTS-LIENS — Les documents d'un dossier (lot 12) : liens (Docs, Tchap, Grist, sites…) et
 * pièces jointes. Ici, la reconnaissance des liens et des fichiers, et leur présentation.
 */
import { domaine } from "./personnalisation";

/** Taille maximale d'une pièce jointe envoyée depuis l'outil. */
export const TAILLE_MAX = 20 * 1024 * 1024;

export interface GenreLien {
  nom: string;
  icone: string;
  /** Titre proposé quand la personne n'en donne pas. */
  titre?: string;
}

/** Reconnaît les outils de la Suite numérique et quelques autres, pour une icône et un nom parlants. */
export function genreLien(adresse: string): GenreLien {
  let hote = "";
  try {
    hote = new URL(adresse).hostname.toLowerCase();
  } catch {
    return { nom: "Lien", icone: "fr-icon-links-line" };
  }
  const est = (...h: string[]) => h.some((x) => hote === x || hote.endsWith(`.${x}`));
  if (est("docs.numerique.gouv.fr")) return { nom: "Docs", icone: "fr-icon-article-line", titre: "Document Docs" };
  if (est("tchap.gouv.fr", "matrix.to")) return { nom: "Tchap", icone: "fr-icon-chat-3-line", titre: "Salon Tchap" };
  if (est("grist.numerique.gouv.fr")) return { nom: "Grist", icone: "fr-icon-table-line", titre: "Document Grist" };
  if (est("resana.numerique.gouv.fr")) return { nom: "Resana", icone: "fr-icon-folder-2-line", titre: "Espace Resana" };
  if (est("fichiers.numerique.gouv.fr", "nextcloud.numerique.gouv.fr")) return { nom: "Fichiers", icone: "fr-icon-folder-2-line", titre: "Dossier partagé" };
  if (est("visio.numerique.gouv.fr", "webconf.numerique.gouv.fr", "webinaire.numerique.gouv.fr")) return { nom: "Visio", icone: "fr-icon-team-line", titre: "Visioconférence" };
  if (est("education.gouv.fr", "ac-orleans-tours.fr")) return { nom: domaine(adresse), icone: "fr-icon-government-line" };
  if (est("legifrance.gouv.fr")) return { nom: "Légifrance", icone: "fr-icon-scales-3-line" };
  return { nom: domaine(adresse), icone: "fr-icon-links-line" };
}

/** Icône d'un fichier selon son type. */
export function iconeFichier(nom: string, typeMime = ""): string {
  const ext = nom.split(".").pop()?.toLowerCase() ?? "";
  if (typeMime === "application/pdf" || ext === "pdf") return "fr-icon-file-pdf-line";
  if (typeMime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "heic"].includes(ext)) return "fr-icon-image-line";
  if (["xls", "xlsx", "xlsm", "ods", "csv"].includes(ext)) return "fr-icon-table-line";
  if (["doc", "docx", "odt", "rtf", "txt", "md"].includes(ext)) return "fr-icon-article-line";
  return "fr-icon-file-line";
}

/** « PDF », « Excel », « Word »… */
export function genreFichier(nom: string): string {
  const ext = nom.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "PDF";
  if (["xls", "xlsx", "xlsm"].includes(ext)) return "Excel";
  if (["doc", "docx"].includes(ext)) return "Word";
  if (["ppt", "pptx"].includes(ext)) return "PowerPoint";
  if (["odt", "ods", "odp"].includes(ext)) return "LibreOffice";
  if (["png", "jpg", "jpeg", "gif", "webp", "heic"].includes(ext)) return "Image";
  if (ext === "csv") return "CSV";
  return ext ? ext.toUpperCase() : "Fichier";
}

/** « 245 Ko », « 1,2 Mo ». */
export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
