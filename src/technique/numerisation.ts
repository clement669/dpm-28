/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NUMERISATION — Les documents numérisés, sur le poste : lire, reconnaître, alléger.
 *
 * Trois outils libres, chargés au premier besoin seulement (le reste de l'outil n'en est pas
 * alourdi) et servis par l'outil lui-même : pdf.js (Mozilla, Apache 2.0) lit les PDF et dessine
 * leurs pages ; Tesseract.js (Apache 2.0) reconnaît le texte des images, avec les données du
 * français ; pdf-lib (MIT) refait le PDF (§PDF-ASSEMBLER). Aucun document ne quitte le poste.
 *
 * Un PDF « numérique » (produit par Word, par exemple) a déjà son texte : on le lit tel quel, et
 * on ne touche pas au fichier, sauf s'il s'allège nettement d'un simple réenregistrement. Un PDF
 * numérisé (une image par page) est relu page par page ; chaque page devient une image JPEG à
 * 200 points par pouce, bien lisible à l'écran comme à l'impression, avec le texte reconnu posé
 * dessous. Les scans à 300 ou 600 points par pouce y perdent souvent plus des trois quarts de leur poids.
 */
import { tailleLisible } from "../lib/documents";
import type { Mot } from "../lib/extraction";

export type SurAvance = (message: string, part?: number) => void;

const RESOLUTION_LECTURE = 300; // pour reconnaître le texte
const RESOLUTION_SORTIE = 200; // pour l'image gardée dans le PDF
const QUALITE_JPEG = 0.82;

function racine(): string {
  return import.meta.env.DEV ? new URL("/", location.href).href : new URL("../", import.meta.url).href;
}

// ————————————————————————————————————————————————————————————— pdf.js

type PdfJs = typeof import("pdfjs-dist");
let pdfjs: Promise<PdfJs> | null = null;
function chargerPdfJs(): Promise<PdfJs> {
  pdfjs ??= Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(([lib, travailleur]) => {
    lib.GlobalWorkerOptions.workerSrc = travailleur.default;
    return lib;
  });
  return pdfjs;
}

async function ouvrirPdf(octets: Uint8Array) {
  const lib = await chargerPdfJs();
  const tache = lib.getDocument({ data: octets.slice() });
  const doc = await tache.promise;
  // Libère le travailleur de pdf.js et la mémoire du document, une fois fini.
  return Object.assign(doc, { fermer: () => tache.destroy() });
}

/** Le texte d'une page d'un PDF numérique, ligne par ligne. */
async function textePage(page: import("pdfjs-dist").PDFPageProxy): Promise<string> {
  const c = await page.getTextContent();
  let t = "";
  for (const i of c.items) {
    if (!("str" in i)) continue;
    t += i.str + (i.hasEOL ? "\n" : "");
  }
  return t;
}

export interface Analyse {
  pages: number;
  /** Vrai si le PDF a déjà son texte (produit par un logiciel, et non numérisé). */
  numerique: boolean;
  texte: string;
}

/** §NUMERISATION-ANALYSER — Le PDF a-t-il son texte ? Moins de 30 caractères par page en moyenne : c'est un scan. */
export async function analyserPdf(octets: Uint8Array): Promise<Analyse> {
  const doc = await ouvrirPdf(octets);
  let texte = "";
  for (let n = 1; n <= doc.numPages; n++) texte += `${await textePage(await doc.getPage(n))}\n`;
  const caracteres = texte.replace(/\s/g, "").length;
  const r = { pages: doc.numPages, numerique: caracteres >= 30 * doc.numPages, texte: texte.trim() };
  await doc.fermer();
  return r;
}

// ————————————————————————————————————————————————————————————— Tesseract

type Travailleur = import("tesseract.js").Worker;
let tesseract: Promise<Travailleur> | null = null;

function chargerTesseract(surAvance?: SurAvance): Promise<Travailleur> {
  tesseract ??= import("tesseract.js").then(({ createWorker }) => {
    const r = racine();
    surAvance?.("Préparation de la lecture du texte (la première fois seulement)…");
    return createWorker("fra", 1, {
      workerPath: `${r}ocr/worker.min.js`,
      corePath: `${r}ocr/core`,
      langPath: `${r}ocr/lang`,
      gzip: true,
      workerBlobURL: false,
    });
  });
  tesseract.catch(() => (tesseract = null));
  return tesseract;
}

interface Lecture {
  texte: string;
  mots: Mot[];
}

