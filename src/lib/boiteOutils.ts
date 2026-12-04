/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-CATALOGUE — Version 0.22.0 : le catalogue de la boîte à outils.
 *
 * Les outils dont la logique sert déjà dans l'outil (lecture des scans, tableaux, dates…) rendent
 * aussi service seuls, hors de tout dossier : la boîte à outils les rassemble, par familles. Tout se
 * fait sur le poste ; aucun fichier ne part ailleurs.
 *
 * Ce fichier ne contient que la liste (familles, outils, fichiers acceptés) : les écrans des
 * outils vivent dans src/outils, chargés à la demande (§BOITE-OUTILS). Pour ajouter un outil : une
 * ligne ici, son écran dans src/outils, son entrée dans src/outils/index.tsx, et un paragraphe dans
 * l'aide (boite-a-outils.md).
 */

export type FamilleId = "pdf" | "extraction";

export interface Famille {
  id: FamilleId;
  titre: string;
  icone: string;
  resume: string;
}

/** La nature d'un fichier, telle que les outils la comprennent. */
export type Genre = "pdf" | "image" | "autre";

export interface Outil {
  id: string;
  famille: FamilleId;
  titre: string;
  /** Une phrase : ce que l'outil fait. */
  resume: string;
  icone: string;
  /** Les fichiers qu'il prend ; vide : il ne part pas d'un fichier. */
  accepte: Genre[];
  /** Plusieurs fichiers à la fois (assembler). */
  plusieurs?: boolean;
}

export const FAMILLES: Famille[] = [
  { id: "pdf", titre: "PDF", icone: "fr-icon-file-pdf-line", resume: "Alléger, rendre cherchable, assembler, découper, réorganiser, masquer, annoter" },
  { id: "extraction", titre: "Extraction", icone: "fr-icon-magic-line", resume: "Tirer d'un document un tableau, des dates, du texte, des coordonnées" },
];

export const OUTILS: Outil[] = [
  { id: "cherchable", famille: "pdf", titre: "Rendre un PDF cherchable", resume: "Un scan devient un PDF léger dont le texte se sélectionne et se cherche.", icone: "fr-icon-search-line", accepte: ["pdf", "image"] },
  { id: "alleger", famille: "pdf", titre: "Alléger un PDF", resume: "Un PDF trop lourd pour un courriel, réduit sans perte visible.", icone: "fr-icon-download-line", accepte: ["pdf"] },
  { id: "assembler", famille: "pdf", titre: "Assembler des PDF", resume: "Plusieurs PDF ou images en un seul PDF, dans l'ordre voulu.", icone: "fr-icon-stack-line", accepte: ["pdf", "image"], plusieurs: true },
  { id: "decouper", famille: "pdf", titre: "Découper un PDF", resume: "Extraire des pages, ou faire un fichier par page ou par lot de pages.", icone: "fr-icon-scissors-cut-line", accepte: ["pdf"] },
  { id: "reorganiser", famille: "pdf", titre: "Réorganiser les pages", resume: "Déplacer, pivoter ou supprimer des pages, sur leurs vignettes.", icone: "fr-icon-layout-grid-line", accepte: ["pdf"] },
  { id: "photos", famille: "pdf", titre: "Photos en PDF", resume: "Des photos de documents prises au téléphone, recadrées, redressées, en un PDF propre.", icone: "fr-icon-camera-line", accepte: ["image"], plusieurs: true },
  { id: "masquer", famille: "pdf", titre: "Masquer des données", resume: "Effacer pour de bon des noms, des adresses, des numéros avant un envoi.", icone: "fr-icon-eye-off-line", accepte: ["pdf"] },
  { id: "annoter", famille: "pdf", titre: "Filigrane et numéros de page", resume: "« Document de travail », « Copie »… en filigrane, et la numérotation des pages.", icone: "fr-icon-drop-line", accepte: ["pdf"] },
  { id: "tableau", famille: "extraction", titre: "Extraire un tableau", resume: "Le tableau d'une page, vers Excel, même sur un scan.", icone: "fr-icon-table-line", accepte: ["pdf", "image"] },
  { id: "dates", famille: "extraction", titre: "Extraire les dates", resume: "Les dates d'une note, en liste à copier ou dans votre agenda (.ics).", icone: "fr-icon-calendar-event-line", accepte: ["pdf", "image"] },
  { id: "texte", famille: "extraction", titre: "Extraire le texte", resume: "Le texte d'un scan, d'une photo ou d'un PDF, prêt à copier.", icone: "fr-icon-file-text-line", accepte: ["pdf", "image"] },
  { id: "coordonnees", famille: "extraction", titre: "Relever les coordonnées", resume: "Les adresses électroniques, téléphones et UAI d'un document, en liste.", icone: "fr-icon-at-line", accepte: ["pdf", "image"] },
];

/** Les outils déjà disponibles (les autres viennent avec les versions suivantes). */
export const OUTILS_PRETS = new Set<string>(["cherchable", "alleger", "assembler", "decouper", "reorganiser", "photos", "masquer", "annoter", "tableau", "dates", "texte", "coordonnees"]);

export const outilsDisponibles = () => OUTILS.filter((o) => OUTILS_PRETS.has(o.id));
export const familleDe = (id: FamilleId) => FAMILLES.find((f) => f.id === id)!;
export const outil = (id: string | undefined) => OUTILS.find((o) => o.id === id && OUTILS_PRETS.has(o.id));

export function genreFichier(f: { name: string; type: string }): Genre {
  if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) return "pdf";
  if (f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif|tiff?|svg)$/i.test(f.name)) return "image";
  return "autre";
}

/**
 * §BOITE-PROPOSER — Les outils qui conviennent à des fichiers déposés sur la boîte : chacun doit
 * accepter tous les genres déposés, et plusieurs fichiers s'il y en a plusieurs. Les outils qui
 * prennent plusieurs fichiers passent en tête quand on en dépose plusieurs.
 */
export function outilsPourFichiers(fichiers: { name: string; type: string }[]): Outil[] {
  if (!fichiers.length) return [];
  const genres = new Set(fichiers.map(genreFichier));
  if (genres.has("autre")) return [];
  const ok = outilsDisponibles().filter((o) => [...genres].every((g) => o.accepte.includes(g)) && (fichiers.length === 1 || o.plusieurs));
  return fichiers.length > 1 ? ok : [...ok.filter((o) => !o.plusieurs), ...ok.filter((o) => o.plusieurs)];
}
