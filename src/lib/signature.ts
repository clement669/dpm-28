/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SIGNATURE-POSTE — 0.72.0 : la signature manuscrite de chaque agent, gardée sur son poste.
 *
 * Choix de Clément (15 déc. 2026) : l'image de la signature ne va jamais dans Grist, où un collègue
 * pourrait la copier. Elle reste dans la mémoire de ce poste. Le document ne garde que « signé par
 * qui, et quel jour » (le nœud « signature ») ; l'image n'est dessinée que sur le poste du signataire.
 * C'est donc lui qui fabrique le PDF ou le Word signé ; chez les autres, la place de la signature
 * est marquée, sans l'image.
 *
 * Ce module est la partie pure (mémoire du poste, détourage, nœud) ; la fenêtre et la vue sont
 * dans components/Signature.tsx.
 */
import { mergeAttributes, Node, type NodeViewRenderer } from "@tiptap/core";

export interface Signature {
  /** L'image, en PNG à fond transparent (adresse « data: »). */
  png: string;
  largeurPx: number;
  hauteurPx: number;
}

export interface AttrsSignature {
  email: string;
  nom: string;
  /** Le jour de la signature (AAAA-MM-JJ). */
  le: string;
  /** Largeur sur la page, en centimètres. */
  largeur: number;
}

const cle = (email: string) => `pilotage-dpm:signature:${email.trim().toLowerCase()}`;

export function lireSignature(email: string): Signature | null {
  if (!email) return null;
  try {
    const v = JSON.parse(localStorage.getItem(cle(email)) || "null") as Signature | null;
    return v && typeof v.png === "string" && v.png.startsWith("data:image/png") ? v : null;
  } catch {
    return null;
  }
}

/** Prévient les vues ouvertes (la signature apparaît ou change sans recharger). */
const abonnes = new Set<() => void>();
export function abonnerSignature(f: () => void) {
  abonnes.add(f);
  return () => void abonnes.delete(f);
}

export function ecrireSignature(email: string, s: Signature | null) {
  if (s) localStorage.setItem(cle(email), JSON.stringify(s));
  else localStorage.removeItem(cle(email));
  abonnes.forEach((f) => f());
}

/**
 * Le détourage d'une signature : le papier (clair) devient transparent, l'encre garde sa couleur, et
 * l'image est recadrée au plus près du trait, avec une petite marge. Rend null s'il n'y a pas d'encre.
 * `pixels` est RGBA, comme ImageData.data.
 */
export function detourer(pixels: Uint8ClampedArray, largeur: number, hauteur: number, seuil = 200): { pixels: Uint8ClampedArray; x: number; y: number; largeur: number; hauteur: number } | null {
  const sortie = new Uint8ClampedArray(pixels) as Uint8ClampedArray<ArrayBuffer>;
  let x0 = largeur, y0 = hauteur, x1 = -1, y1 = -1;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const i = (y * largeur + x) * 4;
      const clarte = (sortie[i] * 299 + sortie[i + 1] * 587 + sortie[i + 2] * 114) / 1000;
      // Plus c'est clair, plus c'est transparent : les bords du trait restent doux.
      const encre = sortie[i + 3] === 0 ? 0 : Math.max(0, Math.min(1, (seuil + 40 - clarte) / 80));
      sortie[i + 3] = Math.round(sortie[i + 3] * encre);
      if (sortie[i + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const marge = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04) + 2;
  x0 = Math.max(0, x0 - marge);
  y0 = Math.max(0, y0 - marge);
  x1 = Math.min(largeur - 1, x1 + marge);
  y1 = Math.min(hauteur - 1, y1 + marge);
  return { pixels: sortie, x: x0, y: y0, largeur: x1 - x0 + 1, hauteur: y1 - y0 + 1 };
}

/** Les octets d'une adresse « data: » (pour le Word). */
export function octetsDataUrl(url: string): Uint8Array {
  const b = atob(url.slice(url.indexOf(",") + 1));
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
}

/** Ce qui s'écrit à la place de l'image, quand elle n'est pas sur ce poste. */
export function texteSignature(a: Pick<AttrsSignature, "nom" | "le">, dateEnLettres: (iso: string) => string): string {
  return `Signé par ${a.nom || "l'agent"}${a.le ? ` le ${dateEnLettres(a.le)}` : ""}`;
}

/** Le nœud « signature » : qui, quand, quelle largeur ; jamais l'image. */
export function extensionSignature(vue?: NodeViewRenderer) {
  return Node.create({
    name: "signature",
    group: "block",
    atom: true,
    draggable: true,
    selectable: true,
    addAttributes() {
      return { email: { default: "" }, nom: { default: "" }, le: { default: "" }, largeur: { default: 4.5 } };
    },
    parseHTML: () => [{ tag: "div[data-signature]" }],
    renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-signature": "" }, { "data-email": HTMLAttributes.email })],
    ...(vue ? { addNodeView: () => vue } : {}),
  });
}
