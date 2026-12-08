/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PDF-ASSEMBLER — Un PDF numérisé, refait : plus léger, et dont le texte se sélectionne et se cherche.
 *
 * Chaque page devient une image JPEG (la page telle qu'on la voit), sous laquelle on pose, invisible,
 * le texte reconnu, mot par mot, à sa place exacte : c'est ce que font les scanners « avec OCR ».
 * Le texte est dessiné en mode de rendu « invisible » (Tr 3) : on le sélectionne, on le copie, on
 * le cherche (Ctrl + F), mais il ne s'imprime pas et ne double pas l'image.
 *
 * La police standard Helvetica (aucune police à embarquer) connaît les lettres du français, y
 * compris œ, les guillemets et l'euro ; un caractère qu'elle ignore devient « ? » dans la couche
 * de texte seulement, jamais dans l'image.
 */
import { degrees, PDFDocument, PDFFont, popGraphicsState, pushGraphicsState, setTextRenderingMode, StandardFonts, TextRenderingMode } from "pdf-lib";
import type { Mot } from "./extraction";

export interface PageNumerisee {
  /** Taille de la page, en points (1/72 de pouce), celle du document d'origine. */
  largeurPt: number;
  hauteurPt: number;
  /** L'image de la page, en JPEG. */
  jpeg: Uint8Array;
  /** Taille de l'image en pixels, dans laquelle sont données les boîtes des mots. */
  largeurPx: number;
  hauteurPx: number;
  mots: Mot[];
}

/** Le mot, dans les seuls caractères que la police sait écrire. */
function encodable(texte: string, police: PDFFont): string {
  let res = "";
  for (const c of texte) {
    try {
      police.encodeText(c);
      res += c;
    } catch {
      res += "?";
    }
  }
  return res;
}

export async function assemblerPdfCherchable(pages: PageNumerisee[], titre = ""): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const police = await doc.embedFont(StandardFonts.Helvetica);
  for (const p of pages) {
    const page = doc.addPage([p.largeurPt, p.hauteurPt]);
    const image = await doc.embedJpg(p.jpeg);
    page.drawImage(image, { x: 0, y: 0, width: p.largeurPt, height: p.hauteurPt });
    const sx = p.largeurPt / p.largeurPx;
    const sy = p.hauteurPt / p.hauteurPx;
    page.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));
    for (const m of p.mots) {
      const texte = encodable(m.texte.trim(), police);
      if (!texte) continue;
      const largeur = (m.x1 - m.x0) * sx;
      // La hauteur et le bas de la ligne, communs à ses mots : un tiret ou une virgule restent
      // sur leur ligne, et l'extraction de texte retrouve les lignes entières.
      const haut = m.ligneY0 ?? m.y0;
      const bas = m.ligneY1 ?? m.y1;
      const hauteur = (bas - haut) * sy;
      const unite = police.widthOfTextAtSize(texte, 1);
      if (largeur <= 0 || hauteur <= 0 || unite <= 0) continue;
      // La taille qui donne au mot sa largeur réelle : la sélection épouse l'image.
      const taille = Math.max(1, Math.min(largeur / unite, hauteur * 2));
      page.drawText(texte, { x: m.x0 * sx, y: p.hauteurPt - bas * sy + hauteur * 0.2, size: taille, font: police });
    }
  }
  if (titre) doc.setTitle(titre);
  doc.setProducer("Pilotage DPM (Tesseract.js, pdf-lib)");
  return doc.save({ useObjectStreams: true });
}

/**
 * Un PDF déjà « numérique », simplement réenregistré avec des flux d'objets compressés. Le gain est
 * souvent modeste ; l'outil ne garde le résultat que s'il est nettement plus léger.
 */
export async function reenregistrer(octets: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  return doc.save({ useObjectStreams: true });
}

