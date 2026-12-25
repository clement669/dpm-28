/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES-SCHEMA — Ce qu'un écrit (procédure ou document) peut contenir. Tous les postes doivent
 * partager exactement ce schéma : une étape de l'un s'applique sur le texte de l'autre. Il ne change
 * donc qu'avec une nouvelle version de l'outil, et seulement par ajout.
 *
 *  - 0.20.2 : titres (deux niveaux), paragraphes, listes, gras, italique, souligné, liens, encadrés
 *    « À retenir », séparateurs ;
 *  - 0.21.0 : police (Arial ou Marianne), taille, couleur, alignement et interligne des paragraphes ;
 *    réglages du document lui-même (police, taille et interligne par défaut, marges), portés par le
 *    nœud racine et modifiés par des étapes comme le reste, donc partagés en direct ; images
 *    (§ECRITS-IMAGES) et en-tête automatique (§ECRITS-ENTETE) ;
 *  - 0.29.8 : icônes dans le texte (§ECRITS-ICONES), qui gardent leur dessin ;
 *  - 0.117.0 : tableaux, éventuellement liés à un classeur (§ECRITS-TABLEAU).
 *
 * Les nœuds « image » et « enTete » sont décrits ici pour le schéma ; leur affichage interactif
 * (poignées, calendrier, liste des agents) est branché par l'éditeur (vues).
 */
import { getSchema, InputRule, mergeAttributes, Node, type AnyExtension, type NodeViewRenderer } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { NoeudChampBase } from "./noeudChamp";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Extension } from "@tiptap/core";
import { urlIcone } from "./icones";
import { extensionSignature } from "./signature";
import { extensionsTableau } from "./noeudTableau";

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-REGLAGES — Les réglages du document.
 * --------------------------------------------------------------------------------------------- */

export const POLICES = ["Arial", "Marianne"] as const;
export type Police = (typeof POLICES)[number];
/** Tailles proposées, en points. */
export const TAILLES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28];
export const INTERLIGNES = [1, 1.15, 1.5, 2];

export interface Marges {
  haut: number;
  bas: number;
  gauche: number;
  droite: number;
}

export interface ReglagesDocument {
  police: Police;
  /** Points. */
  taille: number;
  interligne: number;
  /** Centimètres. */
  marges: Marges;
}

export const REGLAGES_PAR_DEFAUT: ReglagesDocument = { police: "Arial", taille: 11, interligne: 1.15, marges: { haut: 2, bas: 2, gauche: 2, droite: 2 } };

/** Les marges proposées en un clic, comme dans Word. */
export const MARGES_TYPES: { nom: string; marges: Marges }[] = [
  { nom: "Normales", marges: { haut: 2, bas: 2, gauche: 2, droite: 2 } },
  { nom: "Étroites", marges: { haut: 1.27, bas: 1.27, gauche: 1.27, droite: 1.27 } },
  { nom: "Larges", marges: { haut: 2.5, bas: 2.5, gauche: 3, droite: 3 } },
];

/** Les réglages lus sur le nœud racine (les écrits d'avant la 0.21.0 n'en ont pas : valeurs par défaut). */
export function reglagesDe(attrs: Record<string, unknown> | undefined): ReglagesDocument {
  const a = attrs ?? {};
  const m = (a.marges ?? {}) as Partial<Marges>;
  const nombre = (v: unknown, d: number, min: number, max: number) => (typeof v === "number" && v >= min && v <= max ? v : d);
  const d = REGLAGES_PAR_DEFAUT;
  return {
    police: (POLICES as readonly string[]).includes(String(a.police)) ? (a.police as Police) : d.police,
    taille: nombre(a.taille, d.taille, 6, 72),
    interligne: nombre(a.interligne, d.interligne, 0.8, 3),
    marges: {
      haut: nombre(m.haut, d.marges.haut, 0, 6),
      bas: nombre(m.bas, d.marges.bas, 0, 6),
      gauche: nombre(m.gauche, d.marges.gauche, 0, 6),
      droite: nombre(m.droite, d.marges.droite, 0, 6),
    },
  };
}

/** Le nœud racine, porteur des réglages (modifiés par tr.setDocAttribute : une étape comme une autre). */
const Racine = Node.create({
  name: "doc",
  topNode: true,
  content: "block+",
  addAttributes() {
    return {
      police: { default: null, rendered: false },
      taille: { default: null, rendered: false },
      interligne: { default: null, rendered: false },
      marges: { default: null, rendered: false },
      // 0.50.0 : l'établissement pour lequel les champs se remplissent (clé de sa fiche d'annuaire).
      destinataire: { default: null, rendered: false },
      correspondances: { default: null, rendered: false },
      // 0.51.0 : le tableur importé (§CHAMP-TABLEUR) et les destinataires du publipostage (§CHAMP-PUBLIPOSTAGE).
      tableur: { default: null, rendered: false },
      publipostage: { default: null, rendered: false },
      /** 0.56.0 (§ECRITS-MODELES-COURRIER) : le modèle de courrier de l'équipe dont vient le document. */
      modeleCourrier: { default: null, rendered: false },
      /** 0.71.0 (§ECRITS-MODELES-DOCUMENT) : le modèle de document de l'équipe dont vient le document. */
      modeleDocument: { default: null, rendered: false },
      /** 0.81.0 (§MODELES-GESTION) : ce document est la copie de travail d'un modèle (son numéro). */
      editionModele: { default: null, rendered: false },
      /** 0.76.0 (§CHAMP-AUTEUR) : qui a créé le document (son adresse) ; ses champs « Mon nom »… le suivent. */
      auteur: { default: null, rendered: false },
    };
  },
});

