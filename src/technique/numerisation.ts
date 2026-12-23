/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NUMERISATION — Les documents numérisés, sur le poste : lire, reconnaître, alléger.
 *
 * Trois outils libres, chargés au premier besoin seulement (le reste de l'outil n'en est pas
 * alourdi) et servis par l'outil lui-même : pdf.js (Mozilla, Apache 2.0) lit les PDF et dessine
 * leurs pages ; Tesseract.js (Apache 2.0) reconnaît le texte des images, avec les données du
 * français ; pdf-lib (MIT) refait le PDF (§PDF-ASSEMBLER). Aucun document ne quitte le poste.
 *
 * Un PDF « numérique » (produit par Word, par exemple) a déjà son texte : on le lit tel quel, et
 * on ne touche pas au fichier, sauf s'il s'allège nettement d'un simple réenregistrement. Un PDF
 * numérisé (une image par page) est relu page par page ; chaque page devient une image JPEG à
 * 200 points par pouce, bien lisible à l'écran comme à l'impression, avec le texte reconnu posé
 * dessous. Les scans à 300 ou 600 points par pouce y perdent souvent plus des trois quarts de leur poids.
 */
import { tailleLisible } from "../lib/documents";
import type { Mot } from "../lib/extraction";

export type SurAvance = (message: string, part?: number) => void;

const RESOLUTION_LECTURE = 300; // pour reconnaître le texte
const RESOLUTION_SORTIE = 200; // pour l'image gardée dans le PDF
const QUALITE_JPEG = 0.82;

function racine(): string {
  return import.meta.env.DEV ? new URL("/", location.href).href : new URL("../", import.meta.url).href;
}

// ————————————————————————————————————————————————————————————— pdf.js

type PdfJs = typeof import("pdfjs-dist");
let pdfjs: Promise<PdfJs> | null = null;
export function chargerPdfJs(): Promise<PdfJs> {
  pdfjs ??= Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(([lib, travailleur]) => {
    lib.GlobalWorkerOptions.workerSrc = travailleur.default;
    return lib;
  });
  return pdfjs;
}

export async function ouvrirPdf(octets: Uint8Array) {
  const lib = await chargerPdfJs();
  const tache = lib.getDocument({ data: octets.slice() });
  const doc = await tache.promise;
  // Libère le travailleur de pdf.js et la mémoire du document, une fois fini.
  return Object.assign(doc, { fermer: () => tache.destroy() });
}

/** Le texte d'une page d'un PDF numérique, ligne par ligne. */
async function textePage(page: import("pdfjs-dist").PDFPageProxy): Promise<string> {
  const c = await page.getTextContent();
  let t = "";
  for (const i of c.items) {
    if (!("str" in i)) continue;
    t += i.str + (i.hasEOL ? "\n" : "");
  }
  return t;
}

export interface Analyse {
  pages: number;
  /** Vrai si le PDF a déjà son texte (produit par un logiciel, et non numérisé). */
  numerique: boolean;
  texte: string;
}

/** §NUMERISATION-ANALYSER — Le PDF a-t-il son texte ? Moins de 30 caractères par page en moyenne : c'est un scan. */
export async function analyserPdf(octets: Uint8Array): Promise<Analyse> {
  const doc = await ouvrirPdf(octets);
  let texte = "";
  for (let n = 1; n <= doc.numPages; n++) texte += `${await textePage(await doc.getPage(n))}\n`;
  const caracteres = texte.replace(/\s/g, "").length;
  const r = { pages: doc.numPages, numerique: caracteres >= 30 * doc.numPages, texte: texte.trim() };
  await doc.fermer();
  return r;
}

// ————————————————————————————————————————————————————————————— Tesseract

type Travailleur = import("tesseract.js").Worker;
let tesseract: Promise<Travailleur> | null = null;

function chargerTesseract(surAvance?: SurAvance): Promise<Travailleur> {
  tesseract ??= import("tesseract.js").then(({ createWorker }) => {
    const r = racine();
    surAvance?.("Préparation de la lecture du texte (la première fois seulement)…");
    return createWorker("fra", 1, {
      workerPath: `${r}ocr/worker.min.js`,
      corePath: `${r}ocr/core`,
      langPath: `${r}ocr/lang`,
      gzip: true,
      workerBlobURL: false,
    });
  });
  tesseract.catch(() => (tesseract = null));
  return tesseract;
}

