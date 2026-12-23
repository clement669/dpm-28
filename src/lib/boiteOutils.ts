/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-CATALOGUE — Version 0.22.0 : le catalogue de la boîte à outils (0.22.1 : dates et délais,
 * rédaction ; 0.24.0 : images, listes et fichiers ; 0.24.1 : annuaire).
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
import { genreConversion } from "./conversions";

export type FamilleId = "pdf" | "extraction" | "dates" | "redaction" | "images" | "listes" | "annuaire";

export interface Famille {
  id: FamilleId;
  titre: string;
  icone: string;
  resume: string;
}

/** La nature d'un fichier, telle que les outils la comprennent. */
export type Genre = "pdf" | "image" | "tableau" | "autre";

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
  { id: "pdf", titre: "PDF", icone: "fr-icon-file-pdf-line", resume: "Alléger, rendre cherchable, assembler, découper, réorganiser, redresser, rogner, masquer, annoter, améliorer un scan, faire un formulaire" },
  { id: "extraction", titre: "Extraction", icone: "fr-icon-magic-line", resume: "Tirer d'un document un tableau, des dates, du texte, des coordonnées" },
  { id: "dates", titre: "Dates et délais", icone: "fr-icon-calendar-2-line", resume: "Jours ouvrés, échéances, vacances scolaires, âge et semaine" },
  { id: "redaction", titre: "Rédaction", icone: "fr-icon-quill-pen-line", resume: "Relire, adresser, écrire en toutes lettres, sigles, noms, longueur d'un texte" },
  { id: "images", titre: "Images", icone: "fr-icon-image-line", resume: "Réduire, convertir, pivoter, détourer une signature, masquer une zone" },
  { id: "listes", titre: "Listes et fichiers", icone: "fr-icon-table-line", resume: "Convertir un CSV, comparer deux listes, rapprocher deux tableaux, retirer les doublons, fusionner des tableaux, archive ZIP" },
  { id: "annuaire", titre: "Annuaire", icone: "fr-icon-building-line", resume: "Listes d'établissements, tableau complété par l'annuaire, collège de secteur" },
];

