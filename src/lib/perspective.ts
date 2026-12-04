/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-PERSPECTIVE — Version 0.22.0 : une feuille photographiée de biais, remise à plat.
 *
 * Une photo de document prise au téléphone montre la feuille comme un quadrilatère quelconque.
 * Ses quatre coins suffisent à calculer la transformation (une homographie) qui la ramène à un
 * rectangle, comme un scanner. Les coins sont proposés automatiquement (la feuille, claire, sur un
 * fond plus sombre) et se corrigent à la main.
 */

export interface Point {
  x: number;
  y: number;
}

/** Une homographie : la matrice 3 × 3, rangée ligne par ligne (le dernier terme vaut 1). */
export type Homographie = number[];

/** Résout le système linéaire A x = b (élimination de Gauss avec pivot partiel). */
function resoudre(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((l, i) => [...l, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) throw new Error("Les quatre coins sont alignés : la feuille ne peut pas être redressée.");
    for (let i = c + 1; i < n; i++) {
      const f = M[i][c] / M[c][c];
      for (let k = c; k <= n; k++) M[i][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return x;
}

/** L'homographie qui envoie les quatre points de départ sur les quatre points d'arrivée. */
export function homographie(de: Point[], vers: Point[]): Homographie {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i];
    const { x: u, y: v } = vers[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...resoudre(A, b), 1];
}

export function appliquer(H: Homographie, p: Point): Point {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * La taille du rectangle d'arrivée, d'après les côtés du quadrilatère (coins dans l'ordre : haut
 * gauche, haut droit, bas droit, bas gauche). Si les proportions sont proches de celles d'une
 * feuille A4, on les arrondit à A4 : c'est presque toujours ce qui a été photographié.
 */
export function proportions(coins: Point[]): { largeur: number; hauteur: number } {
  const [hg, hd, bd, bg] = coins;
  const largeur = Math.max(distance(hg, hd), distance(bg, bd));
  const hauteur = Math.max(distance(hg, bg), distance(hd, bd));
  const r = hauteur / largeur;
  const A4 = Math.SQRT2;
  if (Math.abs(r - A4) / A4 < 0.12) return { largeur, hauteur: largeur * A4 };
  if (Math.abs(1 / r - A4) / A4 < 0.12) return { largeur: hauteur * A4, hauteur };
  return { largeur, hauteur };
}

/**
 * Les coins probables de la feuille, sur une image en niveaux de gris (0 à 255), réduite : on
 * cherche la plus grande zone claire d'un seul tenant (la feuille), puis ses points extrêmes dans
 * les quatre directions diagonales. Si rien de net ne ressort (feuille sur fond clair), l'image
 * entière, à 3 % des bords.
 */
export function coinsProbables(gris: Uint8Array, l: number, h: number): Point[] {
  const defaut = [
    { x: l * 0.03, y: h * 0.03 },
    { x: l * 0.97, y: h * 0.03 },
    { x: l * 0.97, y: h * 0.97 },
    { x: l * 0.03, y: h * 0.97 },
  ];
  // Seuil : à mi-chemin entre le fond et la feuille (méthode d'Otsu sur l'histogramme).
  const histo = new Array<number>(256).fill(0);
  for (const g of gris) histo[g]++;
  const total = gris.length;
  let somme = 0;
  for (let i = 0; i < 256; i++) somme += i * histo[i];
  let sommeB = 0;
  let poidsB = 0;
  let meilleur = 0;
  let seuil = 128;
  for (let i = 0; i < 256; i++) {
    poidsB += histo[i];
    if (!poidsB || poidsB === total) continue;
    sommeB += i * histo[i];
    const mB = sommeB / poidsB;
    const mF = (somme - sommeB) / (total - poidsB);
    const v = poidsB * (total - poidsB) * (mB - mF) ** 2;
    if (v > meilleur) {
      meilleur = v;
      seuil = i;
    }
  }
  // La plus grande zone claire d'un seul tenant (parcours en largeur).
  const etiquette = new Int32Array(l * h).fill(-1);
  let plusGrande: number[] = [];
  const file = new Int32Array(l * h);
  for (let depart = 0; depart < l * h; depart++) {
    if (gris[depart] <= seuil || etiquette[depart] >= 0) continue;
    let tete = 0;
    let queue = 0;
    file[queue++] = depart;
    etiquette[depart] = depart;
    const zone: number[] = [];
    while (tete < queue) {
      const k = file[tete++];
      zone.push(k);
      const x = k % l;
      const voisins = [x > 0 ? k - 1 : -1, x < l - 1 ? k + 1 : -1, k - l, k + l];
      for (const v of voisins) {
        if (v < 0 || v >= l * h || etiquette[v] >= 0 || gris[v] <= seuil) continue;
        etiquette[v] = depart;
        file[queue++] = v;
      }
    }
    if (zone.length > plusGrande.length) plusGrande = zone;
  }
  // Une feuille occupe une bonne part de la photo, sans la remplir toute (sinon : fond clair).
  const part = plusGrande.length / (l * h);
  if (part < 0.15 || part > 0.97) return defaut;
  let hg = { s: Infinity, p: defaut[0] };
  let hd = { s: -Infinity, p: defaut[1] };
  let bd = { s: -Infinity, p: defaut[2] };
  let bg = { s: Infinity, p: defaut[3] };
  for (const k of plusGrande) {
    const x = k % l;
    const y = (k - x) / l;
    if (x + y < hg.s) hg = { s: x + y, p: { x, y } };
    if (x + y > bd.s) bd = { s: x + y, p: { x, y } };
    if (x - y > hd.s) hd = { s: x - y, p: { x, y } };
    if (x - y < bg.s) bg = { s: x - y, p: { x, y } };
  }
  return [hg.p, hd.p, bd.p, bg.p];
}
