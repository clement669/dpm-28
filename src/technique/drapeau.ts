/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DRAPEAU-FICHIER — Version 0.98.0 : le drapeau d'un PDF ou d'une image, repéré puis teinté
 * (§DRAPEAU). Pour un PDF, seul le drapeau change : on redessine sa petite zone à la finesse du
 * scan lui-même (mêmes points, même grain), on la teinte, et on la pose exactement à sa place.
 * Le reste de la page, son texte cherchable compris, n'est pas touché. Une image reste une image
 * du même genre.
 */
import { PDFDocument, PDFName, PDFDict, PDFNumber, PDFRawStream } from "pdf-lib";
import { genreFichier } from "../lib/boiteOutils";
import { CadreDrapeau, enGris, enPoints, teinter, trouverDrapeau } from "../lib/drapeau";
import { nomDerive } from "../lib/pages";
import type { SurAvance } from "./numerisation";

/** La finesse d'analyse : assez pour trouver le drapeau, assez peu pour aller vite. */
const COTE_ANALYSE = 1400;

/** Le drapeau d'une toile (null : rien de convaincant). */
export function drapeauDe(c: HTMLCanvasElement): CadreDrapeau | null {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  return trouverDrapeau(enGris(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height), c.width, c.height);
}

/** Une copie de la toile, son drapeau teinté (pour l'aperçu). */
export function teinterToile(source: HTMLCanvasElement, cadre: CadreDrapeau): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  teinter(img.data, c.width, c.height, enPoints(cadre, c.width, c.height, 2));
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface PageAnalysee {
  n: number;
  toile: HTMLCanvasElement;
  cadre: CadreDrapeau | null;
}

/** Chaque page (ou l'image), dessinée pour l'écran, avec son drapeau s'il est trouvé. */
export async function analyser(fichier: File, surPage: (p: PageAnalysee, total: number) => void, surAvance: SurAvance = () => {}): Promise<void> {
  const p = await import("./pdfOutils");
  if (genreFichier(fichier) === "image") {
    const toile = (await p.apercuImage(fichier, COTE_ANALYSE)).toile;
    surPage({ n: 1, toile, cadre: drapeauDe(toile) }, 1);
    return;
  }
  await p.pagesEnToiles(new Uint8Array(await fichier.arrayBuffer()), COTE_ANALYSE, (n, toile, total) => {
    surAvance(`Recherche du drapeau : page ${n} sur ${total}`, (n - 1) / total);
    surPage({ n, toile, cadre: drapeauDe(toile) }, total);
  });
}

/**
 * La finesse du scan d'une page, en points par pouce : celle de sa plus grande image (un scan est
 * une image qui couvre la page). Sans image (un PDF né numérique), 600 : la zone teintée reste
 * nette à l'impression.
 */
function finesse(doc: PDFDocument, n: number): number {
  const page = doc.getPage(n - 1);
  const { width, height } = page.getSize();
  let points = 0;
  const xo = page.node.Resources()?.lookup(PDFName.of("XObject"));
  if (xo instanceof PDFDict) {
    for (const ref of xo.values()) {
      const obj = doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
      const l = obj.dict.lookup(PDFName.of("Width"));
      const h = obj.dict.lookup(PDFName.of("Height"));
      if (l instanceof PDFNumber && h instanceof PDFNumber) points = Math.max(points, Math.max(l.asNumber(), h.asNumber()));
    }
  }
  if (!points) return 600;
  return Math.round(Math.min(600, Math.max(150, points / (Math.max(width, height) / 72))));
}

