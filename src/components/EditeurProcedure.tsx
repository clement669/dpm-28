/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES-EDITEUR — L'éditeur d'une procédure, à plusieurs en direct.
 *
 * Il relie l'éditeur (TipTap) au moteur (§COLLABORATION), et y ajoute ce qui rend le travail à
 * plusieurs lisible :
 *  - les curseurs des collègues, chacun de sa couleur, avec son prénom ;
 *  - la présence : qui a la procédure ouverte (une ligne par poste dans PresencesProcedures,
 *    rafraîchie tant que la page est ouverte, effacée à la sortie) ;
 *  - le paragraphe partagé : quand un collègue écrit dans le paragraphe où l'on vient d'écrire,
 *    les deux le voient, entouré, avec de quoi en parler. Les deux saisies sont gardées ;
 *  - la photo : le texte qui fait foi est recopié dans la ligne de la procédure de temps en temps,
 *    après un moment de calme, et en partant ; c'est elle que lisent la liste et la recherche.
 *
 * Le correcteur y travaille comme dans les courriers (profil « document »).
 */
import { Editor, Extension, JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { EditorState, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { nomAgent, trouverAgent } from "../lib/agents";
import { Collaboration, EtatCollaboration, greffonCollaboration, Reception } from "../lib/collaboration";
import { corriger } from "../lib/correcteur";
import { extensionsProcedure } from "../lib/editeurProcedure";
import { couleurCurseur, DOCUMENT_VIDE, Presence, presencesActives, Procedure, texteDuDocument, versLigneJournal, versPresence } from "../lib/procedures";
import { Remarque } from "../lib/redaction";
import { Ancre, BulleCorrection, useCorrecteur } from "./Correcteur";
import { appliquerSoulignes, extensionCorrecteur, Souligne, texteDuDocument as texteCorrecteur, versSoulignes } from "./ExtensionCorrecteur";

/** Une écriture de collègue dans le paragraphe où l'on vient soi-même d'écrire. */
export interface Partage {
  email: string;
  /** Début du paragraphe, pour en parler. */
  extrait: string;
  bloc: number;
  le: number;
}

export interface SuiviEdition {
  etat: EtatCollaboration;
  detail?: string;
  presents: Presence[];
  partage: Partage | null;
  /** Le texte n'est pas encore chargé. */
  chargement: boolean;
}

/** Délai pendant lequel deux écritures dans le même paragraphe sont signalées. */
const PARTAGE_MS = 20_000;
/** Présence : écriture au plus toutes les 1,5 seconde, et signe de vie toutes les 15 secondes. */
const PRESENCE_MS = 1500;
const VIE_MS = 15_000;
/** Photo : après 40 étapes, ou 8 secondes de calme. */
const PHOTO_ETAPES = 40;
const PHOTO_CALME_MS = 8000;
/** Sans rattachement à « Signal », relecture du journal toutes les 3 secondes. */
const SECOURS_MS = 3000;

const secondes = () => Math.floor(Date.now() / 1000);

/* ------------------------------------------------------------------------------------------------
 * Curseurs des collègues et paragraphe partagé : de simples décorations.
 * --------------------------------------------------------------------------------------------- */

interface Curseur {
  ancre: number;
  tete: number;
  nom: string;
  couleur: string;
}
interface EtatPresence {
  curseurs: Curseur[];
  bloc: number | null;
}
const clePresence = new PluginKey<EtatPresence>("presence");

function decorations(doc: NoeudPM, e: EtatPresence): DecorationSet {
  const deco: Decoration[] = [];
  const borne = (p: number) => Math.max(0, Math.min(p, doc.content.size));
  for (const c of e.curseurs) {
    const tete = borne(c.tete);
    const ancre = borne(c.ancre);
    if (ancre !== tete) {
      deco.push(Decoration.inline(Math.min(ancre, tete), Math.max(ancre, tete), { class: "curseur-distant__selection", style: `background-color: ${c.couleur}33` }));
    }
    deco.push(
      Decoration.widget(
        tete,
        () => {
          const s = document.createElement("span");
          s.className = "curseur-distant";
          s.style.borderColor = c.couleur;
          const n = document.createElement("span");
          n.className = "curseur-distant__nom";
          n.style.backgroundColor = c.couleur;
          n.textContent = c.nom;
          s.appendChild(n);
          return s;
        },
        { key: `${c.nom}-${tete}`, side: 1, ignoreSelection: true },
      ),
    );
  }
  if (e.bloc !== null && e.bloc < doc.childCount) {
    let pos = 0;
    for (let i = 0; i < e.bloc; i++) pos += doc.child(i).nodeSize;
    deco.push(Decoration.node(pos, pos + doc.child(e.bloc).nodeSize, { class: "bloc-partage" }));
  }
  return DecorationSet.create(doc, deco);
}

function greffonPresence(): Plugin<EtatPresence> {
  return new Plugin<EtatPresence>({
    key: clePresence,
    state: {
      init: () => ({ curseurs: [], bloc: null }),
      apply(tr, e) {
        const meta = tr.getMeta(clePresence) as Partial<EtatPresence> | undefined;
        const suivant = meta ? { ...e, ...meta } : e;
        if (!tr.docChanged || meta?.curseurs) return suivant;
        return { ...suivant, curseurs: suivant.curseurs.map((c) => ({ ...c, ancre: tr.mapping.map(c.ancre), tete: tr.mapping.map(c.tete) })) };
      },
    },
    props: { decorations: (s: EditorState) => decorations(s.doc, clePresence.getState(s)!) },
  });
}

/* ------------------------------------------------------------------------------------------------
 * Le chargement : la photo la plus récente, lue dans Grist (et non dans le magasin, qui peut dater).
 * --------------------------------------------------------------------------------------------- */

interface Photo {
  doc: JSONContent;
  version: number;
  marque: number;
}

export function EditeurProcedure(props: {
  procedure: Procedure;
  lectureSeule: boolean;
  onSuivi: (s: SuiviEdition) => void;
  editeurRef: RefObject<Editor | null>;
  onEditeur?: (e: Editor) => void;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [erreur, setErreur] = useState("");
  const id = props.procedure.id;
  useEffect(() => {
    let vivant = true;
    void transport
      .lireTable("Procedures")
      .then((lignes) => {
        const l = lignes.find((x) => x.id === id);
        let doc: JSONContent = DOCUMENT_VIDE as JSONContent;
        try {
          if (l?.Contenu) doc = JSON.parse(String(l.Contenu)) as JSONContent;
        } catch {
          /* photo illisible : on repart du texte vide, le journal fera le reste */
        }
        if (vivant) setPhoto({ doc, version: Number(l?.Version) || 0, marque: Number(l?.Marque) || 0 });
      })
      .catch((e) => vivant && setErreur(e instanceof Error ? e.message : String(e)));
    return () => {
      vivant = false;
    };
  }, [id]);
  if (erreur) return <div className="fr-alert fr-alert--error fr-alert--sm"><p>La procédure n'a pas pu être ouverte : {erreur}</p></div>;
  if (!photo) return <div className="procedure__chargement" aria-busy="true"><span className="fr-icon-refresh-line" aria-hidden="true" /> Ouverture de la procédure…</div>;
  return <EditeurCharge {...props} photo={photo} />;
}

/* ------------------------------------------------------------------------------------------------
 * L'éditeur lui-même.
 * --------------------------------------------------------------------------------------------- */

function EditeurCharge({ procedure, lectureSeule, onSuivi, editeurRef, onEditeur, photo }: Parameters<typeof EditeurProcedure>[0] & { photo: Photo }) {
  const m = useMagasin();
  const id = procedure.id;
  const client = useMemo(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, []);
  const correcteur = useCorrecteur();
  const corrige = correcteur.reglages.actif && !lectureSeule;
  const [bulle, setBulle] = useState<{ ici: Souligne[]; ancre: Ancre } | null>(null);
  const surClic = useRef<((ici: Souligne[], view: import("@tiptap/pm/view").EditorView) => void) | null>(null);
  surClic.current = (ici, view) => {
    if (!ici.length) return setBulle(null);
    const debut = view.coordsAtPos(ici[0].de);
    const fin = view.coordsAtPos(ici[0].a);
    setBulle({ ici, ancre: { gauche: debut.left, haut: debut.top, bas: Math.max(debut.bottom, fin.bottom) } });
  };

  const suivi = useRef<SuiviEdition>({ etat: "à jour", presents: [], partage: null, chargement: true });
  const publier = (s: Partial<SuiviEdition>) => {
    suivi.current = { ...suivi.current, ...s };
    onSuivi(suivi.current);
  };
  const moteur = useRef<Collaboration | null>(null);
  const monEdition = useRef<{ bloc: number; le: number } | null>(null);
  const [relire, setRelire] = useState(0);
  const calme = useRef<number | undefined>(undefined);
  const photographierRef = useRef<(final: boolean) => Promise<void>>(async () => undefined);
  const presenceRef = useRef<{ ecrire: () => void }>({ ecrire: () => undefined });

  const extensions = useMemo(
    () => [
      ...extensionsProcedure(),
      Placeholder.configure({ placeholder: "Écrivez ici…", showOnlyCurrent: true }),
      extensionCorrecteur(surClic),
      Extension.create({
        name: "collaboration",
        addProseMirrorPlugins: () => [greffonCollaboration(photo.version, client), greffonPresence()],
      }),
    ],
    [photo.version, client],
  );

  const editor = useEditor({
    extensions,
    content: photo.doc,
    editable: !lectureSeule,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: "procedure__texte",
        "aria-label": `Texte de la procédure « ${procedure.titre} »`,
        role: "textbox",
        "aria-multiline": "true",
        spellcheck: corrige ? "false" : "true",
        lang: "fr",
      },
    },
    onTransaction: ({ transaction, editor: e }) => {
      if (!transaction.docChanged) return;
      // Une transaction reçue porte la marque « rebased » du greffon ; une frappe, non.
      if (transaction.getMeta("rebased") === undefined) {
        monEdition.current = { bloc: e.state.selection.$head.index(0), le: Date.now() };
        void moteur.current?.envoyer();
      }
      setRelire((n) => n + 1);
      window.clearTimeout(calme.current);
      calme.current = window.setTimeout(() => void photographierRef.current(false), PHOTO_CALME_MS);
    },
    onSelectionUpdate: () => presenceRef.current.ecrire(),
  });

  useEffect(() => {
    editeurRef.current = editor;
    if (editor) onEditeur?.(editor);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    editor?.setEditable(!lectureSeule);
  }, [editor, lectureSeule]);

  // ------------------------------------------------------------------ le moteur et le journal
  useEffect(() => {
    if (!editor) return;
    const nomDe = (email: string) => {
      const a = trouverAgent(m.agents, email);
      return a ? a.prenom || nomAgent(a) : email.split("@")[0];
    };
    let photoVersion = photo.version;
    let dernier: { auteur: string; le: number } | null = null;
    const c = new Collaboration({
      schema: editor.schema,
      client,
      doc: editor.state.doc,
      version: photo.version,
      marque: photo.marque,
      etat: () => editor.state,
      appliquer: (tr) => {
        if (!editor.isDestroyed) editor.view.dispatch(tr);
      },
      canal: {
        lireJournal: async (apres) => {
          const lignes = (await transport.lireDepuis("EtapesProcedures", "Procedure", id, apres)).map(versLigneJournal);
          const derniere = lignes[lignes.length - 1];
          if (derniere) dernier = { auteur: derniere.auteur, le: derniere.moment };
          return lignes;
        },
        ecrireEtapes: async (base, etapes, cl) => {
          await transport.appliquerDirect([
            ["AddRecord", "EtapesProcedures", null, { Procedure: id, Base: base, Etapes: JSON.stringify(etapes), Client: cl, Moment: secondes() }],
            m.actionDirect(`Procedures:${id}`),
          ]);
        },
      },
      surEtat: (etat, detail) => publier({ etat, detail }),
      surReception: (recues: Reception[]) => {
        const moi = monEdition.current;
        if (!moi || Date.now() - moi.le > PARTAGE_MS) return;
        const r = recues.find((x) => x.blocs.includes(moi.bloc));
        if (!r) return;
        const bloc = editor.state.doc.childCount > moi.bloc ? editor.state.doc.child(moi.bloc) : null;
        const extrait = (bloc?.textContent ?? "").slice(0, 80);
        publier({ partage: { email: r.ligne.auteur, extrait, bloc: moi.bloc, le: Date.now() } });
        editor.view.dispatch(editor.state.tr.setMeta(clePresence, { bloc: moi.bloc }).setMeta("addToHistory", false));
        void nomDe;
      },
    });
    moteur.current = c;

    // La photo : le texte qui fait foi, recopié dans la ligne de la procédure.
    let enCours = false;
    photographierRef.current = async (final: boolean) => {
      if (enCours || lectureSeule || m.enTantQue) return;
      const ph = c.photo();
      if (ph.version <= photoVersion) return;
      enCours = true;
      try {
        const actuelle = (await transport.lireTable("Procedures")).find((l) => l.id === id);
        if (Number(actuelle?.Version) >= ph.version) {
          photoVersion = Math.max(photoVersion, Number(actuelle?.Version));
          return;
        }
        const json = ph.doc.toJSON();
        const valeurs = {
          Contenu: JSON.stringify(json),
          Texte: texteDuDocument(json),
          Version: ph.version,
          Marque: ph.marque,
          ModifieeLe: dernier?.le || secondes(),
          ModifieePar: dernier?.auteur || m.session.email,
        };
        const actions = [["UpdateRecord", "Procedures", id, valeurs]];
        // En partant, tout le monde relit (la liste et la recherche se mettent à jour) ; sinon, le seul canal direct.
        if (final) await m.ecrireAvecSignal(actions);
        else await transport.appliquerDirect([...actions, m.actionDirect(`Procedures:${id}`)]);
        photoVersion = ph.version;
      } catch {
        /* la photo suivante s'en chargera */
      } finally {
        enCours = false;
      }
    };

    void c.recevoir().then(() => publier({ chargement: false }));
    const recevoir = async () => {
      await c.recevoir();
      if (c.version - photoVersion >= PHOTO_ETAPES) void photographierRef.current(false);
    };
    const desabonner = m.surDirect((cle) => {
      if (cle.startsWith(`Procedures:${id}:`)) {
        void recevoir();
        void lirePresences();
      }
    });
    const secours = window.setInterval(() => {
      if (document.visibilityState === "visible" && !m.enDirect) {
        void recevoir();
        void lirePresences();
      }
    }, SECOURS_MS);

    // ---------------------------------------------------------------- la présence
    let maLigne = 0;
    let parti = false;
    let derniereEcriture = 0;
    let differee: number | undefined;
    const selection = () => {
      const s = editor.state.selection;
      return JSON.stringify({ ancre: s.anchor, tete: s.head, version: c.version });
    };
    const lirePresences = async () => {
      try {
        const toutes = (await transport.lireDepuis("PresencesProcedures", "Procedure", id, 0)).map(versPresence);
        const presents = presencesActives(toutes, id, client, secondes());
        publier({ presents });
        if (!editor.isDestroyed) {
          const curseurs = presents.map((p) => ({ ancre: p.ancre, tete: p.tete, nom: nomDe(p.email), couleur: couleurCurseur(p.email) }));
          editor.view.dispatch(editor.state.tr.setMeta(clePresence, { curseurs }).setMeta("addToHistory", false));
        }
        return toutes;
      } catch {
        return [];
      }
    };
    const ecrirePresence = () => {
      if (!maLigne || lectureSeule) return;
      const attente = PRESENCE_MS - (Date.now() - derniereEcriture);
      window.clearTimeout(differee);
      if (attente > 0) {
        differee = window.setTimeout(ecrirePresence, attente);
        return;
      }
      derniereEcriture = Date.now();
      void transport
        .appliquerDirect([["UpdateRecord", "PresencesProcedures", maLigne, { Selection: selection(), Moment: secondes() }], m.actionDirect(`Procedures:${id}`)])
        .catch(() => undefined);
    };
    presenceRef.current = { ecrire: ecrirePresence };
    if (!m.enTantQue) {
      void (async () => {
        const toutes = await lirePresences();
        // Ménage : les présences de plus d'un jour (poste éteint sans prévenir).
        const vieilles = toutes.filter((p) => secondes() - p.moment > 86400).map((p) => p.id);
        try {
          const r = await transport.appliquerDirect([
            ["AddRecord", "PresencesProcedures", null, { Procedure: id, Client: client, Selection: selection(), Moment: secondes() }],
            ...(vieilles.length ? [["BulkRemoveRecord", "PresencesProcedures", vieilles]] : []),
            m.actionDirect(`Procedures:${id}`),
          ]);
          maLigne = Number(r.retValues[0]) || 0;
          // Page déjà quittée pendant l'écriture : on efface aussitôt.
          if (parti && maLigne) {
            void transport.appliquerDirect([["RemoveRecord", "PresencesProcedures", maLigne], m.actionDirect(`Procedures:${id}`)]).catch(() => undefined);
            maLigne = 0;
          }
        } catch {
          /* sans présence, l'édition fonctionne quand même */
        }
      })();
    } else void lirePresences();
    const vie = window.setInterval(() => {
      derniereEcriture = 0;
      ecrirePresence();
      void lirePresences();
    }, VIE_MS);

    const partir = () => {
      parti = true;
      if (maLigne) void transport.appliquerDirect([["RemoveRecord", "PresencesProcedures", maLigne], m.actionDirect(`Procedures:${id}`)]).catch(() => undefined);
      maLigne = 0;
      void photographierRef.current(true);
    };
    const auMasquage = () => {
      if (document.visibilityState === "hidden") void photographierRef.current(false);
    };
    window.addEventListener("pagehide", partir);
    document.addEventListener("visibilitychange", auMasquage);
    return () => {
      window.removeEventListener("pagehide", partir);
      document.removeEventListener("visibilitychange", auMasquage);
      window.clearInterval(secours);
      window.clearInterval(vie);
      window.clearTimeout(differee);
      window.clearTimeout(calme.current);
      desabonner();
      partir();
      c.arreter();
      moteur.current = null;
    };
  }, [editor, id, client]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le paragraphe partagé s'efface de lui-même.
  useEffect(() => {
    const p = suivi.current.partage;
    if (!p || !editor) return;
    const t = window.setTimeout(() => {
      publier({ partage: null });
      if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(clePresence, { bloc: null }).setMeta("addToHistory", false));
    }, PARTAGE_MS);
    return () => window.clearTimeout(t);
  }, [suivi.current.partage?.le]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ le correcteur
  useEffect(() => {
    if (!editor) return;
    if (!corrige) {
      appliquerSoulignes(editor.view, []);
      return;
    }
    let vivant = true;
    const t = window.setTimeout(() => {
      const doc = editor.state.doc;
      const texte = texteCorrecteur(doc, (j) => j);
      void corriger(texte.texte, { profil: "document" }).then((brutes: Remarque[]) => {
        if (!vivant || editor.isDestroyed || !editor.state.doc.eq(doc)) return;
        appliquerSoulignes(editor.view, versSoulignes(texte, correcteur.filtrer(brutes)));
      });
    }, 600);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
  }, [editor, relire, corrige, correcteur.version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="procedure__editeur">
      <EditorContent editor={editor} />
      {bulle && editor && (
        <BulleCorrection
          remarques={bulle.ici.map((x) => x.r)}
          ancre={bulle.ancre}
          texte={texteCorrecteur(editor.state.doc, (j) => j).texte}
          onAppliquer={(r, par) => {
            const s = bulle.ici.find((x) => x.r === r);
            if (s) {
              editor.view.dispatch(editor.state.tr.insertText(par, s.de, s.a));
              editor.view.focus();
            }
            setBulle(null);
          }}
          onFermer={() => setBulle(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * §PROCEDURES-RUBAN — Le ruban : peu de boutons, ceux d'une procédure.
 * --------------------------------------------------------------------------------------------- */

export function RubanProcedure({ editeur }: { editeur: Editor | null }) {
  const etat = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) =>
      e
        ? {
            titre: e.isActive("heading", { level: 2 }),
            sousTitre: e.isActive("heading", { level: 3 }),
            gras: e.isActive("bold"),
            italique: e.isActive("italic"),
            souligne: e.isActive("underline"),
            puces: e.isActive("bulletList"),
            numeros: e.isActive("orderedList"),
            encadre: e.isActive("blockquote"),
            lien: e.isActive("link"),
            annuler: e.can().undo(),
            refaire: e.can().redo(),
          }
        : null,
  });
  const [lien, setLien] = useState<string | null>(null);
  const bouton = (libelle: string, raccourci: string, actif: boolean | undefined, action: () => void, contenu: React.ReactNode, desactive = false) => (
    <button
      type="button"
      className={`ruban__bouton${actif ? " est-actif" : ""}`}
      aria-pressed={actif}
      aria-label={raccourci ? `${libelle} (${raccourci})` : libelle}
      title={raccourci ? `${libelle} (${raccourci})` : libelle}
      disabled={!editeur || !editeur.isEditable || desactive}
      onMouseDown={(e) => e.preventDefault()}
      onClick={action}
    >
      {contenu}
    </button>
  );
  const icone = (c: string) => <span className={`${c} fr-icon--sm`} aria-hidden="true" />;
  const ch = () => editeur!.chain().focus();
  return (
    <div className="ruban ruban--procedure" role="toolbar" aria-label="Mise en forme de la procédure">
      <div className="ruban__groupe" aria-label="Historique">
        {bouton("Annuler ma dernière modification", "Ctrl Z", undefined, () => ch().undo().run(), icone("fr-icon-arrow-go-back-line"), !etat?.annuler)}
        {bouton("Rétablir", "Ctrl Y", undefined, () => ch().redo().run(), icone("fr-icon-arrow-go-forward-line"), !etat?.refaire)}
      </div>
      <div className="ruban__groupe" aria-label="Titres">
        {bouton("Titre de rubrique", "Ctrl Alt 2", etat?.titre, () => ch().toggleHeading({ level: 2 }).run(), <span className="ruban__texte">Titre</span>)}
        {bouton("Sous-titre", "Ctrl Alt 3", etat?.sousTitre, () => ch().toggleHeading({ level: 3 }).run(), <span className="ruban__texte">Sous-titre</span>)}
      </div>
      <div className="ruban__groupe" aria-label="Mise en forme">
        {bouton("Gras", "Ctrl B", etat?.gras, () => ch().toggleBold().run(), <strong>G</strong>)}
        {bouton("Italique", "Ctrl I", etat?.italique, () => ch().toggleItalic().run(), <em>I</em>)}
        {bouton("Souligné", "Ctrl U", etat?.souligne, () => ch().toggleUnderline().run(), <u>S</u>)}
      </div>
      <div className="ruban__groupe" aria-label="Listes et blocs">
        {bouton("Liste à puces", "Ctrl Maj 8", etat?.puces, () => ch().toggleBulletList().run(), icone("fr-icon-list-unordered"))}
        {bouton("Liste numérotée (étapes)", "Ctrl Maj 7", etat?.numeros, () => ch().toggleOrderedList().run(), icone("fr-icon-list-ordered"))}
        {bouton("Encadré « À retenir »", "Ctrl Maj B", etat?.encadre, () => ch().toggleBlockquote().run(), icone("fr-icon-information-line"))}
        {bouton("Séparateur", "", undefined, () => ch().setHorizontalRule().run(), icone("fr-icon-subtract-line"))}
      </div>
      <div className="ruban__groupe" aria-label="Lien">
        {bouton(etat?.lien ? "Modifier le lien" : "Ajouter un lien", "Ctrl K", etat?.lien, () => setLien(editeur?.getAttributes("link").href ?? ""), icone("fr-icon-link"))}
        {lien !== null && (
          <form
            className="ruban__lien"
            onSubmit={(e) => {
              e.preventDefault();
              const href = lien.trim();
              if (href) ch().extendMarkRange("link").setLink({ href: /^[a-z]+:/i.test(href) ? href : `https://${href}` }).run();
              else ch().extendMarkRange("link").unsetLink().run();
              setLien(null);
            }}
          >
            <input className="fr-input fr-input--sm" autoFocus aria-label="Adresse du lien" placeholder="https://… (vide : retirer le lien)" value={lien} onChange={(e) => setLien(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setLien(null)} />
            <button type="submit" className="fr-btn fr-btn--sm">OK</button>
          </form>
        )}
      </div>
    </div>
  );
}
