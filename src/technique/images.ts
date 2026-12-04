/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-IMAGES-FICHIERS — Version 0.21.0 : préparer une image avant de la ranger, et la relire.
 *
 * Une photo de téléphone pèse 4 Mo et mesure 4 000 pixels : bien plus qu'il n'en faut pour une page
 * A4. Avant l'envoi, l'image est ramenée à 2 000 pixels au plus (largement assez pour l'impression),
 * en JPEG de bonne qualité, ou en PNG si elle a de la transparence (un logo, une capture). Word
 * n'acceptant que ces formats-là de façon sûre, tout le reste (WebP, GIF, SVG…) est converti.
 *
 * À la lecture, chaque pièce jointe n'est téléchargée qu'une fois par page : un cache garde son
 * adresse locale (blob:).
 */
import { transport } from "../donnees/transport";

const COTE_MAX = 2000;

export interface ImagePreparee {
  fichier: File;
  largeurPx: number;
  hauteurPx: number;
}

export const estImageAcceptee = (f: File) => /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/i.test(f.type) || /\.svg$/i.test(f.name);
export const estSvg = (f: File) => /svg/i.test(f.type) || /\.svg$/i.test(f.name);

export async function charger(f: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // L'image décodée reste utilisable après la libération de l'adresse.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * §ECRITS-IMAGES-SVG — Version 0.21.1 : un SVG (le bloc-marque d'origine, par exemple) est un dessin
 * vectoriel, net à toutes les tailles, mais Word et certains navigateurs le rendent mal. On le
 * dessine donc une fois, à la bonne taille (2 400 pixels de large : plus de 600 points par pouce
 * pour un bloc-marque de 9,5 cm), et l'on garde ce PNG. Le dessin passe par une balise image : les
 * éventuels scripts d'un SVG n'y sont jamais exécutés.
 */
const COTE_SVG = 2400;
export async function chargerSvg(f: File): Promise<{ img: HTMLImageElement; l: number; h: number }> {
  const texte = await f.text();
  const svg = new DOMParser().parseFromString(texte, "image/svg+xml").documentElement;
  if (svg.nodeName.toLowerCase() !== "svg") throw new Error("Ce fichier SVG est illisible.");
  const boite = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  let lo = boite.length === 4 && boite[2] > 0 ? boite[2] : parseFloat(svg.getAttribute("width") ?? "") || 300;
  let ho = boite.length === 4 && boite[3] > 0 ? boite[3] : parseFloat(svg.getAttribute("height") ?? "") || 150;
  const echelle = COTE_SVG / Math.max(lo, ho);
  lo = Math.round(lo * echelle);
  ho = Math.round(ho * echelle);
  // Une taille explicite : sans elle, un SVG qui n'a qu'une viewBox se dessine en 300 × 150.
  svg.setAttribute("width", String(lo));
  svg.setAttribute("height", String(ho));
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  return { img: await charger(blob), l: lo, h: ho };
}

/** Le cadre des pixels utiles : ni blancs, ni transparents (pour rogner les marges d'un logo). */
function cadreUtile(ctx: CanvasRenderingContext2D, l: number, h: number): { x: number; y: number; l: number; h: number } | null {
  const d = ctx.getImageData(0, 0, l, h).data;
  let x0 = l, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      const i = (y * l + x) * 4;
      if (d[i + 3] > 16 && (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245)) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, l: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Réduit et convertit une image (PNG si transparente ou vectorielle, JPEG sinon). Avec `rogner`,
 * les marges blanches ou transparentes sont retirées (bloc-marque).
 */
export async function preparerImage(f: File, options: { rogner?: boolean } = {}): Promise<ImagePreparee> {
  const vectorielle = estSvg(f);
  const { img, l: lo, h: ho } = vectorielle ? await chargerSvg(f) : await charger(f).then((i) => ({ img: i, l: i.naturalWidth, h: i.naturalHeight }));
  const echelle = vectorielle ? 1 : Math.min(1, COTE_MAX / Math.max(lo, ho));
  let l = Math.max(1, Math.round(lo * echelle));
  let h = Math.max(1, Math.round(ho * echelle));
  let c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  let ctx = c.getContext("2d", { willReadFrequently: Boolean(options.rogner) })!;
  ctx.drawImage(img, 0, 0, l, h);
  let rognee = false;
  if (options.rogner) {
    const cadre = cadreUtile(ctx, l, h);
    if (cadre && (cadre.l < l || cadre.h < h)) {
      const n = document.createElement("canvas");
      n.width = cadre.l;
      n.height = cadre.h;
      n.getContext("2d")!.drawImage(c, cadre.x, cadre.y, cadre.l, cadre.h, 0, 0, cadre.l, cadre.h);
      c = n;
      ctx = n.getContext("2d")!;
      l = cadre.l;
      h = cadre.h;
      rognee = true;
    }
  }
  // Transparence : un seul pixel non opaque suffit pour garder le PNG.
  let transparente = vectorielle;
  if (!transparente && /png|gif|webp/i.test(f.type)) {
    const donnees = ctx.getImageData(0, 0, l, h).data;
    for (let i = 3; i < donnees.length; i += 4 * 7) if (donnees[i] < 250) {
      transparente = true;
      break;
    }
  }
  const type = transparente ? "image/png" : "image/jpeg";
  const deja = !vectorielle && !rognee && echelle === 1 && (f.type === type || (type === "image/jpeg" && /jpe?g/i.test(f.type)));
  const blob = deja ? f : await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image illisible."))), type, 0.9));
  const base = (f.name || "image").replace(/\.[a-z0-9]+$/i, "");
  return { fichier: new File([blob], `${base}.${transparente ? "png" : "jpg"}`, { type }), largeurPx: l, hauteurPx: h };
}

const cache = new Map<number, Promise<string>>();

/** L'adresse locale d'une pièce jointe image (téléchargée une fois par page). */
export function adresseImage(piece: number): Promise<string> {
  let p = cache.get(piece);
  if (!p) {
    p = transport.lireFichier(piece).then((b) => URL.createObjectURL(b));
    p.catch(() => cache.delete(piece));
    cache.set(piece, p);
  }
  return p;
}

/** Les octets d'une pièce jointe image, pour l'export Word. */
export async function octetsImage(piece: number): Promise<{ octets: Uint8Array; type: string }> {
  const b = await (await fetch(await adresseImage(piece))).blob();
  return { octets: new Uint8Array(await b.arrayBuffer()), type: b.type };
}
