/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-EDITEUR — Version 0.104.0 : le texte d'un courriel. Le même moteur que Rédiger, avec son correcteur et la
 * complétion d'Albert, mais seulement ce qui voyage bien par courriel : gras, listes, liens, images collées et
 * tableaux. Un tableau copié d'Excel garde ses cases, ses couleurs de fond et ses alignements.
 */
import { Extension, Node } from "@tiptap/core";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { BulleFlottante } from "../../components/BulleFlottante";
import { Ancre, BulleCorrection, useCorrecteur } from "../../components/Correcteur";
import { extensionCompletion } from "../../components/ExtensionCompletion";
import { appliquerSoulignes, extensionCorrecteur, Souligne, texteDuDocument, versSoulignes } from "../../components/ExtensionCorrecteur";
import { corriger } from "../../lib/correcteur";

/** Une image collée : dans le document sous forme de données, sortie en pièce « dans le texte » à l'envoi. */
const ImageCollee = Node.create({
  name: "image",
  group: "inline",
  inline: true,
  draggable: true,
  addAttributes: () => ({ src: { default: "" }, alt: { default: "" }, width: { default: null } }),
  // Une image distante ne s'importe pas : l'afficher préviendrait son auteur.
  parseHTML: () => [{ tag: 'img[src^="data:image/"]' }],
  renderHTML: ({ HTMLAttributes }) => ["img", { ...HTMLAttributes, style: "max-width:100%;height:auto" }],
});

/** Les bordures et les couleurs sont écrites dans chaque case : un courriel n'emporte pas de feuille de style. */
const casier = (tete: boolean) => ({
  style: {
    default: null,
    parseHTML: (e: HTMLElement) => {
      const couleur = e.style.backgroundColor || e.getAttribute("bgcolor");
      const garde = [couleur ? `background-color:${couleur}` : "", e.style.color || couleur ? `color:${e.style.color || "#161616"}` : "", e.style.textAlign || e.getAttribute("align") ? `text-align:${e.style.textAlign || e.getAttribute("align")}` : ""].filter((x) => x && !/url\(|expression/i.test(x));
      return garde.join(";") || null;
    },
    renderHTML: (a: Record<string, unknown>) => ({ style: `border:1px solid #929292;padding:3pt 6pt;vertical-align:top${tete ? ";font-weight:bold;text-align:left" : ""}${a.style ? `;${String(a.style)}` : ""}` }),
  },
});
const Tableau = Table.extend({ renderHTML: () => ["table", { cellspacing: "0", cellpadding: "0", style: "border-collapse:collapse" }, ["tbody", 0]] });
const Case = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...casier(false) }; } });
const CaseTete = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...casier(true) }; } });

const LARGEUR_IMAGE = 640;
async function inserer(editor: Editor, f: File) {
  const src = await new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(r.error);
    r.readAsDataURL(f);
  });
  const i = new Image();
  i.src = src;
  await i.decode();
  if (!editor.isDestroyed) editor.chain().focus().insertContent({ type: "image", attrs: { src, alt: "Image collée", width: Math.min(i.naturalWidth, LARGEUR_IMAGE) } }).run();
}

interface Props {
  html: string;
  /** Change quand le texte vient d'ailleurs que du clavier : l'éditeur le recharge. */
  tirage: number;
  onChange: (html: string) => void;
  /** Des fichiers collés qui ne sont pas des images du texte. */
  onFichiers: (l: File[]) => void;
  onEditeur: (e: Editor | null) => void;
  autoFocus: boolean;
}

