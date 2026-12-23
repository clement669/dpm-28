/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-IMAGES — Version 0.24.0 : réduire, convertir, pivoter, détourer une signature, masquer une
 * zone. Tout passe par un canvas du navigateur ; l'image ne quitte jamais le poste. Les calculs
 * purs sont dans src/lib/retouche.ts.
 *
 * Une photo de téléphone porte son sens dans ses métadonnées (EXIF) : createImageBitmap la remet à
 * l'endroit (imageOrientation: "from-image"), sans quoi une photo prise en portrait sortirait
 * couchée. Les métadonnées, elles, ne sont pas recopiées : la position GPS d'une photo ne part pas
 * avec l'image réduite.
 */
import { alphaEncre, boiteVisible, cadreCentre, dimensionsReduites, FormatImage, luminance, seuilPapier } from "../lib/retouche";
import { charger, chargerSvg, estSvg } from "./images";

const TYPES: Record<FormatImage, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** L'image d'un fichier, à l'endroit, dans un canvas. */
export async function toileDe(f: File): Promise<HTMLCanvasElement> {
  let source: CanvasImageSource;
  let l: number;
  let h: number;
  if (estSvg(f)) {
    const s = await chargerSvg(f);
    source = s.img;
    l = s.l;
    h = s.h;
  } else {
    try {
      const b = await createImageBitmap(f, { imageOrientation: "from-image" });
      source = b;
      l = b.width;
      h = b.height;
    } catch {
      const img = await charger(f);
      source = img;
      l = img.naturalWidth;
      h = img.naturalHeight;
    }
  }
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  c.getContext("2d")!.drawImage(source, 0, 0);
  return c;
}

/** Le canvas tourné d'un quart de tour (ou plus) dans le sens des aiguilles d'une montre. */
export function tournerToile(c: HTMLCanvasElement, quarts: number): HTMLCanvasElement {
  const q = ((quarts % 4) + 4) % 4;
  if (!q) return c;
  const n = document.createElement("canvas");
  n.width = q % 2 ? c.height : c.width;
  n.height = q % 2 ? c.width : c.height;
  const ctx = n.getContext("2d")!;
  ctx.translate(n.width / 2, n.height / 2);
  ctx.rotate((q * Math.PI) / 2);
  ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return n;
}

/** Le canvas redimensionné (par paliers de moitié : une forte réduction reste nette). */
export function redimensionner(c: HTMLCanvasElement, l: number, h: number): HTMLCanvasElement {
  let courant = c;
  while (courant.width / 2 >= l && courant.height / 2 >= h) {
    const m = document.createElement("canvas");
    m.width = Math.round(courant.width / 2);
    m.height = Math.round(courant.height / 2);
    const cx = m.getContext("2d")!;
    cx.imageSmoothingQuality = "high";
    cx.drawImage(courant, 0, 0, m.width, m.height);
    courant = m;
  }
  if (courant.width === l && courant.height === h) return courant;
  const n = document.createElement("canvas");
  n.width = l;
  n.height = h;
  const ctx = n.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(courant, 0, 0, l, h);
  return n;
}

/** Les octets du canvas dans le format voulu ; en JPEG, la transparence devient du blanc. */
export async function octetsToile(c: HTMLCanvasElement, format: FormatImage, qualite = 0.85): Promise<Uint8Array> {
  let source = c;
  if (format === "jpeg") {
    source = document.createElement("canvas");
    source.width = c.width;
    source.height = c.height;
    const ctx = source.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(c, 0, 0);
  }
  const blob = await new Promise<Blob>((ok, ko) => source.toBlob((b) => (b ? ok(b) : ko(new Error("Le navigateur n'a pas pu produire l'image."))), TYPES[format], qualite));
  return new Uint8Array(await blob.arrayBuffer());
}

export interface ImageProduite {
  octets: Uint8Array;
  l: number;
  h: number;
}

/** §BOITE-IMAGE-REDUIRE — Réduire, convertir, pivoter. */
export async function reduireImage(f: File, options: { cote: number; format: FormatImage; qualite: number; quarts: number; ratio?: number }): Promise<ImageProduite> {
  let c = tournerToile(await toileDe(f), options.quarts);
  // 0.101.0 (§IMAGE-RECADRER) : recadrées aux mêmes proportions, au centre, avant d'être réduites.
  if (options.ratio) {
    const z = cadreCentre(c.width, c.height, options.ratio);
    const r = document.createElement("canvas");
    r.width = z.l;
    r.height = z.h;
    r.getContext("2d")!.drawImage(c, z.x, z.y, z.l, z.h, 0, 0, z.l, z.h);
    c = r;
  }
  const d = dimensionsReduites(c.width, c.height, options.cote);
  const r = redimensionner(c, d.l, d.h);
  return { octets: await octetsToile(r, options.format, options.qualite), l: d.l, h: d.h };
}