/** L'interligne d'un paragraphe ou d'un titre (null : celui du document). */
const Interligne = Extension.create({
  name: "interligne",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          interligne: {
            default: null,
            parseHTML: (el) => (el.style.lineHeight ? Number(el.style.lineHeight) || null : null),
            renderHTML: (a) => (a.interligne ? { style: `line-height: ${a.interligne}` } : {}),
          },
          // 0.52.0 (§ECRITS-RETRAIT) : un retrait à gauche, en cm (le bloc de signature d'un courrier, à 9 cm).
          retrait: {
            default: null,
            parseHTML: (el) => (el.dataset.retrait ? Number(el.dataset.retrait) || null : null),
            renderHTML: (a) => (a.retrait ? { "data-retrait": a.retrait, style: `margin-left: ${a.retrait}cm` } : {}),
          },
        },
      },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-LISTES-MELANGEES — Version 0.29.7 : des listes à plusieurs niveaux, mélangées.
 *
 * Le schéma permettait déjà d'imbriquer les listes (Tab, Maj + Tab) ; il manquait de pouvoir changer
 * le genre d'une sous-liste : sous « 1. Titre », une sous-liste naît numérotée comme sa mère, et
 * « - » tapé au début d'un élément restait un simple tiret. Désormais, « - » (ou « * ») suivi d'une
 * espace au début du premier paragraphe d'un élément fait de sa liste une liste à puces ; « 1. »
 * suivi d'une espace, une liste numérotée. Seule la liste la plus proche change : les niveaux
 * au-dessus gardent leur genre. Rien ne change au schéma (seulement la saisie), donc rien ne change
 * pour les postes qui écrivent en même temps.
 * --------------------------------------------------------------------------------------------- */

function regleGenreListe(motif: RegExp, genre: "bulletList" | "orderedList") {
  return new InputRule({
    find: motif,
    handler: ({ state, range, chain }) => {
      const $from = state.doc.resolve(range.from);
      if ($from.parent.type.name !== "paragraph" || $from.depth < 3 || range.from !== $from.start()) return null;
      const item = $from.node($from.depth - 1);
      if (item.type.name !== "listItem" || $from.index($from.depth - 1) !== 0) return null;
      const liste = $from.node($from.depth - 2);
      if (liste.type.name === genre || !["bulletList", "orderedList"].includes(liste.type.name)) return null;
      const position = $from.before($from.depth - 2);
      chain()
        .deleteRange(range)
        .command(({ tr }) => {
          tr.setNodeMarkup(position, state.schema.nodes[genre], genre === "orderedList" ? { start: 1 } : {});
          return true;
        })
        .run();
    },
  });
}

const ListesMelangees = Extension.create({
  name: "listesMelangees",
  // Avant les règles des listes elles-mêmes, qui ne savent qu'emballer un paragraphe hors liste.
  priority: 1000,
  addInputRules() {
    return [regleGenreListe(/^\s*([-+*•–])\s$/, "bulletList"), regleGenreListe(/^(\d+)[.)]\s$/, "orderedList")];
  },
});

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-IMAGES — Le nœud image (schéma).
 * --------------------------------------------------------------------------------------------- */

export const POSITIONS_IMAGE = ["gauche", "centre", "droite", "habillage-gauche", "habillage-droite"] as const;
export type PositionImage = (typeof POSITIONS_IMAGE)[number];

export interface Recadrage {
  /** Fractions de l'image d'origine (0 à 1). */
  x: number;
  y: number;
  l: number;
  h: number;
}

export interface AttrsImage {
  /** Ligne de la table ImagesEcrits (qui garde la pièce jointe en vie dans Grist). */
  image: number;
  /** Numéro de la pièce jointe Grist. */
  piece: number;
  /** Taille d'origine, en pixels. */
  largeurPx: number;
  hauteurPx: number;
  /** Largeur affichée, en centimètres. */
  largeur: number;
  recadrage: Recadrage | null;
  position: PositionImage;
  alt: string;
}

export function extensionImage(vue?: NodeViewRenderer) {
  return Node.create({
    name: "image",
    group: "block",
    atom: true,
    draggable: true,
    selectable: true,
    addAttributes() {
      return {
        image: { default: 0 },
        piece: { default: 0 },
        largeurPx: { default: 0 },
        hauteurPx: { default: 0 },
        largeur: { default: 8 },
        recadrage: { default: null },
        position: { default: "centre" },
        alt: { default: "" },
      };
    },
    parseHTML: () => [{ tag: "figure[data-image]" }],
    renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes({ "data-image": "" }, { "data-piece": HTMLAttributes.piece })],
    ...(vue ? { addNodeView: () => vue } : {}),
  });
}

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-ENTETE — Le nœud en-tête (schéma). Ses valeurs vides se remplissent automatiquement à
 * l'affichage (date du jour, agents choisis, papier à en-tête de la division) ; ce qui a été
 * modifié à la main y est gardé tel quel.
 * --------------------------------------------------------------------------------------------- */

