/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DRAPEAU — Version 0.98.0 : rendre ses couleurs au drapeau du bloc-marque d'un document
 * imprimé ou numérisé en noir et blanc. Rien n'est collé par-dessus : on reconnaît le drapeau
 * sur la page, puis chaque point de ses deux bandes grises est teinté, comme une incrustation
 * (chroma key). La bande de gauche devient bleu France, celle de droite rouge Marianne ; le
 * niveau de gris de chaque point dose la couleur, si bien que le grain, les bords adoucis et les
 * petites taches du scan restent à leur place. Le blanc du milieu et le texte voisin ne bougent pas.
 *
 * Ce fichier ne dépend pas du navigateur : il travaille sur des tableaux de points (testable).
 */

/** Un cadre, en part de la largeur et de la hauteur de la page (0 à 1). */
export interface CadreDrapeau {
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Bleu France et rouge Marianne (DSFR : blue-france-sun-113, red-marianne-main-472). */
export const BLEU_FRANCE: [number, number, number] = [0x00, 0x00, 0x91];
export const ROUGE_MARIANNE: [number, number, number] = [0xe1, 0x00, 0x0f];

/** Le gris d'un point (même formule que l'œil : le vert compte le plus). */
export const grisDe = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Les gris d'une image RVBA, un octet par point. */
export function enGris(d: Uint8ClampedArray, L: number, H: number): Uint8Array {
  const g = new Uint8Array(L * H);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = grisDe(d[i], d[i + 1], d[i + 2]);
  return g;
}

interface Tache {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  n: number;
  somme: number;
}

const largeur = (t: Tache) => t.x1 - t.x0 + 1;
const hauteur = (t: Tache) => t.y1 - t.y0 + 1;
const remplissage = (t: Tache) => t.n / (largeur(t) * hauteur(t));

/** Les taches d'encre d'une zone (points plus foncés que `seuil`, voisins par les côtés). */
function taches(gris: Uint8Array, L: number, zx: number, zy: number, zl: number, zh: number, seuil: number): Tache[] {
  const vu = new Uint8Array(zl * zh);
  const pile = new Int32Array(zl * zh);
  const sortie: Tache[] = [];
  for (let y = 0; y < zh; y++) {
    for (let x = 0; x < zl; x++) {
      const k = y * zl + x;
      if (vu[k] || gris[(zy + y) * L + zx + x] >= seuil) continue;
      const t: Tache = { x0: x, y0: y, x1: x, y1: y, n: 0, somme: 0 };
      let haut = 0;
      pile[haut++] = k;
      vu[k] = 1;
      while (haut) {
        const p = pile[--haut];
        const px = p % zl;
        const py = (p - px) / zl;
        t.n++;
        t.somme += gris[(zy + py) * L + zx + px];
        if (px < t.x0) t.x0 = px;
        if (px > t.x1) t.x1 = px;
        if (py < t.y0) t.y0 = py;
        if (py > t.y1) t.y1 = py;
        const voisins = [px > 0 ? p - 1 : -1, px < zl - 1 ? p + 1 : -1, py > 0 ? p - zl : -1, py < zh - 1 ? p + zl : -1];
        for (const v of voisins) {
          if (v < 0 || vu[v]) continue;
          const vx = v % zl;
          const vy = (v - vx) / zl;
          if (gris[(zy + vy) * L + zx + vx] >= seuil) continue;
          vu[v] = 1;
          pile[haut++] = v;
        }
      }
      t.x0 += zx;
      t.x1 += zx;
      t.y0 += zy;
      t.y1 += zy;
      sortie.push(t);
    }
  }
  return sortie;
}

/**
 * La colonne qui sépare les deux bandes : la moins encrée du tiers central du cadre (le blanc
 * du milieu). Le résultat est en points, depuis le bord gauche de l'image.
 */
export function coupure(gris: Uint8Array, L: number, x: number, y: number, l: number, h: number, seuil = 200): number {
  let meilleure = x + Math.round(l / 2);
  let moins = Infinity;
  for (let cx = x + Math.round(l * 0.3); cx <= x + Math.round(l * 0.7); cx++) {
    let encre = 0;
    for (let cy = y; cy < y + h; cy++) if (gris[cy * L + cx] < seuil) encre++;
    // À encre égale, la colonne la plus proche du centre.
    const note = encre + Math.abs(cx - (x + l / 2)) / l;
    if (note < moins) {
      moins = note;
      meilleure = cx;
    }
  }
  return meilleure;
}

/**
 * §DRAPEAU-REPERER — Le drapeau d'une page : en haut à gauche, deux bandes à la même hauteur,
 * la gauche (bleue, donc plus foncée en gris) et la droite (rouge, plus claire, bien pleine),
 * séparées par un peu de blanc. Deux bandes collées (scan baveux) font une seule tache : on la
 * garde si sa colonne la plus claire, au milieu, la coupe bien en deux. Renvoie null s'il n'y a
 * rien de convaincant : mieux vaut ne rien teinter que teinter une lettre.
 */
export function trouverDrapeau(gris: Uint8Array, L: number, H: number): CadreDrapeau | null {
  const zl = Math.round(L * 0.5);
  const zh = Math.round(H * 0.3);
  const hMin = H * 0.012;
  const hMax = H * 0.12;
  const toutes = taches(gris, L, 0, 0, zl, zh, 200).filter((t) => hauteur(t) >= hMin && hauteur(t) <= hMax && largeur(t) >= L * 0.006 && t.n >= 30);
  const moyenne = (t: Tache) => t.somme / t.n;
  let meilleur: { cadre: Tache; note: number } | null = null;
  const proposer = (c: Tache, note: number) => {
    const ratio = largeur(c) / hauteur(c);
    if (ratio < 0.8 || ratio > 2.6) return;
    // Plus haut et plus à gauche, c'est mieux (le bloc-marque ouvre la page).
    const n = note - (c.y0 / H) * 2 - (c.x0 / L) * 1.5;
    if (!meilleur || n > meilleur.note) meilleur = { cadre: c, note: n };
  };
  for (const a of toutes) {
    for (const b of toutes) {
      if (a === b || b.x0 <= a.x0 + largeur(a) * 0.3) continue;
      const h = Math.max(hauteur(a), hauteur(b));
      if (Math.abs(a.y0 - b.y0) > h * 0.2 || Math.abs(a.y1 - b.y1) > h * 0.2) continue;
      const ecart = b.x0 - a.x1;
      if (ecart < -h * 0.05 || ecart > h * 1.2) continue;
      const ra = largeur(a) / hauteur(a);
      const rb = largeur(b) / hauteur(b);
      // La bande rouge est un rectangle plein ; la bleue, découpée par le profil, l'est moins.
      if (remplissage(b) < 0.6 || remplissage(a) < 0.4 || rb < 0.2 || rb > 1.3 || ra < 0.25 || ra > 1.6) continue;
      const c: Tache = { x0: a.x0, y0: Math.min(a.y0, b.y0), x1: b.x1, y1: Math.max(a.y1, b.y1), n: a.n + b.n, somme: a.somme + b.somme };
      // La bleue plus foncée que la rouge : signe fort (sauf scan tranché en noir et blanc).
      const nuance = moyenne(b) - moyenne(a) > 12 ? 2 : 0;
      proposer(c, 3 + nuance + remplissage(b));
    }
  }
  for (const t of toutes) {
    if (remplissage(t) < 0.55) continue;
    const l = largeur(t);
    const h = hauteur(t);
    const cx = coupure(gris, L, t.x0, t.y0, l, h);
    let encre = 0;
    for (let y = t.y0; y <= t.y1; y++) if (gris[y * L + cx] < 200) encre++;
    // Une vraie coupure : la colonne du milieu est presque blanche.
    if (encre > h * 0.35) continue;
    proposer(t, 1 + remplissage(t));
  }
  if (!meilleur) return null;
  const c = (meilleur as { cadre: Tache }).cadre;
  return { x: c.x0 / L, y: c.y0 / H, l: largeur(c) / L, h: hauteur(c) / H };
}

/** Un cadre en points d'image, élargi d'une marge (les bords adoucis du scan), dans l'image. */
export function enPoints(c: CadreDrapeau, L: number, H: number, marge = 0) {
  const x = Math.max(0, Math.floor(c.x * L) - marge);
  const y = Math.max(0, Math.floor(c.y * H) - marge);
  const x1 = Math.min(L, Math.ceil((c.x + c.l) * L) + marge);
  const y1 = Math.min(H, Math.ceil((c.y + c.h) * H) + marge);
  return { x, y, l: x1 - x, h: y1 - y };
}

function quantile(valeurs: number[], q: number): number {
  if (!valeurs.length) return 0;
  const v = [...valeurs].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.max(0, Math.round((v.length - 1) * q)))];
}

