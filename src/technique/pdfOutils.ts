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
import { boiteRognee, Cadre, estPageEntiere, margesBlanches } from "../lib/rognage";
import { analyserPdf, dessinerPage, enJpeg, imageEnToile, ouvrirPdf, reduire, toile, tourner } from "./numerisation";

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
async function ajouterImage(doc: PDFDocument, f: Blob, nom: string, taille?: [number, number]): Promise<PDFPage> {
  let image;
  if (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(nom)) image = await doc.embedJpg(await lireOctets(f));
  else if (/png$/i.test(f.type) || /\.png$/i.test(nom)) image = await doc.embedPng(await lireOctets(f));
  else image = await doc.embedJpg(await enJpeg(await imageEnToile(f), 0.9));
  const [l, h] = taille ?? (image.width > image.height ? [A4[1], A4[0]] : A4);
  const page = doc.addPage([l, h]);
  const f2 = Math.min(l / image.width, h / image.height);
  page.drawImage(image, { x: (l - image.width * f2) / 2, y: (h - image.height * f2) / 2, width: image.width * f2, height: image.height * f2 });
  return page;
}

/** §BOITE-PDF-ASSEMBLER — Des PDF et des images, dans l'ordre donné, en un seul PDF. */
/**
 * 0.32.0 : `quarts` fait pivoter chaque fichier (toutes ses pages) d'autant de quarts de tour, par sa
 * seule rotation d'affichage : l'image n'est ni redessinée ni recompressée.
 */
export async function assembler(fichiers: File[], surAvance: SurAvance = () => {}, quarts: number[] = []): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < fichiers.length; i++) {
    const f = fichiers[i];
    const tour = (((quarts[i] ?? 0) % 4) + 4) % 4;
    surAvance(`Ajout de « ${f.name} » (${i + 1} sur ${fichiers.length})`, i / fichiers.length);
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      const source = await charger(await lireOctets(f));
      const pages = await doc.copyPages(source, source.getPageIndices());
      pages.forEach((p) => {
        if (tour) p.setRotation(degrees((p.getRotation().angle + tour * 90) % 360));
        doc.addPage(p);
      });
    } else {
      const page = await ajouterImage(doc, f, f.name);
      if (tour) page.setRotation(degrees(tour * 90));
    }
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

/** 200 et 300 points par pouce, sur le grand côté d'une A4. */
const COTE_200 = 2339;
const COTE_300 = 3508;

/**
 * §BOITE-PDF-PHOTOS — Une photo de feuille, remise à plat d'après ses quatre coins (haut gauche,
 * haut droit, bas droit, bas gauche, en pixels de l'image). Chaque pixel de la feuille redressée va
 * chercher sa couleur dans la photo (interpolation bilinéaire).
 *
 * 0.32.0 — pourquoi le PDF était moins lisible que la photo, et ce qui a changé :
 * - la feuille était ramenée d'office à 200 points par pouce, même quand la photo en offrait plus :
 *   elle garde désormais la finesse de la photo, entre 200 et 300 points par pouce (`cote` absent) ;
 * - une forte réduction, faite point par point, crénelait les lettres : la photo est d'abord réduite
 *   proprement (lissage de qualité) à la taille voulue, puis redressée ;
 * - le rendu par défaut était en niveaux de gris, avec un simple étirement des niveaux : il est
 *   désormais en couleur fidèle, avec l'éclairage égalisé (papier blanchi, ombres effacées), l'encre
 *   renforcée et une légère accentuation (§BOITE-PDF-AMELIORER) ;
 * - la page était enregistrée en JPEG à 80 % : 88 % désormais, et en PNG pour le noir et blanc.
 */
