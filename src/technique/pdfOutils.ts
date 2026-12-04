/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PDF — Version 0.22.0 : les travaux sur les PDF de la boîte à outils.
 *
 * Tout se fait dans le navigateur, avec pdf-lib (assembler, découper, pivoter, écrire) et pdf.js
 * (dessiner une page, pour une vignette, un allègement ou un masquage). Aucun fichier ne quitte le
 * poste. Les pages se traitent une à une, pour ménager la mémoire.
 */
import { degrees, PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from "pdf-lib";
import { zipSync } from "fflate";
import { appliquer, coinsProbables, homographie, Point, proportions } from "../lib/perspective";
import { analyserPdf, dessinerPage, enJpeg, imageEnToile, ouvrirPdf, reduire, toile } from "./numerisation";

export type SurAvance = (message: string, part?: number) => void;

const A4: [number, number] = [595.28, 841.89];

const charger = (octets: Uint8Array) => PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
const enregistrer = (doc: PDFDocument) => {
  doc.setProducer("Pilotage DPM (pdf-lib)");
  return doc.save({ useObjectStreams: true });
};
export const lireOctets = async (f: Blob) => new Uint8Array(await f.arrayBuffer());

export async function nombrePages(octets: Uint8Array): Promise<number> {
  return (await charger(octets)).getPageCount();
}

/** Une image, posée sur une page A4 (couchée si l'image est plus large que haute), à pleine page. */
async function ajouterImage(doc: PDFDocument, f: Blob, nom: string, taille?: [number, number]) {
  let image;
  if (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(nom)) image = await doc.embedJpg(await lireOctets(f));
  else if (/png$/i.test(f.type) || /\.png$/i.test(nom)) image = await doc.embedPng(await lireOctets(f));
  else image = await doc.embedJpg(await enJpeg(await imageEnToile(f)));
  const [l, h] = taille ?? (image.width > image.height ? [A4[1], A4[0]] : A4);
  const page = doc.addPage([l, h]);
  const f2 = Math.min(l / image.width, h / image.height);
  page.drawImage(image, { x: (l - image.width * f2) / 2, y: (h - image.height * f2) / 2, width: image.width * f2, height: image.height * f2 });
}

/** §BOITE-PDF-ASSEMBLER — Des PDF et des images, dans l'ordre donné, en un seul PDF. */
export async function assembler(fichiers: File[], surAvance: SurAvance = () => {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < fichiers.length; i++) {
    const f = fichiers[i];
    surAvance(`Ajout de « ${f.name} » (${i + 1} sur ${fichiers.length})`, i / fichiers.length);
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      const source = await charger(await lireOctets(f));
      const pages = await doc.copyPages(source, source.getPageIndices());
      pages.forEach((p) => doc.addPage(p));
    } else await ajouterImage(doc, f, f.name);
  }
  return enregistrer(doc);
}

/** §BOITE-PDF-EXTRAIRE — Les pages choisies (numérotées à partir de 1), dans l'ordre donné. */
export async function extraire(octets: Uint8Array, pages: number[]): Promise<Uint8Array> {
  const source = await charger(octets);
  const doc = await PDFDocument.create();
  (await doc.copyPages(source, pages.map((n) => n - 1))).forEach((p) => doc.addPage(p));
  return enregistrer(doc);
}

/** Plusieurs fichiers produits : une archive ZIP. */
export function archive(fichiers: { nom: string; octets: Uint8Array }[]): Uint8Array {
  return zipSync(Object.fromEntries(fichiers.map((f) => [f.nom, f.octets])), { level: 0 });
}