export const OUTILS: Outil[] = [
  { id: "cherchable", famille: "pdf", titre: "Rendre un PDF cherchable", resume: "Un scan devient un PDF léger dont le texte se sélectionne et se cherche.", icone: "fr-icon-search-line", accepte: ["pdf", "image"] },
  { id: "alleger", famille: "pdf", titre: "Alléger un PDF", resume: "Un PDF trop lourd pour un courriel, réduit sans perte visible.", icone: "fr-icon-download-line", accepte: ["pdf"] },
  { id: "assembler", famille: "pdf", titre: "Assembler des PDF", resume: "Plusieurs PDF ou images en un seul PDF, dans l'ordre voulu.", icone: "fr-icon-stack-line", accepte: ["pdf", "image"], plusieurs: true },
  { id: "decouper", famille: "pdf", titre: "Découper un PDF", resume: "Extraire des pages, ou faire un fichier par page ou par lot de pages.", icone: "fr-icon-scissors-cut-line", accepte: ["pdf"] },
  { id: "reorganiser", famille: "pdf", titre: "Pivoter et réorganiser les pages", resume: "Pivoter tout le PDF ou une page, déplacer ou supprimer des pages, sur leurs vignettes.", icone: "fr-icon-layout-grid-line", accepte: ["pdf"] },
  { id: "photos", famille: "pdf", titre: "Redresser des photos ou un scan", resume: "Des photos de documents, ou les pages d'un PDF scanné, remises à plat, nettoyées, plus nettes, en un PDF propre.", icone: "fr-icon-camera-line", accepte: ["image", "pdf"], plusieurs: true },
  { id: "ameliorer", famille: "pdf", titre: "Améliorer un scan ou une photo", resume: "Fond blanc, encre franche, lettres nettes : réglé tout seul, à affiner aux curseurs, avant et après côte à côte.", icone: "fr-icon-magic-line", accepte: ["pdf", "image"] },
  { id: "drapeau", famille: "pdf", titre: "Remettre le drapeau en couleurs", resume: "Sur un courrier scanné ou imprimé en noir et blanc, le drapeau du bloc-marque retrouve son bleu et son rouge, grain du scan gardé.", icone: "fr-icon-palette-line", accepte: ["pdf", "image"] },
  { id: "convertir", famille: "pdf", titre: "Convertir un document", resume: "Word, OpenDocument ou Excel en PDF, un PDF en Word modifiable ou en images, des images en PDF, un texte en Word.", icone: "fr-icon-refresh-line", accepte: ["pdf", "image", "tableau", "autre"], plusieurs: true },
  { id: "retoucher", famille: "pdf", titre: "Retoucher un PDF", resume: "Corriger une date, un nom, un chiffre : on clique sur le mot, on retape, dans une police proche et la même encre.", icone: "fr-icon-edit-line", accepte: ["pdf"] },
  { id: "rogner", famille: "pdf", titre: "Rogner un PDF", resume: "Retirer les marges blanches ou un bord de page, sur toutes les pages ou page par page, sans perte.", icone: "fr-icon-crop-line", accepte: ["pdf"] },
  { id: "masquer", famille: "pdf", titre: "Masquer des données", resume: "Effacer pour de bon des noms, des adresses, des numéros avant un envoi.", icone: "fr-icon-eye-off-line", accepte: ["pdf"] },
  { id: "formulaire", famille: "pdf", titre: "Créer un formulaire PDF", resume: "Un PDF ordinaire devient un formulaire à remplir au clavier : les champs sont repérés pour vous.", icone: "fr-icon-survey-line", accepte: ["pdf"] },
  { id: "annoter", famille: "pdf", titre: "Filigrane et numéros de page", resume: "« Document de travail », « Copie »… en filigrane, et la numérotation des pages.", icone: "fr-icon-drop-line", accepte: ["pdf"] },
  { id: "tableau", famille: "extraction", titre: "Extraire un tableau", resume: "Le tableau d'une page, vers Excel, même sur un scan.", icone: "fr-icon-table-line", accepte: ["pdf", "image"] },
  { id: "dates", famille: "extraction", titre: "Extraire les dates", resume: "Les dates d'une note, en liste à copier ou dans votre agenda (.ics).", icone: "fr-icon-calendar-event-line", accepte: ["pdf", "image"] },
  { id: "texte", famille: "extraction", titre: "Extraire le texte", resume: "Le texte d'un scan, d'une photo ou d'un PDF, prêt à copier.", icone: "fr-icon-file-text-line", accepte: ["pdf", "image"] },
  { id: "jours-ouvres", famille: "dates", titre: "Compter les jours ouvrés", resume: "Entre deux dates, jours fériés et vacances scolaires de la zone B compris.", icone: "fr-icon-calendar-line", accepte: [] },
  { id: "echeance", famille: "dates", titre: "Calculer une échéance", resume: "Une date à N jours, jours ouvrés ou mois d'une autre, reportée au jour ouvré.", icone: "fr-icon-timer-line", accepte: [] },
  { id: "vacances", famille: "dates", titre: "Vacances et jours fériés", resume: "Les vacances des zones A, B et C et les jours fériés d'une année, pour l'agenda.", icone: "fr-icon-sun-line", accepte: [] },
  { id: "age-semaine", famille: "dates", titre: "Âge et semaine", resume: "L'âge à une date (au 31 décembre…), le jour et le numéro de semaine.", icone: "fr-icon-user-star-line", accepte: [] },
  { id: "relire", famille: "redaction", titre: "Relire un texte", resume: "Orthographe, grammaire et charte rédactionnelle de l'État, sur un texte collé.", icone: "fr-icon-quill-pen-line", accepte: [] },
  { id: "adresse", famille: "redaction", titre: "Adresse et formules", resume: "Bloc d'adresse, formule d'appel et de politesse d'une école, d'un établissement, d'une mairie.", icone: "fr-icon-mail-line", accepte: [] },
  { id: "en-lettres", famille: "redaction", titre: "En toutes lettres", resume: "Un montant, un nombre ou une date en toutes lettres, pour un arrêté.", icone: "fr-icon-font-size", accepte: [] },
  { id: "sigles", famille: "redaction", titre: "Sigles", resume: "Le sens d'un sigle de l'Éducation nationale, ou le sigle d'un nom.", icone: "fr-icon-book-2-line", accepte: [] },
  { id: "noms", famille: "redaction", titre: "Uniformiser une liste", resume: "Des noms (« Marie DUPONT »), des communes, des écoles… au même format, triés, sans doublons.", icone: "fr-icon-list-unordered", accepte: [] },
  { id: "compter", famille: "redaction", titre: "Compter mots et caractères", resume: "La longueur d'un texte, et ce qu'il reste avant la limite d'un formulaire.", icone: "fr-icon-hashtag", accepte: [] },
  { id: "image-reduire", famille: "images", titre: "Réduire, recadrer et convertir des images", resume: "Des photos trop lourdes réduites, pivotées, recadrées toutes pareil (carré, 4:3, 16:9…), converties en JPEG, PNG ou WebP.", icone: "fr-icon-image-line", accepte: ["image"], plusieurs: true },
  { id: "image-annoter", famille: "images", titre: "Annoter une image", resume: "Une capture d'écran collée (Ctrl + V), avec flèches, encadrés, numéros, texte et zones floutées.", icone: "fr-icon-edit-box-line", accepte: ["image"] },
  { id: "image-planche", famille: "images", titre: "Planche d'images", resume: "Plusieurs photos ou captures sur une page A4, légendées, en PDF.", icone: "fr-icon-layout-grid-line", accepte: ["image"], plusieurs: true },
  { id: "signature", famille: "images", titre: "Détourer une signature", resume: "Une signature ou un tampon scanné, sur fond transparent, prêt à poser sur un courrier.", icone: "fr-icon-ball-pen-line", accepte: ["image"] },
  { id: "image-masquer", famille: "images", titre: "Masquer une zone d'image", resume: "Un nom, un visage, une plaque recouverts pour de bon avant un envoi.", icone: "fr-icon-eye-off-line", accepte: ["image"] },
  { id: "convertir-tableau", famille: "listes", titre: "Convertir un tableau", resume: "Un CSV en Excel, un Excel en CSV, sans accents abîmés.", icone: "fr-icon-refresh-line", accepte: ["tableau"] },
  { id: "comparer", famille: "listes", titre: "Comparer deux listes", resume: "Ce qui n'est que dans l'une, que dans l'autre, dans les deux.", icone: "fr-icon-scales-3-line", accepte: [] },
  { id: "rapprocher", famille: "listes", titre: "Rapprocher deux tableaux", resume: "Compléter un tableau avec les colonnes d'un autre (une RECHERCHEX sans formule à écrire), écarts signalés, vraies formules dans Excel.", icone: "fr-icon-links-line", accepte: ["tableau"], plusieurs: true },
  { id: "dedoublonner", famille: "listes", titre: "Retirer les doublons d'un tableau", resume: "Les lignes en double d'un fichier Excel ou CSV, sur les colonnes choisies.", icone: "fr-icon-filter-line", accepte: ["tableau"] },
  { id: "fusionner", famille: "listes", titre: "Fusionner des tableaux", resume: "Plusieurs fichiers Excel ou CSV en un seul, colonnes alignées sur leurs en-têtes.", icone: "fr-icon-stack-line", accepte: ["tableau"], plusieurs: true },
  { id: "zip", famille: "listes", titre: "Archive ZIP", resume: "Plusieurs fichiers en une seule pièce jointe, ou le contenu d'un ZIP reçu.", icone: "fr-icon-archive-line", accepte: ["pdf", "image", "tableau", "autre"], plusieurs: true },
  { id: "liste-etablissements", famille: "annuaire", titre: "Liste d'établissements", resume: "Les écoles d'une circonscription, les collèges d'un bassin… en Excel, ou leurs courriels à copier.", icone: "fr-icon-list-unordered", accepte: [] },
  { id: "completer", famille: "annuaire", titre: "Compléter un tableau par l'annuaire", resume: "Une liste d'UAI ou de noms d'écoles, complétée : nom officiel, commune, courriel, circonscription…", icone: "fr-icon-table-line", accepte: ["tableau"] },
  { id: "secteur", famille: "annuaire", titre: "Collège de secteur", resume: "Le collège d'une commune, ou les communes et les écoles d'un collège.", icone: "fr-icon-map-pin-2-line", accepte: [] },
  { id: "coordonnees", famille: "extraction", titre: "Relever les coordonnées", resume: "Les adresses électroniques, téléphones et UAI d'un document, en liste.", icone: "fr-icon-at-line", accepte: ["pdf", "image"] },
];

