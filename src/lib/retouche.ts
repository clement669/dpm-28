/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-IMAGES-CALCULS — Version 0.24.0 : les calculs de la famille « Images » de la boîte à
 * outils, à part de la page pour être testés (lot024.test.ts). Le dessin lui-même est dans
 * src/technique/retouche.ts.
 */

/** Les dimensions d'une image ramenée à un grand côté de `cote` pixels au plus (jamais agrandie). */
export function dimensionsReduites(l: number, h: number, cote: number): { l: number; h: number } {
  const e = cote > 0 ? Math.min(1, cote / Math.max(l, h)) : 1;
  return { l: Math.max(1, Math.round(l * e)), h: Math.max(1, Math.round(h * e)) };
}

/**
 * §BOITE-SIGNATURE-ALPHA — L'opacité d'un pixel de signature ou de tampon scanné, d'après sa
 * luminance (0 noir, 255 blanc) : le papier (plus clair que `seuil`) devient transparent, l'encre
 * reste opaque, avec un léger fondu entre les deux pour garder des bords doux.
 */
export function alphaEncre(luminance: number, seuil: number, fondu = 40): number {
  if (luminance >= seuil) return 0;
  if (luminance <= seuil - fondu) return 255;
  return Math.round(((seuil - luminance) / fondu) * 255);
}

export const luminance = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Le seuil du papier, déduit de l'image : la luminance sous laquelle se trouvent les 3 % de pixels
 * les plus clairs, moins une marge. Un scan grisâtre ou une photo un peu sombre se détourent ainsi
 * sans réglage.
 */
export function seuilPapier(lums: ArrayLike<number>): number {
  const histo = new Array<number>(256).fill(0);
  for (let i = 0; i < lums.length; i++) histo[Math.min(255, Math.max(0, Math.round(lums[i])))]++;
  let cumul = 0;
  let clair = 255;
  for (let v = 255; v >= 0; v--) {
    cumul += histo[v];
    if (cumul >= lums.length * 0.5) {
      clair = v;
      break;
    }
  }
  return Math.max(60, Math.min(235, clair - 35));
}

/** Le cadre des pixels visibles (alpha au-dessus de `min`) d'une image RVBA, ou null si tout est transparent. */
export function boiteVisible(rvba: ArrayLike<number>, l: number, h: number, min = 16): { x: number; y: number; l: number; h: number } | null {
  let x0 = l, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++)
      if (rvba[(y * l + x) * 4 + 3] > min) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x: x0, y: y0, l: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export type FormatImage = "jpeg" | "png" | "webp";
export const EXTENSIONS: Record<FormatImage, string> = { jpeg: "jpg", png: "png", webp: "webp" };

/** Le format de sortie quand on garde « le même » : PNG pour une image transparente ou dessinée, JPEG sinon. */
export function formatDeFichier(type: string, nom: string): FormatImage {
  if (/png|gif|svg/i.test(type) || /\.(png|gif|svg)$/i.test(nom)) return "png";
  if (/webp/i.test(type) || /\.webp$/i.test(nom)) return "webp";
  return "jpeg";
}

/** Le nom d'un fichier dérivé, avec la nouvelle extension (« photo.jpeg » → « photo réduite.jpg »). */
export function nomImage(nom: string, suffixe: string, format: FormatImage): string {
  const base = (nom || "image").replace(/\.[a-z0-9]+$/i, "");
  return `${base}${suffixe ? ` ${suffixe}` : ""}.${EXTENSIONS[format]}`;
}

/**
 * §IMAGE-RECADRER — 0.101.0 : le cadre centré d'une image à ces proportions (largeur / hauteur) : on
 * retire autant de chaque côté, le sujet reste au milieu. 0 : l'image entière.
 */
export function cadreCentre(l: number, h: number, ratio: number): { x: number; y: number; l: number; h: number } {
  if (!ratio || !l || !h) return { x: 0, y: 0, l, h };
  if (l / h > ratio) {
    const nl = Math.round(h * ratio);
    return { x: Math.floor((l - nl) / 2), y: 0, l: nl, h };
  }
  const nh = Math.round(l / ratio);
  return { x: 0, y: Math.floor((h - nh) / 2), l, h: nh };
}
