/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AMELIORER — Version 0.97.0 : « Améliorer automatiquement » un scan ou une photo de document,
 * avec des curseurs. Ce module ne fait que des calculs sur les points d'une image (RVBA, comme
 * getImageData les donne) : il se teste sans navigateur. L'écran est src/outils/Ameliorer.tsx.
 *
 * Les réglages prolongent l'amélioration de « Redresser des photos » (§BOITE-PDF-AMELIORER) : au
 * maximum du fond blanc, sans luminosité ni contraste ajoutés et à la netteté moyenne, le rendu
 * est le même. Chaque curseur a un sens qu'on lit sans connaître la photographie :
 * - Fond blanc : le papier devient blanc partout (ombres, teinte de la lampe, papier jauni effacés) ;
 * - Luminosité, Contraste : comme sur un téléviseur ;
 * - Netteté : le contour des lettres, plus franc ;
 * - Rendu : couleur, niveaux de gris, ou noir et blanc (le plus léger, idéal pour un texte) ;
 * - Poids : la finesse gardée (150, 200 ou 300 points par pouce) et la compression.
 */

export type RenduImage = "couleur" | "gris" | "noir-et-blanc";
export type Poids = "leger" | "standard" | "fidele";

export interface Reglages {
  rendu: RenduImage;
  /** 0 à 100 : rien, à un papier tout blanc. */
  fond: number;
  /** -50 à 50. */
  luminosite: number;
  /** -50 à 50. */
  contraste: number;
  /** 0 à 100 : rien, moyenne (50), forte. */
  nettete: number;
  poids: Poids;
}

export const REGLAGES_NEUTRES: Reglages = { rendu: "couleur", fond: 0, luminosite: 0, contraste: 0, nettete: 0, poids: "standard" };

export const POIDS: Record<Poids, { libelle: string; aide: string; dpi: number; qualite: number }> = {
  leger: { libelle: "Léger", aide: "150 points par pouce : pour un courriel, lisible à l'écran.", dpi: 150, qualite: 0.7 },
  standard: { libelle: "Standard", aide: "200 points par pouce : net à l'écran comme à l'impression.", dpi: 200, qualite: 0.82 },
  fidele: { libelle: "Fidèle", aide: "300 points par pouce : pour archiver ou réimprimer.", dpi: 300, qualite: 0.9 },
};

/** Le grand côté d'une A4, en points, pour une finesse donnée. */
export const coteA4 = (dpi: number) => Math.round((297 / 25.4) * dpi);

/** Des réglages lus (mémoire du poste) : ce qui manque ou sort des bornes reprend sa valeur neutre. */
export function lireReglages(brut: unknown): Reglages | null {
  if (!brut || typeof brut !== "object") return null;
  const o = brut as Record<string, unknown>;
  const borne = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);
  return {
    rendu: o.rendu === "gris" || o.rendu === "noir-et-blanc" ? o.rendu : "couleur",
    fond: borne(o.fond, 0, 100, 0),
    luminosite: borne(o.luminosite, -50, 50, 0),
    contraste: borne(o.contraste, -50, 50, 0),
    nettete: borne(o.nettete, 0, 100, 0),
    poids: o.poids === "leger" || o.poids === "fidele" ? o.poids : "standard",
  };
}

const lumiere = (d: ArrayLike<number>, o: number) => d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114;

/**
 * Le fond du papier, estimé sur une grille d'environ 48 cases sur le grand côté (§BOITE-PDF-AMELIORER) :
 * la moyenne des points plus clairs que leur case, une case presque toute d'encre prenant le papier
 * de sa plus claire voisine, puis lissée deux fois. Rend une fonction : la couleur du papier en un point.
 */
