/*
 * Pilotage DPM — conçu et développé par Clément Gagnot.
 *
 * §GLISSER-MATIERE — 0.81.0 (souhait de Clément) : glisser un champ sur la page à la souris, sans le
 * glisser-déposer du navigateur (qui, dans le logiciel, ne montrait rien sous la souris et laissait le
 * curseur en « saisie »). Je fabrique moi-même ce qu'on tient : une copie du champ qui suit vraiment la
 * souris, une main qui tient, un trait qui montre où le champ va se poser.
 *
 * Les matières (idée de Clément) : un champ est souple, comme une gelée. Pris, il se soulève et
 * s'étire un peu dans le sens du geste, avec un rien de retard élastique ; posé, il rebondit
 * doucement avant de s'immobiliser. Si Windows (ou le navigateur) demande de réduire les
 * animations, rien de tout cela : la copie suit la souris, et le champ se pose sans rebond.
 */
import type { Editor } from "@tiptap/core";
import { champIci } from "./noeudChamp";

export interface Prise {
  /** L'élément qu'on a saisi (le champ du bandeau, de la palette, ou de la page). */
  source: HTMLElement;
  /** Ce qui se pose : du HTML, comme un collage… */
  html?: string;
  /** …ou un nœud de la page, qu'on déplace (sa position dans le document). */
  deplacer?: { editeur: Editor; pos: number };
  /** Ce qu'on voit sous la souris (sinon, une copie de la source). */
  apercu?: string;
}

/** Les animations sont-elles à réduire (réglage de Windows « Afficher les animations », relayé par la page) ? */
export const animationsReduites = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** L'éditeur sous la souris, s'il y en a un, et la position du document à cet endroit. */
function cibleSous(x: number, y: number): { editeur: Editor; pos: number } | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const pm = (el as HTMLElement).closest?.(".ProseMirror") as (HTMLElement & { editor?: Editor }) | null;
    if (pm?.editor && pm.editor.isEditable) {
      const pos = pm.editor.view.posAtCoords({ left: x, top: y })?.pos;
      return pos === undefined ? null : { editeur: pm.editor, pos };
    }
    if ((el as HTMLElement).classList?.contains("glisse")) continue;
  }
  return null;
}

/** Le geste commence vraiment après quelques pixels : un simple clic reste un clic. */
const SEUIL = 4;

/**
 * À appeler au « pointerdown » d'un élément qu'on peut glisser. Je ne bloque rien tant que la souris
 * n'a pas bougé : le clic (insérer au curseur, remplir le champ) garde son sens.
 */
