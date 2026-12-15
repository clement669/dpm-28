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
import { extensionCompletion } from "./ExtensionCompletion";
import { Editor, Extension, JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { EditorState, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { EditorContent, ReactNodeViewRenderer, useEditor, useEditorState } from "@tiptap/react";
import type { CSSProperties } from "react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { nomAgent, trouverAgent } from "../lib/agents";
import { Collaboration, EtatCollaboration, greffonCollaboration, Reception } from "../lib/collaboration";
import { corriger } from "../lib/correcteur";
import { extensionsProcedure, reglagesDe, ReglagesDocument } from "../lib/editeurProcedure";
import { aujourdhuiIso } from "../lib/papierEnTete";
import { estImageAcceptee, preparerImage } from "../technique/images";
import { VueImage } from "./VueImage";
import { VueEnTete } from "./VueEnTete";
import { couleurCurseur, DOCUMENT_VIDE, Presence, presencesActives, Procedure, texteDuDocument, versLigneJournal, versPresence } from "../lib/procedures";
import { Remarque } from "../lib/redaction";
import { Ancre, BulleCorrection, useCorrecteur } from "./Correcteur";
import { ContexteEditeur, EditeurContexte, useMenuChamps, VueChamp } from "./EditeurCourrier";
import { Champ, cleChamp, composerDestinataires, Correspondances, fusionner, valeurSansDestinataire } from "../lib/publipostage";
import { useAuteurDocument } from "./AuteurDocument";
import type { Fiche } from "../lib/annuaire";
import { avecTableur, champColonne, colonnesChamps, TableurDocument } from "../lib/tableurDocument";
import type { EtatPublipostage } from "../lib/publipostageEcrit";
import { useRegistre } from "./Registre";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { appliquerSoulignes, extensionCorrecteur, Souligne, texteDuDocument as texteCorrecteur, versSoulignes } from "./ExtensionCorrecteur";
import { signalerPresents, VueSignature } from "./Signature";

/** Une écriture de collègue dans le paragraphe où l'on vient soi-même d'écrire. */
export interface Partage {
  email: string;
  /** Début du paragraphe, pour en parler. */
  extrait: string;
  bloc: number;
  le: number;
}

export interface ActionsEcrit {
  insererImages(fichiers: File[]): void;
  insererEnTete(): void;
  /** 0.50.0 : la valeur d'un champ pour l'établissement choisi (« «Commune» » sans lui), pour le Word. */
  valeurChamp(jeton: string): string;
}

export interface SuiviEdition {
  etat: EtatCollaboration;
  detail?: string;
  presents: Presence[];
  partage: Partage | null;
  /** Le texte n'est pas encore chargé. */
  chargement: boolean;
  /** 0.21.0 : une image en cours d'envoi (« Envoi de « photo.jpg »… »), sinon vide. */
  envoiImage?: string;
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
const DECLENCHEURS = ["/", "{", "«"] as const;

/**
 * §CHAMP-REMPLIR — 0.50.0 : l'établissement pour lequel les champs d'un document se remplissent
 * (« Remplir pour », dans le ruban), et les correspondances des champs inconnus. Les deux vivent
 * dans les réglages du document : toute l'équipe voit les mêmes valeurs, et le Word les reprend.
 */
export interface DestinataireDocument {
  cle: string;
  nom: string;
  /** 0.51.0 : pour un courrier au maire, les établissements qu'il regroupe (clés), comme au publipostage. */
  etablissements?: string[];
}

function useContexteChamps(editor: Editor | null): ContexteEditeur {
  const lu = useEditorState({
    editor,
    selector: ({ editor: e }) => JSON.stringify([e?.state.doc.attrs.destinataire ?? null, e?.state.doc.attrs.correspondances ?? null, Boolean((e?.state.doc.attrs.publipostage as EtatPublipostage | null)?.maireAuMasculin), (e?.state.doc.attrs.publipostage as EtatPublipostage | null)?.registre ?? 0]),
  });
  const [dest, corr, masculin, registre] = JSON.parse(lu ?? "[null,null,false,0]") as [DestinataireDocument | null, Correspondances | null, boolean, number];
  // Le numéro du registre, pour le champ «Référence» (§CHAMP-PUBLIPOSTAGE-REGISTRE).
  const { numeros } = useRegistre();
  const reference = registre ? (numeros.get(registre) ?? "") : "";
  // Le tableur se compare par référence : il ne change qu'à l'import.
  const tableur = useEditorState({ editor, selector: ({ editor: e }) => (e?.state.doc.attrs.tableur as TableurDocument | null) ?? null });
  const fiches = useFichesAnnuaire();
  const auteur = useAuteurDocument(editor);
  const options = useMemo(() => ({ maireAuMasculin: masculin, date: new Date(), reference, auteur }), [masculin, reference, auteur]);
  const destinataire = useMemo(() => {
    const f = dest && fiches.find((x) => x.cle === dest.cle);
    if (!f) return null;
    const d = dest.etablissements
      ? { cle: f.cle, fiche: f, etablissements: dest.etablissements.map((c) => fiches.find((x) => x.cle === c)).filter((x): x is Fiche => Boolean(x)) }
      : composerDestinataires([f], fiches, false).destinataires[0];
    return d ? avecTableur(tableur, d) : null;
  }, [JSON.stringify(dest), fiches, tableur]); // eslint-disable-line react-hooks/exhaustive-deps
  const enPlus = useMemo(() => (tableur ? colonnesChamps(tableur).map((c) => champColonne(c, tableur)) : []), [tableur]);
  return {
    correspondances: corr ?? {},
    valeurs: Boolean(destinataire),
    destinataire,
    options,
    enPlus,
    onCorrespondance: (nom, cible) => {
      if (!editor) return;
      const n = { ...(corr ?? {}), [cleChamp(nom)]: cible ?? "" };
      editor.view.dispatch(editor.state.tr.setDocAttribute("correspondances", n));
    },
  };
}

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
 * §ECRITS-FEUILLE — Les réglages du document, appliqués à la feuille : une page A4 (21 cm), les
 * marges en centimètres, la police, la taille et l'interligne par défaut. Ce qu'on voit est ce que
 * Word et l'impression donneront.
 * --------------------------------------------------------------------------------------------- */

export const PILES_POLICE: Record<string, string> = {
  Arial: "Arial, 'Liberation Sans', Helvetica, sans-serif",
  Marianne: "Marianne, Arial, sans-serif",
};

export function styleFeuille(r: ReglagesDocument): CSSProperties {
  return {
    // 0.24.2 : la largeur du texte sur la page A4, pour que l'en-tête garde ses proportions (§ECRITS-ECHELLE-EN-TETE).
    ["--largeur-texte" as string]: `${Math.max(5, 21 - r.marges.gauche - r.marges.droite)}cm`,
    ["--police" as string]: PILES_POLICE[r.police],
    ["--taille" as string]: `${r.taille}pt`,
    ["--interligne" as string]: String(r.interligne),
    padding: `${r.marges.haut}cm ${r.marges.droite}cm ${r.marges.bas}cm ${r.marges.gauche}cm`,
    // 0.29.10 : les marges du document, reprises à l'impression et dans le PDF quelle que soit la
    // largeur de l'écran (sur téléphone, la feuille à l'écran a des marges étroites).
    ["--marges" as string]: `${r.marges.haut}cm ${r.marges.droite}cm ${r.marges.bas}cm ${r.marges.gauche}cm`,
  };
}

/**
 * §ECRITS-ECHELLE-EN-TETE — Version 0.24.2 : l'en-tête de courrier est composé pour la largeur du
 * texte sur une page A4 (bloc-marque, mention, « Affaire suivie par » et date côte à côte, comme
 * dans Word). Quand la feuille est plus étroite (téléphone, fenêtre réduite), il est réduit d'un
 * bloc à la largeur disponible, au lieu de se recomposer de travers : il garde ses proportions.
 * Le texte du document, lui, garde sa taille et se lit sans zoomer.
 */
export function useEchelleEnTete(r: ReglagesDocument) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const cm = 96 / 2.54;
    const nominal = Math.max(5, 21 - r.marges.gauche - r.marges.droite) * cm;
    const mesurer = () => {
      const s = getComputedStyle(el);
      const dispo = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      // Moins de 1,5 % d'écart (la bordure de la feuille) : rien à réduire.
      const e = dispo / nominal;
      el.style.setProperty("--echelle-en-tete", e > 0.985 ? "1" : Math.max(0.3, e).toFixed(3));
    };
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, [r.marges.gauche, r.marges.droite]);
  return ref;
}

/** Range une image dans Grist (pièce jointe, tenue par une ligne d'ImagesEcrits). */
export async function enregistrerImage(f: File, procedure: number, direct?: unknown[]): Promise<{ image: number; piece: number; largeurPx: number; hauteurPx: number }> {
  const img = await preparerImage(f);
  const piece = await transport.envoyerFichier(img.fichier);
  const r = await transport.appliquerDirect([
    ["AddRecord", "ImagesEcrits", null, { Procedure: procedure, Fichier: ["L", piece], Nom: img.fichier.name, LargeurPx: img.largeurPx, HauteurPx: img.hauteurPx, AjouteLe: Math.floor(Date.now() / 1000) }],
    ...(direct ? [direct] : []),
  ]);
  return { image: Number(r.retValues[0]) || 0, piece, largeurPx: img.largeurPx, hauteurPx: img.hauteurPx };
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
  /** 0.21.0 : de quoi insérer une image ou l'en-tête depuis le ruban. */
  actionsRef: RefObject<ActionsEcrit | null>;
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

/**
 * §PROCEDURES-PRESENCE-ONGLET — Version 0.21.7 : la présence est rattachée à l'onglet, pas à la
 * page. Quand l'outil se recharge (bannière de mise à jour, F5), la page partante n'a pas le temps
 * d'effacer sa ligne de présence : son curseur restait affiché, au nom de l'agent lui-même, jusqu'à
 * son expiration (45 secondes). L'identifiant gardé par l'onglet (sessionStorage) permet à la page
 * rechargée de reconnaître cette ligne comme la sienne : elle l'ignore, puis l'efface.
 * L'identifiant de l'édition à plusieurs, lui, reste propre à chaque page : le réutiliser ferait
 * prendre pour siennes des modifications de la page précédente.
 */
function identifiantDuPoste(secours: string): string {
  try {
    // 0.73.3 : dans le logiciel pour Windows, une mise à jour relance le programme et efface la
    // mémoire de l'onglet (sessionStorage) : le curseur fantôme revenait. L'identifiant y est donc
    // gardé par fenêtre (« main », …), dans la mémoire du poste, qui survit au redémarrage.
    const fenetre = (window as unknown as { __TAURI__?: { window?: { getCurrentWindow(): { label: string } } } }).__TAURI__?.window?.getCurrentWindow().label;
    const memoire = fenetre ? localStorage : sessionStorage;
    const cle = fenetre ? `dpm.presence.fenetre:${fenetre}` : "dpm.presence.onglet";
    let v = memoire.getItem(cle);
    if (!v) {
      v = `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      memoire.setItem(cle, v);
    }
    return v;
  } catch {
    return secours;
  }
}

function EditeurCharge({ procedure, lectureSeule, onSuivi, editeurRef, onEditeur, actionsRef, photo }: Parameters<typeof EditeurProcedure>[0] & { photo: Photo }) {
  const m = useMagasin();
  const id = procedure.id;
  const client = useMemo(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, []);
  const posteActuel = useMemo(() => identifiantDuPoste(client), [client]);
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

  const valeurChampRef = useRef<(jeton: string) => string>((j) => `«${j}»`);
  // 0.50.0 : le menu des champs (§CHAMP-MENU), ouvert par « / », « { » ou « « » (§CHAMP-BARRE).
  // 0.51.0 : les colonnes du tableur importé s'y ajoutent (§CHAMP-TABLEUR).
  const enPlusRef = useRef<Champ[]>([]);
  const { extension: suggestionChamps, menu: menuChamps } = useMenuChamps(undefined, "corps", DECLENCHEURS, () => enPlusRef.current);
  const extensions = useMemo(
    () => [
      ...extensionsProcedure({ image: ReactNodeViewRenderer(VueImage), enTete: ReactNodeViewRenderer(VueEnTete), champ: ReactNodeViewRenderer(VueChamp, { as: "span" }), signature: ReactNodeViewRenderer(VueSignature) }),
      suggestionChamps,
      Placeholder.configure({ placeholder: "Écrivez ici…", showOnlyCurrent: true }),
      extensionCorrecteur(surClic),
      // §COMPLETION-EDITEUR : la suite d'Albert, Tab pour la prendre (logiciel pour Windows).
      extensionCompletion(),
      Extension.create({
        name: "collaboration",
        addProseMirrorPlugins: () => [greffonCollaboration(photo.version, client), greffonPresence()],
      }),
    ],
    [photo.version, client, suggestionChamps],
  );

  // Les images : préparées (réduites), rangées dans Grist, puis insérées là où l'on était.
  const insererImages = async (pos: number, fichiers: File[]) => {
    const e = editeurRef.current;
    if (!e) return;
    for (const f of fichiers) {
      publier({ envoiImage: `Envoi de « ${f.name || "l'image"} »…` });
      try {
        const n = await enregistrerImage(f, id, m.actionDirect(`Procedures:${id}`));
        const marges = reglagesDe(e.state.doc.attrs).marges;
        const largeurMax = 21 - marges.gauche - marges.droite;
        // Taille de départ : la taille « naturelle » à 150 points par pouce, sans dépasser 60 % de la largeur du texte.
        const largeur = Math.round(Math.min(largeurMax * 0.6, Math.max(2, (n.largeurPx / 150) * 2.54)) * 10) / 10;
        // Jamais au milieu d'un mot : après le paragraphe où l'on est (avant, si l'on est à son tout début).
        const $p = e.state.doc.resolve(Math.min(pos, e.state.doc.content.size));
        const ici = $p.parent.isTextblock && $p.depth > 0 ? ($p.parentOffset === 0 ? $p.before($p.depth) : $p.after($p.depth)) : $p.pos;
        e.chain().focus().insertContentAt(ici, { type: "image", attrs: { image: n.image, piece: n.piece, largeurPx: n.largeurPx, hauteurPx: n.hauteurPx, largeur, position: "centre", alt: "" } }).run();
        publier({ envoiImage: "" });
      } catch (x) {
        publier({ envoiImage: "", etat: "erreur", detail: `L'image n'a pas pu être envoyée : ${x instanceof Error ? x.message : String(x)}` });
      }
    }
  };
  actionsRef.current = {
    valeurChamp: (j) => valeurChampRef.current(j),
    insererImages: (f) => void insererImages(editeurRef.current?.state.selection.from ?? 0, f),
    insererEnTete: () => {
      const e = editeurRef.current;
      if (!e) return;
      let deja = -1;
      e.state.doc.forEach((n, pos) => {
        if (deja < 0 && n.type.name === "enTete") deja = pos;
      });
      if (deja >= 0) {
        e.chain().focus().setNodeSelection(deja).scrollIntoView().run();
        return;
      }
      e.chain().focus().insertContentAt(0, [{ type: "enTete", attrs: { date: aujourdhuiIso(), ville: "", suivis: m.moi ? [m.moi.email] : [], suiviTexte: null, service: null } }, { type: "paragraph" }]).run();
    },
  };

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
      // §ECRITS-IMAGES : une image collée ou glissée depuis l'ordinateur est rangée puis insérée.
      handlePaste: (vue, e) => {
        const fichiers = [...(e.clipboardData?.files ?? [])].filter(estImageAcceptee);
        if (!fichiers.length || lectureSeule) return false;
        void insererImages(vue.state.selection.from, fichiers);
        return true;
      },
      handleDrop: (vue, e, _tranche, interne) => {
        const fichiers = [...((e as DragEvent).dataTransfer?.files ?? [])].filter(estImageAcceptee);
        if (interne || !fichiers.length || lectureSeule) return false;
        e.preventDefault();
        const ici = vue.posAtCoords({ left: (e as DragEvent).clientX, top: (e as DragEvent).clientY });
        void insererImages(ici?.pos ?? vue.state.selection.from, fichiers);
        return true;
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
        const presents = presencesActives(toutes, id, posteActuel, secondes()).filter((p) => p.client !== client);
        publier({ presents });
        // 0.78.0 (§SIGNATURE-ZONE) : seul sur le document ? La zone de signature en dépend.
        signalerPresents(presents.map((p) => p.email), m.moiReel?.email ?? m.session.email);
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
        // Ménage : les présences de plus d'un jour (poste éteint sans prévenir), et celle que cet
        // onglet avait avant d'être rechargé.
        const vieilles = toutes.filter((p) => secondes() - p.moment > 86400 || p.client === posteActuel).map((p) => p.id);
        try {
          const r = await transport.appliquerDirect([
            ["AddRecord", "PresencesProcedures", null, { Procedure: id, Client: posteActuel, Selection: selection(), Moment: secondes() }],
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
      signalerPresents([], "");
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

  // Les réglages du document (police, taille, interligne, marges), partagés comme le texte.
  const reglages = useEditorState({ editor, selector: ({ editor: e }) => reglagesDe(e?.state.doc.attrs) }) ?? reglagesDe(undefined);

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
      // 0.52.0 : un document à champs est un courrier, relu comme tel (profil « courrier » de Courriers).
      let aChamps = false;
      doc.descendants((n) => {
        if (n.type.name === "champ") aChamps = true;
        return !aChamps;
      });
      void corriger(texte.texte, { profil: aChamps ? "courrier" : "document" }).then((brutes: Remarque[]) => {
        if (!vivant || editor.isDestroyed || !editor.state.doc.eq(doc)) return;
        appliquerSoulignes(editor.view, versSoulignes(texte, correcteur.filtrer(brutes)));
      });
    }, 600);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
  }, [editor, relire, corrige, correcteur.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const echelle = useEchelleEnTete(reglages);
  const champs = useContexteChamps(editor);
  enPlusRef.current = champs.enPlus ?? [];
  valeurChampRef.current = (j) => (champs.destinataire ? fusionner(`«${j}»`, champs.destinataire, champs.options, champs.correspondances) : (valeurSansDestinataire(j, champs.options) ?? `«${j}»`));
  return (
    <div ref={echelle} className="procedure__editeur" style={styleFeuille(reglages)}>
      <EditeurContexte.Provider value={champs}>
        <EditorContent editor={editor} />
      </EditeurContexte.Provider>
      {menuChamps}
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