export function redresserPhoto(source: HTMLCanvasElement, coins: Point[], rendu: Rendu, cote?: number, nettete: Nettete = "normale"): HTMLCanvasElement {
  let p = proportions(coins);
  const naturel = Math.max(p.largeur, p.hauteur);
  const cible = cote ?? Math.round(Math.min(COTE_300, Math.max(COTE_200, naturel)));
  // Réduire d'abord, proprement, ce qui doit l'être beaucoup.
  const r = naturel / cible;
  if (r > 1.3) {
    const f = 1.1 / r;
    source = reduire(source, f);
    coins = coins.map((k) => ({ x: k.x * f, y: k.y * f }));
    p = proportions(coins);
  }
  const f = cible / Math.max(p.largeur, p.hauteur);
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
  if (rendu === "noir-et-blanc") traiter(d, L, Hs);
  else ameliorer(d, L, Hs, rendu === "gris", nettete);
  ctx.putImageData(img, 0, 0);
  return sortie;
}

/**
 * §BOITE-PDF-AMELIORER — Version 0.32.0 : la couleur fidèle (ou les niveaux de gris) d'un document
 * photographié, comme le ferait un scanner.
 * 1. L'éclairage : le fond du papier est estimé sur une grille grossière (la moyenne des points les
 *    plus clairs de chaque case, étendue aux cases voisines puis lissée), et chaque point est divisé
 *    par ce fond : le papier devient blanc partout, les ombres et la teinte de la lampe s'effacent,
 *    l'encre garde sa couleur (un tampon bleu reste bleu).
 * 2. Les niveaux : le presque blanc devient blanc, l'encre est assombrie (courbe gamma).
 * 3. Une légère accentuation (masque flou) affine le contour des lettres.
 *
 * §BOITE-PDF-NETTETE — Version 0.44.0 : l'accentuation « forte », pour une photo un peu floue ou
 * un scan baveux. Le voisinage passe de 3 × 3 à 5 × 5 points et l'écart est doublé : le contour
 * des lettres épaissies par le flou redevient franc. Ce n'est pas une remise au point (il y
 * faudrait une IA, impossible dans le widget) : un texte illisible le reste.
 */
export type Nettete = "normale" | "forte";