export interface AttrsEnTete {
  /** Date de la lettre (AAAA-MM-JJ). */
  date: string;
  ville: string;
  /** Adresses des agents qui suivent l'affaire, dans l'ordre. */
  suivis: string[];
  /** Texte du bloc « suivi par », s'il a été modifié à la main (sinon, rempli automatiquement). */
  suiviTexte: string | null;
  /** Nom du service, à droite du bloc-marque, s'il a été modifié à la main. */
  service: string | null;
  /** 0.78.0 (§ENTETE-POLICE) : police de l'en-tête (null : celle du document), tailles en points (null : d'office). */
  police?: string | null;
  tailleSuivi?: number | null;
  tailleDate?: number | null;
  /** 0.52.0 : l'adresse du destinataire sous la date, comme dans un courrier (champ «Adresse postale»). */
  adresse?: boolean;
}

export function extensionEnTete(vue?: NodeViewRenderer) {
  return Node.create({
    name: "enTete",
    group: "block",
    atom: true,
    draggable: false,
    selectable: true,
    addAttributes() {
      return {
        date: { default: "" },
        ville: { default: "" },
        suivis: { default: [] },
        suiviTexte: { default: null },
        service: { default: null },
        adresse: { default: false },
        // 0.78.0 (§ENTETE-POLICE, souhait de Clément) : la police de l'en-tête (null : celle du document),
        // la taille du bloc « Affaire suivie par » (null : 8 pt) et celle de la date (null : celle du document).
        police: { default: null },
        tailleSuivi: { default: null },
        tailleDate: { default: null },
      };
    },
    parseHTML: () => [{ tag: "header[data-en-tete]" }],
    renderHTML: () => ["header", { "data-en-tete": "" }],
    ...(vue ? { addNodeView: () => vue } : {}),
  });
}

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-ICONE-NOEUD — Version 0.29.8 : une icône dans le texte, comme une lettre. Elle garde son
 * dessin (le document se suffit à lui-même) et prend la couleur et la taille du texte : un masque
 * CSS peint de la couleur du texte (currentColor).
 * --------------------------------------------------------------------------------------------- */

export interface AttrsIcone {
  nom: string;
  /** Le contenu de la balise svg (grille de 24 × 24). */
  dessin: string;
  /** Ce qu'un lecteur d'écran en dit. */
  libelle: string;
}

export const IconeTexte = Node.create({
  name: "icone",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      nom: { default: "", rendered: false },
      dessin: { default: "", rendered: false },
      libelle: { default: "", rendered: false },
    };
  },
  parseHTML: () => [
    {
      tag: "span[data-icone]",
      getAttrs: (el) => ({ nom: el.getAttribute("data-icone") ?? "", dessin: el.getAttribute("data-dessin") ?? "", libelle: el.getAttribute("aria-label") ?? "" }),
    },
  ],
  renderHTML: ({ node }) => [
    "span",
    {
      class: "icone-ecrit",
      "data-icone": node.attrs.nom,
      "data-dessin": node.attrs.dessin,
      role: "img",
      "aria-label": node.attrs.libelle || node.attrs.nom,
      style: `--icone: ${urlIcone(String(node.attrs.dessin))}`,
    },
  ],
  renderText: () => "",
});

/* ------------------------------------------------------------------------------------------------
 * L'ensemble.
 * --------------------------------------------------------------------------------------------- */

export function extensionsProcedure(vues: { image?: NodeViewRenderer; enTete?: NodeViewRenderer; champ?: NodeViewRenderer; signature?: NodeViewRenderer } = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      document: false,
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      strike: false,
      // L'annulation reste propre à chacun : Ctrl + Z défait mes frappes, jamais celles des autres.
      undoRedo: { depth: 200 },
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      trailingNode: false,
    }),
    Racine,
    TextStyle,
    FontFamily,
    FontSize,
    Color,
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
    Interligne,
    ListesMelangees,
    IconeTexte,
    extensionImage(vues.image),
    extensionEnTete(vues.enTete),
    // 0.50.0 : les champs de Courriers (§CHAMP-NOEUD), étape a de la fusion des deux outils.
    vues.champ ? NoeudChampBase.extend({ addNodeView: () => vues.champ! }) : NoeudChampBase,
    // 0.72.0 : la signature manuscrite, dont l'image reste sur le poste du signataire (§SIGNATURE-POSTE).
    extensionSignature(vues.signature),
    // 0.117.0 : les tableaux (§ECRITS-TABLEAU).
    ...extensionsTableau(),
  ];
}

let schema: ReturnType<typeof getSchema> | null = null;
/** Le schéma ProseMirror des écrits (le même sur tous les postes). */
export function schemaProcedure() {
  return (schema ??= getSchema(extensionsProcedure()));
}