interface Lecture {
  texte: string;
  mots: Mot[];
  /** L'image effectivement lue : remise à l'endroit et redressée (les mots s'y rapportent). */
  toile: HTMLCanvasElement;
  /** Quarts de tour appliqués (0 à 3, sens horaire) pour la remettre à l'endroit. */
  quart: number;
  /** 0.32.0 : vrai si ce sens est sûr (beaucoup de mots lus avec assurance). */
  net: boolean;
  /** 0.32.0 : l'inclinaison corrigée ensuite, en degrés (sens horaire à l'écran). */
  angle: number;
}

/** Les mots reconnus, avec leur confiance (0 à 100). */
async function reconnaitre(w: Travailleur, c: HTMLCanvasElement) {
  const r = await w.recognize(c, {}, { text: true, blocks: true });
  const mots = (r.data.blocks ?? []).flatMap((b) =>
    b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ texte: x.text, x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1, ligneY0: l.bbox.y0, ligneY1: l.bbox.y1, confiance: x.confidence })))),
  );
  return { texte: r.data.text, mots };
}

/**
 * §NUMERISATION-REDRESSER — Version 0.21.8 : une page numérisée de travers.
 *
 * Un copieur enregistre souvent une page à l'envers, ou couchée, et le PDF la fait pivoter à
 * l'affichage (ou pas). Lue telle quelle, elle ne donne que des signes sans suite. On essaie
 * donc, sur une image réduite, les quatre sens de lecture, et l'on garde celui qui donne le plus
 * de vrais mots lus avec assurance (au moins trois lettres, confiance d'au moins 80 sur 100).
 * L'essai s'arrête au premier sens net. Puis on corrige la légère inclinaison du scan (jusqu'à
 * 3 degrés), qui gêne la lecture et le repérage des filets d'un tableau (§NUMERISATION-GRILLE).
 */
const COTE_ESSAI = 1600;
const motsSurs = (mots: { texte: string; confiance: number }[]) => mots.filter((m) => m.confiance >= 80 && /^[\p{L}'’-]{3,}$/u.test(m.texte)).length;

/** Un quart de tour (ou plusieurs), dans le sens des aiguilles d'une montre. */
export function tourner(c: HTMLCanvasElement, quart: number): HTMLCanvasElement {
  quart = ((quart % 4) + 4) % 4;
  if (!quart) return c;
  const t = quart % 2 ? toile(c.height, c.width) : toile(c.width, c.height);
  const ctx = t.getContext("2d")!;
  ctx.translate(t.width / 2, t.height / 2);
  ctx.rotate((quart * Math.PI) / 2);
  ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return t;
}

export function pivoter(c: HTMLCanvasElement, degres: number, relue = false): HTMLCanvasElement {
  const t = toile(c.width, c.height);
  const ctx = t.getContext("2d", { willReadFrequently: relue })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, t.width, t.height);
  ctx.translate(t.width / 2, t.height / 2);
  ctx.rotate((degres * Math.PI) / 180);
  ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return t;
}

async function sensDeLecture(w: Travailleur, c: HTMLCanvasElement, prefere: number, surAvance?: SurAvance): Promise<{ quart: number; net: boolean }> {
  const petite = reduire(c, Math.min(1, COTE_ESSAI / Math.max(c.width, c.height)));
  const ordre = [prefere, ...[0, 2, 1, 3].filter((q) => q !== prefere)];
  let meilleur = { quart: prefere, score: -1 };
  for (const q of ordre) {
    const { mots } = await reconnaitre(w, tourner(petite, q));
    const score = motsSurs(mots);
    const lisibles = mots.filter((m) => /\p{L}{3,}/u.test(m.texte)).length;
    // Un sens net : beaucoup de mots sûrs, et la plupart des mots le sont.
    if (score >= 15 && score >= 0.5 * lisibles) return { quart: q, net: true };
    if (score > meilleur.score) meilleur = { quart: q, score };
    surAvance?.("Recherche du sens de la page…");
  }
  return { quart: meilleur.quart, net: false };
}

/** L'inclinaison (en degrés) qui rend les lignes de la page les plus nettes. */
export function inclinaison(c: HTMLCanvasElement): number {
  const petite = reduire(c, Math.min(1, 900 / Math.max(c.width, c.height)));
  let meilleur = { angle: 0, v: -1 };
  for (let k = -30; k <= 30; k++) {
    const t = pivoter(petite, k / 10, true);
    const d = t.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, t.width, t.height).data;
    const sommes = new Float64Array(t.height);
    for (let y = 0; y < t.height; y++) {
      let s = 0;
      for (let x = 0, p = y * t.width * 4; x < t.width; x++, p += 4) if (d[p] + d[p + 1] + d[p + 2] < 3 * 140) s++;
      sommes[y] = s;
    }
    const moyenne = sommes.reduce((a, b) => a + b, 0) / sommes.length;
    const v = sommes.reduce((a, b) => a + (b - moyenne) ** 2, 0);
    if (v > meilleur.v) meilleur = { angle: k / 10, v };
  }
  return meilleur.angle;
}

