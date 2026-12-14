/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-NOEUD — Version 0.50.0 : le champ d'un courrier (« «Formule d'appel» », un accord…),
 * commun aux deux éditeurs.
 *
 * Né dans Courriers (§COURRIERS-EDITEUR-CHAMP), il vit désormais ici pour que les documents de
 * « Rédiger » le connaissent aussi (étape a de la fusion des deux outils) : même nœud, mêmes
 * règles de saisie et de collage, même texte une fois copié. Chaque éditeur lui ajoute son
 * étiquette à l'écran (VueChamp).
 */
import { InputRule, Node, PasteRule } from "@tiptap/core";
import { lireJeton } from "./publipostage";

const MOTIFS_SAISIE = [/«([^«»\n]{1,80})»$/, /<<([^<>\n]{1,80})>>$/, /\{([^{}\n]{1,80})\}$/];
const MOTIFS_COLLAGE = [/«([^«»\n]{1,80})»/g, /<<([^<>\n]{1,80})>>/g, /\{([^{}\n]{1,80})\}/g];

/** Une accolade n'a pas l'usage d'un guillemet : « {texte} » n'est un champ que s'il est connu, ou un accord. */
const champAccepte = (interieur: string, motif: RegExp) => {
  const j = lireJeton(interieur);
  if (j.sorte === "texte") return false;
  if (motif.source.startsWith("\\{")) return j.sorte === "champ" || j.sorte === "accord";
  return true;
};

/** Le nœud ProseMirror d'un champ : en ligne, atomique, déplaçable. */
export const NoeudChampBase = Node.create({
  name: "champ",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { jeton: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "span[data-champ]", getAttrs: (el) => ({ jeton: (el as HTMLElement).getAttribute("data-champ") ?? "" }) }];
  },
  renderHTML({ node }) {
    return ["span", { "data-champ": node.attrs.jeton }, `«${node.attrs.jeton}»`];
  },
  // Copié vers un autre logiciel, un champ garde ses chevrons : on le retrouve en le recollant.
  renderText({ node }) {
    return `«${node.attrs.jeton}»`;
  },
  addInputRules() {
    return MOTIFS_SAISIE.map(
      (find) =>
        new InputRule({
          find,
          handler: ({ state, range, match }) => {
            if (!champAccepte(match[1], find)) return null;
            state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: match[1] }));
          },
        }),
    );
  },
  addPasteRules() {
    return MOTIFS_COLLAGE.map(
      (find) =>
        new PasteRule({
          find,
          handler: ({ state, range, match }) => {
            if (!champAccepte(match[1], find)) return null;
            state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: match[1] }));
          },
        }),
    );
  },
});