/** Les outils déjà disponibles (les autres viennent avec les versions suivantes). */
export const OUTILS_PRETS = new Set<string>([
  "cherchable", "alleger", "assembler", "decouper", "reorganiser", "photos", "ameliorer", "drapeau", "convertir", "retoucher", "rogner", "masquer", "annoter", "formulaire",
  "tableau", "dates", "texte", "coordonnees",
  "jours-ouvres", "echeance", "vacances", "age-semaine",
  "relire", "adresse", "en-lettres", "sigles", "noms", "compter",
  "image-reduire", "image-annoter", "image-planche", "signature", "image-masquer",
  "convertir-tableau", "comparer", "rapprocher", "dedoublonner", "fusionner", "zip",
  "liste-etablissements", "completer", "secteur",
]);

export const outilsDisponibles = () => OUTILS.filter((o) => OUTILS_PRETS.has(o.id));
export const familleDe = (id: FamilleId) => FAMILLES.find((f) => f.id === id)!;
export const outil = (id: string | undefined) => OUTILS.find((o) => o.id === id && OUTILS_PRETS.has(o.id));

export function genreFichier(f: { name: string; type: string }): Genre {
  if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) return "pdf";
  if (f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif|tiff?|svg)$/i.test(f.name)) return "image";
  if (/\.(xlsx|xlsm|csv|tsv)$/i.test(f.name) || /spreadsheetml|text\/csv/i.test(f.type)) return "tableau";
  return "autre";
}