/** La lecture d'une page (§NUMERISATION-COUCHE-TEXTE) : ses mots et la façon dont on l'a remise droite. */
export interface LecturePage {
  /** Numéro de la page, à partir de 0. */
  index: number;
  /** Les mots, en pixels de l'image remise à l'endroit et redressée. */
  mots: Mot[];
  /** Taille de l'image de la page dessinée sans rotation (avant remise à l'endroit). */
  largeurPx: number;
  hauteurPx: number;
  /** Quarts de tour (sens horaire) puis inclinaison (degrés, sens horaire) appliqués pour la lire. */
  quart: number;
  angle: number;
  /** Le sens de lecture est-il sûr ? Seul un sens sûr fait pivoter la page. */
  net: boolean;
}

/**
 * §PDF-COUCHE-TEXTE — Version 0.32.0 : pose le texte reconnu, invisible, sur les pages d'un PDF
 * existant, sans toucher à leur contenu. Chaque mot est ramené de l'image lue (remise à l'endroit,
 * redressée) à la page d'origine : on défait l'inclinaison, puis les quarts de tour, et le mot est
 * écrit avec l'angle correspondant. Une page lue avec assurance dans un autre sens reçoit la
 * rotation d'affichage qui la remet droite.
 */
export function pointSurPage(l: Pick<LecturePage, "largeurPx" | "hauteurPx" | "quart" | "angle">, u: number, v: number): [number, number] {
  const W = l.largeurPx;
  const H = l.hauteurPx;
  const q = ((l.quart % 4) + 4) % 4;
  const UW = q % 2 ? H : W;
  const UH = q % 2 ? W : H;
  const a = (-l.angle * Math.PI) / 180;
  const du = u - UW / 2;
  const dv = v - UH / 2;
  const ru = UW / 2 + du * Math.cos(a) - dv * Math.sin(a);
  const rv = UH / 2 + du * Math.sin(a) + dv * Math.cos(a);
  if (q === 1) return [rv, H - ru];
  if (q === 2) return [W - ru, H - rv];
  if (q === 3) return [W - rv, ru];
  return [ru, rv];
}

export async function poserCoucheTexte(octets: Uint8Array, lectures: LecturePage[], redresser = true): Promise<{ octets: Uint8Array; redressees: number }> {
  const doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  const police = await doc.embedFont(StandardFonts.Helvetica);
  let redressees = 0;
  for (const l of lectures) {
    const page = doc.getPage(l.index);
    const boite = page.getCropBox();
    const sx = boite.width / l.largeurPx;
    const sy = boite.height / l.hauteurPx;
    const q = ((l.quart % 4) + 4) % 4;
    // Le long d'une ligne lue, une unité de l'image vaut sx (page droite ou à l'envers) ou sy (couchée).
    const le = q % 2 ? sy : sx;
    const travers = q % 2 ? sx : sy;
    page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
    for (const m of l.mots) {
      const texte = encodable(m.texte.trim(), police);
      if (!texte) continue;
      const haut = m.ligneY0 ?? m.y0;
      const bas = m.ligneY1 ?? m.y1;
      const largeur = (m.x1 - m.x0) * le;
      const hauteur = (bas - haut) * travers;
      const unite = police.widthOfTextAtSize(texte, 1);
      if (largeur <= 0 || hauteur <= 0 || unite <= 0) continue;
      const taille = Math.max(1, Math.min(largeur / unite, hauteur * 2));
      const [x, y] = pointSurPage(l, m.x0, bas - (bas - haut) * 0.2);
      page.drawText(texte, { x: boite.x + x * sx, y: boite.y + boite.height - y * sy, size: taille, font: police, rotate: degrees(q * 90 + l.angle) });
    }
    page.pushOperators(popGraphicsState());
    if (redresser && l.net && q) {
      page.setRotation(degrees(q * 90));
      redressees++;
    }
  }
  doc.setProducer("Pilotage DPM (Tesseract.js, pdf-lib)");
  return { octets: await doc.save({ useObjectStreams: true }), redressees };
}
