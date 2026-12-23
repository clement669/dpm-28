/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RETOUCHE-PDF-FICHIER — Version 0.100.0 : lire les mots d'une page (avec leur police, leur taille
 * et leur ligne de base) et écrire les retouches (§RETOUCHE-PDF). Un PDF numérique donne ses mots
 * tels quels ; un scan est lu par la reconnaissance de texte.
 *
 * L'ancien texte est effacé de deux façons :
 * - « pour de bon » (par défaut) : la page retouchée est redessinée en image (200 points par pouce),
 *   l'ancien texte recouvert dans l'image même ; il n'en reste rien, ni à la copie ni à la recherche.
 *   Le nouveau texte, lui, est un vrai texte, net et sélectionnable ;
 * - « en gardant la page » : un rectangle couleur papier recouvre l'ancien texte, le reste de la page
 *   est intact (vectoriel) ; l'ancien texte reste caché dessous, et se retrouve en copiant.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from "pdf-lib";
import marianneRegulier from "@gouvfr/dsfr/dist/fonts/Marianne-Regular.woff?url";
import marianneGras from "@gouvfr/dsfr/dist/fonts/Marianne-Bold.woff?url";
import marianneItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Regular_Italic.woff?url";
import marianneGrasItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Bold_Italic.woff?url";
import { MotRetouche, Retouche, Style, styleDePolice, tailleDeLigne } from "../lib/retouchePdf";
import type { SurAvance } from "./numerisation";

export interface PageLue {
  n: number;
  total: number;
  /** L'image de la page, pour l'écran. */
  image: HTMLCanvasElement;
  mots: MotRetouche[];
  numerique: boolean;
  /** Les dimensions de la page vue, en points. */
  largeur: number;
  hauteur: number;
}

/** Les mots d'une page et son image. */
export async function lirePage(octets: Uint8Array, n: number, surAvance: SurAvance = () => {}): Promise<PageLue> {
  const { dessinerPage, chargerPdfJs, motsDePage } = await import("./numerisation");
  const lib = await chargerPdfJs();
  // Les noms des polices (« Arial-BoldMT ») ne sont gardés qu'à la demande : ils disent gras, italique, famille.
  const tache = lib.getDocument({ data: octets.slice(), fontExtraProperties: true });
  const pdf = await tache.promise;
  try {
    const page = await pdf.getPage(n);
    const vue = page.getViewport({ scale: 1 });
    const image = await dessinerPage(page, (1700 / Math.max(vue.width, vue.height)) * 72);
    const contenu = await page.getTextContent();
    // Les polices ne sont connues (leur vrai nom) qu'une fois la page préparée.
    await page.getOperatorList().catch(() => null);
    const mots: MotRetouche[] = [];
    for (const i of contenu.items) {
      if (!("str" in i) || !i.str.trim()) continue;
      const t = lib.Util.transform(vue.transform, i.transform);
      // Le texte en biais ou vertical n'est pas proposé (on ne le recouvrirait pas proprement).
      if (Math.abs(t[1]) > Math.abs(t[0]) * 0.02) continue;
      const taille = Math.hypot(t[2], t[3]);
      const st = contenu.styles[i.fontName] as { fontFamily?: string; ascent?: number; descent?: number } | undefined;
      let nom = "";
      try {
        nom = (page.commonObjs.get(i.fontName) as { name?: string } | undefined)?.name ?? "";
      } catch {
        nom = "";
      }
      const style = styleDePolice(nom, st?.fontFamily ?? "");
      const haut = st?.ascent && st.ascent > 0.5 ? st.ascent : 0.8;
      const bas = st?.descent && st.descent < 0 ? st.descent : -0.22;
      const total = i.str.length || 1;
      let pos = 0;
      for (const p of i.str.split(/(\s+)/)) {
        if (p.trim()) {
          const x0 = t[4] + (pos / total) * i.width;
          const x1 = t[4] + ((pos + p.length) / total) * i.width;
          mots.push({ texte: p, x0: x0 / vue.width, x1: x1 / vue.width, y0: (t[5] - taille * haut) / vue.height, y1: (t[5] - taille * bas) / vue.height, base: t[5] / vue.height, taille: Math.round(taille * 2) / 2, style });
        }
        pos += p.length;
      }
    }
    page.cleanup();
    if (mots.length >= 3) return { n, total: pdf.numPages, image, mots, numerique: true, largeur: vue.width, hauteur: vue.height };
    // Un scan : la reconnaissance de texte (si la page est lue droite, ses mots tombent à leur place).
    const lu = await motsDePage(octets, n, surAvance);
    const memeSens = Math.abs(lu.toile.width / lu.toile.height - vue.width / vue.height) < 0.02;
    const sans: Style = { famille: "sans", gras: false, italique: false };
    // La ligne de base d'une ligne : le bas le plus fréquent de ses mots (un « j » ou un « p » descend plus bas).
    const basDeLigne = new Map<string, number>();
    const cleLigne = (m: { ligneY0?: number; ligneY1?: number; y0: number; y1: number }) => `${m.ligneY0 ?? m.y0}:${m.ligneY1 ?? m.y1}`;
    for (const k of new Set(lu.mots.map(cleLigne))) {
      const bas = lu.mots.filter((m) => cleLigne(m) === k).map((m) => m.y1).sort((a, b) => a - b);
      basDeLigne.set(k, bas[Math.floor((bas.length - 1) / 2)]);
    }
    const scan: MotRetouche[] = memeSens
      ? lu.mots.map((m) => {
          const hLigne = ((m.ligneY1 ?? m.y1) - (m.ligneY0 ?? m.y0)) / lu.toile.height;
          return { texte: m.texte, x0: m.x0 / lu.toile.width, x1: m.x1 / lu.toile.width, y0: (m.ligneY0 ?? m.y0) / lu.toile.height, y1: (m.ligneY1 ?? m.y1) / lu.toile.height, base: (basDeLigne.get(cleLigne(m)) ?? m.y1) / lu.toile.height, taille: tailleDeLigne(hLigne * vue.height), style: sans };
        })
      : [];
    return { n, total: pdf.numPages, image, mots: scan, numerique: false, largeur: vue.width, hauteur: vue.height };
  } finally {
    await tache.destroy();
  }
}