async function lire(image: HTMLCanvasElement | Blob, surAvance?: SurAvance, quartPrefere = 0): Promise<Lecture> {
  const w = await chargerTesseract(surAvance);
  const c = image instanceof HTMLCanvasElement ? image : await imageEnToile(image);
  const { quart, net } = await sensDeLecture(w, c, quartPrefere, surAvance);
  let droite = tourner(c, quart);
  let angle = inclinaison(droite);
  if (Math.abs(angle) >= 0.15) droite = pivoter(droite, angle);
  else angle = 0;
  const r = await reconnaitre(w, droite);
  return { texte: r.texte, mots: r.mots.map(({ confiance: _, ...m }) => m), toile: droite, quart, net, angle };
}

// ————————————————————————————————————————————————————————————— Pages

export function toile(l: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(l));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Une page dessinée ; 0.32.0 : `rotation` 0 la dessine sans la rotation d'affichage du PDF. */
export async function dessinerPage(page: import("pdfjs-dist").PDFPageProxy, dpi: number, rotation?: number): Promise<HTMLCanvasElement> {
  const vue = page.getViewport(rotation === undefined ? { scale: dpi / 72 } : { scale: dpi / 72, rotation });
  const c = toile(vue.width, vue.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vue, canvas: c }).promise;
  return c;
}

export function reduire(source: HTMLCanvasElement, facteur: number): HTMLCanvasElement {
  if (facteur >= 1) return source;
  const c = toile(source.width * facteur, source.height * facteur);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export async function enJpeg(c: HTMLCanvasElement, qualite = QUALITE_JPEG): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), "image/jpeg", qualite));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function imageEnToile(f: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(f);
  const c = toile(bmp.width, bmp.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return c;
}

/** Un mot reconnu sur l'image de lecture, ramené à l'image gardée (plus petite). */
const echelle = (m: Mot, f: number): Mot => ({
  ...m,
  x0: m.x0 * f,
  y0: m.y0 * f,
  x1: m.x1 * f,
  y1: m.y1 * f,
  ligneY0: m.ligneY0 === undefined ? undefined : m.ligneY0 * f,
  ligneY1: m.ligneY1 === undefined ? undefined : m.ligneY1 * f,
});

export interface Resultat {
  octets: Uint8Array;
  texte: string;
  pages: number;
}

/**
 * §NUMERISATION-CHERCHABLE — Un PDF numérisé (ou une image) devient un PDF léger dont le texte
 * se sélectionne et se cherche. Les pages se traitent une à une, pour ménager la mémoire du poste.
 */
export async function rendreCherchable(source: Uint8Array | Blob, titre: string, surAvance: SurAvance = () => {}): Promise<Resultat> {
  const { assemblerPdfCherchable } = await import("../lib/pdfCherchable");
  const pages: import("../lib/pdfCherchable").PageNumerisee[] = [];
  let texte = "";
  if (source instanceof Uint8Array) {
    const doc = await ouvrirPdf(source);
    // Les pages d'un même scan ont presque toujours le même sens : on essaie d'abord le précédent.
    let quart = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      surAvance(`Lecture du texte : page ${n} sur ${doc.numPages}`, (n - 1) / doc.numPages);
      const page = await doc.getPage(n);
      const vue = page.getViewport({ scale: 1 });
      const lu = await lire(await dessinerPage(page, RESOLUTION_LECTURE), surAvance, quart);
      quart = lu.quart;
      // La page gardée est remise à l'endroit : le PDF produit se lit droit.
      const grande = lu.toile;
      const petite = reduire(grande, RESOLUTION_SORTIE / RESOLUTION_LECTURE);
      const f = petite.width / grande.width;
      pages.push({
        largeurPt: quart % 2 ? vue.height : vue.width,
        hauteurPt: quart % 2 ? vue.width : vue.height,
        jpeg: await enJpeg(petite),
        largeurPx: petite.width,
        hauteurPx: petite.height,
        mots: lu.mots.map((m) => echelle(m, f)),
      });
      texte += `${lu.texte}\n`;
      page.cleanup();
    }
    await doc.fermer();
  } else {
    surAvance("Lecture du texte de l'image", 0);
    const lu = await lire(source, surAvance);
    const grande = lu.toile;
    // Une image sans résolution connue : on la suppose à 300 points par pouce (scan courant).
    const largeurPt = (grande.width / RESOLUTION_LECTURE) * 72;
    const petite = reduire(grande, Math.min(1, RESOLUTION_SORTIE / RESOLUTION_LECTURE));
    const f = petite.width / grande.width;
    pages.push({ largeurPt, hauteurPt: (grande.height / grande.width) * largeurPt, jpeg: await enJpeg(petite), largeurPx: petite.width, hauteurPx: petite.height, mots: lu.mots.map((m) => echelle(m, f)) });
    texte = lu.texte;
  }
  surAvance("Assemblage du PDF", 1);
  return { octets: await assemblerPdfCherchable(pages, titre), texte: texte.trim(), pages: pages.length };
}

