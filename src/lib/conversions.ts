/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONVERSIONS — Version 0.99.0 : « Convertir un document ». Ce que chaque fichier peut devenir,
 * et où la conversion se fait. Le navigateur sait faire seul ce qu'il fait bien (un PDF en images,
 * des images en PDF, un texte ou un Markdown en Word ou en PDF, le texte d'un Word). Ce qui demande
 * le moteur de mise en page de Word ou d'Excel (Word, ODT, RTF ou Excel en PDF, un PDF en Word
 * modifiable) passe par le logiciel pour Windows, qui pilote Word ou Excel du poste sans les
 * afficher (§POSTE-BUREAUTIQUE) : c'est la meilleure fidélité possible.
 *
 * Ce fichier ne dépend pas du navigateur (testable).
 */
import { strFromU8, unzipSync } from "fflate";
import type { Noeud } from "./exportWord";

export type GenreConversion = "pdf" | "image" | "word" | "classeur" | "texte";
export type FormatSortie = "pdf" | "docx" | "odt" | "png" | "jpg" | "txt" | "ods" | "xlsx";

const extension = (nom: string) => (/\.([^.]+)$/.exec(nom)?.[1] ?? "").toLowerCase();

/** Le genre d'un fichier, pour la conversion (null : rien à proposer). */
export function genreConversion(f: { name: string; type: string }): GenreConversion | null {
  const e = extension(f.name);
  if (e === "pdf" || f.type === "application/pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "bmp", "gif"].includes(e) || /^image\/(png|jpeg|webp|bmp|gif)$/.test(f.type)) return "image";
  if (["docx", "doc", "odt", "rtf"].includes(e)) return "word";
  if (["xlsx", "xlsm", "xls", "ods", "csv"].includes(e)) return "classeur";
  if (["txt", "md", "markdown"].includes(e) || f.type === "text/plain" || f.type === "text/markdown") return "texte";
  return null;
}

export interface Conversion {
  vers: FormatSortie;
  libelle: string;
  aide: string;
  /** Où elle se fait : dans le navigateur (partout) ou par Word / Excel (logiciel pour Windows). */
  par: "navigateur" | "word" | "excel";
}

/** Les conversions d'un genre de fichier, les plus demandées d'abord. */
export function conversionsPour(genre: GenreConversion, nom = ""): Conversion[] {
  const e = extension(nom);
  switch (genre) {
    case "pdf":
      return [
        { vers: "docx", libelle: "Word modifiable", aide: "Word refait les paragraphes, les tableaux et les images : à relire, la mise en page bouge parfois.", par: "word" },
        { vers: "png", libelle: "Images PNG", aide: "Une image nette par page (150 points par pouce), plusieurs pages en .zip.", par: "navigateur" },
        { vers: "jpg", libelle: "Images JPEG", aide: "Plus légères que le PNG, pour un scan ou des photos.", par: "navigateur" },
      ];
    case "image":
      return [{ vers: "pdf", libelle: "PDF", aide: "Une page par image, dans l'ordre du dépôt.", par: "navigateur" }];
    case "word":
      return [
        { vers: "pdf", libelle: "PDF", aide: "Mis en page par Word lui-même : exactement comme à l'impression.", par: "word" },
        ...(e === "docx" ? [] : [{ vers: "docx" as const, libelle: "Word (.docx)", aide: "Le format actuel de Word, à partir d'un .doc, d'un .odt ou d'un .rtf.", par: "word" as const }]),
        ...(e === "odt" ? [] : [{ vers: "odt" as const, libelle: "OpenDocument (.odt)", aide: "Pour un partenaire sous LibreOffice.", par: "word" as const }]),
        ...(e === "docx" ? [{ vers: "txt" as const, libelle: "Texte brut (.txt)", aide: "Le texte seul, sans mise en forme : un paragraphe par ligne.", par: "navigateur" as const }] : []),
      ];
    case "classeur":
      // 0.110.0 (§CLASSEUR-MODELE) : l'outil lit et réécrit lui-même un classeur récent, formules et mise en forme comprises.
      return [
        { vers: "pdf", libelle: "PDF", aide: "Chaque feuille mise en page par Excel, comme à l'impression.", par: "excel" },
        ...(e === "xlsx" || e === "xlsm" ? [{ vers: "ods" as const, libelle: "OpenDocument (.ods)", aide: "Pour un partenaire sous LibreOffice : les formules et la mise en forme suivent.", par: "navigateur" as const }] : []),
        ...(e === "xlsm" ? [{ vers: "xlsx" as const, libelle: "Excel sans macros (.xlsx)", aide: "Le même classeur, qui s'ouvre et s'envoie sans avertissement de sécurité.", par: "navigateur" as const }] : []),
      ];
    case "texte":
      return [
        { vers: "docx", libelle: "Word (.docx)", aide: "Titres, listes, gras et italique du Markdown gardés.", par: "navigateur" },
        { vers: "pdf", libelle: "PDF", aide: "Une mise en page simple et lisible (A4, marges de 2,5 cm).", par: "navigateur" },
      ];
  }
}

/** Les autres outils de la boîte qui convertissent déjà ce genre de fichier. */
export function voirAussi(genre: GenreConversion): string[] {
  if (genre === "image") return ["image-reduire"];
  if (genre === "classeur") return ["convertir-tableau"];
  if (genre === "pdf") return ["texte"];
  return [];
}

/** Le nom du fichier converti : « note.docx » → « note.pdf ». */
export function nomConverti(nom: string, vers: FormatSortie): string {
  const base = nom.replace(/\.[^.]+$/, "") || "document";
  return `${base}.${vers}`;
}

// ---------------------------------------------------------------- §CONVERSIONS-MARKDOWN

type Marque = { type: string };

/** Le texte d'une ligne, avec son gras (**…**, __…__) et son italique (*…*, _…_) ; le code `…` en clair. */
export function enLigne(texte: string): Noeud[] {
  const sortie: Noeud[] = [];
  const re = /(\*\*|__)(.+?)\1|(\*|_)(?!\s)(.+?)(?<!\s)\3|`([^`]+)`/g;
  let dernier = 0;
  const ajouter = (t: string, marques: Marque[] = []) => {
    if (!t) return;
    sortie.push(marques.length ? { type: "text", text: t, marks: marques } : { type: "text", text: t });
  };
  for (let m = re.exec(texte); m; m = re.exec(texte)) {
    ajouter(texte.slice(dernier, m.index));
    if (m[2] !== undefined) {
      // Le gras peut contenir de l'italique.
      for (const n of enLigne(m[2])) ajouter(n.text ?? "", [...(n.marks ?? []), { type: "bold" }]);
    } else if (m[4] !== undefined) ajouter(m[4], [{ type: "italic" }]);
    else ajouter(m[5]);
    dernier = m.index + m[0].length;
  }
  ajouter(texte.slice(dernier));
  return sortie;
}

const paragraphe = (t: string): Noeud => ({ type: "paragraph", content: enLigne(t) });

/**
 * Un texte ou un Markdown, en document (le même modèle que l'éditeur, pour l'export Word) : titres
 * (#, ##, ###), listes à puces (-, *, +) et numérotées (1.), citations (>), filets (---), et des
 * paragraphes séparés par une ligne vide. Un texte brut garde un paragraphe par ligne.
 */
export function markdownEnNoeud(source: string, markdown = true): Noeud {
  const lignes = source.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").split("\n");
  const blocs: Noeud[] = [];
  if (!markdown) {
    for (const l of lignes) blocs.push(l.trim() ? { type: "paragraph", content: [{ type: "text", text: l }] } : { type: "paragraph" });
    while (blocs.length && !blocs[blocs.length - 1].content) blocs.pop();
    return { type: "doc", content: blocs.length ? blocs : [{ type: "paragraph" }] };
  }
  let courant: string[] = [];
  let liste: Noeud | null = null;
  const fermer = () => {
    if (courant.length) blocs.push(paragraphe(courant.join(" ")));
    courant = [];
  };
  for (const brute of lignes) {
    const l = brute.trimEnd();
    const titre = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    const puce = /^\s*[-*+]\s+(.*)$/.exec(l);
    const numero = /^\s*\d+[.)]\s+(.*)$/.exec(l);
    if (puce || numero) {
      fermer();
      const genre = puce ? "bulletList" : "orderedList";
      if (!liste || liste.type !== genre) {
        liste = { type: genre, content: [] };
        blocs.push(liste);
      }
      liste.content!.push({ type: "listItem", content: [paragraphe((puce ?? numero)![1])] });
      continue;
    }
    // Une ligne en retrait suit l'élément de liste en cours.
    if (liste && /^\s{2,}\S/.test(brute)) {
      const dernier = liste.content![liste.content!.length - 1].content![0];
      dernier.content = [...(dernier.content ?? []), { type: "text", text: " " }, ...enLigne(l.trim())];
      continue;
    }
    liste = null;
    if (!l.trim()) {
      fermer();
      continue;
    }
    if (titre) {
      fermer();
      blocs.push({ type: "heading", attrs: { level: Math.min(3, titre[1].length) }, content: enLigne(titre[2]) });
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      fermer();
      blocs.push({ type: "horizontalRule" });
    } else if (/^>\s?/.test(l)) {
      fermer();
      const dernier = blocs[blocs.length - 1];
      const texte = l.replace(/^>\s?/, "");
      if (dernier?.type === "blockquote") dernier.content!.push(paragraphe(texte));
      else blocs.push({ type: "blockquote", content: [paragraphe(texte)] });
    } else courant.push(l.trim());
  }
  fermer();
  return { type: "doc", content: blocs.length ? blocs : [{ type: "paragraph" }] };
}

/** Le titre d'un document : son premier titre, sinon le nom du fichier. */
export function titreDe(doc: Noeud, nom: string): string {
  const h = doc.content?.find((n) => n.type === "heading");
  const t = (h?.content ?? []).map((n) => n.text ?? "").join("").trim();
  return t || nom.replace(/\.[^.]+$/, "");
}

// ---------------------------------------------------------------- §CONVERSIONS-WORD-TEXTE

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desechapper = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ""), /^#x/i.test(e) ? 16 : 10)) : (ENTITES[e] ?? m)));

/** Le texte d'un document Word (.docx) : un paragraphe par ligne, les tabulations et sauts gardés. */
export function texteDocx(octets: Uint8Array): string {
  let fichiers: Record<string, Uint8Array>;
  try {
    fichiers = unzipSync(octets, { filter: (f) => f.name === "word/document.xml" });
  } catch {
    throw new Error("ce fichier n'est pas un document Word lisible");
  }
  const xml = fichiers["word/document.xml"];
  if (!xml) throw new Error("ce fichier n'est pas un document Word lisible");
  const corps = strFromU8(xml);
  const lignes: string[] = [];
  for (const p of corps.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) ?? []) {
    let t = "";
    for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)) t += m[0].startsWith("<w:tab") ? "\t" : m[0].startsWith("<w:br") ? "\n" : desechapper(m[1]);
    lignes.push(t);
  }
  return lignes.join("\r\n").replace(/(\r\n){3,}/g, "\r\n\r\n").trim() + "\r\n";
}

// ---------------------------------------------------------------- §CONVERSIONS-ANSI

/** Les lettres de Windows-1252 entre 0x80 et 0x9F (le reste suit Latin-1). */
const CP1252: Record<number, number> = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };

/**
 * Un texte pour Windows : en « ANSI » (Windows-1252), que tous les logiciels du poste relisent
 * sans accents abîmés. Une lettre que l'ANSI n'a pas (un idéogramme, une flèche) : on garde alors
 * l'UTF-8, précédé de sa marque (BOM), que le Bloc-notes reconnaît.
 */
export function texteWindows(texte: string): { octets: Uint8Array; ansi: boolean } {
  // Les espaces fines et insécables étroites (la typographie française) deviennent insécables.
  const t = texte.replace(/[\u202f\u2009]/g, "\u00a0");
  const sortie: number[] = [];
  for (const c of t) {
    const code = c.codePointAt(0)!;
    if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) sortie.push(code);
    else if (CP1252[code] !== undefined) sortie.push(CP1252[code]);
    else return { octets: new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(t)]), ansi: false };
  }
  return { octets: new Uint8Array(sortie), ansi: true };
}

/** Le texte d'un fichier .txt ou .md : UTF-8 s'il est valide, sinon ANSI (un fichier fait sous Windows). */
export function lireTexte(octets: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}
