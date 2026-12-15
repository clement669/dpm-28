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
  /**
   * 0.74.0 — Signature posée librement (tracée sur la page, comme dans Adobe) : sa place, en cm, depuis
   * le bord gauche du texte (gauche) et depuis l'endroit du document où elle est accrochée (haut).
   * Elle passe alors par-dessus le texte, sans le pousser. null : l'ancienne façon, dans le fil du texte à 9 cm.
   */
  gauche?: number | null;
  haut?: number | null;
  /** 0.75.0 (idée de Clément) — L'heure de la signature (HH:MM), pour l'horodatage. */
  heure?: string;
  /** Le nom en toutes lettres : au-dessus, en dessous, sur la signature, ou pas du tout. */
  nomPlace?: PlaceDuNom;
  /** « le JJ/MM/AAAA à HHhMM » au-dessus de la signature, en Marianne fine. */
  horodatage?: boolean;
}

export type PlaceDuNom = "aucun" | "dessus" | "dessous" | "centre";

/** Les choix de l'agent pour ses prochaines signatures, gardés sur ce poste. */
export interface OptionsSignature {
  nomPlace: PlaceDuNom;
  horodatage: boolean;
}
const CLE_OPTIONS = "pilotage-dpm:signature-options";
export function lireOptionsSignature(): OptionsSignature {
  try {
    const o = JSON.parse(localStorage.getItem(CLE_OPTIONS) || "null") as Partial<OptionsSignature> | null;
    return { nomPlace: o?.nomPlace ?? "dessous", horodatage: o?.horodatage ?? true };
  } catch {
    return { nomPlace: "dessous", horodatage: true };
  }
}
export function ecrireOptionsSignature(o: OptionsSignature) {
  localStorage.setItem(CLE_OPTIONS, JSON.stringify(o));
}

/** « le 15/12/2026 à 11h36 » (sans l'heure pour une signature d'avant 0.75.0). */
export function texteHorodatage(a: Pick<AttrsSignature, "le" | "heure">): string {
  const [an, mois, jour] = (a.le || "").split("-");
  if (!an) return "";
  const h = /^(\d{1,2}):(\d{2})$/.exec(a.heure || "");
  return `le ${jour}/${mois}/${an}${h ? ` à ${h[1].padStart(2, "0")}h${h[2]}` : ""}`;
}

/** Les tailles des mentions, en points (les mêmes à l'écran, au PDF et au Word). */
export const TAILLE_HORODATAGE = 7;
export const TAILLE_NOM = 9;
const PT_CM = 2.54 / 72;

/**
 * Pour le Word : la signature et ses mentions en une seule image, dessinée comme à l'écran (Marianne
 * fine pour l'horodatage, Marianne pour le nom). Les cotes sont en centimètres ; dx et dy disent de
 * combien l'image composée déborde à gauche et en haut de la signature seule (pour la poser au même endroit).
 */