export type Encre = "origine" | "noir" | "bleu";
const ENCRES: Record<Exclude<Encre, "origine">, [number, number, number]> = { noir: [20, 20, 20], bleu: [0, 0, 145] };

/**
 * §BOITE-SIGNATURE — Une signature ou un tampon scanné sur fond transparent, rogné au plus près,
 * pour le poser sur un courrier. `reglage` déplace le seuil du papier (-40 : garde moins de traits,
 * +40 : en garde plus) ; `encre` recolore les traits (bleu ou noir), ou garde leur couleur.
 */
export async function detourer(f: File, reglage: number, encre: Encre): Promise<{ toile: HTMLCanvasElement; octets: Uint8Array } | null> {
  const source = await toileDe(f);
  const d = dimensionsReduites(source.width, source.height, 2400);
  const c = redimensionner(source, d.l, d.h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const px = img.data;
  const lums = new Float32Array(px.length / 4);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) lums[j] = px[i + 3] < 128 ? 255 : luminance(px[i], px[i + 1], px[i + 2]);
  const seuil = Math.max(20, Math.min(250, seuilPapier(lums) + reglage));
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const a = alphaEncre(lums[j], seuil);
    if (encre !== "origine") {
      // Les traits gardent leur densité : un trait pâle reste un peu transparent.
      const [r, g, b] = ENCRES[encre];
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
    }
    px[i + 3] = Math.min(px[i + 3], a);
  }
  const cadre = boiteVisible(px, c.width, c.height, 24);
  if (!cadre) return null;
  ctx.putImageData(img, 0, 0);
  const marge = Math.round(Math.max(cadre.l, cadre.h) * 0.02);
  const x = Math.max(0, cadre.x - marge), y = Math.max(0, cadre.y - marge);
  const l = Math.min(c.width - x, cadre.l + 2 * marge), h = Math.min(c.height - y, cadre.h + 2 * marge);
  const sortie = document.createElement("canvas");
  sortie.width = l;
  sortie.height = h;
  sortie.getContext("2d")!.drawImage(c, x, y, l, h, 0, 0, l, h);
  return { toile: sortie, octets: await octetsToile(sortie, "png") };
}

export interface ZoneImage {
  x: number;
  y: number;
  l: number;
  h: number;
}

/**
 * §BOITE-IMAGE-MASQUER — Des zones d'une image recouvertes pour de bon : en noir, ou floutées par
 * gros pixels (un visage, une plaque, un nom). Le flou par pixels, à 1/12 de la zone au moins, ne se
 * « défait » pas : l'information sous la zone est perdue.
 */
export async function masquerImage(f: File, zones: ZoneImage[], mode: "noir" | "pixels", format: FormatImage): Promise<ImageProduite> {
  const c = await toileDe(f);
  const ctx = c.getContext("2d")!;
  for (const z of zones) {
    const x = Math.round(z.x * c.width), y = Math.round(z.y * c.height);
    const l = Math.max(1, Math.round(z.l * c.width)), h = Math.max(1, Math.round(z.h * c.height));
    if (mode === "noir") {
      ctx.fillStyle = "#000";
      ctx.fillRect(x, y, l, h);
      continue;
    }
    const pas = Math.max(8, Math.round(Math.max(l, h) / 12));
    const petit = document.createElement("canvas");
    petit.width = Math.max(1, Math.ceil(l / pas));
    petit.height = Math.max(1, Math.ceil(h / pas));
    petit.getContext("2d")!.drawImage(c, x, y, l, h, 0, 0, petit.width, petit.height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(petit, 0, 0, petit.width, petit.height, x, y, l, h);
    ctx.restore();
  }
  return { octets: await octetsToile(c, format, 0.9), l: c.width, h: c.height };
}

/** Une adresse d'aperçu pour un canvas (à libérer après usage). */
export async function apercuToile(c: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  return blob ? URL.createObjectURL(blob) : "";
}
