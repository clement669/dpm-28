/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-PDF — Version 0.29.9 : un document ou une procédure, téléchargé en PDF, d'un clic.
 *
 * Le principe : la feuille telle que le navigateur la compose. Une copie de la feuille est posée
 * hors de l'écran, à sa largeur réelle (21 cm), et l'on relève la place exacte de chaque mot, de
 * chaque image, de chaque icône, de chaque filet et de chaque fond ; puis on écrit le PDF à ces
 * places, avec pdf-lib (déjà utilisé par la boîte à outils). Ce que l'on obtient :
 *
 *  - du vrai texte, avec ses polices intégrées (réduites aux lettres utilisées) : il se
 *    sélectionne, se copie et se cherche, sans reconnaissance de caractères ; Arial est remplacée
 *    par Liberation Sans, qui a exactement les mêmes largeurs de lettres (licence OFL) ;
 *  - les images à 300 points par pouce à leur taille sur la page, pas plus : nettes à
 *    l'impression, sans alourdir le fichier ; recadrées comme à l'écran ;
 *  - les icônes en dessin vectoriel, nettes à toute taille ;
 *  - les liens cliquables ;
 *  - des pages A4 aux marges du document, sans couper une ligne ni laisser un titre seul en bas
 *    de page ;
 *  - la structure de la norme PDF/A-2b (archivage) : polices intégrées, profil de couleur sRVB,
 *    métadonnées XMP, identifiant du fichier. Le fichier n'est pas certifié par un validateur
 *    officiel : pour un dépôt qui l'exige, vérifiez-le avec veraPDF.
 *
 * Rien ne quitte le poste. Ce module ne se charge qu'au premier export (il amène pdf-lib et les
 * polices, environ 2 Mo, gardés ensuite par le navigateur).
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFArray, PDFDocument, PDFFont, PDFHexString, PDFName, PDFPage, PDFString, rgb, setCharacterSqueeze } from "pdf-lib";
// 0.38.0 : Marianne en WOFF et non en WOFF2. Le découpage des polices (pour n'intégrer que les
// lettres utilisées) ne sait pas relire les glyphes d'un WOFF2 : le texte en Marianne sortait
// invisible dans le PDF. Le WOFF garde les glyphes tels quels.
import marianneRegulier from "@gouvfr/dsfr/dist/fonts/Marianne-Regular.woff?url";
import marianneFin from "@gouvfr/dsfr/dist/fonts/Marianne-Light.woff?url";
import marianneGras from "@gouvfr/dsfr/dist/fonts/Marianne-Bold.woff?url";
import marianneItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Regular_Italic.woff?url";
import marianneGrasItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Bold_Italic.woff?url";
import liberationRegulier from "../polices/LiberationSans-Regular.ttf?url";
import liberationGras from "../polices/LiberationSans-Bold.ttf?url";
import liberationItalique from "../polices/LiberationSans-Italic.ttf?url";
import liberationGrasItalique from "../polices/LiberationSans-BoldItalic.ttf?url";
import { pngIcone } from "./icones";
import { policeDuSysteme } from "./policeSysteme";

/** Pixels CSS (96 par pouce) → points PDF (72 par pouce). */
const PT = 72 / 96;
const CM = 96 / 2.54;
const A4 = { largeur: 21 * CM, hauteur: 29.7 * CM };
/** Résolution des images dans le PDF, à leur taille sur la page. */
const DPI_IMAGES = 300;

const POLICES: Record<string, string> = {
  "liberation-r": liberationRegulier,
  "liberation-b": liberationGras,
  "liberation-i": liberationItalique,
  "liberation-bi": liberationGrasItalique,
  "marianne-r": marianneRegulier,
  // 0.75.0 : Marianne fine (l'horodatage d'une signature).
  "marianne-l": marianneFin,
  "marianne-b": marianneGras,
  "marianne-i": marianneItalique,
  "marianne-bi": marianneGrasItalique,
};

interface Couleur {
  r: number;
  g: number;
  b: number;
  a: number;
}

type Trace =
  | { k: "fond"; x: number; y: number; l: number; h: number; c: Couleur }
  | { k: "texte"; x: number; y: number; l: number; ligne: number; haut: number; bas: number; texte: string; police: string; taille: number; c: Couleur; souligne: boolean }
  | { k: "image"; x: number; y: number; l: number; h: number; octets: Uint8Array; png: boolean }
  | { k: "icone"; x: number; y: number; l: number; h: number; chemins: string[] | null; dessin: string; c: Couleur }
  | { k: "lien"; x: number; y: number; l: number; h: number; url: string }
  /** 0.96.0 (§ECRITS-PDF-FORMULAIRE) : la place d'un champ à remplir, qui devient un champ du PDF. */
  | { k: "champ"; x: number; y: number; l: number; h: number; nom: string };

