/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-ASSAINIR — Version 0.103.0 : le HTML d'un courriel, rendu inoffensif avant d'être montré.
 *
 * Un courriel vient de n'importe qui, et l'interface du logiciel peut appeler le programme (donc Grist). Trois
 * barrières indépendantes, dont chacune suffirait :
 *   1. ici, le message est relu dans un document inerte (rien ne s'y exécute ni ne s'y charge), et je n'en garde
 *      que la mise en forme : ni script, ni formulaire, ni cadre, ni geste (« onclick »…) ;
 *   2. il porte sa propre règle de sécurité (CSP) : aucun script, aucun chargement, sauf les images si on
 *      les demande ;
 *   3. il s'affiche dans un cadre isolé (« sandbox », sans « allow-scripts ») : §MAIL-CADRE.
 *
 * Les images distantes sont bloquées d'office : les charger dit à l'expéditeur que le message a été lu, quand
 * et d'où. Celles jointes au message s'affichent.
 */
import type { PieceCourriel } from "../../lib/courrielLu";

export interface HtmlSain {
  html: string;
  /** Combien d'images distantes attendent l'accord de l'agent. */
  imagesBloquees: number;
  /** Aucune couleur propre au message : il peut prendre celles de l'outil, thème sombre compris. */
  sobre: boolean;
}

const INTERDITES = "script,noscript,iframe,frame,frameset,object,embed,applet,link,meta,base,title,template,svg,math,audio,video,source,track,canvas,portal,dialog,button,input,select,textarea,option";
const ATTRIBUTS = new Set(["href", "src", "alt", "title", "width", "height", "align", "valign", "border", "cellpadding", "cellspacing", "colspan", "rowspan", "bgcolor", "color", "face", "size", "style", "class", "dir", "lang", "start", "type", "nowrap", "span"]);

const versDataUrl = (p: PieceCourriel) => {
  let s = "";
  for (let i = 0; i < p.octets.length; i += 0x8000) s += String.fromCharCode(...p.octets.subarray(i, i + 0x8000));
  return `data:${/^image\/[a-z0-9.+-]+$/i.test(p.type) ? p.type : "image/png"};base64,${btoa(s)}`;
};

/** Où commence l'historique cité, selon les logiciels de messagerie (Thunderbird, Outlook, Gmail, Zimbra). */
const HISTORIQUE = ".moz-cite-prefix, blockquote[type=cite], #divRplyFwdMsg, #appendonsend, .gmail_quote, #zwchr, hr[data-marker]";

export function assainir(source: string, pieces: PieceCourriel[], imagesDistantes: boolean, police: string): HtmlSain {
  const doc = new DOMParser().parseFromString(source, "text/html");
  // Les repères de l'historique se cherchent avant de retirer les identifiants.
  const historique = doc.querySelector(HISTORIQUE);
  doc.querySelectorAll(INTERDITES).forEach((e) => e.remove());
  doc.querySelectorAll("form").forEach((f) => f.replaceWith(...f.childNodes));
  let imagesBloquees = 0;
  const parCid = new Map(pieces.filter((p) => p.cid).map((p) => [p.cid!.toLowerCase(), p]));
  for (const e of doc.querySelectorAll<HTMLElement>("*")) {
    for (const a of [...e.attributes]) if (!ATTRIBUTS.has(a.name.toLowerCase())) e.removeAttribute(a.name);
    const href = e.getAttribute("href");
    if (href !== null && (e.tagName !== "A" || !/^(https?:|mailto:|tel:)/i.test(href.trim()))) e.removeAttribute("href");
    if (e.tagName === "A" && e.hasAttribute("href")) e.setAttribute("rel", "noreferrer noopener");
    const src = e.getAttribute("src");
    if (src === null) continue;
    if (e.tagName !== "IMG") {
      e.removeAttribute("src");
      continue;
    }
    const s = src.trim();
    if (/^cid:/i.test(s)) {
      let cid = s.slice(4);
      try {
        cid = decodeURIComponent(cid);
      } catch {
        /* tel quel */
      }
      const p = parCid.get(cid.toLowerCase());
      if (p) e.setAttribute("src", versDataUrl(p));
      else e.removeAttribute("src");
    } else if (/^https?:/i.test(s)) {
      if (!imagesDistantes) {
        // Un pixel espion n'intéresse personne : il ne compte pas parmi les images à montrer.
        const petit = Number(e.getAttribute("width") ?? 99) <= 2 || Number(e.getAttribute("height") ?? 99) <= 2;
        if (!petit) imagesBloquees++;
        e.removeAttribute("src");
        e.classList.add(petit ? "dpm-pixel" : "dpm-image");
      }
    } else if (!/^data:image\/(png|jpe?g|gif|webp|bmp)/i.test(s)) e.removeAttribute("src");
  }
  plierHistorique(doc, historique);
  const sobre = estSobre(doc);
  if (sobre) retirerNoir(doc);
  const css = [...doc.querySelectorAll("style")].map((s) => s.textContent ?? "").join("\n").replace(/<\//g, "");
  doc.querySelectorAll("style").forEach((s) => s.remove());
  const regle = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${imagesDistantes ? " https: http:" : ""}`;
  return {
    imagesBloquees,
    sobre,
    html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${regle}"><meta name="referrer" content="no-referrer"><style>${css}</style><style>${base(police)}</style></head><body>${doc.body.innerHTML}</body></html>`,
  };
}

/**
 * §MAIL-CITER — 0.104.0 : le corps d'un message, prêt à être cité dans une réponse ou un transfert. Même tri que pour
 * l'affichage, sans les feuilles de style (elles déborderaient sur le texte de la réponse). Les images jointes au
 * message gardent leur adresse « cid: » ; les distantes restent des liens, que le destinataire chargera ou non.
 */