/** §NUMERISATION-MOTS — Les mots d'une page, avec leur position : lus dans le PDF s'il est numérique, reconnus sinon. */
export async function motsDePage(source: Uint8Array | Blob, numero: number, surAvance: SurAvance = () => {}): Promise<{ mots: Mot[]; pages: number; toile: HTMLCanvasElement; numerique: boolean }> {
  if (!(source instanceof Uint8Array)) {
    surAvance("Lecture de l'image");
    const lu = await lire(source, surAvance);
    return { mots: lu.mots, pages: 1, toile: lu.toile, numerique: false };
  }
  const doc = await ouvrirPdf(source);
  const page = await doc.getPage(Math.min(Math.max(1, numero), doc.numPages));
  const pages = doc.numPages;
  const contenu = await page.getTextContent();
  const vue = page.getViewport({ scale: RESOLUTION_LECTURE / 72 });
  const lib = await chargerPdfJs();
  const mots: Mot[] = [];
  for (const i of contenu.items) {
    if (!("str" in i) || !i.str.trim()) continue;
    const t = lib.Util.transform(vue.transform, i.transform);
    const h = Math.hypot(t[2], t[3]);
    const l = i.width * vue.scale;
    // Un élément de texte peut contenir plusieurs mots : on les répartit sur sa largeur.
    const parts = i.str.split(/(\s+)/);
    const total = i.str.length || 1;
    let pos = 0;
    for (const p of parts) {
      if (p.trim()) mots.push({ texte: p, x0: t[4] + (pos / total) * l, y0: t[5] - h, x1: t[4] + ((pos + p.length) / total) * l, y1: t[5] });
      pos += p.length;
    }
  }
  // L'image de la page sert aussi à repérer les filets d'un tableau (§NUMERISATION-GRILLE).
  const image = await dessinerPage(page, RESOLUTION_LECTURE);
  // Un scan déjà rendu cherchable par l'outil n'a qu'un texte reconnu, peut-être par une version
  // plus ancienne (page couchée, par exemple) : il est relu comme un scan (§NUMERISATION-REDRESSER).
  const info = ((await doc.getMetadata().catch(() => null))?.info ?? {}) as { Producer?: string };
  if (mots.length >= 3 && !/Tesseract/i.test(info.Producer ?? "")) {
    await doc.fermer();
    return { mots, pages, toile: image, numerique: true };
  }
  surAvance(`Lecture du texte de la page ${numero}`);
  const lu = await lire(image, surAvance);
  await doc.fermer();
  return { mots: lu.mots, pages, toile: lu.toile, numerique: false };
}

/**
 * §NUMERISATION-CASES — Version 0.21.8 : sur un scan, chaque case d'un tableau à filets est lue à
 * part, découpée à l'intérieur de ses traits. Lue avec toute la page, une case étroite (un
 * effectif, un « 12 » imprimé) se perd souvent ou se colle au trait voisin. Une case sans encre
 * n'est pas lue. Une case dont les mots sont lus sans assurance (écriture manuscrite, tampon)
 * est rendue vide plutôt que remplie de signes au hasard : elle est comptée comme illisible.
 */