export interface InfosPdf {
  titre: string;
  auteur: string;
  sujet?: string;
  /**
   * 0.53.0 (§ECRITS-PDF-LETTRE) : pour une lettre d'un publipostage, la valeur de chaque champ
   * (§CHAMP-NOEUD) ; les étiquettes de la copie prennent ces valeurs avant la mise en page.
   */
  remplir?: (jeton: string) => string;
  /**
   * 0.96.0 (§ECRITS-PDF-FORMULAIRE) : un PDF à remplir. Chaque champ à remplir encore vide devient
   * une ligne pointillée et, par-dessus, un champ du PDF (même nom, même champ : on le remplit une
   * fois). Un tel PDF n'est pas déclaré PDF/A : la norme d'archivage refuse les champs à remplir
   * tels que les lecteurs les gèrent (apparence recalculée, contrôle des dates).
   */
  formulaire?: boolean;
}

/** Le PDF de la feuille (l'élément .procedure__editeur de l'éditeur). */
export async function exporterPdf(feuille: HTMLElement, infos: InfosPdf): Promise<Uint8Array> {
  const { racine, hote } = await copieHorsEcran(feuille, infos.remplir, infos.formulaire);
  try {
    const { elements, coupures, marges, hauteur } = releverLaPage(racine);
    await chargerImages(racine, elements);
    return await ecrirePdf(elements, decouperEnPages(elements, coupures, marges, hauteur), marges, infos);
  } finally {
    hote.remove();
  }
}

/* ------------------------------------------------------------------------------------------------
 * 1. La copie de la feuille, hors de l'écran, à 21 cm de large, sans ce qui ne s'imprime pas.
 * --------------------------------------------------------------------------------------------- */

/** Une étiquette de champ devient sa valeur, sur plusieurs lignes au besoin. */
function remplirEtiquettes(racine: HTMLElement, remplir: (jeton: string) => string) {
  const lignes = (parent: HTMLElement, texte: string, separateur: "br" | "span") => {
    parent.replaceChildren();
    texte.split("\n").forEach((l, i) => {
      if (separateur === "span") {
        const s = document.createElement("span");
        s.textContent = l;
        parent.appendChild(s);
        return;
      }
      if (i) parent.appendChild(document.createElement("br"));
      parent.appendChild(document.createTextNode(l));
    });
  };
  racine.querySelectorAll<HTMLElement>("[data-jeton]").forEach((e) => {
    const corps = document.createElement("span");
    corps.className = "etiquette-champ__corps";
    lignes(corps, remplir(e.dataset.jeton ?? ""), "br");
    e.className = "etiquette-champ etiquette-champ--valeur";
    e.replaceChildren(corps);
  });
  racine.querySelectorAll<HTMLElement>(".en-tete__adresse").forEach((e) => lignes(e, remplir("Adresse postale"), "span"));
}

/**
 * §ECRITS-PDF-FORMULAIRE (place) — Un champ à remplir devient une place vide, soulignée en pointillé :
 * toute la ligne s'il est seul dans son paragraphe, sinon de quoi écrire son nom et un peu plus.
 */
function placesAremplir(racine: HTMLElement) {
  racine.querySelectorAll<HTMLElement>('[data-jeton^="?"]').forEach((e) => {
    const nom = (e.dataset.jeton ?? "").slice(1).trim() || "Champ";
    const place = document.createElement("span");
    place.className = "champ-formulaire";
    place.dataset.formulaire = nom;
    const bloc = e.closest("p, li, td, th, h1, h2, h3, h4");
    const seul = bloc && (bloc.textContent ?? "").replace(e.textContent ?? "", "").trim() === "";
    place.style.width = seul ? "100%" : `min(100%, ${Math.max(8, Math.min(28, nom.length + 6)) * 0.6}em)`;
    e.replaceWith(place);
  });
}

async function copieHorsEcran(feuille: HTMLElement, remplir?: (jeton: string) => string, formulaire = false) {
  const hote = document.createElement("div");
  hote.className = "export-pdf procedure__feuille";
  hote.setAttribute("aria-hidden", "true");
  hote.setAttribute("inert", "");
  const racine = feuille.cloneNode(true) as HTMLElement;
  racine.style.setProperty("--echelle-en-tete", "1");
  racine.querySelectorAll("[contenteditable]").forEach((e) => e.removeAttribute("contenteditable"));
  racine.querySelectorAll(".ProseMirror-selectednode, .est-choisie, .est-choisi").forEach((e) => e.classList.remove("ProseMirror-selectednode", "est-choisie", "est-choisi"));
  racine.querySelectorAll(".column-resize-handle").forEach((e) => e.remove());
  racine.querySelectorAll(".selectedCell").forEach((e) => e.classList.remove("selectedCell"));
  if (remplir) remplirEtiquettes(racine, remplir);
  if (formulaire) placesAremplir(racine);
  hote.appendChild(racine);
  document.body.appendChild(hote);
  // Les puces et les numéros des listes deviennent du texte : on peut alors les relever comme le reste.
  racine.querySelectorAll("li").forEach((li) => marqueDeListe(li as HTMLLIElement));
  await Promise.all([...racine.querySelectorAll("img")].map((i) => i.decode().catch(() => undefined)));
  await document.fonts.ready;
  return { racine, hote };
}

