/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR-EXTENSION — Les soulignements dans l'éditeur des courriers (ProseMirror).
 *
 * Les remarques sont des décorations : elles ne touchent jamais au texte, suivent les
 * modifications (elles glissent avec le texte en attendant la relecture suivante) et disparaissent
 * de l'enregistrement. Un clic sur un mot souligné prévient l'éditeur, qui ouvre la bulle.
 */
import { Extension } from "@tiptap/core";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, EditorView } from "@tiptap/pm/view";
import { aspect, Morceau, TexteEditeur, texteDepuisBlocs } from "../lib/correcteur";
import { Remarque } from "../lib/redaction";

export interface Souligne {
  de: number;
  a: number;
  r: Remarque;
}

interface Etat {
  decorations: DecorationSet;
  soulignes: Souligne[];
}

export const cleCorrecteur = new PluginKey<Etat>("correcteur");

function construire(doc: NoeudPM, soulignes: Souligne[]): Etat {
  const decorations = soulignes.map((s) => Decoration.inline(s.de, s.a, { class: `cor cor--${aspect(s.r.famille)}`, "data-cor-regle": s.r.regle }));
  return { decorations: DecorationSet.create(doc, decorations), soulignes };
}

/** Le texte du document, avec les champs remplacés par leur exemple (§CORRECTEUR-EDITEUR). */
export function texteDuDocument(doc: NoeudPM, exempleDe: (jeton: string) => string): TexteEditeur {
  const blocs: { debut: number; morceaux: Morceau[] }[] = [];
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    const morceaux: Morceau[] = [];
    n.forEach((enfant) => {
      if (enfant.isText) morceaux.push({ texte: enfant.text ?? "" });
      else if (enfant.type.name === "champ") morceaux.push({ champ: String(enfant.attrs.jeton ?? ""), exemple: exempleDe(String(enfant.attrs.jeton ?? "")) });
      else morceaux.push({ champ: "", exemple: " " });
    });
    blocs.push({ debut: pos + 1, morceaux });
    return false;
  });
  return texteDepuisBlocs(blocs);
}

/** Les remarques, ramenées aux positions du document ; rien dans un champ. */
export function versSoulignes(t: TexteEditeur, remarques: Remarque[]): Souligne[] {
  return remarques
    .filter((r) => !t.dansChamp(r.debut, r.fin))
    .map((r) => ({ de: t.versPosition(r.debut), a: t.versPosition(r.fin - 1) + 1, r }))
    .filter((s) => s.a > s.de);
}

export function appliquerSoulignes(view: EditorView, soulignes: Souligne[]) {
  view.dispatch(view.state.tr.setMeta(cleCorrecteur, soulignes).setMeta("addToHistory", false));
}

export function extensionCorrecteur(surClic: { current: ((ici: Souligne[], view: EditorView) => void) | null }) {
  return Extension.create({
    name: "correcteur",
    addProseMirrorPlugins() {
      return [
        new Plugin<Etat>({
          key: cleCorrecteur,
          state: {
            init: (_, state) => construire(state.doc, []),
            apply(tr, v) {
              const meta = tr.getMeta(cleCorrecteur) as Souligne[] | undefined;
              if (meta) return construire(tr.doc, meta);
              if (!tr.docChanged) return v;
              const soulignes = v.soulignes
                .map((s) => ({ ...s, de: tr.mapping.map(s.de, 1), a: tr.mapping.map(s.a, -1) }))
                .filter((s) => s.a > s.de);
              return { decorations: v.decorations.map(tr.mapping, tr.doc), soulignes };
            },
          },
          props: {
            decorations: (state) => cleCorrecteur.getState(state)?.decorations,
            handleClick(view, pos) {
              const s = cleCorrecteur.getState(view.state);
              const ici = s?.soulignes.filter((x) => pos >= x.de && pos <= x.a) ?? [];
              surClic.current?.(ici, view);
              return false;
            },
            handleKeyDown(view, e) {
              if (e.key === "Escape") surClic.current?.([], view);
              if (/^(Arrow|Home|End)/.test(e.key)) {
                // Après le déplacement du curseur : on regarde s'il est dans un mot souligné.
                requestAnimationFrame(() => {
                  const s = cleCorrecteur.getState(view.state);
                  const { from, to } = view.state.selection;
                  const ici = from === to ? (s?.soulignes.filter((x) => from >= x.de && from <= x.a) ?? []) : [];
                  surClic.current?.(ici, view);
                });
              }
              return false;
            },
          },
        }),
      ];
    },
  });
}