export async function composerSignature(s: Signature, a: AttrsSignature): Promise<{ octets: Uint8Array; largeur: number; hauteur: number; dx: number; dy: number }> {
  const largeur = Number(a.largeur) || 4.5;
  const hauteur = s.largeurPx ? (largeur * s.hauteurPx) / s.largeurPx : largeur / 3;
  const place = a.nomPlace ?? "aucun";
  const horo = a.horodatage ? texteHorodatage(a) : "";
  const ligneH = TAILLE_HORODATAGE * 1.3 * PT_CM;
  const ligneN = TAILLE_NOM * 1.3 * PT_CM;
  const haut = (horo ? ligneH : 0) + (place === "dessus" ? ligneN : 0);
  const bas = place === "dessous" ? ligneN : 0;
  const k = 300 / 2.54; // 300 points par pouce
  await document.fonts.load(`300 ${TAILLE_HORODATAGE}pt Marianne`).catch(() => undefined);
  await document.fonts.load(`400 ${TAILLE_NOM}pt Marianne`).catch(() => undefined);
  const mesure = document.createElement("canvas").getContext("2d")!;
  const police = (poids: number, pt: number) => `${poids} ${pt * PT_CM * k}px Marianne, Arial, sans-serif`;
  mesure.font = police(300, TAILLE_HORODATAGE);
  const lH = horo ? mesure.measureText(horo).width / k : 0;
  mesure.font = police(400, TAILLE_NOM);
  const lN = place !== "aucun" ? mesure.measureText(a.nom).width / k : 0;
  const L = Math.max(largeur, lH, lN);
  const H = haut + hauteur + bas;
  const c = document.createElement("canvas");
  c.width = Math.ceil(L * k);
  c.height = Math.ceil(H * k);
  const g = c.getContext("2d")!;
  const img = new Image();
  img.src = s.png;
  await img.decode();
  const x0 = (L - largeur) / 2;
  g.drawImage(img, x0 * k, haut * k, largeur * k, hauteur * k);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const ecrire = (texte: string, poids: number, pt: number, couleur: string, y: number) => {
    g.font = police(poids, pt);
    g.fillStyle = couleur;
    g.fillText(texte, (L / 2) * k, y * k);
  };
  if (horo) ecrire(horo, 300, TAILLE_HORODATAGE, "#3a3a3a", ligneH / 2);
  if (place === "dessus") ecrire(a.nom, 400, TAILLE_NOM, "#161616", (horo ? ligneH : 0) + ligneN / 2);
  if (place === "centre") ecrire(a.nom, 400, TAILLE_NOM, "#161616", haut + hauteur / 2);
  if (place === "dessous") ecrire(a.nom, 400, TAILLE_NOM, "#161616", haut + hauteur + ligneN / 2);
  const png = c.toDataURL("image/png");
  return { octets: octetsDataUrl(png), largeur: L, hauteur: H, dx: x0, dy: haut };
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
 * Le détourage d'une signature : le papier devient transparent, le trait reste, et l'image est recadrée
 * au plus près du trait, avec une petite marge. Rend null s'il n'y a pas d'encre.
 *
 * 0.73.3 (idée de Clément : contraste, puis le blanc transparent et des bords adoucis) : je mesure
 * d'abord le papier et l'encre de l'image elle-même, car une photo n'a presque jamais un papier
 * blanc pur (gris, ombre, jaune). Le papier est la clarté de la majorité des pixels (85e centile),
 * l'encre celle des plus sombres (les 0,2 % les plus foncés). Entre les deux, une rampe douce : tout ce qui est
 * proche du papier devient transparent, tout ce qui est proche de l'encre opaque, les bords du trait
 * entre les deux. Le trait prend partout la couleur moyenne de l'encre : net, sans halo gris.
 * `pixels` est RGBA, comme ImageData.data.
 */
export function detourer(pixels: Uint8ClampedArray, largeur: number, hauteur: number, nettoyer = false): { pixels: Uint8ClampedArray; x: number; y: number; largeur: number; hauteur: number } | null {
  const n = largeur * hauteur;
  const clarte = new Float32Array(n);
  const histo = new Uint32Array(256);
  for (let k = 0; k < n; k++) {
    const i = k * 4;
    // Un pixel déjà transparent compte comme du papier.
    const l = pixels[i + 3] === 0 ? 255 : (pixels[i] * 299 + pixels[i + 1] * 587 + pixels[i + 2] * 114) / 1000;
    clarte[k] = l;
    histo[Math.round(l)]++;
  }
  const centile = (p: number) => {
    let cumul = 0;
    for (let v = 0; v < 256; v++) if ((cumul += histo[v]) >= p * n) return v;
    return 255;
  };
  const papier = centile(0.85);
  // 0,2 % seulement : un trait fin dessiné à la souris couvre à peine 1 % de la toile.
  const encre = centile(0.002);
  const ecart = papier - encre;
  if (ecart < 40) return null;
  const bas = encre + ecart * 0.25;
  const haut = papier - ecart * 0.12;
  // La couleur de l'encre : la moyenne des pixels les plus sombres.
  let r = 0, v = 0, b = 0, compte = 0;
  for (let k = 0; k < n; k++) {
    if (clarte[k] > encre + ecart * 0.1) continue;
    r += pixels[k * 4]; v += pixels[k * 4 + 1]; b += pixels[k * 4 + 2]; compte++;
  }
  const sortie = new Uint8ClampedArray(n * 4) as Uint8ClampedArray<ArrayBuffer>;
  for (let k = 0; k < n; k++) {
    const t = Math.max(0, Math.min(1, (haut - clarte[k]) / (haut - bas)));
    const i = k * 4;
    sortie[i] = r / compte;
    sortie[i + 1] = v / compte;
    sortie[i + 2] = b / compte;
    sortie[i + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  if (nettoyer) garderLeTrait(sortie, largeur, hauteur);
  let x0 = largeur, y0 = hauteur, x1 = -1, y1 = -1;
  for (let k = 0; k < n; k++) {
    if (sortie[k * 4 + 3] > 24) {
      const x = k % largeur, y = (k - x) / largeur;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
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

/**
 * 0.74.0 — Le nettoyage d'un scan ou d'une photo (remarque de Clément : une bande noire, le bord de
 * la feuille scannée, restait à côté du trait). Je repère les taches d'encre qui se touchent, puis :
 *  - j'écarte celles qui touchent le bord de l'image (le bord de la feuille, l'ombre du scanner) ;
 *  - je garde la plus grande (le corps de la signature) et, de proche en proche, ce qui l'entoure
 *    (les autres mots, les points, les accents) ;
 *  - j'efface le reste (les poussières et les traits lointains).
 * Pas pour une signature dessinée à l'écran : un trait peut y toucher le bord, et il n'y a pas de poussière.
 */
export function garderLeTrait(rgba: Uint8ClampedArray, largeur: number, hauteur: number) {
  const n = largeur * hauteur;
  const etiquette = new Int32Array(n).fill(-1);
  const taches: { x0: number; y0: number; x1: number; y1: number; aire: number; bord: boolean }[] = [];
  const pile: number[] = [];
  for (let k0 = 0; k0 < n; k0++) {
    if (etiquette[k0] >= 0 || rgba[k0 * 4 + 3] <= 24) continue;
    const id = taches.length;
    const t = { x0: largeur, y0: hauteur, x1: 0, y1: 0, aire: 0, bord: false };
    taches.push(t);
    etiquette[k0] = id;
    pile.push(k0);
    while (pile.length) {
      const k = pile.pop()!;
      const x = k % largeur, y = (k - x) / largeur;
      t.aire++;
      if (x < t.x0) t.x0 = x;
      if (x > t.x1) t.x1 = x;
      if (y < t.y0) t.y0 = y;
      if (y > t.y1) t.y1 = y;
      if (x === 0 || y === 0 || x === largeur - 1 || y === hauteur - 1) t.bord = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= largeur || yy >= hauteur) continue;
        const kk = yy * largeur + xx;
        if (etiquette[kk] < 0 && rgba[kk * 4 + 3] > 24) { etiquette[kk] = id; pile.push(kk); }
      }
    }
  }
  if (!taches.length) return;
  // Sans le bord… sauf si tout le touche (une signature recadrée au ras du trait).
  let candidates = taches.map((_, i) => i).filter((i) => !taches[i].bord);
  if (!candidates.length) candidates = taches.map((_, i) => i);
  const principale = candidates.reduce((a, b) => (taches[b].aire > taches[a].aire ? b : a));
  const garde = new Set([principale]);
  let zone = { ...taches[principale] };
  for (let change = true; change; ) {
    change = false;
    // Une marge à l'échelle de la signature : un quart de sa hauteur, un peu plus pour les grosses taches.
    const m = Math.max(4, (zone.y1 - zone.y0) * 0.25);
    for (const i of candidates) {
      if (garde.has(i)) continue;
      const t = taches[i];
      // Une poussière (un point, un accent) doit être tout près ; un mot entier peut être à une hauteur de trait.
      const marge = t.aire < taches[principale].aire * 0.05 ? m : 4 * m;
      if (t.x1 < zone.x0 - marge || t.x0 > zone.x1 + marge || t.y1 < zone.y0 - marge || t.y0 > zone.y1 + marge) continue;
      garde.add(i);
      zone = { ...zone, x0: Math.min(zone.x0, t.x0), y0: Math.min(zone.y0, t.y0), x1: Math.max(zone.x1, t.x1), y1: Math.max(zone.y1, t.y1) };
      change = true;
    }
  }
  // Le halo très pâle d'une tache écartée (alpha ≤ 24) part avec elle : je n'en garde que ce qui est dans la zone.
  const m = Math.max(4, (zone.y1 - zone.y0) * 0.1);
  for (let k = 0; k < n; k++) {
    const e = etiquette[k];
    if (e >= 0 ? garde.has(e) : rgba[k * 4 + 3] === 0) continue;
    if (e < 0) {
      const x = k % largeur, y = (k - x) / largeur;
      if (x >= zone.x0 - m && x <= zone.x1 + m && y >= zone.y0 - m && y <= zone.y1 + m) continue;
    }
    rgba[k * 4 + 3] = 0;
  }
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
    // 0.74.0 : la signature posée se déplace à la souris par sa propre vue (§SIGNATURE-VUE), pas par le glisser du texte.
    draggable: false,
    selectable: true,
    addAttributes() {
      return {
        email: { default: "" }, nom: { default: "" }, le: { default: "" }, largeur: { default: 4.5 }, gauche: { default: null }, haut: { default: null },
        heure: { default: "" }, nomPlace: { default: "aucun" }, horodatage: { default: false },
      };
    },
    parseHTML: () => [{ tag: "div[data-signature]" }],
    renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-signature": "" }, { "data-email": HTMLAttributes.email })],
    ...(vue ? { addNodeView: () => vue } : {}),
  });
}
