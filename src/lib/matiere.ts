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

/*
 * §MATIERE-PISTES — La perle qui glisse dans les groupes de choix.
 * Un groupe de boutons dont un seul est choisi (filtres, bascules, périodes,
 * segments, ou tout élément qui porte la classe m-piste) reçoit une « perle » :
 * une pastille en relief, dessinée par le ::before du groupe, qui glisse
 * jusqu'au choix actif avec un léger ressort.
 * Je n'ajoute aucun élément au DOM (React garde la main sur ses enfants) :
 * je pose seulement quatre variables CSS sur le groupe (--m-bx, --m-by,
 * --m-bw, --m-bh), mesurées sur le bouton actif.
 * Pour en profiter ailleurs, mettez la classe m-piste sur le conteneur et
 * aria-selected, aria-pressed, aria-checked ou aria-current sur l'enfant actif.
 */
export const PISTES = ".m-piste, .filtres, .bascule, .cs-barre__periode, .segments";
const ACTIF = ':scope > [aria-selected="true"], :scope > [aria-pressed="true"], :scope > [aria-checked="true"], :scope > [aria-current]:not([aria-current="false"])';

/** Mesure la place de la perle dans le groupe (en px, arrondie). */
export function placePerle(enfant: { offsetLeft: number; offsetTop: number; offsetWidth: number; offsetHeight: number } | null) {
  if (!enfant || !enfant.offsetWidth) return null;
  return { x: Math.round(enfant.offsetLeft), y: Math.round(enfant.offsetTop), l: Math.round(enfant.offsetWidth), h: Math.round(enfant.offsetHeight) };
}

function placerPiste(groupe: HTMLElement) {
  const actif = groupe.querySelector<HTMLElement>(ACTIF);
  const p = placePerle(actif);
  // Je n'écris une classe que si elle manque : sinon l'observateur
  // se réveillerait de sa propre écriture.
  if (!groupe.classList.contains("m-piste-vive")) groupe.classList.add("m-piste-vive");
  if (!p) {
    if (groupe.classList.contains("m-piste-pleine")) groupe.classList.remove("m-piste-pleine");
    return;
  }
  groupe.style.setProperty("--m-bx", `${p.x}px`);
  groupe.style.setProperty("--m-by", `${p.y}px`);
  groupe.style.setProperty("--m-bw", `${p.l}px`);
  groupe.style.setProperty("--m-bh", `${p.h}px`);
  if (!groupe.classList.contains("m-piste-pleine")) {
    // Première pose : la perle apparaît en place, sans glisser depuis le bord.
    groupe.classList.add("m-piste-pleine");
    window.requestAnimationFrame(() => groupe.classList.add("m-piste-prete"));
  }
}

function suivrePistes() {
  let image = 0;
  const tout = () => {
    image = 0;
    document.querySelectorAll<HTMLElement>(PISTES).forEach(placerPiste);
  };
  const plus_tard = () => {
    if (!image) image = window.requestAnimationFrame(tout);
  };
  new MutationObserver(plus_tard).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-selected", "aria-pressed", "aria-checked", "aria-current", "class", "hidden"],
  });
  window.addEventListener("resize", plus_tard, { passive: true });
  // Les polices arrivent après le premier rendu : les largeurs changent.
  void document.fonts?.ready.then(plus_tard);
  plus_tard();
}

let installe = false;

export function installerMatiere() {
  if (installe || typeof window === "undefined") return;
  installe = true;
  poserRefraction();
  suivrePistes();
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
