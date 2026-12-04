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
import { PDFDocument, PDFFont, setTextRenderingMode, StandardFonts, TextRenderingMode } from "pdf-lib";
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