function marqueDeListe(li: HTMLLIElement) {
  const liste = li.parentElement;
  if (!liste) return;
  const type = getComputedStyle(liste).listStyleType;
  const m = getComputedStyle(li, "::marker");
  let texte: string;
  if (liste.tagName === "OL") {
    const rang = Number(liste.getAttribute("start") || 1) + [...liste.children].indexOf(li);
    texte = `${numero(rang, type)}.`;
  } else texte = type.startsWith('"') ? type.slice(1, -1).trim() : "•";
  const marque = document.createElement("span");
  marque.className = "export-pdf__marque";
  marque.textContent = texte;
  marque.style.color = m.color;
  marque.style.fontWeight = m.fontWeight;
  // Hors du flux, à gauche de l'élément, sur sa première ligne : la mise en page ne bouge pas.
  Object.assign(marque.style, { position: "absolute", right: "100%", top: "0", whiteSpace: "nowrap", paddingRight: liste.tagName === "OL" ? "0.35em" : "0.6em" });
  li.style.position = "relative";
  li.style.listStyle = "none";
  li.prepend(marque);
}

function numero(n: number, type: string): string {
  if (type === "lower-alpha" || type === "lower-latin") {
    let s = "";
    for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(97 + ((x - 1) % 26)) + s;
    return s;
  }
  if (type === "lower-roman") {
    const r: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
    let s = "";
    let x = n;
    for (const [v, l] of r) while (x >= v) { s += l; x -= v; }
    return s;
  }
  return String(n);
}

/* ------------------------------------------------------------------------------------------------
 * 2. Le relevé : la place de chaque chose, en pixels, depuis le coin de la feuille.
 * --------------------------------------------------------------------------------------------- */

function couleur(css: string): Couleur {
  const m = css.match(/rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?/);
  if (!m) return { r: 0, g: 0, b: 0, a: 0 };
  const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { r: +m[1] / 255, g: +m[2] / 255, b: +m[3] / 255, a };
}

/** La police du PDF pour un style : Marianne, ou Liberation Sans pour tout le reste (Arial). */
function cleDePolice(s: CSSStyleDeclaration): string {
  const famille = s.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase();
  const gras = (parseInt(s.fontWeight, 10) || 400) >= 600;
  const italique = s.fontStyle === "italic" || s.fontStyle.startsWith("oblique");
  if (famille.startsWith("marianne") && !italique && (parseInt(s.fontWeight, 10) || 400) <= 300) return "marianne-l";
  return `${famille.startsWith("marianne") ? "marianne" : "liberation"}-${gras ? (italique ? "bi" : "b") : italique ? "i" : "r"}`;
}

const mesures = new Map<string, number>();
/** La hauteur au-dessus de la ligne de base, telle que le navigateur la compte pour cette police. */
function ascendante(s: CSSStyleDeclaration): number {
  const police = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  let a = mesures.get(police);
  if (a === undefined) {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = police;
    a = ctx.measureText("Hg").fontBoundingBoxAscent || parseFloat(s.fontSize) * 0.905;
    mesures.set(police, a);
  }
  return a;
}

/** Souligné par lui-même ou par un parent en ligne (<u>), hors soulignements du correcteur. */
function estSouligne(el: HTMLElement, racine: HTMLElement): boolean {
  for (let e: HTMLElement | null = el; e && e !== racine; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.textDecorationLine.includes("underline") && (s.textDecorationStyle === "solid" || !s.textDecorationStyle)) return true;
    if (e.closest("a[href]")) return true;
    if (s.display !== "inline") return false;
  }
  return false;
}