export async function lireCases(
  c: HTMLCanvasElement,
  g: import("../lib/extraction").Grille,
  zones: import("../lib/extraction").Zone[],
  surAvance: SurAvance = () => {},
): Promise<{ textes: string[]; illisibles: number }> {
  const w = await chargerTesseract(surAvance);
  const textes: string[] = [];
  let illisibles = 0;
  // L'image entière est lue une fois ; chaque case en est recopiée.
  const tout = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  await w.setParameters({ tessedit_pageseg_mode: "6" as never });
  try {
    for (let k = 0; k < zones.length; k++) {
      surAvance(`Lecture des cases : ${k + 1} sur ${zones.length}`, k / zones.length);
      const z = zones[k];
      const m = 7;
      const x = g.v[z.j] + m;
      const y = g.h[z.i] + m;
      const l = g.v[z.j2 + 1] - m - x;
      const h = g.h[z.i2 + 1] - m - y;
      if (l < 8 || h < 8) {
        textes.push("");
        continue;
      }
      const d = new Uint8ClampedArray(l * h * 4);
      for (let r = 0; r < h; r++) d.set(tout.subarray(((y + r) * c.width + x) * 4, ((y + r) * c.width + x + l) * 4), r * l * 4);
      let noirs = 0;
      for (let p = 0; p < d.length; p += 4) if (d[p] + d[p + 1] + d[p + 2] < 3 * 150) noirs++;
      if (noirs < 0.004 * l * h) {
        textes.push("");
        continue;
      }
      const t = toile(l, h);
      t.getContext("2d")!.putImageData(new ImageData(d, l, h), 0, 0);
      const { mots } = await reconnaitre(w, t);
      // Les nombres imprimés, souvent seuls dans leur case, sont lus avec moins d'assurance que
      // les mots ; une ou deux lettres isolées, en revanche, viennent le plus souvent d'une coche
      // ou d'un trait de stylo.
      const sur = mots.filter((mt) => {
        const t = mt.texte.trim();
        if (!t) return false;
        if (/^[\d\s.,:/hH-]+$/.test(t)) return mt.confiance >= 45;
        if (t.length <= 2) return mt.confiance >= 88;
        return mt.confiance >= 62;
      });
      const lettres = mots.filter((mt) => mt.texte.trim()).length;
      // Une case réduite à une ou deux lettres (« A », « AL », « / ») : une coche ou un paraphe.
      const brut = sur.map((mt) => mt.texte).join("");
      if (!sur.length || sur.length < 0.5 * lettres || /^[^\d]{1,2}$/.test(brut)) {
        illisibles++;
        textes.push("");
        continue;
      }
      const lignes = new Map<number, string[]>();
      for (const mt of sur) {
        const cle = mt.ligneY0 ?? mt.y0;
        lignes.set(cle, [...(lignes.get(cle) ?? []), mt.texte]);
      }
      textes.push([...lignes.entries()].sort((a, b) => a[0] - b[0]).map(([, ms]) => ms.join(" ")).join("\n"));
    }
  } finally {
    await w.setParameters({ tessedit_pageseg_mode: "3" as never });
  }
  return { textes, illisibles };
}

/** §NUMERISATION-TEXTE — Le texte de tout le document (pour en tirer des dates). */
export async function texteDocument(source: Uint8Array | Blob, surAvance: SurAvance = () => {}): Promise<string> {
  if (!(source instanceof Uint8Array)) return (await lire(await imageEnToile(source), surAvance)).texte;
  const a = await analyserPdf(source);
  if (a.numerique) return a.texte;
  const doc = await ouvrirPdf(source);
  let texte = "";
  let quart = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    surAvance(`Lecture du texte : page ${n} sur ${doc.numPages}`, (n - 1) / doc.numPages);
    const lu = await lire(await dessinerPage(await doc.getPage(n), RESOLUTION_LECTURE), surAvance, quart);
    quart = lu.quart;
    texte += `${lu.texte}\n`;
  }
  await doc.fermer();
  return texte;
}

// ————————————————————————————————————————————————————————————— Couche de texte

export interface CoucheTexte {
  octets: Uint8Array;
  texte: string;
  /** Pages lues (celles qui n'avaient pas de texte). */
  pagesLues: number;
  /** Pages remises à l'endroit (lues couchées ou à l'envers). */
  pagesRedressees: number;
}

/**
 * §NUMERISATION-COUCHE-TEXTE — Version 0.32.0 : le texte reconnu, posé sous les pages d'un PDF
 * qui n'en ont pas, SANS toucher à leurs images. C'est la différence avec rendreCherchable
 * (§NUMERISATION-CHERCHABLE), qui refait les images pour alléger : ici, la qualité d'origine est
 * gardée à l'identique. Une page lue couchée ou à l'envers, avec assurance, est remise à l'endroit
 * par sa seule rotation d'affichage (sans rien redessiner). Rend null si toutes les pages ont déjà
 * leur texte (rien à faire).
 */