/** Le papier et l'encre d'une zone de l'image d'écran (§RETOUCHE-PDF). */
export async function couleursDe(image: HTMLCanvasElement, z: { x: number; y: number; l: number; h: number }) {
  const { papierEtEncre } = await import("../lib/retouchePdf");
  const ctx = image.getContext("2d", { willReadFrequently: true })!;
  const marge = 3;
  const x = Math.max(0, Math.floor(z.x * image.width) - marge);
  const y = Math.max(0, Math.floor(z.y * image.height) - marge);
  const l = Math.min(image.width - x, Math.ceil(z.l * image.width) + 2 * marge);
  const h = Math.min(image.height - y, Math.ceil(z.h * image.height) + 2 * marge);
  const d = ctx.getImageData(x, y, Math.max(1, l), Math.max(1, h));
  return papierEtEncre(d.data, d.width, d.height, { x: 0, y: 0, l: d.width - 1, h: d.height - 1 });
}

const STANDARD: Record<string, StandardFonts> = {
  "sans--": StandardFonts.Helvetica,
  "sans-g-": StandardFonts.HelveticaBold,
  "sans--i": StandardFonts.HelveticaOblique,
  "sans-g-i": StandardFonts.HelveticaBoldOblique,
  "serif--": StandardFonts.TimesRoman,
  "serif-g-": StandardFonts.TimesRomanBold,
  "serif--i": StandardFonts.TimesRomanItalic,
  "serif-g-i": StandardFonts.TimesRomanBoldItalic,
  "mono--": StandardFonts.Courier,
  "mono-g-": StandardFonts.CourierBold,
  "mono--i": StandardFonts.CourierOblique,
  "mono-g-i": StandardFonts.CourierBoldOblique,
};
const cle = (s: Style) => `${s.famille}-${s.gras ? "g" : ""}-${s.italique ? "i" : ""}`;

