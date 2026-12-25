/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-TABLEAU — Version 0.117.0 : les tableaux de Rédiger, écrits à la main ou venus de « Calculer » : le schéma,
 * ce qu'une case retient de son allure, et le lien gardé avec un classeur. À part de ce qui lit les classeurs
 * (§TABLEAU-DEPUIS-CLASSEUR), pour qu'ouvrir un document ne charge pas le moteur du tableur.
 */
import { mergeAttributes } from "@tiptap/core";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import type { Noeud } from "./exportWord";

// ————— Le schéma
/** Les quatre bords d'une case, en CSS (« 1px solid #000091 ») ; un bord absent n'est pas tracé. */
export interface Traits {
  h?: string;
  b?: string;
  g?: string;
  d?: string;
}
/** Le trait d'un tableau écrit à la main : traits null, pour que les cases ajoutées l'aient aussi. */
export const TRAIT_SIMPLE = "1px solid #929292";
const COTES = [["h", "top"], ["d", "right"], ["b", "bottom"], ["g", "left"]] as const;
const TRAIT = /^\d+(\.\d+)?px (solid|dashed|dotted|double) #[0-9a-f]{6}$/i;
const COULEUR = /^#[0-9a-f]{6}$/i;

const enHexa = (c: string): string | null => {
  if (COULEUR.test(c)) return c;
  const m = /^rgba?\((\d+), ?(\d+), ?(\d+)(?:, ?([\d.]+))?\)$/.exec(c);
  return m && m[4] !== "0" ? `#${m.slice(1, 4).map((x) => Number(x).toString(16).padStart(2, "0")).join("")}` : null;
};
function traitsDe(el: HTMLElement): Traits | null {
  if (el.dataset.traits === "simple") return null;
  const r: Traits = {};
  for (const [k, cote] of COTES) {
    const l = parseFloat(el.style.getPropertyValue(`border-${cote}-width`));
    const g = el.style.getPropertyValue(`border-${cote}-style`);
    const c = enHexa(el.style.getPropertyValue(`border-${cote}-color`)) ?? "#000000";
    if (l > 0 && /solid|dashed|dotted|double/.test(g)) r[k] = `${Math.max(1, Math.round(l * (/pt$/.test(el.style.getPropertyValue(`border-${cote}-width`)) ? 4 / 3 : 1)))}px ${g} ${c}`;
  }
  return Object.keys(r).length || el.style.borderStyle === "none" ? r : null;
}
const attributsCase = {
  fond: { default: null, parseHTML: (el: HTMLElement) => enHexa(el.style.backgroundColor), renderHTML: (a: Record<string, unknown>) => (COULEUR.test(String(a.fond)) ? { style: `background-color: ${a.fond}` } : {}) },
  traits: {
    default: null,
    parseHTML: traitsDe,
    renderHTML: (a: Record<string, unknown>) => {
      const t = a.traits as Traits | null;
      if (!t) return { "data-traits": "simple", style: `border: ${TRAIT_SIMPLE}` };
      return { style: `border-style: none; ${COTES.flatMap(([k, c]) => (TRAIT.test(t[k] ?? "") ? [`border-${c}: ${t[k]}`] : [])).join("; ")}` };
    },
  },
  haut: { default: null, parseHTML: (el: HTMLElement) => (/^(middle|bottom)$/.test(el.style.verticalAlign) ? el.style.verticalAlign : null), renderHTML: (a: Record<string, unknown>) => (a.haut === "middle" || a.haut === "bottom" ? { style: `vertical-align: ${a.haut}` } : {}) },
};
const CONTENU = "(paragraph | bulletList | orderedList)+";

/** Ce qu'un tableau retient du classeur d'où il vient. */
export interface LienTableau {
  /** Le classeur (sa ligne dans Grist) et son titre, pour le dire même s'il n'est plus là. */
  classeur: number;
  titre: string;
  /** La feuille, et la plage : par un nom caché du classeur, qui suit les lignes insérées, sinon par son adresse. */
  feuille: string;
  nom?: string;
  ref: string;
  /** La plage est un tableau du classeur : il peut grandir. */
  entier?: true;
  /** Les rabats repliés au moment d'insérer : leurs colonnes ne sont pas reprises. */
  plies?: string[];
  mode: "avis" | "auto";
}
export const lienDe = (attrs: Record<string, unknown> | undefined): LienTableau | null => {
  const l = attrs?.lien as LienTableau | null | undefined;
  return l && typeof l === "object" && Number(l.classeur) > 0 ? l : null;
};
const TableauEcrit = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      lien: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          try {
            return lienDe({ lien: JSON.parse(el.dataset.lien ?? "null") });
          } catch {
            return null;
          }
        },
        renderHTML: (a: Record<string, unknown>) => (a.lien ? { "data-lien": JSON.stringify(a.lien) } : {}),
      },
    };
  },
});
/** Les extensions du tableau, dont les colonnes se règlent à la souris. */
export const extensionsTableau = () => [
  TableauEcrit.configure({ resizable: true, cellMinWidth: 24, lastColumnResizable: false }),
  TableRow,
  TableCell.extend({ content: CONTENU, addAttributes() { return { ...this.parent?.(), ...attributsCase }; } }),
  TableHeader.extend({ content: CONTENU, addAttributes() { return { ...this.parent?.(), ...attributsCase }; }, renderHTML({ HTMLAttributes }) { return ["th", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]; } }),
];

/** Un tableau vide, écrit à la main. */
export function tableauVide(lignes: number, colonnes: number, largeur: number): Noeud {
  const l = Math.floor(largeur / colonnes);
  const une = (type: string): Noeud => ({ type, attrs: { colwidth: [l], ...(type === "tableHeader" ? { fond: "#e3e3fd" } : {}) }, content: [{ type: "paragraph" }] });
  return { type: "table", content: Array.from({ length: lignes }, (_, i) => ({ type: "tableRow", content: Array.from({ length: colonnes }, () => une(i ? "tableCell" : "tableHeader")) })) };
}