export function prendreAuPointeur(e: { button: number; clientX: number; clientY: number; pointerId?: number }, prise: Prise): void {
  if (e.button !== 0) return;
  const x0 = e.clientX, y0 = e.clientY;
  const reduit = animationsReduites();
  let fantome: HTMLElement | null = null;
  let trait: HTMLElement | null = null;
  let cible: { editeur: Editor; pos: number } | null = null;
  // La position et la vitesse de la copie (ressort), et là où la souris l'emmène.
  let px = 0, py = 0, vx = 0, vy = 0, tx = 0, ty = 0, dx = 0, dy = 0;
  let image = 0;

  const commencer = () => {
    const r = prise.source.getBoundingClientRect();
    dx = x0 - r.left;
    dy = y0 - r.top;
    fantome = document.createElement("div");
    fantome.className = `glisse${reduit ? " glisse--sobre" : ""}`;
    fantome.setAttribute("aria-hidden", "true");
    if (prise.apercu) {
      fantome.innerHTML = prise.apercu;
      dx = Math.min(dx, 24);
      dy = 12;
    } else fantome.appendChild(prise.source.cloneNode(true));
    document.body.appendChild(fantome);
    trait = document.createElement("div");
    trait.className = "glisse-trait";
    trait.hidden = true;
    document.body.appendChild(trait);
    document.body.classList.add("glisse-en-cours");
    window.getSelection()?.removeAllRanges();
    px = tx = x0 - dx;
    py = ty = y0 - dy;
    const animer = () => {
      if (!fantome) return;
      if (reduit) {
        px = tx;
        py = ty;
      } else {
        // Un ressort amorti : la copie rattrape la souris avec un léger retard, sans osciller longtemps.
        vx = (vx + (tx - px) * 0.32) * 0.62;
        vy = (vy + (ty - py) * 0.32) * 0.62;
        px += vx;
        py += vy;
      }
      const v = Math.min(Math.hypot(vx, vy), 40);
      const penche = reduit ? 0 : Math.max(-9, Math.min(9, vx * 0.45));
      // La gelée s'étire dans le sens du geste et s'amincit d'autant.
      const etire = reduit ? 0 : v * 0.006;
      const angle = Math.atan2(vy, vx);
      fantome.style.transform =
        `translate3d(${px}px, ${py}px, 0) rotate(${penche}deg)` +
        (etire ? ` rotate(${angle}rad) scale(${1 + etire}, ${1 - etire * 0.7}) rotate(${-angle}rad)` : "");
      image = requestAnimationFrame(animer);
    };
    animer();
  };

  const montrerTrait = () => {
    if (!trait) return;
    if (!cible || (prise.deplacer && (cible.pos === prise.deplacer.pos || cible.pos === prise.deplacer.pos + 1))) {
      trait.hidden = true;
      return;
    }
    try {
      const c = cible.editeur.view.coordsAtPos(cible.pos);
      trait.hidden = false;
      trait.style.transform = `translate3d(${c.left - 1}px, ${c.top}px, 0)`;
      trait.style.height = `${Math.max(14, c.bottom - c.top)}px`;
    } catch {
      trait.hidden = true;
    }
  };

  const bouger = (m: PointerEvent) => {
    if (!fantome) {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) < SEUIL) return;
      commencer();
    }
    m.preventDefault();
    tx = m.clientX - dx;
    ty = m.clientY - dy;
    cible = cibleSous(m.clientX, m.clientY);
    montrerTrait();
  };

  const finir = (poser: boolean) => {
    window.removeEventListener("pointermove", bouger);
    window.removeEventListener("pointerup", lacher);
    window.removeEventListener("pointercancel", annuler);
    window.removeEventListener("keydown", echap, true);
    if (!fantome) return;
    // Le clic qui suit un geste (souris lâchée sur la source) ne doit pas compter comme un clic.
    const bloquer = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", bloquer, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", bloquer, { capture: true }), 0);
    cancelAnimationFrame(image);
    document.body.classList.remove("glisse-en-cours");
    trait?.remove();
    const f = fantome;
    fantome = null;
    let pose: { editeur: Editor; pos: number } | null = null;
    if (poser && cible) pose = deposer(prise, cible);
    // La copie rejoint l'endroit où le champ s'est posé (ou revient d'où elle venait), et s'efface.
    let arrivee: { left: number; top: number } | null = null;
    try {
      arrivee = pose ? pose.editeur.view.coordsAtPos(pose.pos) : prise.source.getBoundingClientRect();
    } catch {
      arrivee = null;
    }
    if (reduit || !arrivee) {
      f.remove();
    } else {
      f.classList.add(pose ? "glisse--pose" : "glisse--retour");
      f.style.transform = `translate3d(${arrivee.left}px, ${arrivee.top}px, 0) scale(${pose ? 0.96 : 1})`;
      window.setTimeout(() => f.remove(), 220);
    }
    if (pose && !reduit) rebondir(pose.editeur, pose.pos);
  };
  const lacher = () => finir(true);
  const annuler = () => finir(false);
  const echap = (k: KeyboardEvent) => {
    if (k.key === "Escape" && fantome) {
      k.preventDefault();
      k.stopPropagation();
      cible = null;
      finir(false);
    }
  };
  window.addEventListener("pointermove", bouger);
  window.addEventListener("pointerup", lacher);
  window.addEventListener("pointercancel", annuler);
  window.addEventListener("keydown", echap, true);
}

/** Poser ce qu'on tient à cet endroit du document. Rend la position du champ posé. */
function deposer(prise: Prise, cible: { editeur: Editor; pos: number }): { editeur: Editor; pos: number } | null {
  const { editeur, pos } = cible;
  if (prise.deplacer) {
    const { editeur: origine, pos: p0 } = prise.deplacer;
    if (origine !== editeur) return null;
    const noeud = editeur.state.doc.nodeAt(p0);
    if (!noeud || pos === p0 || pos === p0 + 1) return null;
    const tr = editeur.state.tr.insert(pos, noeud);
    const ancien = tr.mapping.map(p0, 1);
    tr.delete(ancien, ancien + noeud.nodeSize);
    editeur.view.dispatch(tr.scrollIntoView());
    editeur.commands.focus();
    return { editeur, pos: pos > p0 ? pos - noeud.nodeSize : pos };
  }
  if (!prise.html) return null;
  // 0.93.0 (§CHAMP-POLICE) : un champ seul prend la police et la taille du texte où on le pose.
  const seul = /^<span data-champ="([^"]*)">[^<]*<\/span>$/.exec(prise.html);
  const jeton = seul?.[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  editeur.chain().focus().insertContentAt(pos, jeton !== undefined ? champIci(editeur, jeton, pos) : prise.html).run();
  return { editeur, pos };
}

/** Le champ posé rebondit doucement (une gelée qu'on vient de poser). */
function rebondir(editeur: Editor, pos: number) {
  const el = editeur.view.nodeDOM(pos);
  if (!(el instanceof HTMLElement)) return;
  el.classList.remove("vient-de-poser");
  void el.offsetWidth;
  el.classList.add("vient-de-poser");
  window.setTimeout(() => el.classList.remove("vient-de-poser"), 650);
}

/** L'aperçu d'un champ sous la souris : la même étiquette que dans la page. */
export function apercuChamp(texte: string, sorte = "aRemplir"): string {
  const t = texte.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<span class="etiquette-champ etiquette-champ--${sorte}"><span class="etiquette-champ__corps">${t}</span></span>`;
}