/** Les polices d'un document : les polices classiques du PDF, et Marianne pour un signe qu'elles n'ont pas. */
function polices(doc: PDFDocument) {
  const prises = new Map<string, Promise<PDFFont>>();
  const standard = (s: Style) => {
    const k = cle(s);
    if (!prises.has(k)) prises.set(k, doc.embedFont(STANDARD[k]));
    return prises.get(k)!;
  };
  const marianne = (s: Style) => {
    const k = `marianne-${s.gras ? "g" : ""}-${s.italique ? "i" : ""}`;
    if (!prises.has(k)) {
      doc.registerFontkit(fontkit);
      const url = s.gras ? (s.italique ? marianneGrasItalique : marianneGras) : s.italique ? marianneItalique : marianneRegulier;
      prises.set(k, fetch(url).then((r) => r.arrayBuffer()).then((o) => doc.embedFont(o, { subset: true })));
    }
    return prises.get(k)!;
  };
  return async (s: Style, texte: string) => {
    const p = await standard(s);
    try {
      p.encodeText(texte);
      return p;
    } catch {
      return marianne(s);
    }
  };
}

const couleur = (c: [number, number, number]) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);

/** Le nouveau texte, posé sur la page (coordonnées de la page vue, sans rotation). */
async function poser(page: PDFPage, r: Retouche, L: number, H: number, ox: number, oy: number, police: (s: Style, t: string) => Promise<PDFFont>) {
  if (!r.texte.trim()) return;
  const font = await police(r.style, r.texte);
  page.drawText(r.texte, { x: ox + r.tx * L, y: oy + (1 - r.base) * H, size: r.taille, font, color: couleur(r.encre) });
}

/** Les retouches écrites dans le PDF. */
export async function ecrireRetouches(octets: Uint8Array, retouches: Retouche[], pourDeBon: boolean, surAvance: SurAvance = () => {}): Promise<Uint8Array> {
  const source = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  const pages = [...new Set(retouches.map((r) => r.page))];
  const tournees = pages.some((n) => source.getPage(n - 1).getRotation().angle % 360 !== 0);
  // En gardant les pages (et aucune n'est tournée) : on écrit dans le PDF lui-même, tout le reste est gardé.
  if (!pourDeBon && !tournees) {
    const police = polices(source);
    for (const n of pages) {
      const page = source.getPage(n - 1);
      const b = page.getCropBox();
      for (const r of retouches.filter((x) => x.page === n)) {
        page.drawRectangle({ x: b.x + r.x * b.width, y: b.y + (1 - r.y - r.h) * b.height, width: r.l * b.width, height: r.h * b.height, color: couleur(r.fond) });
        await poser(page, r, b.width, b.height, b.x, b.y, police);
      }
    }
    return source.save({ useObjectStreams: true });
  }
  // Pour de bon : chaque page retouchée redessinée en image, l'ancien texte recouvert dans l'image.
  const { ouvrirPdf, dessinerPage } = await import("./numerisation");
  const pdf = await ouvrirPdf(octets);
  const doc = await PDFDocument.create();
  const police = polices(doc);
  try {
    for (let n = 1; n <= source.getPageCount(); n++) {
      const ici = retouches.filter((r) => r.page === n);
      if (!ici.length) {
        const [p] = await doc.copyPages(source, [n - 1]);
        doc.addPage(p);
        continue;
      }
      surAvance(`Page ${n} retouchée`, (n - 1) / source.getPageCount());
      const pg = await pdf.getPage(n);
      const vue = pg.getViewport({ scale: 1 });
      const c = await dessinerPage(pg, 200);
      pg.cleanup();
      const ctx = c.getContext("2d")!;
      for (const r of ici) {
        ctx.fillStyle = `rgb(${r.fond.join(",")})`;
        ctx.fillRect(Math.floor(r.x * c.width), Math.floor(r.y * c.height), Math.ceil(r.l * c.width) + 1, Math.ceil(r.h * c.height) + 1);
      }
      const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), "image/jpeg", 0.88));
      const image = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const page = doc.addPage([vue.width, vue.height]);
      page.drawImage(image, { x: 0, y: 0, width: vue.width, height: vue.height });
      for (const r of ici) await poser(page, r, vue.width, vue.height, 0, 0, police);
    }
  } finally {
    await pdf.fermer();
  }
  doc.setProducer("Pilotage DPM (pdf-lib)");
  return doc.save({ useObjectStreams: true });
}