/** §BOITE-PDF-REORGANISER — Un nouvel ordre de pages, chacune avec un quart de tour éventuel. */
export async function reorganiser(octets: Uint8Array, ordre: { page: number; rotation: number }[]): Promise<Uint8Array> {
  const source = await charger(octets);
  const doc = await PDFDocument.create();
  const pages = await doc.copyPages(
    source,
    ordre.map((o) => o.page - 1),
  );
  pages.forEach((p, i) => {
    p.setRotation(degrees((((p.getRotation().angle + ordre[i].rotation) % 360) + 360) % 360));
    doc.addPage(p);
  });
  return enregistrer(doc);
}

/**
 * §BOITE-PDF-ALLEGER — Un PDF « numérique » est réenregistré, sans perte (le texte reste du texte).
 * Un PDF numérisé voit ses pages redessinées en JPEG à la résolution choisie (150 points par pouce
 * suffisent à l'écran et à l'impression d'un courrier) ; sa couche de texte, s'il en avait une, est
 * perdue : l'outil « Rendre un PDF cherchable » la refait.
 */
export async function alleger(octets: Uint8Array, dpi = 150, qualite = 0.7, surAvance: SurAvance = () => {}): Promise<{ octets: Uint8Array; methode: "sans-perte" | "images" }> {
  surAvance("Analyse du PDF");
  const a = await analyserPdf(octets);
  if (a.numerique) {
    const { reenregistrer } = await import("../lib/pdfCherchable");
    return { octets: await reenregistrer(octets), methode: "sans-perte" };
  }
  const pdf = await ouvrirPdf(octets);
  const doc = await PDFDocument.create();
  for (let n = 1; n <= pdf.numPages; n++) {
    surAvance(`Page ${n} sur ${pdf.numPages}`, (n - 1) / pdf.numPages);
    const page = await pdf.getPage(n);
    const vue = page.getViewport({ scale: 1 });
    const image = await doc.embedJpg(await enJpeg(await dessinerPage(page, dpi), qualite));
    doc.addPage([vue.width, vue.height]).drawImage(image, { x: 0, y: 0, width: vue.width, height: vue.height });
    page.cleanup();
  }
  await pdf.fermer();
  return { octets: await enregistrer(doc), methode: "images" };
}

/** Une zone à masquer, en fractions de la page telle qu'on la voit (0 à 1, depuis le coin haut gauche). */
export interface Zone {
  x: number;
  y: number;
  l: number;
  h: number;
}

/**
 * §BOITE-PDF-MASQUER — Un masquage qui efface pour de bon. Poser un rectangle noir sur un PDF ne
 * suffit pas : le texte reste dessous, et se copie. Ici, chaque page masquée est redessinée en image
 * (200 points par pouce), les zones noircies dans l'image elle-même : il ne reste rien dessous. Les
 * autres pages sont reprises telles quelles.
 */
export async function masquer(octets: Uint8Array, zones: Map<number, Zone[]>, surAvance: SurAvance = () => {}): Promise<Uint8Array> {
  const source = await charger(octets);
  const pdf = await ouvrirPdf(octets);
  const doc = await PDFDocument.create();
  for (let n = 1; n <= pdf.numPages; n++) {
    surAvance(`Page ${n} sur ${pdf.numPages}`, (n - 1) / pdf.numPages);
    const z = zones.get(n) ?? [];
    if (!z.length) {
      const [p] = await doc.copyPages(source, [n - 1]);
      doc.addPage(p);
      continue;
    }
    const page = await pdf.getPage(n);
    const vue = page.getViewport({ scale: 1 });
    const c = await dessinerPage(page, 200);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#000";
    for (const r of z) ctx.fillRect(r.x * c.width, r.y * c.height, r.l * c.width, r.h * c.height);
    const image = await doc.embedJpg(await enJpeg(c, 0.85));
    doc.addPage([vue.width, vue.height]).drawImage(image, { x: 0, y: 0, width: vue.width, height: vue.height });
    page.cleanup();
  }
  await pdf.fermer();
  return enregistrer(doc);
}

// ————————————————————————————————————————————————————————————— Filigrane et numéros

