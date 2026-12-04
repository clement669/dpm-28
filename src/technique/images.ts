/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-IMAGES-FICHIERS — Version 0.21.0 : préparer une image avant de la ranger, et la relire.
 *
 * Une photo de téléphone pèse 4 Mo et mesure 4 000 pixels : bien plus qu'il n'en faut pour une page
 * A4. Avant l'envoi, l'image est ramenée à 2 000 pixels au plus (largement assez pour l'impression),
 * en JPEG de bonne qualité, ou en PNG si elle a de la transparence (un logo, une capture). Word
 * n'acceptant que ces formats-là de façon sûre, tout le reste (WebP, GIF…) est converti.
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

export const estImageAcceptee = (f: File) => /^image\/(png|jpe?g|gif|webp|bmp)$/i.test(f.type);

async function charger(f: Blob): Promise<HTMLImageElement> {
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

/** Réduit et convertit une image (PNG si transparente, JPEG sinon). */
export async function preparerImage(f: File): Promise<ImagePreparee> {
  const img = await charger(f);
  const echelle = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const l = Math.max(1, Math.round(img.naturalWidth * echelle));
  const h = Math.max(1, Math.round(img.naturalHeight * echelle));
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, l, h);
  // Transparence : un seul pixel non opaque suffit pour garder le PNG.
  let transparente = false;
  if (/png|gif|webp/i.test(f.type)) {
    const donnees = ctx.getImageData(0, 0, l, h).data;
    for (let i = 3; i < donnees.length; i += 4 * 7) if (donnees[i] < 250) {
      transparente = true;
      break;
    }
  }
  const type = transparente ? "image/png" : "image/jpeg";
  const deja = echelle === 1 && (f.type === type || (type === "image/jpeg" && /jpe?g/i.test(f.type)));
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