function releverLaPage(racine: HTMLElement) {
  const o = racine.getBoundingClientRect();
  const sr = getComputedStyle(racine);
  const marges = { haut: parseFloat(sr.paddingTop), bas: parseFloat(sr.paddingBottom), gauche: parseFloat(sr.paddingLeft), droite: parseFloat(sr.paddingRight) };
  const elements: Trace[] = [];
  /** Les endroits à ne pas couper (titres compris, pour ne pas les laisser seuls en bas de page). */
  const coupures: { haut: number; bas: number; titre?: boolean }[] = [];

  // Les fonds et les filets (encadré « À retenir », séparateur, filet de l'en-tête…).
  for (const el of racine.querySelectorAll<HTMLElement>("*")) {
    if (el.classList.contains("icone-ecrit") || el.tagName === "IMG") continue;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left - o.left;
    const y = r.top - o.top;
    const fond = couleur(s.backgroundColor);
    if (fond.a > 0.02) elements.push({ k: "fond", x, y, l: r.width, h: r.height, c: fond });
    const cote = (largeur: string, style: string, c: string, rect: [number, number, number, number]) => {
      const l = parseFloat(largeur);
      const cc = couleur(c);
      if (l >= 0.5 && style !== "none" && style !== "hidden" && cc.a > 0.02) elements.push({ k: "fond", x: rect[0], y: rect[1], l: rect[2], h: rect[3], c: cc });
    };
    cote(s.borderTopWidth, s.borderTopStyle, s.borderTopColor, [x, y, r.width, parseFloat(s.borderTopWidth)]);
    cote(s.borderBottomWidth, s.borderBottomStyle, s.borderBottomColor, [x, y + r.height - parseFloat(s.borderBottomWidth), r.width, parseFloat(s.borderBottomWidth)]);
    cote(s.borderLeftWidth, s.borderLeftStyle, s.borderLeftColor, [x, y, parseFloat(s.borderLeftWidth), r.height]);
    cote(s.borderRightWidth, s.borderRightStyle, s.borderRightColor, [x + r.width - parseFloat(s.borderRightWidth), y, parseFloat(s.borderRightWidth), r.height]);
    // 0.117.0 : une ligne de tableau ne se coupe pas entre deux pages.
    if (el.tagName === "TR") coupures.push({ haut: y, bas: y + r.height });
    if (/^H[1-6]$/.test(el.tagName)) coupures.push({ haut: y, bas: y + r.height, titre: true });
  }

  // Le texte, mot par mot, à sa place exacte.
  const parcours = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  const plage = document.createRange();
  for (let n = parcours.nextNode() as Text | null; n; n = parcours.nextNode() as Text | null) {
    const parent = n.parentElement;
    if (!parent || !n.data.trim()) continue;
    const s = getComputedStyle(parent);
    if (s.visibility === "hidden" || s.display === "none") continue;
    const police = cleDePolice(s);
    const taille = parseFloat(s.fontSize);
    const c = couleur(s.color);
    if (c.a < 0.05) continue;
    const ascente = ascendante(s);
    const souligne = estSouligne(parent, racine);
    const hauteurLigne = parseFloat(s.lineHeight) || taille * 1.2;
    const lien = parent.closest<HTMLAnchorElement>("a[href]");
    for (const m of n.data.matchAll(/\S+\s*/g)) {
      const debut = m.index ?? 0;
      const mot = m[0];
      const fin = debut + mot.trimEnd().length;
      plage.setStart(n, debut);
      plage.setEnd(n, fin);
      const rects = [...plage.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) continue;
      // Un mot coupé sur deux lignes (une longue adresse) : lettre par lettre, regroupées par ligne.
      const morceaux: { texte: string; r: DOMRect }[] = [];
      if (rects.length === 1) morceaux.push({ texte: mot, r: rects[0] });
      else {
        let courant: { texte: string; r: DOMRect } | null = null;
        for (let i = debut; i < debut + mot.length; i += 1) {
          plage.setStart(n, i);
          plage.setEnd(n, i + 1);
          const r = plage.getClientRects()[0];
          if (!r) continue;
          if (courant && Math.abs(courant.r.top - r.top) < 1) {
            courant.texte += n.data[i];
            courant.r = new DOMRect(courant.r.left, courant.r.top, r.right - courant.r.left, courant.r.height);
          } else {
            if (courant) morceaux.push(courant);
            courant = { texte: n.data[i], r };
          }
        }
        if (courant) morceaux.push(courant);
      }
      for (const { texte, r } of morceaux) {
        const x = r.left - o.left;
        const haut = r.top - o.top;
        elements.push({ k: "texte", x, y: haut + ascente, l: r.width, ligne: hauteurLigne, haut, bas: haut + r.height, texte, police, taille, c, souligne: souligne && r.width > 0 });
        coupures.push({ haut, bas: haut + r.height });
        if (lien && /^(https?:|mailto:|tel:)/i.test(lien.href)) elements.push({ k: "lien", x, y: haut, l: r.width, h: r.height, url: lien.href });
      }
    }
  }

  // Les icônes, en dessin.
  for (const el of racine.querySelectorAll<HTMLElement>(".icone-ecrit")) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const dessin = el.getAttribute("data-dessin") ?? "";
    const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${dessin}</svg>`, "image/svg+xml").documentElement;
    const formes = [...svg.children];
    const chemins = formes.every((f) => f.tagName === "path" && f.getAttribute("d")) ? formes.map((f) => f.getAttribute("d")!) : null;
    elements.push({ k: "icone", x: r.left - o.left, y: r.top - o.top, l: r.width, h: r.height, chemins, dessin, c: couleur(getComputedStyle(el).backgroundColor) });
    coupures.push({ haut: r.top - o.top, bas: r.bottom - o.top });
  }

  // 0.96.0 (§ECRITS-PDF-FORMULAIRE) : les places des champs à remplir.
  for (const el of racine.querySelectorAll<HTMLElement>("[data-formulaire]")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    elements.push({ k: "champ", x: r.left - o.left, y: r.top - o.top, l: r.width, h: r.height, nom: el.dataset.formulaire ?? "" });
    coupures.push({ haut: r.top - o.top, bas: r.bottom - o.top });
  }

  return { elements, coupures, marges, hauteur: racine.getBoundingClientRect().height };
}

/* ------------------------------------------------------------------------------------------------
 * 3. Les images : la partie visible (recadrage), à 300 points par pouce au plus.
 * --------------------------------------------------------------------------------------------- */

const DPI_LOGOS = 600;

/**
 * L'image réduite à la résolution voulue, par moitiés successives : une réduction d'un coup (de
 * 2 000 à 400 pixels, par exemple) saute des pixels et rend les traits fins baveux.
 */
function reduire(img: HTMLImageElement, source: { x: number; y: number; l: number; h: number }, largeurPx: number, dpi: number): HTMLCanvasElement {
  const voulu = Math.min(source.l, (largeurPx / 96) * dpi);
  const k = voulu / source.l;
  let c = document.createElement("canvas");
  let l = source.l, h = source.h;
  // Première étape : la partie visible, à pleine taille (ou au double du but, au plus).
  const depart = Math.min(1, (2 * voulu) / source.l);
  c.width = Math.max(1, Math.round(l * depart));
  c.height = Math.max(1, Math.round(h * depart));
  let g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, source.x, source.y, source.l, source.h, 0, 0, c.width, c.height);
  l = c.width;
  h = c.height;
  const finL = Math.max(1, Math.round(source.l * k));
  const finH = Math.max(1, Math.round(source.h * k));
  while (l > finL) {
    const nl = Math.max(finL, Math.round(l / 2));
    const nh = Math.max(finH, Math.round(h / 2));
    const d = document.createElement("canvas");
    d.width = nl;
    d.height = nh;
    g = d.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(c, 0, 0, l, h, 0, 0, nl, nh);
    c = d;
    l = nl;
    h = nh;
  }
  return c;
}

async function chargerImages(racine: HTMLElement, elements: Trace[]) {
  const o = racine.getBoundingClientRect();
  for (const img of racine.querySelectorAll("img")) {
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height || !img.naturalWidth) continue;
    // Le cadre qui rogne l'image (recadrage) : le premier parent qui masque ce qui déborde.
    let v = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let e = img.parentElement; e && e !== racine; e = e.parentElement) {
      if (getComputedStyle(e).overflow !== "visible") {
        const c = e.getBoundingClientRect();
        v = { left: Math.max(v.left, c.left), top: Math.max(v.top, c.top), right: Math.min(v.right, c.right), bottom: Math.min(v.bottom, c.bottom) };
        break;
      }
    }
    const l = v.right - v.left;
    const h = v.bottom - v.top;
    if (l <= 0 || h <= 0) continue;
    const sx = img.naturalWidth / r.width;
    const sy = img.naturalHeight / r.height;
    const source = { x: (v.left - r.left) * sx, y: (v.top - r.top) * sy, l: l * sx, h: h * sy };
    try {
      // 0.73.3 : un logo (image avec transparence : le bloc-marque) passe à 600 points par pouce, ses
      // petites lettres restent nettes ; une photo garde 300 points par pouce, en JPEG.
      let canvas = reduire(img, source, l, DPI_LOGOS);
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparente = false;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) { transparente = true; break; }
      if (!transparente) canvas = reduire(img, source, l, DPI_IMAGES);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, transparente ? "image/png" : "image/jpeg", 0.9));
      if (!blob) continue;
      elements.push({ k: "image", x: v.left - o.left, y: v.top - o.top, l, h, octets: new Uint8Array(await blob.arrayBuffer()), png: transparente });
    } catch {
      /* une image illisible (origine étrangère) : elle manquera, le reste du document part */
    }
  }
}

/* ------------------------------------------------------------------------------------------------
 * 4. La mise en pages : où couper, sans couper une ligne ni laisser un titre seul en bas.
 * --------------------------------------------------------------------------------------------- */

function decouperEnPages(_elements: Trace[], coupures: { haut: number; bas: number; titre?: boolean }[], marges: { haut: number; bas: number }, hauteur: number): [number, number][] {
  const utile = A4.hauteur - marges.haut - marges.bas;
  const finContenu = hauteur - marges.bas;
  const pages: [number, number][] = [];
  // 0.73.4 : la première page part du haut de la feuille, pas de sa marge. Ce qui est posé dans la
  // marge du haut (la première ligne du nom du service, au-dessus du bloc-marque) n'est plus perdu.
  let debut = 0;
  while (debut < finContenu - 0.5 && pages.length < 500) {
    let fin = debut + (pages.length ? utile : utile + marges.haut);
    if (fin < finContenu) {
      // Une ligne (ou une image) à cheval : la page s'arrête au-dessus.
      const coupees = coupures.filter((c) => c.haut < fin && c.bas > fin && c.haut > debut + 1);
      if (coupees.length) {
        const haut = Math.min(...coupees.map((c) => c.haut));
        if (haut > debut + utile * 0.3) fin = haut;
      }
      // Un titre tout en bas de la page : il passe avec ce qu'il annonce.
      const titre = coupures.filter((c) => c.titre && c.bas <= fin && c.bas > fin - utile * 0.08 && c.haut > debut + utile * 0.5).sort((a, b) => a.haut - b.haut)[0];
      if (titre) fin = titre.haut;
    } else fin = finContenu;
    pages.push([debut, fin]);
    debut = fin;
  }
  return pages.length ? pages : [[0, finContenu]];
}

/* ------------------------------------------------------------------------------------------------
 * 5. L'écriture du PDF.
 * --------------------------------------------------------------------------------------------- */

async function ecrirePdf(elements: Trace[], pages: [number, number][], marges: { haut: number }, infos: InfosPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const polices = new Map<string, { police: PDFFont; lettres: Set<number> }>();
  const police = async (cle: string) => {
    let p = polices.get(cle);
    if (!p) {
      let octets: ArrayBuffer | null = null;
      // 0.73.3 (§POSTE-POLICE-SYSTEME) : l'Arial du poste, dans le logiciel pour Windows.
      const systeme = policeDuSysteme();
      if (cle.startsWith("liberation") && systeme) octets = await systeme(cle.split("-")[1]).catch(() => null);
      octets ??= await (await fetch(POLICES[cle])).arrayBuffer();
      const f = await pdf.embedFont(octets, { subset: true });
      p = { police: f, lettres: new Set(f.getCharacterSet()) };
      polices.set(cle, p);
    }
    return p;
  };
  const hauteurPage = A4.hauteur * PT;
  const versPage = (y: number, [debut]: [number, number]) => (debut <= 0 ? y : marges.haut + (y - debut));
  const teinte = (c: Couleur) => rgb(c.r, c.g, c.b);
  const champs: import("./formulairePdf").ChampFormulaire[] = [];

  for (const plage of pages) {
    const [debut, fin] = plage;
    const page = pdf.addPage([A4.largeur * PT, hauteurPage]);
    const dedans = (haut: number) => haut >= debut - 0.5 && haut < fin - 0.5;
    // D'abord les fonds (dessous), puis les images, les icônes et le texte.
    for (const e of elements) {
      if (e.k !== "fond") continue;
      const haut = Math.max(e.y, debut);
      const bas = Math.min(e.y + e.h, fin);
      if (bas <= haut) continue;
      page.drawRectangle({ x: e.x * PT, y: hauteurPage - versPage(bas, plage) * PT, width: e.l * PT, height: (bas - haut) * PT, color: teinte(e.c), opacity: e.c.a < 1 ? e.c.a : undefined });
    }
    for (const e of elements) {
      if (e.k === "image" && dedans(e.y)) {
        const img = e.png ? await pdf.embedPng(e.octets) : await pdf.embedJpg(e.octets);
        page.drawImage(img, { x: e.x * PT, y: hauteurPage - versPage(e.y + e.h, plage) * PT, width: e.l * PT, height: e.h * PT });
      } else if (e.k === "icone" && dedans(e.y)) {
        if (e.chemins) {
          for (const d of e.chemins) page.drawSvgPath(d, { x: e.x * PT, y: hauteurPage - versPage(e.y, plage) * PT, scale: (e.l * PT) / 24, color: teinte(e.c) });
        } else {
          const hex = `#${[e.c.r, e.c.g, e.c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
          const img = await pdf.embedPng(await pngIcone(e.dessin, hex, 96));
          page.drawImage(img, { x: e.x * PT, y: hauteurPage - versPage(e.y + e.h, plage) * PT, width: e.l * PT, height: e.h * PT });
        }
      } else if (e.k === "texte" && dedans(e.haut)) {
        const { police: f, lettres } = await police(e.police);
        // Les espaces insécables deviennent des espaces ; une lettre absente de la police est omise
        // (PDF/A interdit les lettres sans dessin).
        const texte = [...e.texte.replace(/[    ]/g, " ")].filter((ch) => lettres.has(ch.codePointAt(0)!)).join("");
        if (!texte.trim()) continue;
        const taille = e.taille * PT;
        // 0.73.4 : chaque mot a exactement la largeur qu'il a à l'écran. Le navigateur rapproche
        // certaines paires de lettres (crénage), que le PDF n'applique pas : les mots y étaient un peu
        // plus larges et mangeaient l'espace suivante (« GAGNOT,né »). Un léger resserrement
        // horizontal (Tz), borné à ±15 %, les ramène à leur place.
        const largeurPdf = f.widthOfTextAtSize(texte.trimEnd(), taille);
        const serre = largeurPdf > 0 && e.l > 0 ? Math.max(85, Math.min(115, (100 * e.l * PT) / largeurPdf)) : 100;
        const ajuste = Math.abs(serre - 100) > 0.5;
        if (ajuste) page.pushOperators(setCharacterSqueeze(serre));
        page.drawText(texte, { x: e.x * PT, y: hauteurPage - versPage(e.y, plage) * PT, size: taille, font: f, color: teinte(e.c), opacity: e.c.a < 1 ? e.c.a : undefined });
        if (ajuste) page.pushOperators(setCharacterSqueeze(100));
        if (e.souligne) {
          const largeur = largeurPdf * (ajuste ? serre / 100 : 1);
          page.drawRectangle({ x: e.x * PT, y: hauteurPage - versPage(e.y, plage) * PT - taille * 0.12, width: largeur, height: Math.max(0.4, taille * 0.06), color: teinte(e.c) });
        }
      } else if (e.k === "lien" && dedans(e.y)) {
        lien(pdf, page, e.x * PT, hauteurPage - versPage(e.y + e.h, plage) * PT, e.l * PT, e.h * PT, e.url);
      } else if (e.k === "champ" && dedans(e.y)) {
        // En fractions de la page, comme les champs de « Créer un formulaire PDF » (§FORMULAIRE-PDF).
        champs.push({ id: String(champs.length), page: pdf.getPageCount(), x: e.x / A4.largeur, y: versPage(e.y, plage) / A4.hauteur, l: e.l / A4.largeur, h: e.h / A4.hauteur, nom: e.nom, type: /\bdate\b|\bné(e)? le\b/i.test(e.nom) ? "date" : "texte" });
      }
    }
  }

  if (infos.formulaire && champs.length) {
    await normePdfA(pdf, infos, false);
    const { ecrireFormulaire } = await import("../technique/formulairePdf");
    return ecrireFormulaire(await pdf.save({ updateFieldAppearances: false }), champs, { regrouper: true });
  }
  await normePdfA(pdf, infos);
  return pdf.save({ updateFieldAppearances: false });
}