export type FormatNumero = "n" | "n / N" | "Page n sur N";
export type PositionNumero = "bas-centre" | "bas-droite" | "haut-droite";

export interface Annotation {
  filigrane?: { texte: string; opacite: number };
  numeros?: { format: FormatNumero; position: PositionNumero; premiere: boolean; debut: number };
}

/**
 * Écrire « à l'endroit » sur une page qui s'affiche pivotée : les coordonnées visibles (origine en
 * bas à gauche de la page telle qu'on la voit) sont ramenées à celles de la page, et le texte
 * tourne d'autant.
 */
function ecrire(page: PDFPage, texte: string, police: PDFFont, taille: number, vx: number, vy: number, angleVu: number, couleur = rgb(0, 0, 0), opacite = 1) {
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const { width: W, height: H } = page.getSize();
  const [x, y] = r === 90 ? [W - vy, vx] : r === 180 ? [W - vx, H - vy] : r === 270 ? [vy, H - vx] : [vx, vy];
  page.drawText(texte, { x, y, size: taille, font: police, color: couleur, opacity: opacite, rotate: degrees(angleVu + r) });
}

/** La taille de la page telle qu'on la voit. */
function tailleVue(page: PDFPage): { l: number; h: number } {
  const { width, height } = page.getSize();
  return page.getRotation().angle % 180 ? { l: height, h: width } : { l: width, h: height };
}

/** §BOITE-PDF-ANNOTER — Un filigrane en diagonale, et la numérotation des pages. */
export async function annoter(octets: Uint8Array, a: Annotation): Promise<Uint8Array> {
  const doc = await charger(octets);
  const grasse = await doc.embedFont(StandardFonts.HelveticaBold);
  const normale = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  pages.forEach((page, i) => {
    const { l, h } = tailleVue(page);
    if (a.filigrane?.texte.trim()) {
      const t = a.filigrane.texte.trim();
      const angle = (Math.atan2(h, l) * 180) / Math.PI;
      const diagonale = Math.hypot(l, h);
      const taille = Math.min(120, (diagonale * 0.7) / Math.max(1, grasse.widthOfTextAtSize(t, 1)));
      const largeur = grasse.widthOfTextAtSize(t, taille);
      const rad = (angle * Math.PI) / 180;
      // Le texte est centré sur la page : on part du centre, en reculant de la moitié du texte.
      const vx = l / 2 - (largeur / 2) * Math.cos(rad) + (taille * 0.35) * Math.sin(rad);
      const vy = h / 2 - (largeur / 2) * Math.sin(rad) - (taille * 0.35) * Math.cos(rad);
      ecrire(page, t, grasse, taille, vx, vy, angle, rgb(0.55, 0.55, 0.55), a.filigrane.opacite);
    }
    if (a.numeros && (a.numeros.premiere || i > 0)) {
      const n = a.numeros.debut + i;
      const N = a.numeros.debut + total - 1;
      const t = a.numeros.format === "n" ? String(n) : a.numeros.format === "n / N" ? `${n} / ${N}` : `Page ${n} sur ${N}`;
      const taille = 9;
      const largeur = normale.widthOfTextAtSize(t, taille);
      const marge = 28;
      const vx = a.numeros.position === "bas-centre" ? (l - largeur) / 2 : l - marge - largeur;
      const vy = a.numeros.position === "haut-droite" ? h - marge : marge - taille / 2;
      ecrire(page, t, normale, taille, vx, vy, 0, rgb(0.2, 0.2, 0.2));
    }
  });
  return enregistrer(doc);
}

// ————————————————————————————————————————————————————————————— Photos de documents

export type Rendu = "couleur" | "gris" | "noir-et-blanc";

/**
 * §BOITE-PDF-PHOTOS — Une photo de feuille, remise à plat d'après ses quatre coins (haut gauche,
 * haut droit, bas droit, bas gauche, en pixels de l'image), à 200 points par pouce pour une A4.
 * Chaque pixel de la feuille redressée va chercher sa couleur dans la photo (interpolation bilinéaire).
 */