export async function ajouterTexte(octets: Uint8Array, surAvance: SurAvance = () => {}, redresser = true): Promise<CoucheTexte | null> {
  const doc = await ouvrirPdf(octets);
  const lectures: import("../lib/pdfCherchable").LecturePage[] = [];
  let texte = "";
  let quart = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const existant = await textePage(page);
    if (existant.replace(/\s/g, "").length >= 30) {
      texte += `${existant}\n`;
      page.cleanup();
      continue;
    }
    surAvance(`Lecture du texte : page ${n} sur ${doc.numPages}`, (n - 1) / doc.numPages);
    // Dessinée sans sa rotation d'affichage : les mots se rapportent alors à la page « brute ».
    const c = await dessinerPage(page, RESOLUTION_LECTURE, 0);
    const lu = await lire(c, surAvance, quart);
    quart = lu.quart;
    lectures.push({ index: n - 1, mots: lu.mots, largeurPx: c.width, hauteurPx: c.height, quart: lu.quart, angle: lu.angle, net: lu.net });
    texte += `${lu.texte}\n`;
    page.cleanup();
  }
  await doc.fermer();
  if (!lectures.length) return null;
  surAvance("Pose du texte", 1);
  const { poserCoucheTexte } = await import("../lib/pdfCherchable");
  const r = await poserCoucheTexte(octets, lectures, redresser);
  return { octets: r.octets, texte: texte.trim(), pagesLues: lectures.length, pagesRedressees: r.redressees };
}

// ————————————————————————————————————————————————————————————— À l'ajout d'un document

export interface Prepare {
  fichier: File;
  /** Le texte du document (pour la recherche), vide s'il n'y en a pas. */
  texte: string;
  /** Ce qui a été fait, en clair (« Texte reconnu · 8,4 Mo → 1,2 Mo »), ou vide. */
  traitement: string;
}

const ko = (n: number) => tailleLisible(n);

/**
 * §NUMERISATION-PREPARER — Ce que l'outil fait d'un fichier avant de le joindre : un PDF numérisé
 * devient cherchable et léger ; un PDF numérique est lu, et seulement allégé s'il y gagne nettement.
 * En cas d'échec, le fichier part tel quel : on ne bloque jamais un envoi pour une lecture ratée.
 */
export async function preparerFichier(f: File, surAvance: SurAvance = () => {}): Promise<Prepare> {
  const estPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  if (!estPdf) return { fichier: f, texte: "", traitement: "" };
  try {
    const octets = new Uint8Array(await f.arrayBuffer());
    surAvance("Analyse du PDF");
    const a = await analyserPdf(octets);
    if (a.numerique) {
      const { reenregistrer } = await import("../lib/pdfCherchable");
      const allege = await reenregistrer(octets).catch(() => null);
      if (allege && allege.length < f.size * 0.85) {
        return { fichier: new File([new Uint8Array(allege)], f.name, { type: "application/pdf" }), texte: a.texte, traitement: `Allégé · ${ko(f.size)} → ${ko(allege.length)}` };
      }
      return { fichier: f, texte: a.texte, traitement: "" };
    }
    // 0.32.0 : un scan de poids raisonnable garde ses images d'origine (qualité intacte) et reçoit
    // seulement son texte ; un scan lourd (plus de 350 Ko par page) est refait, plus léger.
    if (f.size / Math.max(1, a.pages) <= 350_000) {
      const c = await ajouterTexte(octets, surAvance);
      if (!c) return { fichier: f, texte: a.texte, traitement: "" };
      return { fichier: new File([new Uint8Array(c.octets)], f.name, { type: "application/pdf" }), texte: c.texte, traitement: c.texte.trim() ? "Texte reconnu" : "Aucun texte reconnu" };
    }
    const r = await rendreCherchable(octets, f.name.replace(/\.pdf$/i, ""), surAvance);
    const garde = r.octets.length < f.size * 1.15 ? r.octets : null;
    if (!garde) return { fichier: f, texte: r.texte, traitement: "Texte reconnu" };
    return { fichier: new File([new Uint8Array(garde)], f.name, { type: "application/pdf" }), texte: r.texte, traitement: `Texte reconnu · ${ko(f.size)} → ${ko(garde.length)}` };
  } catch (e) {
    console.warn("Préparation du PDF impossible, envoi tel quel :", e);
    return { fichier: f, texte: "", traitement: "" };
  }
}