export function fondDuPapier(d: ArrayLike<number>, L: number, H: number): { en: (x: number, y: number, c: number) => number; ecart: number; clair: number } {
  const pas = Math.max(4, Math.ceil(Math.max(L, H) / 48));
  const gl = Math.ceil(L / pas);
  const gh = Math.ceil(H / pas);
  const moyenne = new Float32Array(gl * gh);
  const nombre = new Float32Array(gl * gh);
  for (let y = 0; y < H; y++) {
    const cy = Math.floor(y / pas) * gl;
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      const k = cy + Math.floor(x / pas);
      moyenne[k] += lumiere(d, o);
      nombre[k]++;
    }
  }
  for (let k = 0; k < moyenne.length; k++) moyenne[k] /= Math.max(1, nombre[k]);
  let fond = new Float32Array(gl * gh * 3);
  const compte = new Float32Array(gl * gh);
  for (let y = 0; y < H; y++) {
    const cy = Math.floor(y / pas) * gl;
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      const k = cy + Math.floor(x / pas);
      if (lumiere(d, o) < moyenne[k]) continue;
      fond[k * 3] += d[o];
      fond[k * 3 + 1] += d[o + 1];
      fond[k * 3 + 2] += d[o + 2];
      compte[k]++;
    }
  }
  for (let k = 0; k < compte.length; k++) for (let c = 0; c < 3; c++) fond[k * 3 + c] = compte[k] ? fond[k * 3 + c] / compte[k] : 255;
  const voisins = (f: Float32Array, max: boolean) => {
    const g = new Float32Array(f.length);
    for (let cy = 0; cy < gh; cy++)
      for (let cx = 0; cx < gl; cx++)
        for (let c = 0; c < 3; c++) {
          let v = -1;
          let somme = 0;
          let n9 = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const x = cx + dx;
              const y = cy + dy;
              if (x < 0 || y < 0 || x >= gl || y >= gh) continue;
              const w = f[(y * gl + x) * 3 + c];
              v = v < 0 ? w : Math.max(v, w);
              somme += w;
              n9++;
            }
          g[(cy * gl + cx) * 3 + c] = max ? v : somme / n9;
        }
    return g;
  };
  fond = voisins(fond, true);
  fond = voisins(fond, false);
  fond = voisins(fond, false);
  // L'écart d'éclairage d'un bout à l'autre de la feuille, et la clarté moyenne du papier.
  let min = 255;
  let max = 0;
  let somme = 0;
  for (let k = 0; k < gl * gh; k++) {
    const v = fond[k * 3] * 0.299 + fond[k * 3 + 1] * 0.587 + fond[k * 3 + 2] * 0.114;
    min = Math.min(min, v);
    max = Math.max(max, v);
    somme += v;
  }
  const en = (x: number, y: number, c: number) => {
    const gx = Math.min(gl - 1, Math.max(0, x / pas - 0.5));
    const gy = Math.min(gh - 1, Math.max(0, y / pas - 0.5));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(gl - 1, x0 + 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fx = gx - x0;
    const fy = gy - y0;
    return (fond[(y0 * gl + x0) * 3 + c] * (1 - fx) + fond[(y0 * gl + x1) * 3 + c] * fx) * (1 - fy) + (fond[(y1 * gl + x0) * 3 + c] * (1 - fx) + fond[(y1 * gl + x1) * 3 + c] * fx) * fy;
  };
  return { en, ecart: max - min, clair: somme / (gl * gh) };
}

/**
 * La courbe des niveaux (0 à 255 → 0 à 255) : fond blanc (point blanc, point noir et courbe gamma,
 * comme §BOITE-PDF-AMELIORER à 100), puis luminosité et contraste.
 */
export function courbe(r: Pick<Reglages, "fond" | "luminosite" | "contraste">): Uint8ClampedArray {
  const f = r.fond / 100;
  const blanc = 1 - 0.067 * f;
  const noir = 0.118 * f;
  const gamma = 1 + 0.25 * f;
  const lum = (r.luminosite / 50) * 0.25;
  const pente = r.contraste >= 0 ? 1 + r.contraste / 50 : 1 + r.contraste / 100;
  const c = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = Math.min(1, Math.max(0, (v / 255 - noir) / (blanc - noir)));
    x = Math.pow(x, gamma);
    x = (x - 0.5) * pente + 0.5 + lum;
    c[v] = Math.round(255 * Math.min(1, Math.max(0, x)));
  }
  return c;
}

/** Applique les réglages à une image (en place). */
export function regler(d: Uint8ClampedArray, L: number, H: number, r: Reglages): void {
  const n = L * H;
  const f = r.fond / 100;
  const papier = f > 0 ? fondDuPapier(d, L, H) : null;
  const niveaux = courbe(r);
  const gris = r.rendu !== "couleur";
  const lum = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0, o = y * L * 4; x < L; x++, o += 4) {
      let a = d[o];
      let b = d[o + 1];
      let c = d[o + 2];
      if (papier) {
        // Chaque point divisé par son papier, dosé par le curseur.
        a = a * (1 - f) + f * Math.min(255, (a * 255) / Math.max(40, papier.en(x, y, 0)));
        b = b * (1 - f) + f * Math.min(255, (b * 255) / Math.max(40, papier.en(x, y, 1)));
        c = c * (1 - f) + f * Math.min(255, (c * 255) / Math.max(40, papier.en(x, y, 2)));
      }
      if (gris) a = b = c = a * 0.299 + b * 0.587 + c * 0.114;
      d[o] = niveaux[Math.round(a)];
      d[o + 1] = niveaux[Math.round(b)];
      d[o + 2] = niveaux[Math.round(c)];
      lum[y * L + x] = lumiere(d, o);
    }
  }
  if (r.rendu === "noir-et-blanc") {
    seuiller(d, lum, L, H, r.luminosite);
    return;
  }
  if (r.nettete > 0) accentuer(d, lum, L, H, r.nettete);
}