export function EditeurMail({ html, tirage, onChange, onFichiers, onEditeur, autoFocus }: Props) {
  const correcteur = useCorrecteur();
  const [bulle, setBulle] = useState<{ ici: Souligne[]; ancre: Ancre } | null>(null);
  const [relire, setRelire] = useState(0);
  const suite = useRef({ onChange, onFichiers });
  suite.current = { onChange, onFichiers };
  const surClic = useRef<((ici: Souligne[], view: Editor["view"]) => void) | null>(null);
  surClic.current = (ici, view) => {
    if (!ici.length) return setBulle(null);
    const debut = view.coordsAtPos(ici[0].de);
    const fin = view.coordsAtPos(ici[0].a);
    setBulle({ ici, ancre: { gauche: debut.left, haut: debut.top, bas: Math.max(debut.bottom, fin.bottom) } });
  };
  const extensions = useMemo(
    () => [
      StarterKit.configure({ heading: false, codeBlock: false, code: false, horizontalRule: false, link: { openOnClick: false, defaultProtocol: "https" }, trailingNode: false }),
      ImageCollee, Tableau.configure({ resizable: false }), TableRow, Case, CaseTete,
      Placeholder.configure({ placeholder: "Écrivez votre message…" }),
      extensionCorrecteur(surClic),
      extensionCompletion(),
      // Ctrl+Entrée envoie : je le laisse au message, au lieu d'un saut de ligne.
      Extension.create({ name: "envoi", priority: 1000, addKeyboardShortcuts: () => ({ "Mod-Enter": () => true }) }),
    ],
    [],
  );
  const editor = useEditor({
    extensions,
    content: html,
    autofocus: autoFocus ? "start" : false,
    // Le correcteur de l'outil souligne déjà : pas de second trait rouge.
    editorProps: {
      attributes: { "aria-label": "Texte du message", "aria-multiline": "true", role: "textbox", spellcheck: "false" },
      handlePaste: (_, e) => {
        const fichiers = [...(e.clipboardData?.files ?? [])];
        // Excel et Word joignent une photo de ce qu'on copie : le texte et le tableau valent mieux.
        if (!fichiers.length || e.clipboardData?.getData("text/html").includes("<table") || e.clipboardData?.getData("text/plain").trim()) return false;
        const images = fichiers.filter((f) => /^image\/(png|jpe?g|gif|webp)$/.test(f.type));
        for (const f of images) void inserer(ici.current!, f).catch(() => suite.current.onFichiers([f]));
        const reste = fichiers.filter((f) => !images.includes(f));
        if (reste.length) suite.current.onFichiers(reste);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      suite.current.onChange(e.isEmpty ? "" : e.getHTML());
      setRelire((n) => n + 1);
    },
  });
  const ici = useRef<Editor | null>(null);
  ici.current = editor;
  useEffect(() => {
    onEditeur(editor);
    return () => onEditeur(null);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  const vu = useRef(tirage);
  useEffect(() => {
    if (!editor || vu.current === tirage) return;
    vu.current = tirage;
    // Le curseur garde sa place : ce qui s'ajoute (le message d'origine) vient à la suite.
    const ou = editor.state.selection.from;
    editor.commands.setContent(html, { emitUpdate: false });
    editor.commands.setTextSelection(Math.min(ou, editor.state.doc.content.size));
    setRelire((n) => n + 1);
  }, [tirage, editor]); // eslint-disable-line react-hooks/exhaustive-deps

  // §MAIL-EDITEUR-CORRECTEUR — Le correcteur de l'outil : orthographe, grammaire, charte et relecture d'Albert.
  const actif = correcteur.reglages.actif;
  useEffect(() => {
    if (!editor) return;
    if (!actif) return appliquerSoulignes(editor.view, []);
    let vivant = true;
    const t = window.setTimeout(() => {
      const doc = editor.state.doc;
      const texte = texteDuDocument(doc, (j) => j);
      void corriger(texte.texte, { profil: "document" }).then((r) => {
        if (vivant && !editor.isDestroyed && editor.state.doc.eq(doc)) appliquerSoulignes(editor.view, versSoulignes(texte, correcteur.filtrer(r)));
      });
    }, 600);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
  }, [editor, relire, actif, correcteur.version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="ecrire-texte">
      <EditorContent editor={editor} />
      {bulle && editor && (
        <BulleCorrection
          remarques={bulle.ici.map((x) => x.r)} ancre={bulle.ancre} texte={texteDuDocument(editor.state.doc, (j) => j).texte} onFermer={() => setBulle(null)}
          onAppliquer={(r, par) => {
            const s = bulle.ici.find((x) => x.r === r);
            if (s) {
              editor.view.dispatch(editor.state.tr.insertText(par, s.de, s.a));
              editor.view.focus();
            }
            setBulle(null);
          }}
        />
      )}
    </div>
  );
}

/** La mise en forme, en une rangée de boutons ; les gestes d'un tableau n'apparaissent que dans un tableau. */
export function OutilsTexte({ editor }: { editor: Editor }) {
  const [lien, setLien] = useState<{ ancre: HTMLElement; url: string } | null>(null);
  const e = useEditorState({
    editor,
    selector: ({ editor: x }) => ({ gras: x.isActive("bold"), italique: x.isActive("italic"), souligne: x.isActive("underline"), puces: x.isActive("bulletList"), numeros: x.isActive("orderedList"), citation: x.isActive("blockquote"), lien: String(x.getAttributes("link").href ?? ""), tableau: x.isActive("table") }),
  });
  const c = () => editor.chain().focus();
  const boutons: [string, string, boolean, (el: HTMLElement) => void][] = [
    ["Gras (Ctrl B)", "fr-icon-bold", e.gras, () => c().toggleBold().run()],
    ["Italique (Ctrl I)", "fr-icon-italic", e.italique, () => c().toggleItalic().run()],
    ["Souligné (Ctrl U)", "fr-icon-underline", e.souligne, () => c().toggleUnderline().run()],
    ["Liste à puces", "fr-icon-list-unordered", e.puces, () => c().toggleBulletList().run()],
    ["Liste numérotée", "fr-icon-list-ordered", e.numeros, () => c().toggleOrderedList().run()],
    ["Lien", "fr-icon-link", Boolean(e.lien), (el) => setLien({ ancre: el, url: e.lien })],
    ["Tableau", "fr-icon-table-2", e.tableau, () => !e.tableau && c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()],
    ["Effacer la mise en forme", "fr-icon-format-clear", false, () => c().unsetAllMarks().clearNodes().run()],
  ];
  const poserLien = (url: string) => {
    const u = url.trim();
    const href = /^[^\s@/]+@[^\s@/]+$/.test(u) ? `mailto:${u}` : /^(https?:|mailto:|tel:)/i.test(u) ? u : `https://${u}`;
    setLien(null);
    if (!u) c().extendMarkRange("link").unsetLink().run();
    else if (editor.state.selection.empty && !e.lien) c().insertContent({ type: "text", text: u, marks: [{ type: "link", attrs: { href } }] }).run();
    else c().extendMarkRange("link").setLink({ href }).run();
  };
  return (
    <div className="ecrire-outils" role="toolbar" aria-label="Mise en forme">
      {boutons.map(([titre, icone, actif, faire]) => (
        <button key={titre} type="button" className={`${icone} fr-icon--sm`} title={titre} aria-label={titre} aria-pressed={actif} onMouseDown={(x) => x.preventDefault()} onClick={(x) => faire(x.currentTarget)} />
      ))}
      {e.tableau && (
        <span className="ecrire-outils__tableau">
          <button type="button" onMouseDown={(x) => x.preventDefault()} onClick={() => c().addRowAfter().run()}>+ ligne</button>
          <button type="button" onMouseDown={(x) => x.preventDefault()} onClick={() => c().addColumnAfter().run()}>+ colonne</button>
          <button type="button" onMouseDown={(x) => x.preventDefault()} onClick={() => c().deleteRow().run()}>− ligne</button>
          <button type="button" onMouseDown={(x) => x.preventDefault()} onClick={() => c().deleteColumn().run()}>− colonne</button>
          <button type="button" onMouseDown={(x) => x.preventDefault()} onClick={() => c().deleteTable().run()}>Supprimer le tableau</button>
        </span>
      )}
      {lien && (
        <BulleFlottante ancre={lien.ancre} titre="Lien" onFermer={() => setLien(null)}>
          <form className="ecrire-lien" onSubmit={(x) => { x.preventDefault(); poserLien(String(new FormData(x.currentTarget).get("url") ?? "")); }}>
            <label className="fr-label" htmlFor="ecrire-lien">Adresse de la page ou du destinataire</label>
            <input id="ecrire-lien" name="url" className="fr-input" autoFocus defaultValue={lien.url} />
            <span>
              {lien.url && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => poserLien("")}>Retirer le lien</button>}
              <button type="submit" className="fr-btn fr-btn--sm">Valider</button>
            </span>
          </form>
        </BulleFlottante>
      )}
    </div>
  );
}
