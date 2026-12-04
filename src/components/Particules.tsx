/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PARTICULES — Version 0.25.0 : la gerbe de particules autour de l'avatar, quand on monte d'un
 * niveau (§EXPERIENCE).
 *
 * Inspirée de mon moteur de particules du projet edq-webapp (Three.js) : les particules partent du
 * contour de l'élément, selon sa normale, avec une vitesse, un écart, une durée de vie et une
 * répartition de tailles tirés au hasard ; les plus grosses sont rares et brillent. Ici, un simple
 * canvas 2D suffit (quelques centaines de points, une seconde et demie) : pas de bibliothèque de 3D
 * à charger. Le canvas couvre l'écran, ne capte aucun clic, et disparaît à la fin.
 *
 * Si le poste demande moins d'animations (réglage d'accessibilité du système), un simple halo
 * remplace la gerbe.
 */

interface Particule {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vie: number;
  usure: number;
  taille: number;
  couleur: string;
  etoile: boolean;
  phase: number;
}

/**
 * Des teintes de la marque : bleu France et ses clairs, une pointe d'or et de rouge Marianne. Le
 * thème clair n'a ni blanc ni bleu très pâle (invisibles sur la page) ; le sombre, pas de bleu
 * France foncé (invisible sur le fond).
 */
const PALETTES: Record<"clair" | "sombre", [string, number][]> = {
  clair: [["#000091", 26], ["#6a6af4", 24], ["#313178", 10], ["#8585f6", 12], ["#f3b824", 14], ["#e1000f", 6], ["#ffca00", 8]],
  sombre: [["#8585f6", 24], ["#6a6af4", 20], ["#cacafb", 14], ["#ffca00", 14], ["#fcc63a", 10], ["#ff6f4c", 6], ["#ffffff", 12]],
};

function couleurAuHasard(theme: "clair" | "sombre"): string {
  const p = PALETTES[theme];
  let r = Math.random() * p.reduce((a, [, w]) => a + w, 0);
  for (const [c, w] of p) {
    r -= w;
    if (r <= 0) return c;
  }
  return p[0][0];
}

/** Répartition des tailles (en pixels) : beaucoup de petites, quelques grosses qui brillent. */
function tailleAuHasard(): number {
  const r = Math.random();
  if (r < 0.68) return 1.2 + Math.random() * 1.8;
  if (r < 0.94) return 3 + Math.random() * 2;
  return 5 + Math.random() * 1.8;
}

/** Une pastille floue par couleur, dessinée une fois (bien plus rapide qu'un flou à chaque image). */
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(couleur: string): HTMLCanvasElement {
  let s = sprites.get(couleur);
  if (s) return s;
  s = document.createElement("canvas");
  s.width = s.height = 64;
  const c = s.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, couleur);
  g.addColorStop(0.35, couleur);
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  sprites.set(couleur, s);
  return s;
}

const reduit = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Le halo des postes qui demandent moins d'animations. */
function halo(el: Element) {
  const r = el.getBoundingClientRect();
  const h = document.createElement("span");
  h.className = "halo-niveau";
  h.setAttribute("aria-hidden", "true");
  const t = Math.max(r.width, r.height) + 16;
  Object.assign(h.style, { left: `${r.left + r.width / 2 - t / 2}px`, top: `${r.top + r.height / 2 - t / 2}px`, width: `${t}px`, height: `${t}px` });
  document.body.appendChild(h);
  window.setTimeout(() => h.remove(), 1600);
}

/**
 * §PARTICULES-LANCER — Une gerbe autour d'un élément (l'avatar). `intensite` multiplie le nombre de
 * particules (1 par défaut ; la surprise cachée en lance un peu moins).
 */
export function lancerParticules(el: Element | null, intensite = 1) {
  if (!el) return;
  el.classList.remove("est-celebre");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("est-celebre");
  window.setTimeout(() => el.classList.remove("est-celebre"), 900);
  if (reduit()) return halo(el);

  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const rayon = Math.max(rect.width, rect.height) / 2;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const toile = document.createElement("canvas");
  toile.className = "toile-particules";
  toile.setAttribute("aria-hidden", "true");
  toile.width = Math.round(window.innerWidth * ratio);
  toile.height = Math.round(window.innerHeight * ratio);
  document.body.appendChild(toile);
  const ctx = toile.getContext("2d");
  if (!ctx) return toile.remove();
  ctx.scale(ratio, ratio);

  const theme = document.documentElement.getAttribute("data-fr-theme") === "dark" ? "sombre" : "clair";
  const particules: Particule[] = [];
  const n = Math.round(110 * intensite);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const vitesse = 1.6 + Math.random() * 4.6;
    particules.push({
      x: cx + Math.cos(a) * rayon,
      y: cy + Math.sin(a) * rayon,
      vx: Math.cos(a) * vitesse + (Math.random() - 0.5) * 1.2,
      vy: Math.sin(a) * vitesse + (Math.random() - 0.5) * 1.2,
      vie: 1,
      usure: 0.011 + Math.random() * 0.016,
      taille: tailleAuHasard(),
      couleur: couleurAuHasard(theme),
      etoile: Math.random() < 0.12,
      phase: Math.random() * Math.PI * 2,
    });
  }

  let precedent = performance.now();
  const debut = precedent;
  const image = (t: number) => {
    // Le pas de temps suit l'écran (60 ou 120 images par seconde) : même durée partout.
    const dt = Math.min(3, (t - precedent) / 16.67);
    precedent = t;
    ctx.clearRect(0, 0, toile.width, toile.height);

    // L'onde : un anneau qui s'élargit et s'efface pendant la première demi-seconde.
    const onde = (t - debut) / 520;
    if (onde < 1) {
      ctx.globalAlpha = (1 - onde) * 0.55;
      ctx.strokeStyle = theme === "sombre" ? "#8585f6" : "#6a6af4";
      ctx.lineWidth = 2.5 * (1 - onde) + 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rayon + 6 + onde * 46, 0, Math.PI * 2);
      ctx.stroke();
    }

    let vivantes = 0;
    for (const p of particules) {
      if (p.vie <= 0) continue;
      p.vx *= Math.pow(0.955, dt);
      p.vy = p.vy * Math.pow(0.955, dt) + 0.045 * dt; // une légère retombée, comme des étincelles
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vie -= p.usure * dt;
      if (p.vie <= 0) continue;
      vivantes++;
      const alpha = Math.min(1, p.vie * 1.6);
      if (p.etoile) {
        const scintille = 0.6 + 0.4 * Math.sin(t / 70 + p.phase);
        const s = (p.taille + 3) * scintille;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.couleur;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t / 400 + p.phase);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const r = k % 2 ? s * 0.28 : s;
          const ang = (k * Math.PI) / 4;
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const d = p.taille * 3.2 * (0.6 + 0.4 * p.vie);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite(p.couleur), p.x - d / 2, p.y - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1;
    if (vivantes && t - debut < 3000) requestAnimationFrame(image);
    else toile.remove();
  };
  requestAnimationFrame(image);
}
