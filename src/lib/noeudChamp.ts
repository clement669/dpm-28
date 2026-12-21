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
import { Editor, InputRule, JSONContent, Node, PasteRule } from "@tiptap/core";
import type { Mark } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { LigneRiche, lireJeton, lireTexteRiche, MOTIF_JETON, Segment } from "./publipostage";

const MOTIFS_SAISIE = [/«([^«»\n]{1,80})»$/, /<<([^<>\n]{1,80})>>$/, /\{([^{}\n]{1,80})\}$/];
/** 0.76.0 (§CHAMP-A-REMPLIR) : « [[date de naissance]] », tapé ou collé, devient un champ à remplir. */
const A_REMPLIR_SAISIE = /\[\[([^[\]\n]{1,60})\]\]$/;
const A_REMPLIR_COLLAGE = /\[\[([^[\]\n]{1,60})\]\]/g;
const MOTIFS_COLLAGE = [/«([^«»\n]{1,80})»/g, /<<([^<>\n]{1,80})>>/g, /\{([^{}\n]{1,80})\}/g];

/** Une accolade n'a pas l'usage d'un guillemet : « {texte} » n'est un champ que s'il est connu, ou un accord. */
const champAccepte = (interieur: string, motif: RegExp) => {
  const j = lireJeton(interieur);
  if (j.sorte === "texte") return false;
  if (motif.source.startsWith("\\{")) return j.sorte === "champ" || j.sorte === "accord";
  return true;
};

/**
 * §CHAMP-POLICE — 0.93.0 (souhait de Clément) : un champ posé prend la police, la taille, la couleur, le
 * gras… du texte où il arrive, comme une lettre qu'on tape. Avant, il naissait « nu » et retombait dans la
 * police du document au milieu d'une phrase en Arial 14. Le lien n'est pas repris : un champ n'en est pas un.
 * Sans « pos » : là où est le curseur (ou le début de la sélection qu'il remplace).
 */
export function marquesIci(state: EditorState, pos?: number): readonly Mark[] {
  let marques: readonly Mark[];
  if (pos !== undefined) {
    // Le texte qui commence là (ce qu'on vient de taper ou de coller), sinon celui d'avant.
    const apres = state.doc.nodeAt(pos);
    marques = apres?.isText ? apres.marks : state.doc.resolve(pos).marks();
  }
  else if (!state.selection.empty) marques = state.doc.nodeAt(state.selection.from)?.marks ?? state.selection.$from.marks();
  else marques = state.storedMarks ?? state.selection.$from.marks();
  return marques.filter((m) => m.type.name !== "link");
}

/** Le champ à insérer (pour insertContent), habillé comme le texte qui l'entoure. */
export function champIci(editeur: Editor, jeton: string, pos?: number): JSONContent {
  const marks = marquesIci(editeur.state, pos).map((m) => m.toJSON() as { type: string; attrs?: Record<string, unknown> });
  return { type: "champ", attrs: { jeton }, ...(marks.length ? { marks } : {}) };
}

/** Le nœud ProseMirror d'un champ : en ligne, atomique, déplaçable. */
export const NoeudChampBase = Node.create({
  name: "champ",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  // 0.81.0 : déplacé à la souris par sa vue (§GLISSER-MATIERE), plus par le glisser-déposer du navigateur.
  draggable: false,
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
    return [
      ...MOTIFS_SAISIE.map(
        (find) =>
          new InputRule({
            find,
            handler: ({ state, range, match }) => {
              if (!champAccepte(match[1], find)) return null;
              state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: match[1] }, null, marquesIci(state, range.from)));
            },
          }),
      ),
      new InputRule({ find: A_REMPLIR_SAISIE, handler: ({ state, range, match }) => void state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: `?${match[1].trim()}` }, null, marquesIci(state, range.from))) }),
    ];
  },
  addPasteRules() {
    return [
      ...MOTIFS_COLLAGE.map(
        (find) =>
          new PasteRule({
            find,
            handler: ({ state, range, match }) => {
              if (!champAccepte(match[1], find)) return null;
              state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: match[1] }, null, marquesIci(state, range.from)));
            },
          }),
      ),
      new PasteRule({ find: A_REMPLIR_COLLAGE, handler: ({ state, range, match }) => void state.tr.replaceWith(range.from, range.to, this.type.create({ jeton: `?${match[1].trim()}` }, null, marquesIci(state, range.from))) }),
    ];
  },
});

/**
 * §COURRIERS-EDITEUR-CONVERSION — Du format rangé (§COURRIERS-FORMAT) au document ProseMirror, et
 * retour. Les lignes à puce consécutives forment une liste ; une ligne vide reste un paragraphe vide.
 */
export function versDocument(texte: string, uneLigne = false): JSONContent {
  const lignes = uneLigne ? [{ puce: false, segments: lireTexteRiche(texte).flatMap((l) => l.segments) }] : lireTexteRiche(texte);
  const enLigne = (segments: Segment[]): JSONContent[] =>
    segments.flatMap((s) => {
      const marks = [s.gras && { type: "bold" }, s.italique && { type: "italic" }, s.souligne && { type: "underline" }].filter(Boolean) as { type: string }[];
      const r: JSONContent[] = [];
      let dernier = 0;
      for (const m of s.texte.matchAll(MOTIF_JETON)) {
        const j = lireJeton(m[1] ?? m[2]);
        if (j.sorte === "texte") continue;
        if (m.index! > dernier) r.push({ type: "text", text: s.texte.slice(dernier, m.index), marks });
        r.push({ type: "champ", attrs: { jeton: m[1] ?? m[2] }, marks });
        dernier = m.index! + m[0].length;
      }
      if (dernier < s.texte.length) r.push({ type: "text", text: s.texte.slice(dernier), marks });
      return r;
    });
  const paragraphe = (l: LigneRiche): JSONContent => {
    const contenu = enLigne(l.segments);
    return contenu.length ? { type: "paragraph", content: contenu } : { type: "paragraph" };
  };
  const contenu: JSONContent[] = [];
  for (const l of lignes) {
    if (l.puce) {
      const dernier = contenu[contenu.length - 1];
      const element = { type: "listItem", content: [paragraphe(l)] };
      if (dernier?.type === "bulletList") dernier.content!.push(element);
      else contenu.push({ type: "bulletList", content: [element] });
    } else contenu.push(paragraphe(l));
  }
  return { type: "doc", content: contenu.length ? contenu : [{ type: "paragraph" }] };
}
