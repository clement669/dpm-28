/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SVG-AUTONOME — Version 0.38.1 : un dessin SVG de la page, détaché de la feuille de style.
 *
 * Les courbes tirent leurs couleurs et leurs traits des classes CSS de l'outil. Pour les sortir de
 * la page (image d'un PDF, fichier de présentation autonome), je recopie sur chaque élément les
 * propriétés de dessin telles que le navigateur les a calculées : le dessin est alors identique,
 * sans aucune feuille de style.
 */
const PROPRIETES = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linejoin", "stroke-linecap", "opacity", "font-size", "font-weight", "font-family", "font-variant-numeric"];

/** Une copie du SVG avec ses styles calculés en ligne, à sa taille affichée (ou à `taille`). */
export function svgAutonome(svg: SVGSVGElement, taille?: { l: number; h: number }): SVGSVGElement {
  const copie = svg.cloneNode(true) as SVGSVGElement;
  const sources = [svg, ...svg.querySelectorAll("*")];
  const cibles = [copie, ...copie.querySelectorAll("*")];
  sources.forEach((el, i) => {
    const s = getComputedStyle(el);
    const c = cibles[i] as SVGElement;
    c.removeAttribute("class");
    c.setAttribute("style", PROPRIETES.map((p) => `${p}:${s.getPropertyValue(p)}`).join(";"));
  });
  const r = svg.getBoundingClientRect();
  copie.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copie.setAttribute("width", String(Math.round(taille?.l ?? r.width)));
  copie.setAttribute("height", String(Math.round(taille?.h ?? r.height)));
  return copie;
}

/** Le même, en image (data URL). */
export function svgEnImage(svg: SVGSVGElement): HTMLImageElement {
  const copie = svgAutonome(svg);
  const img = document.createElement("img");
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copie))}`;
  img.width = Number(copie.getAttribute("width"));
  img.height = Number(copie.getAttribute("height"));
  img.alt = svg.getAttribute("aria-label") ?? "";
  img.style.display = "block";
  return img;
}