export function redresserPhoto(source: HTMLCanvasElement, coins: Point[], rendu: Rendu, cote = 2339): HTMLCanvasElement {
  const p = proportions(coins);
  const f = cote / Math.max(p.largeur, p.hauteur);
  const L = Math.round(p.largeur * f);
  const Hs = Math.round(p.hauteur * f);
  const H = homographie(
    [
      { x: 0, y: 0 },
      { x: L, y: 0 },
      { x: L, y: Hs },
      { x: 0, y: Hs },
    ],
    coins,
  );
  const src = source.getContext("2d")!.getImageData(0, 0, source.width, source.height).data;
  const sl = source.width;
  const sh = source.height;
  const sortie = toile(L, Hs);
  const ctx = sortie.getContext("2d")!;
  const img = ctx.createImageData(L, Hs);
  const d = img.data;
  for (let y = 0; y < Hs; y++) {
    for (let x = 0; x < L; x++) {
      const s = appliquer(H, { x: x + 0.5, y: y + 0.5 });
      const sx = Math.min(sl - 1.001, Math.max(0, s.x - 0.5));
      const sy = Math.min(sh - 1.001, Math.max(0, s.y - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const k00 = (y0 * sl + x0) * 4;
      const k10 = k00 + 4;
      const k01 = k00 + sl * 4;
      const k11 = k01 + 4;
      const o = (y * L + x) * 4;
      for (let c = 0; c < 3; c++) {
        d[o + c] = (src[k00 + c] * (1 - fx) + src[k10 + c] * fx) * (1 - fy) + (src[k01 + c] * (1 - fx) + src[k11 + c] * fx) * fy;
      }
      d[o + 3] = 255;
    }
  }
  if (rendu !== "couleur") traiter(d, L, Hs, rendu);
  ctx.putImageData(img, 0, 0);
  return sortie;
}

/**
 * Niveaux de gris : le papier blanchi et l'encre foncée (niveaux étirés entre le 2e et le 98e
 * centile). Noir et blanc : seuil local (moyenne d'un voisinage d'un douzième de la largeur), qui
 * efface les ombres d'une photo prise sous une lampe.
 */
function traiter(d: Uint8ClampedArray, L: number, H: number, rendu: Rendu) {
  const n = L * H;
  const g = new Uint8Array(n);
  for (let k = 0, o = 0; k < n; k++, o += 4) g[k] = (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) / 1000;
  if (rendu === "gris") {
    const histo = new Array<number>(256).fill(0);
    for (const v of g) histo[v]++;
    let cumul = 0;
    let bas = 0;
    let haut = 255;
    for (let i = 0; i < 256; i++) {
      cumul += histo[i];
      if (cumul < n * 0.02) bas = i;
      if (cumul < n * 0.98) haut = i;
    }
    const e = 255 / Math.max(1, haut - bas);
    for (let k = 0, o = 0; k < n; k++, o += 4) {
      const v = Math.max(0, Math.min(255, (g[k] - bas) * e));
      d[o] = d[o + 1] = d[o + 2] = v;
    }
    return;
  }
  // Image intégrale : la somme d'un rectangle quelconque en quatre lectures.
  const integ = new Float64Array((L + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let ligne = 0;
    for (let x = 0; x < L; x++) {
      ligne += g[y * L + x];
      integ[(y + 1) * (L + 1) + x + 1] = integ[y * (L + 1) + x + 1] + ligne;
    }
  }
  const r = Math.max(8, Math.round(L / 24));
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < L; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(L, x + r + 1);
      const somme = integ[y1 * (L + 1) + x1] - integ[y0 * (L + 1) + x1] - integ[y1 * (L + 1) + x0] + integ[y0 * (L + 1) + x0];
      const moyenne = somme / ((x1 - x0) * (y1 - y0));
      const v = g[y * L + x] < moyenne * 0.86 ? 0 : 255;
      const o = (y * L + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = v;
    }
  }
}

/** Des feuilles redressées, en un PDF : une feuille presque A4 devient une page A4 exacte. */
export async function feuillesEnPdf(feuilles: HTMLCanvasElement[], surAvance: SurAvance = () => {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < feuilles.length; i++) {
    surAvance(`Page ${i + 1} sur ${feuilles.length}`, i / feuilles.length);
    const c = feuilles[i];
    const r = c.height / c.width;
    const taille: [number, number] = Math.abs(r - Math.SQRT2) < 0.01 ? A4 : Math.abs(1 / r - Math.SQRT2) < 0.01 ? [A4[1], A4[0]] : [A4[0], A4[0] * r];
    const image = await doc.embedJpg(await enJpeg(c, 0.8));
    doc.addPage(taille).drawImage(image, { x: 0, y: 0, width: taille[0], height: taille[1] });
  }
  return enregistrer(doc);
}

/** Les coins probables de la feuille sur une photo, en fractions de l'image (0 à 1). */
export function coinsDeLaFeuille(c: HTMLCanvasElement): Point[] {
  const petite = reduire(c, Math.min(1, 320 / Math.max(c.width, c.height)));
  const d = petite.getContext("2d")!.getImageData(0, 0, petite.width, petite.height).data;
  const gris = new Uint8Array(petite.width * petite.height);
  for (let k = 0, o = 0; k < gris.length; k++, o += 4) gris[k] = (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) / 1000;
  // Les coins sont rentrés d'un rien vers le centre : le bord de la feuille, flou sur une photo,
  // ne laisse pas de liseré sombre sur la page.
  const coins = coinsProbables(gris, petite.width, petite.height).map((p) => ({ x: p.x / petite.width, y: p.y / petite.height }));
  const cx = coins.reduce((s, p) => s + p.x, 0) / 4;
  const cy = coins.reduce((s, p) => s + p.y, 0) / 4;
  return coins.map((p) => ({ x: p.x + (cx - p.x) * 0.012, y: p.y + (cy - p.y) * 0.012 }));
}

/** Une image réduite pour l'écran (aperçu, recherche des coins). */
export async function apercuImage(f: Blob, cote: number): Promise<{ toile: HTMLCanvasElement; pleine: HTMLCanvasElement }> {
  const pleine = await imageEnToile(f);
  return { pleine, toile: reduire(pleine, Math.min(1, cote / Math.max(pleine.width, pleine.height))) };
}

/** §BOITE-PDF-VIGNETTES — Les pages en petites images, pour les choisir, les ranger, les masquer. */
export async function vignettes(octets: Uint8Array, hauteur: number, surVignette: (n: number, url: string, total: number) => void): Promise<void> {
  const pdf = await ouvrirPdf(octets);
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const vue = page.getViewport({ scale: 1 });
      const c = await dessinerPage(page, (hauteur / vue.height) * 72);
      surVignette(n, c.toDataURL("image/jpeg", 0.8), pdf.numPages);
      page.cleanup();
    }
  } finally {
    await pdf.fermer();
  }
}

/** Une page en image, à la hauteur voulue (écran de masquage), avec le nombre de pages du document. */
export async function imagePage(octets: Uint8Array, n: number, hauteur: number): Promise<{ url: string; total: number; ratio: number }> {
  const pdf = await ouvrirPdf(octets);
  try {
    const page = await pdf.getPage(n);
    const vue = page.getViewport({ scale: 1 });
    const c = await dessinerPage(page, (hauteur / vue.height) * 72);
    page.cleanup();
    return { url: c.toDataURL("image/jpeg", 0.85), total: pdf.numPages, ratio: vue.width / vue.height };
  } finally {
    await pdf.fermer();
  }
}
