/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-PHOTO — La photo d'avatar, recadrée au centre et réduite sur l'appareil avant d'être rangée
 * dans le document : 160 × 160 pixels, quelques kilo-octets, et rien n'est envoyé ailleurs.
 */
/** Taille de la photo d'avatar enregistrée (pixels de côté). */
export const COTE_PHOTO = 160;

/**
 * Réduit une photo en carré de 160 × 160 (centré), en JPEG : quelques kilo-octets seulement,
 * rangés avec les réglages de la personne. Rien n'est envoyé ailleurs.
 */
export async function reduirePhoto(fichier: File): Promise<string> {
  if (!fichier.type.startsWith("image/")) throw new Error("Ce fichier n'est pas une image.");
  if (fichier.size > 15 * 1024 * 1024) throw new Error("Cette image est trop lourde (plus de 15 Mo).");
  const url = URL.createObjectURL(fichier);
  try {
    const image = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error("Cette image n'a pas pu être lue. Essayez une photo au format JPEG ou PNG."));
      i.src = url;
    });
    const cote = Math.min(image.naturalWidth, image.naturalHeight);
    const toile = document.createElement("canvas");
    toile.width = toile.height = COTE_PHOTO;
    const ctx = toile.getContext("2d");
    if (!ctx) throw new Error("Votre navigateur ne permet pas de préparer la photo.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, COTE_PHOTO, COTE_PHOTO);
    ctx.drawImage(image, (image.naturalWidth - cote) / 2, (image.naturalHeight - cote) / 2, cote, cote, 0, 0, COTE_PHOTO, COTE_PHOTO);
    return toile.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