/**
 * §BOITE-PROPOSER — Les outils qui conviennent à des fichiers déposés sur la boîte : chacun doit
 * accepter tous les genres déposés, et plusieurs fichiers s'il y en a plusieurs. Les outils qui
 * prennent plusieurs fichiers passent en tête quand on en dépose plusieurs.
 */
/**
 * 0.99.0 (§BOITE-CONVERTIR) : « Convertir un document » prend « tout fichier », mais n'est proposé que
 * pour ce qu'il sait convertir, et, à plusieurs, pour des images seulement (elles font un PDF).
 */
function convertissables(fichiers: { name: string; type: string }[]): boolean {
  const genres = fichiers.map(genreConversion);
  return genres.every((g) => g !== null) && (fichiers.length === 1 || genres.every((g) => g === "image"));
}

export function outilsPourFichiers(fichiers: { name: string; type: string }[]): Outil[] {
  if (!fichiers.length) return [];
  const genres = new Set(fichiers.map(genreFichier));
  // 0.109.0 : « Rapprocher » va par deux ; un seul tableau lui convient aussi (l'autre se choisit ensuite).
  const ok = outilsDisponibles().filter((o) => [...genres].every((g) => o.accepte.includes(g)) && (fichiers.length === 1 || o.plusieurs) && (o.id !== "convertir" || convertissables(fichiers)) && (o.id !== "rapprocher" || fichiers.length <= 2));
  return fichiers.length > 1 ? ok : [...ok.filter((o) => !o.plusieurs), ...ok.filter((o) => o.plusieurs)];
}

/**
 * §BOITE-ENSUITE (catalogue) — Les outils à proposer après un outil, pour son résultat : ceux qui prennent
 * ce genre de fichier, sauf l'outil lui-même. Pour un PDF, l'ordre suit les enchaînements les plus
 * courants (un scan redressé se rend cherchable, puis s'allège ou reçoit un filigrane).
 */