export function ameliorer(d: Uint8ClampedArray, L: number, H: number, gris = false, nettete: Nettete = "normale") {
  const n = L * H;
  // 1. Le fond, sur une grille d'environ 48 cases sur le grand côté.
  const pas = Math.max(4, Math.ceil(Math.max(L, H) / 48));
  const gl = Math.ceil(L / pas);
  const gh = Math.ceil(H / pas);
  const moyenne = new Float32Array(gl * gh);
  const nombre = new Float32Array(gl * gh);
  for (let y = 0; y < H; y++) {
    const cy = Math.floor(y / pas) * gl;
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      const k = cy + Math.floor(x / pas);
      moyenne[k] += d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114;
      nombre[k]++;
    }
  }
  for (let k = 0; k < moyenne.length; k++) moyenne[k] /= Math.max(1, nombre[k]);
  // Les points plus clairs que la moyenne de leur case : le papier, pas l'encre.
  let fond = new Float32Array(gl * gh * 3);
  const compte = new Float32Array(gl * gh);
  for (let y = 0; y < H; y++) {
    const cy = Math.floor(y / pas) * gl;
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      const k = cy + Math.floor(x / pas);
      if (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114 < moyenne[k]) continue;
      fond[k * 3] += d[o];
      fond[k * 3 + 1] += d[o + 1];
      fond[k * 3 + 2] += d[o + 2];
      compte[k]++;
    }
  }
  for (let k = 0; k < compte.length; k++) for (let c = 0; c < 3; c++) fond[k * 3 + c] = compte[k] ? fond[k * 3 + c] / compte[k] : 255;
  // Une case presque toute d'encre (un titre, une photo) prend le papier de la plus claire de ses voisines,
  // puis la grille est lissée deux fois : le fond varie en douceur.
  const voisins = (f: Float32Array, garder: (a: number, b: number) => number) => {
    const g = new Float32Array(f.length);
    for (let cy = 0; cy < gh; cy++)
      for (let cx = 0; cx < gl; cx++)
        for (let c = 0; c < 3; c++) {
          let v = -1;
          let somme = 0;
          let n9 = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const x = cx + dx;
              const y = cy + dy;
              if (x < 0 || y < 0 || x >= gl || y >= gh) continue;
              const w = f[(y * gl + x) * 3 + c];
              v = v < 0 ? w : garder(v, w);
              somme += w;
              n9++;
            }
          g[(cy * gl + cx) * 3 + c] = garder === Math.max ? v : somme / n9;
        }
    return g;
  };
  fond = voisins(fond, Math.max);
  fond = voisins(fond, (a) => a);
  fond = voisins(fond, (a) => a);
  // 2. Chaque point divisé par son fond (interpolé entre les centres des cases), puis les niveaux.
  const NOIR = 30;
  const BLANC = 238;
  const courbe = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) courbe[v] = Math.round(255 * Math.pow(Math.min(1, Math.max(0, (v - NOIR) / (BLANC - NOIR))), 1.25));
  const lum = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    const gy = Math.min(gh - 1, Math.max(0, y / pas - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      const gx = Math.min(gl - 1, Math.max(0, x / pas - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(gl - 1, x0 + 1);
      const fx = gx - x0;
      const v = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const b = (fond[(y0 * gl + x0) * 3 + c] * (1 - fx) + fond[(y0 * gl + x1) * 3 + c] * fx) * (1 - fy) + (fond[(y1 * gl + x0) * 3 + c] * (1 - fx) + fond[(y1 * gl + x1) * 3 + c] * fx) * fy;
        v[c] = Math.min(255, (d[o + c] * 255) / Math.max(40, b));
      }
      if (gris) v[0] = v[1] = v[2] = v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114;
      d[o] = courbe[Math.round(v[0])];
      d[o + 1] = courbe[Math.round(v[1])];
      d[o + 2] = courbe[Math.round(v[2])];
      lum[y * L + x] = d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114;
    }
  }
  // 3. Accentuation : chaque point s'éloigne un peu de la moyenne de son voisinage (3 × 3, ou
  // 5 × 5 en accentuation forte), calculée sur une image intégrale (quatre lectures par point).
  const r = nettete === "forte" ? 2 : 1;
  const FORCE = nettete === "forte" ? 1.2 : 0.6;
  const integ = new Float64Array((L + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let ligne = 0;
    for (let x = 0; x < L; x++) {
      ligne += lum[y * L + x];
      integ[(y + 1) * (L + 1) + x + 1] = integ[y * (L + 1) + x + 1] + ligne;
    }
  }
  const aire = (2 * r + 1) ** 2;
  for (let y = r; y < H - r; y++) {
    for (let x = r; x < L - r; x++) {
      const k = y * L + x;
      const x0 = x - r;
      const x1 = x + r + 1;
      const y0 = y - r;
      const y1 = y + r + 1;
      const flou = (integ[y1 * (L + 1) + x1] - integ[y0 * (L + 1) + x1] - integ[y1 * (L + 1) + x0] + integ[y0 * (L + 1) + x0]) / aire;
      const ecart = (lum[k] - flou) * FORCE;
      const o = k * 4;
      d[o] += ecart;
      d[o + 1] += ecart;
      d[o + 2] += ecart;
    }
  }
}

/**
 * Noir et blanc : seuil local (moyenne d'un voisinage d'un douzième de la largeur), qui efface les
 * ombres d'une photo prise sous une lampe.
 */
function traiter(d: Uint8ClampedArray, L: number, H: number) {
  const n = L * H;
  const g = new Uint8Array(n);
  for (let k = 0, o = 0; k < n; k++, o += 4) g[k] = (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) / 1000;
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
export async function feuillesEnPdf(feuilles: HTMLCanvasElement[], surAvance: SurAvance = () => {}, rendu: Rendu = "couleur"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < feuilles.length; i++) {
    surAvance(`Page ${i + 1} sur ${feuilles.length}`, i / feuilles.length);
    const c = feuilles[i];
    const r = c.height / c.width;
    const taille: [number, number] = Math.abs(r - Math.SQRT2) < 0.01 ? A4 : Math.abs(1 / r - Math.SQRT2) < 0.01 ? [A4[1], A4[0]] : [A4[0], A4[0] * r];
    // 0.32.0 : JPEG à 88 % (80 % avant) ; le noir et blanc en PNG, sans halo autour des lettres.
    const image = rendu === "noir-et-blanc" ? await doc.embedPng(await enPng(c)) : await doc.embedJpg(await enJpeg(c, 0.88));
    doc.addPage(taille).drawImage(image, { x: 0, y: 0, width: taille[0], height: taille[1] });
  }
  return enregistrer(doc);
}

async function enPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

/** 0.32.0 : une feuille tournée d'un ou plusieurs quarts de tour (sens horaire). */
export const tournerFeuille = (c: HTMLCanvasElement, quart: number) => tourner(c, quart);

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

// ————————————————————————————————————————————————————————————— Rogner, redresser une page de PDF

/**
 * §BOITE-PDF-ROGNER — Version 0.44.0 : rogne chaque page d'après son cadre (§ROGNAGE), sans
 * redessiner quoi que ce soit : seule la zone visible de la page change (CropBox, et MediaBox pour
 * les logiciels qui ne lisent qu'elle). Le texte reste sélectionnable, la qualité intacte. La partie
 * retirée reste cachée dans le fichier : pour effacer des données, il faut « Masquer des données ».
 * `cadreDe` donne le cadre de la page n (à partir de 1), ou null pour la laisser telle quelle.
 */
export async function rogner(octets: Uint8Array, cadreDe: (n: number) => Cadre | null): Promise<Uint8Array> {
  const doc = await charger(octets);
  doc.getPages().forEach((page, i) => {
    const c = cadreDe(i + 1);
    if (!c || estPageEntiere(c)) return;
    const b = boiteRognee(c, page.getCropBox(), page.getRotation().angle);
    page.setMediaBox(b.x, b.y, b.width, b.height);
    page.setCropBox(b.x, b.y, b.width, b.height);
  });
  return enregistrer(doc);
}

/**
 * Les marges blanches de chaque page (§ROGNAGE), sur un petit dessin de la page (environ 400 points
 * sur le grand côté : assez pour une marge, et rapide même sur un long document).
 */
export async function margesDesPages(octets: Uint8Array, surAvance: SurAvance = () => {}): Promise<Cadre[]> {
  const pdf = await ouvrirPdf(octets);
  const cadres: Cadre[] = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      surAvance(`Recherche des marges : page ${n} sur ${pdf.numPages}`, (n - 1) / pdf.numPages);
      const page = await pdf.getPage(n);
      const vue = page.getViewport({ scale: 1 });
      const c = await dessinerPage(page, (400 / Math.max(vue.width, vue.height)) * 72);
      page.cleanup();
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      const gris = new Uint8Array(c.width * c.height);
      for (let k = 0, o = 0; k < gris.length; k++, o += 4) gris[k] = (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) / 1000;
      cadres.push(margesBlanches(gris, c.width, c.height));
    }
  } finally {
    await pdf.fermer();
  }
  return cadres;
}

/**
 * §BOITE-PDF-PAGES-PHOTOS — Version 0.44.0 : chaque page d'un PDF (un scan, des photos mises en
 * PDF), dessinée comme une photo, pour l'outil « Redresser des photos ou des scans ». `cote` est
 * le grand côté voulu, en points d'image : l'aperçu à l'écran, ou 300 points par pouce sur une A4
 * pour le PDF final.
 */
export async function pagesEnToiles(octets: Uint8Array, cote: number, surPage: (n: number, toile: HTMLCanvasElement, total: number) => void | Promise<void>, seulement?: number[]): Promise<void> {
  const pdf = await ouvrirPdf(octets);
  try {
    const liste = seulement ?? Array.from({ length: pdf.numPages }, (_, i) => i + 1);
    for (const n of liste) {
      const page = await pdf.getPage(n);
      const vue = page.getViewport({ scale: 1 });
      const c = await dessinerPage(page, (cote / Math.max(vue.width, vue.height)) * 72);
      page.cleanup();
      await surPage(n, c, pdf.numPages);
    }
  } finally {
    await pdf.fermer();
  }
}

/** Le grand côté d'une A4 à 300 points par pouce : la finesse d'une page de PDF redressée. */
export const COTE_PAGE_PDF = COTE_300;