/**
 * §DRAPEAU-TEINTER — Teinte, dans l'image RVBA, les deux bandes du cadre (en points d'image).
 * Pour chaque bande, on lit le blanc du papier et le gris le plus franc de la bande ; un point
 * reçoit d'autant plus de couleur qu'il est proche de ce gris franc, et garde son écart propre
 * (grain, tache) : on décale sa couleur, on ne la remplace pas. Renvoie le nombre de points teintés.
 */
export function teinter(d: Uint8ClampedArray, L: number, H: number, cadre: { x: number; y: number; l: number; h: number }, bleu = BLEU_FRANCE, rouge = ROUGE_MARIANNE): number {
  const x0 = Math.max(0, cadre.x);
  const y0 = Math.max(0, cadre.y);
  const x1 = Math.min(L, cadre.x + cadre.l);
  const y1 = Math.min(H, cadre.y + cadre.h);
  if (x1 - x0 < 4 || y1 - y0 < 4) return 0;
  const gris = new Uint8Array(L * H);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * L + x) * 4;
    gris[y * L + x] = grisDe(d[i], d[i + 1], d[i + 2]);
  }
  const milieu = coupure(gris, L, x0, y0, x1 - x0, y1 - y0);
  let teintes = 0;
  for (const [a, b, couleur] of [[x0, milieu, bleu], [milieu, x1, rouge]] as const) {
    const tous: number[] = [];
    for (let y = y0; y < y1; y++) for (let x = a; x < b; x++) tous.push(gris[y * L + x]);
    const blanc = Math.max(quantile(tous, 0.95), 180);
    const encre = tous.filter((g) => g < blanc - 40);
    if (encre.length < 10) continue;
    const franc = quantile(encre, 0.1);
    // Le gris de référence, en RVB : celui de l'encre la plus franche de la bande.
    const etendue = Math.max(20, blanc - 12 - franc);
    for (let y = y0; y < y1; y++) for (let x = a; x < b; x++) {
      const g = gris[y * L + x];
      const t = Math.min(1, Math.max(0, (blanc - 12 - g) / etendue));
      if (!t) continue;
      const i = (y * L + x) * 4;
      // Décaler vers la couleur : au gris franc, on tombe sur elle ; le grain reste en plus.
      for (let k = 0; k < 3; k++) d[i + k] = d[i + k] + t * (couleur[k] - franc);
      teintes++;
    }
  }
  return teintes;
}