export function pourCiter(source: string): string {
  const doc = new DOMParser().parseFromString(source, "text/html");
  doc.querySelectorAll(`${INTERDITES},style`).forEach((e) => e.remove());
  doc.querySelectorAll("form").forEach((f) => f.replaceWith(...f.childNodes));
  for (const e of doc.querySelectorAll<HTMLElement>("*")) {
    for (const a of [...e.attributes]) if (!ATTRIBUTS.has(a.name.toLowerCase()) || a.name.toLowerCase() === "class") e.removeAttribute(a.name);
    const href = e.getAttribute("href");
    if (href !== null && (e.tagName !== "A" || !/^(https?:|mailto:|tel:)/i.test(href.trim()))) e.removeAttribute("href");
    const src = e.getAttribute("src");
    if (src !== null && (e.tagName !== "IMG" || !/^(cid:|https?:|data:image\/(png|jpe?g|gif|webp|bmp))/i.test(src.trim()))) e.removeAttribute("src");
    // Un pixel espion ne se transmet pas.
    if (e.tagName === "IMG" && (Number(e.getAttribute("width") ?? 99) <= 2 || Number(e.getAttribute("height") ?? 99) <= 2)) e.remove();
  }
  return doc.body.innerHTML;
}

/** Replie l'historique sous « Messages précédents » ; un message qui n'est qu'un transfert reste ouvert. */
function plierHistorique(doc: Document, debut: Element | null) {
  if (!debut || !doc.body.contains(debut) || !debut.parentElement) return;
  const avant = doc.createRange();
  avant.setStart(doc.body, 0);
  avant.setEndBefore(debut);
  if (!avant.toString().trim()) return;
  const details = doc.createElement("details");
  details.className = "dpm-historique";
  const resume = doc.createElement("summary");
  resume.textContent = "Messages précédents";
  const suite: Node[] = [];
  for (let n: Node | null = debut; n; n = n.nextSibling) suite.push(n);
  debut.before(details);
  details.append(resume, ...suite);
}

const NOIR = /^(?:black|windowtext|#0{3}|#0{6}|#(?:1[0-9a-f]|2[0-9a-f]|3[0-3]){3}|rgb\(\s*[0-4]?\d\s*,\s*[0-4]?\d\s*,\s*[0-4]?\d\s*\)|inherit|initial|currentcolor)$/i;
const BLANC = /^(?:white|transparent|none|inherit|initial|#f{3}|#f{6}|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))$/i;

/** Un message sans fond ni couleur de sa main (la plupart des courriels de collègues). */
function estSobre(doc: Document): boolean {
  if (doc.querySelector("[bgcolor]") && [...doc.querySelectorAll("[bgcolor]")].some((e) => !BLANC.test(e.getAttribute("bgcolor")!.trim()))) return false;
  if ([...doc.querySelectorAll("style")].some((s) => /background(?:-color|-image)?\s*:\s*(?!white|#fff|transparent|none|inherit)/i.test(s.textContent ?? ""))) return false;
  let textes = 0;
  for (const e of doc.querySelectorAll<HTMLElement>("[style], font[color]")) {
    const fond = e.style.backgroundColor || e.style.background;
    if (fond && !BLANC.test(fond.trim())) return false;
    const couleur = e.style.color || e.getAttribute("color") || "";
    if (couleur && !NOIR.test(couleur.trim())) textes++;
  }
  // Quelques mots en couleur (une signature, un point important) restent lisibles sur les deux thèmes.
  return textes <= 6;
}

/** Un « noir » écrit en dur deviendrait illisible sur fond sombre : le texte prend la couleur de l'outil. */
function retirerNoir(doc: Document) {
  for (const e of doc.querySelectorAll<HTMLElement>("[style], [color], [bgcolor]")) {
    if (NOIR.test(e.style.color.trim())) e.style.removeProperty("color");
    if (NOIR.test((e.getAttribute("color") ?? "x").trim())) e.removeAttribute("color");
    e.style.removeProperty("background");
    e.style.removeProperty("background-color");
    e.removeAttribute("bgcolor");
    // Un mot en couleur s'éclaircit sur fond sombre, pour rester lisible.
    const couleur = e.style.color || e.getAttribute("color");
    if (couleur) e.style.color = `color-mix(in oklab, ${couleur}, var(--encre) var(--eclaircir, 0%))`;
    if (!e.getAttribute("style")) e.removeAttribute("style");
  }
}

const base = (police: string) => `
  html { overflow-y: hidden; }
  body { margin: 0; padding: 1px; font: 15px/1.6 ${police}; color: var(--encre, #161616); overflow-wrap: anywhere; }
  a { color: var(--lien, #000091); text-underline-offset: 3px; cursor: pointer; }
  img { max-width: 100%; height: auto; }
  img.dpm-image { display: inline-block; min-width: 40px; min-height: 28px; max-width: 220px; border: 1px dashed currentColor; border-radius: 6px; opacity: .35; }
  img.dpm-pixel { display: none; }
  table { max-width: 100%; }
  pre { white-space: pre-wrap; }
  blockquote { margin: 8px 0; padding-left: 14px; border-left: 3px solid color-mix(in srgb, currentColor 18%, transparent); }
  .dpm-historique { margin-top: 20px; }
  .dpm-historique > summary { display: inline-block; padding: 3px 12px; border-radius: 99px; font-size: 13px; cursor: pointer; list-style: none; color: var(--lien, #000091); background: color-mix(in srgb, var(--lien, #000091) 9%, transparent); }
  .dpm-historique > summary::before { content: "⋯  "; font-weight: 700; }
  .dpm-historique[open] > summary { margin-bottom: 12px; }
  @media print { html { overflow: visible; } }
`;