const ORDRE_ENSUITE = ["ameliorer", "drapeau", "cherchable", "alleger", "annoter", "formulaire", "retoucher", "masquer", "rogner", "reorganiser", "decouper", "assembler", "texte", "tableau", "dates", "coordonnees", "convertir", "zip"];
/** Les outils qui refont les pages d'un PDF en image : les champs d'un formulaire n'y survivent pas. */
const REFONT_LES_PAGES = new Set(["ameliorer", "cherchable", "alleger", "masquer", "photos"]);
export function outilsApres(fichier: { name: string; type: string }, depuis: string): Outil[] {
  const rang = (id: string) => (ORDRE_ENSUITE.includes(id) ? ORDRE_ENSUITE.indexOf(id) : ORDRE_ENSUITE.length);
  const genre = genreFichier(fichier);
  // Les outils de la même famille d'abord (après une image, les outils d'image).
  const famille = OUTILS.find((o) => o.id === depuis)?.famille;
  const pres = (o: Outil) => (o.famille === famille ? 0 : 1);
  return outilsDisponibles()
    .filter((o) => o.id !== depuis && o.accepte.includes(genre))
    // 0.96.0 : après un formulaire, pas d'outil qui refait les pages en image (ses champs seraient perdus).
    .filter((o) => depuis !== "formulaire" || !REFONT_LES_PAGES.has(o.id))
    .sort((a, b) => pres(a) - pres(b) || rang(a.id) - rang(b.id))
    .slice(0, 8);
}

/** §BOITE-RECETTES — Une suite d'outils enregistrée par l'agent (« Scan pour envoi »), rejouée d'un geste. */
export interface Recette {
  id: string;
  nom: string;
  outils: string[];
}
export const MAX_RECETTES = 12;

/** Lues prudemment dans les réglages : des outils connus, deux au moins. */
export function lireRecettes(v: unknown): Recette[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
    .map((x, i) => ({
      id: typeof x.id === "string" ? x.id : `r${i}`,
      nom: typeof x.nom === "string" && x.nom.trim() ? x.nom.trim().slice(0, 60) : "Recette",
      outils: Array.isArray(x.outils) ? x.outils.filter((o): o is string => typeof o === "string" && OUTILS.some((t) => t.id === o)).slice(0, 8) : [],
    }))
    .filter((r) => r.outils.length >= 2)
    .slice(0, MAX_RECETTES);
}

/** Les recettes qui peuvent partir de ces fichiers (leur premier outil les prend). */
/**
 * §BOITE-EN-SERIE — 0.96.0 : les outils qui savent travailler sans écran, donc sur plusieurs fichiers
 * d'un coup : ils n'ont rien à demander (Rendre cherchable, Alléger au niveau Standard, Créer un
 * formulaire avec les champs repérés). Une recette faite de ces seuls outils se lance sur un lot.
 */
export const OUTILS_SANS_ECRAN = new Set(["ameliorer", "drapeau", "cherchable", "alleger", "formulaire"]);
export function recetteEnSerie(r: Recette): boolean {
  return r.outils.length > 0 && r.outils.every((o) => OUTILS_SANS_ECRAN.has(o));
}

/** Les outils sans écran qui prennent tous ces fichiers : à plusieurs, ils les traitent un par un (§BOITE-EN-SERIE). */
export function outilsEnSerie(fichiers: { name: string; type: string }[]): Outil[] {
  if (fichiers.length < 2) return [];
  const genres = new Set(fichiers.map(genreFichier));
  return outilsDisponibles().filter((o) => OUTILS_SANS_ECRAN.has(o.id) && [...genres].every((g) => o.accepte.includes(g)));
}

export function recettesPourFichiers(recettes: Recette[], fichiers: { name: string; type: string }[]): Recette[] {
  if (!fichiers.length) return [];
  // 0.96.0 : plusieurs fichiers, une recette sans écran les prend aussi, un par un (§BOITE-EN-SERIE).
  const premiers = [...outilsPourFichiers(fichiers), ...outilsEnSerie(fichiers)];
  return recettes.filter((r) => premiers.some((o) => o.id === r.outils[0]) && (fichiers.length < 2 || recetteEnSerie(r) || outil(r.outils[0])?.plusieurs));
}
