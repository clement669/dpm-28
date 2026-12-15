/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MATIERE-GESTES — 0.82.0 : les gestes de la matière (styles : src/styles/matiere.css, §MATIERE).
 *
 *   - le reflet qui suit le pointeur sur les tuiles et les cartes (variables --m-x, --m-y) ;
 *   - l'aimant des boutons d'icône : ils se penchent de quelques pixels vers le pointeur (--m-dx, --m-dy),
 *     comme le pointeur de l'iPad qui « attrape » un bouton ;
 *   - le filtre de réfraction du verre (§MATIERE-REFRACTION), posé une fois dans la page, seulement là où
 *     le moteur sait l'appliquer à l'arrière-plan (Chromium : le logiciel pour Windows, Edge, Chrome).
 *
 * Rien de tout cela sur un écran tactile ni si le poste demande moins d'animations. Un seul écouteur pour
 * toute la page, une mise à jour par image affichée au plus.
 */

/** Ce que le reflet suit. */
const SURFACES = ".m-surface-vivante, .boite-carte, .tuile, .carte-dossier, .reprendre__carte";
/** Ce que l'aimant attire : les boutons d'icône de l'en-tête et de la boîte à outils. */
const AIMANTS = ".m-aimantable, .barre button:not(.burger), .barre__actions a, .boite-barre__bouton";
/** Le plus loin qu'un bouton se penche, en pixels. */
const PENCHE_MAX = 3;

/** Le déplacement d'un bouton aimanté, d'après la position du pointeur dans le bouton (logique pure, testée). */
export function penche(x: number, y: number, largeur: number, hauteur: number, max = PENCHE_MAX): { dx: number; dy: number } {
  if (largeur <= 0 || hauteur <= 0) return { dx: 0, dy: 0 };
  const borne = (v: number) => Math.max(-1, Math.min(1, v));
  const dx = borne((x - largeur / 2) / (largeur / 2)) * max;
  const dy = borne((y - hauteur / 2) / (hauteur / 2)) * max;
  return { dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10 };
}

/** La carte de déplacement d'un bord de lentille : neutre (128) au milieu, forte sur les deux bords. */
function carteBord(axe: "x" | "y"): string {
  const [x2, y2] = axe === "x" ? ["1", "0"] : ["0", "1"];
  const c = (v: number) => (axe === "x" ? `rgb(${v},128,0)` : `rgb(128,${v},0)`);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100' preserveAspectRatio='none'>` +
    `<linearGradient id='d' x1='0' y1='0' x2='${x2}' y2='${y2}'>` +
    `<stop offset='0' stop-color='${c(20)}'/><stop offset='.14' stop-color='${c(128)}'/>` +
    `<stop offset='.86' stop-color='${c(128)}'/><stop offset='1' stop-color='${c(236)}'/></linearGradient>` +
    `<rect width='100' height='100' fill='url(#d)'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Pose le filtre de réfraction (§MATIERE-REFRACTION) si le moteur l'applique à l'arrière-plan. */
function poserRefraction() {
  const chromium = /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);
  if (!chromium || typeof CSS === "undefined" || !CSS.supports("backdrop-filter", "url(#a) blur(1px)")) return;
  if (document.getElementById("m-refraction")) return;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.innerHTML =
    `<filter id="m-refraction" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feImage href="${carteBord("x")}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="bx"/>` +
    `<feImage href="${carteBord("y")}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="by"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="bx" scale="22" xChannelSelector="R" yChannelSelector="G" result="r1"/>` +
    `<feDisplacementMap in="r1" in2="by" scale="22" xChannelSelector="R" yChannelSelector="G"/>` +
    `</filter>`;
  document.body.append(svg);
  document.documentElement.classList.add("m-refraction");
}

let installe = false;

export function installerMatiere() {
  if (installe || typeof window === "undefined") return;
  installe = true;
  poserRefraction();
  const fin = window.matchMedia?.("(pointer: fine)");
  const sobre = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let surface: HTMLElement | null = null;
  let aimant: HTMLElement | null = null;
  let image = 0;
  let dernier: PointerEvent | null = null;

  const relacher = (b: HTMLElement | null) => {
    if (!b) return;
    b.style.setProperty("--m-dx", "0px");
    b.style.setProperty("--m-dy", "0px");
  };

  const appliquer = () => {
    image = 0;
    const e = dernier;
    if (!e) return;
    const cible = e.target instanceof Element ? e.target : null;
    // Le reflet.
    const s = (cible?.closest(SURFACES) as HTMLElement | null) ?? null;
    surface = s;
    if (s) {
      const r = s.getBoundingClientRect();
      s.style.setProperty("--m-x", `${Math.round(e.clientX - r.left)}px`);
      s.style.setProperty("--m-y", `${Math.round(e.clientY - r.top)}px`);
    }
    // L'aimant.
    const a = (cible?.closest(AIMANTS) as HTMLElement | null) ?? null;
    if (a !== aimant) {
      relacher(aimant);
      aimant = a;
      a?.classList.add("m-aimant");
    }
    if (a) {
      const r = a.getBoundingClientRect();
      const { dx, dy } = penche(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      a.style.setProperty("--m-dx", `${dx}px`);
      a.style.setProperty("--m-dy", `${dy}px`);
    }
  };

  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !fin?.matches || sobre?.matches) return;
      dernier = e;
      if (!image) image = window.requestAnimationFrame(appliquer);
    },
    { passive: true },
  );
  // Le pointeur quitte la fenêtre : tout revient en place.
  document.addEventListener("pointerleave", () => {
    relacher(aimant);
    aimant = null;
    surface = null;
  });
  void surface;
}