async function lire(image: HTMLCanvasElement | Blob, surAvance?: SurAvance): Promise<Lecture> {
  const w = await chargerTesseract(surAvance);
  const r = await w.recognize(image, {}, { text: true, blocks: true });
  const mots: Mot[] = (r.data.blocks ?? []).flatMap((b) =>
    b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ texte: x.text, x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1, ligneY0: l.bbox.y0, ligneY1: l.bbox.y1 })))),
  );
  return { texte: r.data.text, mots };
}

// ————————————————————————————————————————————————————————————— Pages

function toile(l: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(l));
  c.height = Math.max(1, Math.round(h));
  return c;
}

async function dessinerPage(page: import("pdfjs-dist").PDFPageProxy, dpi: number): Promise<HTMLCanvasElement> {
  const vue = page.getViewport({ scale: dpi / 72 });
  const c = toile(vue.width, vue.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vue, canvas: c }).promise;
  return c;
}

function reduire(source: HTMLCanvasElement, facteur: number): HTMLCanvasElement {
  if (facteur >= 1) return source;
  const c = toile(source.width * facteur, source.height * facteur);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

async function enJpeg(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), "image/jpeg", QUALITE_JPEG));
  return new Uint8Array(await blob.arrayBuffer());
}

async function imageEnToile(f: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(f);
  const c = toile(bmp.width, bmp.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return c;
}

/** Un mot reconnu sur l'image de lecture, ramené à l'image gardée (plus petite). */
const echelle = (m: Mot, f: number): Mot => ({
  ...m,
  x0: m.x0 * f,
  y0: m.y0 * f,
  x1: m.x1 * f,
  y1: m.y1 * f,
  ligneY0: m.ligneY0 === undefined ? undefined : m.ligneY0 * f,
  ligneY1: m.ligneY1 === undefined ? undefined : m.ligneY1 * f,
});

export interface Resultat {
  octets: Uint8Array;
  texte: string;
  pages: number;
}

/**
 * §NUMERISATION-CHERCHABLE — Un PDF numérisé (ou une image) devient un PDF léger dont le texte
 * se sélectionne et se cherche. Les pages se traitent une à une, pour ménager la mémoire du poste.
 */
export async function rendreCherchable(source: Uint8Array | Blob, titre: string, surAvance: SurAvance = () => {}): Promise<Resultat> {
  const { assemblerPdfCherchable } = await import("../lib/pdfCherchable");
  const pages: import("../lib/pdfCherchable").PageNumerisee[] = [];
  let texte = "";
  if (source instanceof Uint8Array) {
    const doc = await ouvrirPdf(source);
    for (let n = 1; n <= doc.numPages; n++) {
      surAvance(`Lecture du texte : page ${n} sur ${doc.numPages}`, (n - 1) / doc.numPages);
      const page = await doc.getPage(n);
      const vue = page.getViewport({ scale: 1 });
      const grande = await dessinerPage(page, RESOLUTION_LECTURE);
      const lu = await lire(grande, surAvance);
      const petite = reduire(grande, RESOLUTION_SORTIE / RESOLUTION_LECTURE);
      const f = petite.width / grande.width;
      pages.push({
        largeurPt: vue.width,
        hauteurPt: vue.height,
        jpeg: await enJpeg(petite),
        largeurPx: petite.width,
        hauteurPx: petite.height,
        mots: lu.mots.map((m) => echelle(m, f)),
      });
      texte += `${lu.texte}\n`;
      page.cleanup();
    }
    await doc.fermer();
  } else {
    surAvance("Lecture du texte de l'image", 0);
    const grande = await imageEnToile(source);
    const lu = await lire(grande, surAvance);
    // Une image sans résolution connue : on la suppose à 300 points par pouce (scan courant).
    const largeurPt = (grande.width / RESOLUTION_LECTURE) * 72;
    const petite = reduire(grande, Math.min(1, RESOLUTION_SORTIE / RESOLUTION_LECTURE));
    const f = petite.width / grande.width;
    pages.push({ largeurPt, hauteurPt: (grande.height / grande.width) * largeurPt, jpeg: await enJpeg(petite), largeurPx: petite.width, hauteurPx: petite.height, mots: lu.mots.map((m) => echelle(m, f)) });
    texte = lu.texte;
  }
  surAvance("Assemblage du PDF", 1);
  return { octets: await assemblerPdfCherchable(pages, titre), texte: texte.trim(), pages: pages.length };
}

/** §NUMERISATION-MOTS — Les mots d'une page, avec leur position : lus dans le PDF s'il est numérique, reconnus sinon. */
export async function motsDePage(source: Uint8Array | Blob, numero: number, surAvance: SurAvance = () => {}): Promise<{ mots: Mot[]; pages: number }> {
  if (!(source instanceof Uint8Array)) {
    surAvance("Lecture de l'image");
    return { mots: (await lire(await imageEnToile(source), surAvance)).mots, pages: 1 };
  }
  const doc = await ouvrirPdf(source);
  const page = await doc.getPage(Math.min(Math.max(1, numero), doc.numPages));
  const pages = doc.numPages;
  const contenu = await page.getTextContent();
  const vue = page.getViewport({ scale: RESOLUTION_LECTURE / 72 });
  const lib = await chargerPdfJs();
  const mots: Mot[] = [];
  for (const i of contenu.items) {
    if (!("str" in i) || !i.str.trim()) continue;
    const t = lib.Util.transform(vue.transform, i.transform);
    const h = Math.hypot(t[2], t[3]);
    const l = i.width * vue.scale;
    // Un élément de texte peut contenir plusieurs mots : on les répartit sur sa largeur.
    const parts = i.str.split(/(\s+)/);
    const total = i.str.length || 1;
    let pos = 0;
    for (const p of parts) {
      if (p.trim()) mots.push({ texte: p, x0: t[4] + (pos / total) * l, y0: t[5] - h, x1: t[4] + ((pos + p.length) / total) * l, y1: t[5] });
      pos += p.length;
    }
  }
  if (mots.length >= 3) {
    await doc.fermer();
    return { mots, pages };
  }
  surAvance(`Lecture du texte de la page ${numero}`);
  const lu = await lire(await dessinerPage(page, RESOLUTION_LECTURE), surAvance);
  await doc.fermer();
  return { mots: lu.mots, pages };
}

/** §NUMERISATION-TEXTE — Le texte de tout le document (pour en tirer des dates). */
export async function texteDocument(source: Uint8Array | Blob, surAvance: SurAvance = () => {}): Promise<string> {
  if (!(source instanceof Uint8Array)) return (await lire(await imageEnToile(source), surAvance)).texte;
  const a = await analyserPdf(source);
  if (a.numerique) return a.texte;
  const doc = await ouvrirPdf(source);
  let texte = "";
  for (let n = 1; n <= doc.numPages; n++) {
    surAvance(`Lecture du texte : page ${n} sur ${doc.numPages}`, (n - 1) / doc.numPages);
    texte += `${(await lire(await dessinerPage(await doc.getPage(n), RESOLUTION_LECTURE), surAvance)).texte}\n`;
  }
  await doc.fermer();
  return texte;
}

// ————————————————————————————————————————————————————————————— À l'ajout d'un document

export interface Prepare {
  fichier: File;
  /** Le texte du document (pour la recherche), vide s'il n'y en a pas. */
  texte: string;
  /** Ce qui a été fait, en clair (« Texte reconnu · 8,4 Mo → 1,2 Mo »), ou vide. */
  traitement: string;
}

const ko = (n: number) => tailleLisible(n);

/**
 * §NUMERISATION-PREPARER — Ce que l'outil fait d'un fichier avant de le joindre : un PDF numérisé
 * devient cherchable et léger ; un PDF numérique est lu, et seulement allégé s'il y gagne nettement.
 * En cas d'échec, le fichier part tel quel : on ne bloque jamais un envoi pour une lecture ratée.
 */
export async function preparerFichier(f: File, surAvance: SurAvance = () => {}): Promise<Prepare> {
  const estPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  if (!estPdf) return { fichier: f, texte: "", traitement: "" };
  try {
    const octets = new Uint8Array(await f.arrayBuffer());
    surAvance("Analyse du PDF");
    const a = await analyserPdf(octets);
    if (a.numerique) {
      const { reenregistrer } = await import("../lib/pdfCherchable");
      const allege = await reenregistrer(octets).catch(() => null);
      if (allege && allege.length < f.size * 0.85) {
        return { fichier: new File([new Uint8Array(allege)], f.name, { type: "application/pdf" }), texte: a.texte, traitement: `Allégé · ${ko(f.size)} → ${ko(allege.length)}` };
      }
      return { fichier: f, texte: a.texte, traitement: "" };
    }
    const r = await rendreCherchable(octets, f.name.replace(/\.pdf$/i, ""), surAvance);
    const garde = r.octets.length < f.size * 1.15 ? r.octets : null;
    if (!garde) return { fichier: f, texte: r.texte, traitement: "Texte reconnu" };
    return { fichier: new File([new Uint8Array(garde)], f.name, { type: "application/pdf" }), texte: r.texte, traitement: `Texte reconnu · ${ko(f.size)} → ${ko(garde.length)}` };
  } catch (e) {
    console.warn("Préparation du PDF impossible, envoi tel quel :", e);
    return { fichier: f, texte: "", traitement: "" };
  }
}