/** Un lien cliquable (annotation imprimable, comme le veut PDF/A). */
function lien(pdf: PDFDocument, page: PDFPage, x: number, y: number, l: number, h: number, url: string) {
  const ctx = pdf.context;
  const annot = ctx.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [x, y, x + l, y + h],
    Border: [0, 0, 0],
    F: 4,
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });
  const ref = ctx.register(annot);
  const annots = page.node.lookup(PDFName.of("Annots"));
  if (annots instanceof PDFArray) annots.push(ref);
  else page.node.set(PDFName.of("Annots"), ctx.obj([ref]));
}

/* ------------------------------------------------------------------------------------------------
 * 6. PDF/A-2b : métadonnées XMP, profil de couleur, identifiant, langue.
 * --------------------------------------------------------------------------------------------- */

async function normePdfA(pdf: PDFDocument, infos: InfosPdf, archivage = true) {
  const maintenant = new Date();
  maintenant.setMilliseconds(0);
  const outil = `Pilotage DPM ${typeof __VERSION__ === "string" ? __VERSION__ : ""}`.trim();
  pdf.setTitle(infos.titre, { showInWindowTitleBar: true });
  pdf.setAuthor(infos.auteur);
  if (infos.sujet) pdf.setSubject(infos.sujet);
  pdf.setCreator(outil);
  pdf.setProducer(`${outil} (pdf-lib)`);
  pdf.setCreationDate(maintenant);
  pdf.setModificationDate(maintenant);
  pdf.setLanguage("fr-FR");
  // Un PDF à remplir garde ses informations, sans se déclarer PDF/A (§ECRITS-PDF-FORMULAIRE).
  if (!archivage) return;

  const iso = maintenant.toISOString().replace(/\.\d{3}Z$/, "Z");
  const x = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const xmp =
    `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>` +
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format>` +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${x(infos.titre)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:creator><rdf:Seq><rdf:li>${x(infos.auteur)}</rdf:li></rdf:Seq></dc:creator>` +
    (infos.sujet ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${x(infos.sujet)}</rdf:li></rdf:Alt></dc:description>` : "") +
    `<dc:language><rdf:Bag><rdf:li>fr-FR</rdf:li></rdf:Bag></dc:language></rdf:Description>` +
    `<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>${x(outil)}</xmp:CreatorTool><xmp:CreateDate>${iso}</xmp:CreateDate><xmp:ModifyDate>${iso}</xmp:ModifyDate><xmp:MetadataDate>${iso}</xmp:MetadataDate></rdf:Description>` +
    `<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>${x(`${outil} (pdf-lib)`)}</pdf:Producer></rdf:Description>` +
    `</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  const ctx = pdf.context;
  const meta = ctx.stream(new TextEncoder().encode(xmp), { Type: "Metadata", Subtype: "XML" });
  pdf.catalog.set(PDFName.of("Metadata"), ctx.register(meta));

  const icc = ctx.flateStream(profilSRVB(), { N: 3 });
  const intention = ctx.obj({
    Type: "OutputIntent",
    S: "GTS_PDFA1",
    OutputConditionIdentifier: PDFString.of("sRGB IEC61966-2.1"),
    Info: PDFString.of("sRGB IEC61966-2.1"),
    DestOutputProfile: ctx.register(icc),
  });
  pdf.catalog.set(PDFName.of("OutputIntents"), ctx.obj([ctx.register(intention)]));

  // L'identifiant du fichier (deux fois le même à la création).
  const graine = new Uint8Array(16);
  crypto.getRandomValues(graine);
  const id = PDFHexString.of([...graine].map((b) => b.toString(16).padStart(2, "0")).join(""));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
}

/**
 * Un profil de couleur sRVB (ICC version 2), écrit ici plutôt que copié d'ailleurs : primaires et
 * blanc adaptés à D50, courbe de transfert de la norme sRVB sur 1 024 points.
 */
export function profilSRVB(): Uint8Array {
  const balises: [string, Uint8Array][] = [];
  const s15 = (v: number) => Math.round(v * 65536);
  const xyz = (x: number, y: number, z: number) => {
    const b = new DataView(new ArrayBuffer(20));
    b.setUint32(0, 0x58595a20); // « XYZ »
    b.setInt32(8, s15(x));
    b.setInt32(12, s15(y));
    b.setInt32(16, s15(z));
    return new Uint8Array(b.buffer);
  };
  const texte = (sig: string, t: string) => {
    if (sig === "desc") {
      const ascii = new TextEncoder().encode(`${t}\0`);
      const b = new DataView(new ArrayBuffer(12 + ascii.length + 8 + 3 + 67));
      b.setUint32(0, 0x64657363); // « desc »
      b.setUint32(8, ascii.length);
      new Uint8Array(b.buffer).set(ascii, 12);
      return new Uint8Array(b.buffer);
    }
    const ascii = new TextEncoder().encode(`${t}\0`);
    const b = new Uint8Array(8 + ascii.length);
    b.set([0x74, 0x65, 0x78, 0x74]); // « text »
    b.set(ascii, 8);
    return b;
  };
  const courbe = () => {
    const n = 1024;
    const b = new DataView(new ArrayBuffer(12 + n * 2));
    b.setUint32(0, 0x63757276); // « curv »
    b.setUint32(8, n);
    for (let i = 0; i < n; i += 1) {
      const v = i / (n - 1);
      const lin = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      b.setUint16(12 + i * 2, Math.round(lin * 65535));
    }
    return new Uint8Array(b.buffer);
  };
  const trc = courbe();
  balises.push(["desc", texte("desc", "sRGB IEC61966-2.1")]);
  balises.push(["cprt", texte("cprt", "Domaine public")]);
  balises.push(["wtpt", xyz(0.9642, 1.0, 0.8249)]);
  balises.push(["rXYZ", xyz(0.4361, 0.2225, 0.0139)]);
  balises.push(["gXYZ", xyz(0.3851, 0.7169, 0.0971)]);
  balises.push(["bXYZ", xyz(0.1431, 0.0606, 0.7141)]);
  balises.push(["rTRC", trc]);
  balises.push(["gTRC", trc]);
  balises.push(["bTRC", trc]);

  const aligne = (n: number) => (n + 3) & ~3;
  const table = 4 + balises.length * 12;
  let position = aligne(128 + table);
  const places: [number, number][] = [];
  const dejaVu = new Map<Uint8Array, number>();
  for (const [, d] of balises) {
    const p = dejaVu.get(d);
    if (p !== undefined) { places.push([p, d.length]); continue; }
    places.push([position, d.length]);
    dejaVu.set(d, position);
    position = aligne(position + d.length);
  }
  const taille = position;
  const sortie = new Uint8Array(taille);
  const v = new DataView(sortie.buffer);
  v.setUint32(0, taille);
  v.setUint32(4, 0); // aucun module de gestion préféré
  v.setUint32(8, 0x02100000); // version 2.1
  v.setUint32(12, 0x6d6e7472); // « mntr »
  v.setUint32(16, 0x52474220); // « RGB »
  v.setUint32(20, 0x58595a20); // « XYZ »
  v.setUint16(24, 2026); v.setUint16(26, 1); v.setUint16(28, 1);
  v.setUint32(36, 0x61637370); // « acsp »
  v.setUint32(64, 0); // intention : perceptuelle
  v.setInt32(68, s15(0.9642)); v.setInt32(72, s15(1.0)); v.setInt32(76, s15(0.8249));
  v.setUint32(128, balises.length);
  balises.forEach(([sig], i) => {
    const o = 132 + i * 12;
    for (let k = 0; k < 4; k += 1) sortie[o + k] = sig.charCodeAt(k);
    v.setUint32(o + 4, places[i][0]);
    v.setUint32(o + 8, places[i][1]);
  });
  balises.forEach(([, d], i) => sortie.set(d, places[i][0]));
  return sortie;
}
