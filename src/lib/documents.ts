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

/**
 * §DOCUMENTS-DOSSIER-DEPOSE — Version 0.46.0 : les fichiers d'un dossier déposé que l'on ne joint pas :
 * fichiers cachés ou de système (« Thumbs.db », « desktop.ini », « .DS_Store ») et fichiers de verrou
 * que Word et Excel laissent à côté d'un document ouvert (« ~$Note.docx »).
 */
export function fichierIgnore(nom: string): boolean {
  const n = nom.toLowerCase();
  return n.startsWith(".") || n.startsWith("~$") || n === "thumbs.db" || n === "desktop.ini";
}

/**
 * §DOCUMENTS-BUREAUTIQUE — Lot D du logiciel pour Windows : l'application qui modifiera une pièce jointe,
 * d'après son extension (null : pas un document de bureautique à modifier).
 */
export function applicationBureautique(nom: string): "Word" | "Excel" | "PowerPoint" | "l'application habituelle" | null {
  const ext = /\.([a-z0-9]+)$/i.exec(nom)?.[1].toLowerCase() ?? "";
  if (["doc", "docx", "docm", "rtf"].includes(ext)) return "Word";
  if (["xls", "xlsx", "xlsm", "csv"].includes(ext)) return "Excel";
  if (["ppt", "pptx"].includes(ext)) return "PowerPoint";
  if (["odt", "ods", "odp", "txt"].includes(ext)) return "l'application habituelle";
  return null;
}

/** « Rapport (version de Julie).docx » : une seconde version jointe à côté de la première. */
export function nomAutreVersion(nom: string, qui: string): string {
  const i = nom.lastIndexOf(".");
  const [base, ext] = i > 0 ? [nom.slice(0, i), nom.slice(i)] : [nom, ""];
  return `${base} (version de ${qui})${ext}`;
}

/**
 * §PIECES-VERSIONS-CELLULE — 0.47.0 : la cellule « Fichier » d'une pièce qui reçoit une nouvelle version :
 * la nouvelle d'abord, puis les précédentes, au plus « garder » (les plus anciennes au-delà sont oubliées).
 */
export function celluleVersions(nouveau: number, p: { fichier: number; versions: number[] }, garder: number): ["L", ...number[]] {
  const anciennes = [p.fichier, ...p.versions].filter((x) => x > 0 && x !== nouveau).slice(0, Math.max(0, garder));
  return ["L", nouveau, ...anciennes];
}

/** Rétablir une version précédente : elle repasse en tête, la version courante devient une précédente. */
export function celluleRetablie(choisie: number, p: { fichier: number; versions: number[] }): ["L", ...number[]] {
  return ["L", choisie, p.fichier, ...p.versions.filter((x) => x !== choisie)];
}