/** Une image intégrale (somme des valeurs au-dessus et à gauche), pour des moyennes de voisinage rapides. */
function integrale(v: Float32Array, L: number, H: number): Float64Array {
  const integ = new Float64Array((L + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let ligne = 0;
    for (let x = 0; x < L; x++) {
      ligne += v[y * L + x];
      integ[(y + 1) * (L + 1) + x + 1] = integ[y * (L + 1) + x + 1] + ligne;
    }
  }
  return integ;
}

/** Netteté : chaque point s'éloigne de la moyenne de son voisinage (3 × 3, ou 5 × 5 au-delà de 60). */
function accentuer(d: Uint8ClampedArray, lum: Float32Array, L: number, H: number, nettete: number) {
  const r = nettete > 60 ? 2 : 1;
  const force = (nettete / 100) * 1.2;
  const integ = integrale(lum, L, H);
  const aire = (2 * r + 1) ** 2;
  for (let y = r; y < H - r; y++) {
    for (let x = r; x < L - r; x++) {
      const k = y * L + x;
      const flou = (integ[(y + r + 1) * (L + 1) + x + r + 1] - integ[(y - r) * (L + 1) + x + r + 1] - integ[(y + r + 1) * (L + 1) + x - r] + integ[(y - r) * (L + 1) + x - r]) / aire;
      const ecart = (lum[k] - flou) * force;
      const o = k * 4;
      d[o] += ecart;
      d[o + 1] += ecart;
      d[o + 2] += ecart;
    }
  }
}

/**
 * Noir et blanc : un point est noir s'il est nettement plus sombre que son voisinage (seuil local,
 * qui efface les ombres). La luminosité déplace le seuil : plus clair, les traits fins s'effacent ;
 * plus sombre, ils s'épaississent.
 */
function seuiller(d: Uint8ClampedArray, lum: Float32Array, L: number, H: number, luminosite: number) {
  const r = Math.max(8, Math.round(Math.max(L, H) / 80));
  const integ = integrale(lum, L, H);
  const seuil = 0.86 - luminosite / 400;
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < L; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(L, x + r + 1);
      const moyenne = (integ[y1 * (L + 1) + x1] - integ[y0 * (L + 1) + x1] - integ[y1 * (L + 1) + x0] + integ[y0 * (L + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = lum[y * L + x] < Math.min(moyenne * seuil, 235) ? 0 : 255;
      const o = (y * L + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = v;
    }
  }
}

/**
 * §AMELIORER-AUTO — Les réglages que l'outil choisit seul, d'après l'image :
 * - un éclairage inégal ou un papier grisé (photo, scan sombre) : fond blanc à fond, sinon modéré ;
 * - une encre pâle (le plus sombre de l'image reste clair) : du contraste ;
 * - des contours mous (peu d'écart entre voisins) : plus de netteté ;
 * - presque aucune couleur : niveaux de gris (plus léger, et rien n'est perdu).
 */
export function reglagesAuto(d: ArrayLike<number>, L: number, H: number): Reglages {
  const papier = fondDuPapier(d, L, H);
  const fond = papier.ecart > 18 || papier.clair < 225 ? 100 : 60;
  // L'encre : le 2e centile des clartés ; la couleur : l'écart moyen entre les trois composantes.
  const histo = new Uint32Array(256);
  let couleur = 0;
  let comptes = 0;
  let bords = 0;
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < L - 1; x += 2) {
      const o = (y * L + x) * 4;
      const v = lumiere(d, o);
      histo[Math.round(v)]++;
      const ch = Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]);
      // La couleur ne compte que sur l'encre et les aplats, pas sur le papier.
      if (v < 200) {
        couleur += ch;
        comptes++;
      }
      bords += Math.abs(v - lumiere(d, o + 4));
    }
  }
  const total = histo.reduce((s, v) => s + v, 0);
  let cumul = 0;
  let encre = 0;
  for (let v = 0; v < 256; v++) {
    cumul += histo[v];
    if (cumul >= total * 0.02) {
      encre = v;
      break;
    }
  }
  const contraste = encre > 90 ? 30 : encre > 60 ? 15 : 0;
  const nettete = bords / Math.max(1, total) < 6 ? 75 : 50;
  const rendu: RenduImage = comptes && couleur / comptes > 22 ? "couleur" : "gris";
  return { rendu, fond, luminosite: 0, contraste, nettete, poids: "standard" };
}

/** Les réglages en une phrase, pour la note d'un traitement en série (« fond blanc, contraste +15… »). */
export function decrireReglages(r: Reglages): string {
  const morceaux = [r.rendu === "couleur" ? "couleur" : r.rendu === "gris" ? "niveaux de gris" : "noir et blanc"];
  if (r.fond) morceaux.push(`fond blanc ${r.fond} %`);
  if (r.luminosite) morceaux.push(`luminosité ${r.luminosite > 0 ? "+" : ""}${r.luminosite}`);
  if (r.contraste) morceaux.push(`contraste ${r.contraste > 0 ? "+" : ""}${r.contraste}`);
  if (r.nettete && r.rendu !== "noir-et-blanc") morceaux.push(`netteté ${r.nettete}`);
  morceaux.push(POIDS[r.poids].libelle.toLowerCase());
  return morceaux.join(", ");
}
