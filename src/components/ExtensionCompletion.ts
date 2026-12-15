/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COMPLETION-EDITEUR — La suite proposée par Albert, en gris après le curseur, dans les éditeurs (Rédiger,
 * Courriers). Tab la prend, Ctrl + → en prend un mot, Échap ou toute autre frappe la laisse.
 *
 * Elle ne paraît qu'au bout d'un paragraphe, après une courte pause (0,9 s), quand le logiciel le permet
 * (§POSTE-ALBERT-COMPLETION) ; une réponse arrivée après que le texte ou le curseur ont bougé est jetée.
 * Tab ne garde son rôle (retrait d'une liste) que lorsqu'aucune suite n'est affichée.
 */
import { Extension } from "@tiptap/core";
import type { Node as NoeudPM } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { premierMot } from "../lib/albertCompletion";
import { completionActive, demanderSuite, suiteAcceptee, suiteRefusee } from "../poste/completionAlbert";

interface Suite {
  suite: string;
  pos: number;
}

const CLE = new PluginKey<Suite | null>("completionAlbert");
const feuille = (n: NoeudPM) => (n.type.name === "champ" ? `«${String(n.attrs.jeton)}»` : "");

export function extensionCompletion() {
  let accepte = false;
  return Extension.create({
    name: "completionAlbert",
    addProseMirrorPlugins() {
      return [
        new Plugin<Suite | null>({
          key: CLE,
          state: {
            init: () => null,
            apply(tr, v) {
              const m = tr.getMeta(CLE) as Suite | null | undefined;
              if (m !== undefined) return m;
              return tr.docChanged || tr.selectionSet ? null : v;
            },
          },
          props: {
            decorations(state) {
              const v = CLE.getState(state);
              if (!v) return null;
              return DecorationSet.create(state.doc, [
                Decoration.widget(
                  v.pos,
                  () => {
                    const s = document.createElement("span");
                    s.className = "completion-fantome";
                    s.setAttribute("aria-hidden", "true");
                    s.textContent = v.suite;
                    const k = document.createElement("kbd");
                    k.textContent = "Tab";
                    s.appendChild(k);
                    return s;
                  },
                  { side: 1, key: `${v.pos}:${v.suite}` },
                ),
              ]);
            },
            handleKeyDown(view, e) {
              const v = CLE.getState(view.state);
              if (!v) return false;
              if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                accepte = true;
                suiteAcceptee();
                view.dispatch(view.state.tr.insertText(v.suite, v.pos).setMeta(CLE, null));
                return true;
              }
              if (e.key === "ArrowRight" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                accepte = true;
                suiteAcceptee();
                const mot = premierMot(v.suite);
                const reste = v.suite.slice(mot.length);
                view.dispatch(view.state.tr.insertText(mot, v.pos).setMeta(CLE, reste.trim() ? { suite: reste, pos: v.pos + mot.length } : null));
                return true;
              }
              if (e.key === "Escape") {
                suiteRefusee();
                view.dispatch(view.state.tr.setMeta(CLE, null));
                return true;
              }
              return false;
            },
          },
          view() {
            let minuteur = 0;
            return {
              update(vue, ancien) {
                if (vue.state.doc.eq(ancien.doc) && vue.state.selection.eq(ancien.selection)) return;
                // Une suite affichée, puis une autre frappe : elle n'a pas été prise.
                if (CLE.getState(ancien) && !CLE.getState(vue.state) && !accepte && !vue.state.doc.eq(ancien.doc)) suiteRefusee();
                accepte = false;
                window.clearTimeout(minuteur);
                if (CLE.getState(vue.state) || !completionActive() || !vue.editable || !vue.hasFocus()) return;
                const sel = vue.state.selection;
                if (!sel.empty || !sel.$from.parent.isTextblock) return;
                const $p = sel.$from;
                // Seulement au bout du paragraphe : au milieu d'un texte, une suite gênerait la lecture.
                if ($p.parent.textBetween($p.parentOffset, $p.parent.content.size, "", feuille).trim()) return;
                minuteur = window.setTimeout(() => {
                  const doc = vue.state.doc;
                  const pos = vue.state.selection.from;
                  const avant = doc.textBetween(Math.max(0, pos - 2500), pos, "\n", feuille);
                  void demanderSuite(avant).then((suite) => {
                    if (!suite || !vue.state.doc.eq(doc) || vue.state.selection.from !== pos || !vue.hasFocus()) return;
                    vue.dispatch(vue.state.tr.setMeta(CLE, { suite, pos }));
                  });
                }, 900);
              },
              destroy() {
                window.clearTimeout(minuteur);
              },
            };
          },
        }),
      ];
    },
  });
}