/** La toile tournée d'un quart de tour vers la gauche, `quarts` fois (pour une page tournée). */
function tournerAGauche(c: HTMLCanvasElement, angle: number): HTMLCanvasElement {
  const a = ((angle % 360) + 360) % 360;
  if (!a) return c;
  const t = document.createElement("canvas");
  t.width = a === 180 ? c.width : c.height;
  t.height = a === 180 ? c.height : c.width;
  const ctx = t.getContext("2d")!;
  if (a === 90) {
    ctx.translate(0, t.height);
    ctx.rotate(-Math.PI / 2);
  } else if (a === 180) {
    ctx.translate(t.width, t.height);
    ctx.rotate(Math.PI);
  } else {
    ctx.translate(t.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(c, 0, 0);
  return t;
}

export interface Recolore {
  fichier: File;
  /** Les pages dont le drapeau a été teinté. */
  pages: number[];
}

/**
 * Le fichier, son drapeau teinté sur chaque page qui a un cadre. `cadres[i]` : celui de la page
 * i + 1 (null : on n'y touche pas).
 */
export async function recolorerFichier(fichier: File, cadres: (CadreDrapeau | null)[], surAvance: SurAvance = () => {}): Promise<Recolore> {
  const faites: number[] = [];
  if (genreFichier(fichier) === "image") {
    const cadre = cadres[0];
    if (!cadre) return { fichier, pages: [] };
    surAvance("Couleurs du drapeau");
    const { imageEnToile } = await import("./numerisation");
    const c = await imageEnToile(fichier);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    const img = ctx.getImageData(0, 0, c.width, c.height);
    teinter(img.data, c.width, c.height, enPoints(cadre, c.width, c.height, 2));
    ctx.putImageData(img, 0, 0);
    const png = fichier.type === "image/png";
    const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), png ? "image/png" : "image/jpeg", 0.95));
    return { fichier: new File([blob], nomDerive(fichier.name, "en couleurs", png ? "png" : "jpg"), { type: blob.type }), pages: [1] };
  }
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  const { ouvrirPdf } = await import("./numerisation");
  const { rectangleDansPage } = await import("./formulairePdf");
  const pdf = await ouvrirPdf(octets);
  try {
    for (let i = 0; i < cadres.length && i < doc.getPageCount(); i++) {
      const cadre = cadres[i];
      if (!cadre) continue;
      surAvance(`Couleurs du drapeau : page ${i + 1}`, i / cadres.length);
      const dpi = finesse(doc, i + 1);
      const pg = await pdf.getPage(i + 1);
      const vue = pg.getViewport({ scale: dpi / 72 });
      // La zone du drapeau seule, aux points du scan (une marge pour ses bords adoucis).
      const z = enPoints(cadre, Math.round(vue.width), Math.round(vue.height), Math.ceil(dpi / 100));
      const c = document.createElement("canvas");
      c.width = z.l;
      c.height = z.h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, z.l, z.h);
      await pg.render({ canvasContext: ctx, viewport: vue, canvas: c, transform: [1, 0, 0, 1, -z.x, -z.y] }).promise;
      pg.cleanup();
      const img = ctx.getImageData(0, 0, z.l, z.h);
      if (!teinter(img.data, z.l, z.h, { x: 0, y: 0, l: z.l, h: z.h })) continue;
      ctx.putImageData(img, 0, 0);
      const page = doc.getPage(i);
      const r = rectangleDansPage(page, { x: z.x / vue.width, y: z.y / vue.height, l: z.l / vue.width, h: z.h / vue.height });
      const tournee = tournerAGauche(c, r.angle);
      const blob = await new Promise<Blob>((ok, ko) => tournee.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), "image/png"));
      const image = await doc.embedPng(new Uint8Array(await blob.arrayBuffer()));
      page.drawImage(image, { x: r.x, y: r.y, width: r.width, height: r.height });
      faites.push(i + 1);
      await new Promise((ok) => window.setTimeout(ok, 0));
    }
  } finally {
    await pdf.fermer();
  }
  if (!faites.length) return { fichier, pages: [] };
  const sortie = await doc.save({ useObjectStreams: true });
  return { fichier: new File([sortie as BlobPart], nomDerive(fichier.name, "en couleurs"), { type: "application/pdf" }), pages: faites };
}

/** En série ou dans une recette : chaque page reçoit le drapeau trouvé seul. */
export async function recolorerAuto(fichier: File, surAvance: SurAvance = () => {}): Promise<Recolore> {
  const cadres: (CadreDrapeau | null)[] = [];
  await analyser(fichier, (p) => (cadres[p.n - 1] = p.cadre), surAvance);
  return recolorerFichier(fichier, cadres, surAvance);
}
