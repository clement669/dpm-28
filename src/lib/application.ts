/** Installation de l'outil comme application (Edge sous Windows, écran d'accueil sur mobile). */

export type Plateforme = "windows" | "ios" | "android";

/** Plateforme de l'appareil, pour ouvrir le bon onglet du pas-à-pas. */
export function detecterPlateforme(userAgent: string, pointsTactiles = 0): Plateforme {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  // Les iPad récents se présentent comme un Mac, mais tactile.
  if (/Macintosh/i.test(userAgent) && pointsTactiles > 1) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "windows";
}

/**
 * Adresse à installer : la page Grist de l'outil, avec « style=singlePage » (sans les menus de
 * Grist). Accepte une adresse copiée telle quelle depuis la barre d'adresse. Null si invalide.
 */
export function adresseApplication(saisie: string): string | null {
  let url: URL;
  try {
    url = new URL(saisie.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  url.searchParams.set("style", "singlePage");
  url.hash = "";
  return url.toString();
}
