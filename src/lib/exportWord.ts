/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-WORD — Un document ou une procédure, téléchargé en Word (.docx).
 *
 * Le fichier est fabriqué sur le poste, à partir du texte de l'éditeur (format JSON de ProseMirror).
 * J'ai voulu un vrai document Word, pas une imitation :
 *  - 0.20.3 : les titres portent les styles « Titre 1 » et « Titre 2 » (le volet de navigation de
 *    Word les reconnaît), les listes sont de vraies listes Word (une liste numérotée repart à 1, une
 *    sous-liste se décale), les liens restent cliquables, l'encadré « À retenir » devient un
 *    paragraphe ombré, bordé de bleu France ;
 *  - 0.21.0 : la police, la taille et l'interligne du document deviennent ceux du style « Normal » ;
 *    les marges, celles de la page ; police, taille et couleur d'un passage, alignement et
 *    interligne d'un paragraphe sont repris ; les images sont de vraies images Word (taille,
 *    recadrage, alignement ou habillage du texte) ; l'en-tête devient un tableau sans bordure,
 *    bloc-marque et nom du service en haut, bloc « suivi par » et date en dessous.
 *
 * Les images et l'en-tête demandent des données que l'export ne va pas chercher lui-même (octets
 * des images, papier à en-tête, agents) : l'appelant les lui fournit (Ressources), ce qui garde
 * cette fonction testable sans navigateur.
 */
import { dateEnLettres, largeurLogoUtile, ligneSuiviForte, lignesMention, proportionsMention } from "./papierEnTete";
import { AttrsSignature, texteSignature } from "./signature";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { echapper } from "./word";
import { TRAIT_SIMPLE, type Traits } from "./noeudTableau";
import { reglagesDe, type AttrsEnTete, type AttrsImage } from "./editeurProcedure";

export interface Noeud {
  type?: string;
  text?: string;
  content?: Noeud[];
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface ImageWord {
  octets: Uint8Array;
  /** « image/png » ou « image/jpeg ». */
  type: string;
}

export interface EnTeteResolu {
  service: string;
  suivi: string[];
  date: string;
  /** Le bloc-marque : numéro de pièce jointe et largeur sur la page (cm), s'il y en a un. */
  blocMarque: { piece: number; largeur: number; largeurPx: number; hauteurPx: number } | null;
  /** 0.21.1 : la mention à droite du bloc-marque, derrière un filet (vide : aucune). */
  mention?: string;
  /**
   * 0.48.0 : l'adresse du destinataire, sous la date, dans la colonne de droite (les courriers en
   * nombre : elle tombe dans la fenêtre de l'enveloppe, à côté du bloc « suivi par »).
   */
  adresse?: string[];
}

export interface Ressources {
  images?: Map<number, ImageWord>;
  /** 0.29.8 : les icônes dessinées en PNG, par clé « couleur|dessin » (voir iconesDuDocument). */
  icones?: Map<string, ImageWord>;
  enTete?: (a: AttrsEnTete) => EnTeteResolu;
  /** 0.50.0 : la valeur d'un champ (§CHAMP-REMPLIR) ; sans elle, le champ reste « «Nom» ». */
  champ?: (jeton: string) => string;
  /**
   * 0.51.0 : un publipostage (§CHAMP-PUBLIPOSTAGE) : le document repris une fois par destinataire,
   * chacun avec ses valeurs, une lettre par page. Prend le pas sur « champ ».
   */
  lettres?: ((jeton: string) => string)[];
  /** 0.72.0 (§SIGNATURE-POSTE) : l'image d'une signature, si elle est sur ce poste ; sinon une ligne de texte. */
  // 0.75.0 : par nœud, l'image composée (signature, nom, horodatage), en cm ; dx, dy : son débord à gauche et en haut.
  signature?: (a: AttrsSignature) => (ImageWord & { largeur: number; hauteur: number; dx: number; dy: number }) | null;
}

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const BLEU = "000091";
/** 1 cm = 567 vingtièmes de point (twips) = 360 000 EMU. */
const TWIPS_CM = 566.93;
const EMU_CM = 360000;

const rFonts = (police: string) => `<w:rFonts w:ascii="${echapper(police)}" w:hAnsi="${echapper(police)}" w:cs="${echapper(police)}" w:eastAsia="${echapper(police)}"/>`;
const demiPoints = (pt: number) => Math.round(pt * 2);

/** Les styles, construits sur les réglages du document. */
function styles(police: string, taille: number, interligne: number): string {
  const sz = demiPoints(taille);
  const t = (x: number) => `<w:sz w:val="${demiPoints(taille * x)}"/><w:szCs w:val="${demiPoints(taille * x)}"/>`;
  return (
    `${ENTETE}<w:styles ${W}>` +
    `<w:docDefaults><w:rPrDefault><w:rPr>${rFonts(police)}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="${Math.round(240 * interligne)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:color w:val="161616"/>${t(1.8)}</w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="${BLEU}"/>${t(1.3)}</w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/>${t(1.1)}</w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="ARetenir"><w:name w:val="À retenir"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${BLEU}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F5F5FE"/><w:spacing w:before="60" w:after="60"/><w:ind w:left="227" w:right="113"/></w:pPr></w:style>` +
    `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${BLEU}"/><w:u w:val="single"/></w:rPr></w:style>` +
    "</w:styles>"
  );
}

/** Un niveau de liste : tiret, puce, rond… ou numéro « 1. », « a. », « i. ». */
function niveaux(numerote: boolean): string {
  const puces = ["–", "•", "◦", "–"];
  const formats: [string, string][] = [["decimal", "%1."], ["lowerLetter", "%2."], ["lowerRoman", "%3."], ["decimal", "%4."]];
  return [0, 1, 2, 3]
    .map((n) => {
      const gauche = 425 + n * 425;
      const [fmt, texte] = numerote ? formats[n] : ["bullet", puces[n]];
      return `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${texte}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${gauche}" w:hanging="283"/></w:pPr>${numerote ? "" : '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>'}</w:lvl>`;
    })
    .join("");
}

const JC: Record<string, string> = { center: "center", right: "right", justify: "both" };

/** Le document Word d'un texte de l'éditeur, avec son titre. */
export function docxDepuisDocument(doc: Noeud, titre: string, ressources: Ressources = {}): Uint8Array {
  const reglages = reglagesDe(doc.attrs);
  const liens: string[] = [];
  const medias: { nom: string; octets: Uint8Array }[] = [];
  const mediaParPiece = new Map<number | string, string>();
  let dessins = 0;
  // Une liste numérotée = une numérotation propre (elle repart à son premier numéro) ; les puces se partagent la n° 1.
  const numerotations: [number, number][] = [];
  const corps: string[] = [];
  /** Image habillée en attente : ancrée au début du paragraphe suivant, pour que le texte l'entoure. */
  let ancreEnAttente = "";
  const largeurTexte = 21 - reglages.marges.gauche - reglages.marges.droite;
  let champCourant = ressources.champ;

  /** Le fichier d'une image, rangé une seule fois dans le .docx ; son identifiant de relation. */
  const media = (piece: number): string | null => {
    const deja = mediaParPiece.get(piece);
    if (deja) return deja;
    const img = ressources.images?.get(piece);
    if (!img) return null;
    const rid = `rIdImg${medias.length + 1}`;
    medias.push({ nom: `image${medias.length + 1}.${/png/i.test(img.type) ? "png" : "jpeg"}`, octets: img.octets });
    mediaParPiece.set(piece, rid);
    return rid;
  };

  /** Le fichier d'une icône (une par couleur et par dessin). */
  const mediaIcone = (cle: string): string | null => {
    const deja = mediaParPiece.get(cle);
    if (deja) return deja;
    const img = ressources.icones?.get(cle);
    if (!img) return null;
    const rid = `rIdImg${medias.length + 1}`;
    medias.push({ nom: `image${medias.length + 1}.png`, octets: img.octets });
    mediaParPiece.set(cle, rid);
    return rid;
  };

  /** Le dessin d'une image : en ligne, ou flottant (habillage carré) à gauche ou à droite. */
  const dessin = (rid: string, largeur: number, hauteur: number, alt: string, recadrage: AttrsImage["recadrage"], flottant: "" | "left" | "right" | { x: number; y: number }) => {
    dessins += 1;
    const cx = Math.round(largeur * EMU_CM);
    const cy = Math.round(hauteur * EMU_CM);
    const r = recadrage;
    const rect = r ? `<a:srcRect l="${Math.round(r.x * 100000)}" t="${Math.round(r.y * 100000)}" r="${Math.round((1 - r.x - r.l) * 100000)}" b="${Math.round((1 - r.y - r.h) * 100000)}"/>` : "";
    const graphique =
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>` +
      `<pic:nvPicPr><pic:cNvPr id="${dessins}" name="Image ${dessins}" descr="${echapper(alt)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${rid}"/>${rect}<a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic>`;
    const docPr = `<wp:docPr id="${dessins}" name="Image ${dessins}" descr="${echapper(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>`;
    // 0.74.0 : une image posée à une place précise (la signature tracée), par-dessus le texte.
    if (typeof flottant === "object") {
      return (
        `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251659264 + dessins}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
        `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>${Math.round(flottant.x * EMU_CM)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${Math.round(flottant.y * EMU_CM)}</wp:posOffset></wp:positionV>` +
        `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>${docPr}${graphique}</wp:anchor></w:drawing></w:r>`
      );
    }
    if (!flottant) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>${docPr}${graphique}</wp:inline></w:drawing></w:r>`;
    return (
      `<w:r><w:drawing><wp:anchor distT="45720" distB="45720" distL="${flottant === "right" ? 180000 : 0}" distR="${flottant === "left" ? 180000 : 0}" simplePos="0" relativeHeight="${251659264 + dessins}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${flottant}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/>${docPr}${graphique}</wp:anchor></w:drawing></w:r>`
    );
  };

  const runs = (noeuds: Noeud[] | undefined): string =>
    (noeuds ?? [])
      .map((n) => {
        if (n.type === "hardBreak") return "<w:r><w:br/></w:r>";
        if (n.type === "icone") {
          // 0.29.8 : une petite image dans la ligne, à la taille du texte (§ECRITS-ICONES).
          const { cle, taille } = cleIcone(n, reglages.taille);
          const rid = mediaIcone(cle);
          if (!rid) return "";
          const cm = (taille * 1.15) / 28.3465;
          return dessin(rid, cm, cm, String(n.attrs?.libelle ?? ""), null, "");
        }
        // 0.50.0 : un champ devient son texte, sur plusieurs lignes au besoin (une adresse).
        const texte = n.type === "champ" ? (champCourant?.(String(n.attrs?.jeton ?? "")) ?? `«${String(n.attrs?.jeton ?? "")}»`) : n.text;
        if ((n.type !== "text" && n.type !== "champ") || !texte) return "";
        const m = new Map((n.marks ?? []).map((x) => [x.type, x.attrs ?? {}]));
        const lien = m.get("link")?.href;
        const style = m.get("textStyle") ?? {};
        const police = typeof style.fontFamily === "string" ? style.fontFamily.split(",")[0].replace(/["']/g, "").trim() : "";
        const taille = typeof style.fontSize === "string" ? parseFloat(style.fontSize) : 0;
        const couleur = typeof style.color === "string" && /^#[0-9a-f]{6}$/i.test(style.color) ? style.color.slice(1) : "";
        const rPr =
          `<w:rPr>${lien ? '<w:rStyle w:val="Hyperlink"/>' : ""}${police ? rFonts(police) : ""}${m.has("bold") ? "<w:b/>" : ""}${m.has("italic") ? "<w:i/>" : ""}` +
          `${couleur && !lien ? `<w:color w:val="${couleur}"/>` : ""}${taille ? `<w:sz w:val="${demiPoints(taille)}"/><w:szCs w:val="${demiPoints(taille)}"/>` : ""}${m.has("underline") && !lien ? '<w:u w:val="single"/>' : ""}</w:rPr>`;
        const r = texte
          .split("\n")
          .map((l, i) => `<w:r>${rPr}${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${echapper(l)}</w:t></w:r>`)
          .join("");
        if (typeof lien !== "string" || !/^(https?:|mailto:|tel:)/i.test(lien)) return r;
        liens.push(lien);
        return `<w:hyperlink r:id="rIdLien${liens.length}">${r}</w:hyperlink>`;
      })
      .join("");

  /** Ce qu'un paragraphe ou un titre porte lui-même : alignement, interligne. */
  const proprietes = (n: Noeud, compact = false) => {
    const jc = JC[String(n.attrs?.textAlign ?? "")];
    const i = Number(n.attrs?.interligne);
    const r = Number(n.attrs?.retrait);
    // 0.117.0 : dans une case de tableau, pas d'espace sous le paragraphe ; l'interligne reste celui du document.
    if (compact) return `<w:spacing w:before="20" w:after="20"${i > 0 ? ` w:line="${Math.round(240 * i)}" w:lineRule="auto"` : ""}/>${jc ? `<w:jc w:val="${jc}"/>` : ""}`;
    return `${i > 0 ? `<w:spacing w:line="${Math.round(240 * i)}" w:lineRule="auto"/>` : ""}${r > 0 ? `<w:ind w:left="${Math.round(r * TWIPS_CM)}"/>` : ""}${jc ? `<w:jc w:val="${jc}"/>` : ""}`;
  };
  const paragraphe = (n: Noeud, pPr = "", compact = false) => {
    const pp = `${pPr}${proprietes(n, compact)}`;
    corps.push(`<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ""}${ancreEnAttente}${runs(n.content)}</w:p>`);
    ancreEnAttente = "";
  };

  const image = (n: Noeud) => {
    const a = n.attrs as unknown as AttrsImage;
    const rid = media(Number(a.piece));
    if (!rid) return;
    const r = a.recadrage ?? { x: 0, y: 0, l: 1, h: 1 };
    const largeur = Math.min(Number(a.largeur) || 8, largeurTexte);
    const hauteur = a.largeurPx && a.hauteurPx ? (largeur * (r.h * a.hauteurPx)) / (r.l * a.largeurPx) : largeur * 0.66;
    if (a.position === "habillage-gauche" || a.position === "habillage-droite") {
      ancreEnAttente += dessin(rid, largeur, hauteur, a.alt ?? "", a.recadrage ?? null, a.position === "habillage-gauche" ? "left" : "right");
      return;
    }
    const jc = a.position === "gauche" ? "left" : a.position === "droite" ? "right" : "center";
    corps.push(`<w:p><w:pPr><w:spacing w:before="60" w:after="120" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>${ancreEnAttente}${dessin(rid, largeur, hauteur, a.alt ?? "", a.recadrage ?? null, "")}</w:p>`);
    ancreEnAttente = "";
  };

  /** 0.72.0 (§SIGNATURE-POSTE) : la signature, décalée à 9 cm comme un bloc de signature. */
  const signature = (n: Noeud) => {
    const a = n.attrs as unknown as AttrsSignature;
    // 0.76.0, 0.78.0 : une zone de signature ne s'imprime qu'avec la signature de qui exporte (§SIGNATURE-ZONE).
    const img = ressources.signature?.(a);
    if (!a.email && !img) return;
    const retrait = `<w:ind w:left="${Math.round(9 * TWIPS_CM)}"/>`;
    const cle = `signature:${JSON.stringify(a)}`;
    let rid = mediaParPiece.get(cle) ?? null;
    if (img && !rid) {
      rid = `rIdImg${medias.length + 1}`;
      medias.push({ nom: `image${medias.length + 1}.png`, octets: img.octets });
      mediaParPiece.set(cle, rid);
    }
    // 0.74.0 : posée librement, elle s'accroche au paragraphe qui suit, à sa place exacte.
    if (img && rid && a.gauche != null) {
      ancreEnAttente += dessin(rid, img.largeur, img.hauteur, `Signature de ${a.nom ?? ""}`, null, { x: (Number(a.gauche) || 0) - img.dx, y: (Number(a.haut) || 0) - img.dy });
      return;
    }
    if (img && rid) {
      const k = Math.min(1, (largeurTexte - 9) / img.largeur);
      const largeur = img.largeur * k;
      const hauteur = img.hauteur * k;
      corps.push(`<w:p><w:pPr><w:spacing w:before="60" w:after="60"/>${retrait}</w:pPr>${dessin(rid, largeur, hauteur, `Signature de ${a.nom ?? ""}`, null, "")}</w:p>`);
    } else {
      corps.push(`<w:p><w:pPr>${retrait}</w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${echapper(texteSignature(a, dateEnLettres))}</w:t></w:r></w:p>`);
    }
  };

  /** L'en-tête : un tableau sans bordure, deux colonnes, deux rangées. */
  const enTete = (n: Noeud) => {
    const brut = ressources.enTete?.(n.attrs as unknown as AttrsEnTete);
    if (!brut) return;
    // 0.52.0 (§ENTETE-ADRESSE) : l'adresse du destinataire de cette lettre, sous la date.
    const e = n.attrs?.adresse ? { ...brut, adresse: (champCourant?.("Adresse postale") ?? "«Adresse postale»").split("\n") } : brut;
    const total = Math.round(largeurTexte * TWIPS_CM);
    const mention = (e.mention ?? "").trim();
    // §PAPIER-MENTION-PROPORTIONS : avec une mention, la colonne de gauche se partage entre le logo
    // (et l'écart jusqu'au filet), puis la mention ; la colonne s'élargit pour tenir la mention.
    // §PAPIER-LARGEUR-UTILE : réduit si l'en-tête ne tient pas dans la largeur du texte.
    const lLogo = mention ? largeurLogoUtile({ largeurBloc: e.blocMarque?.largeur ?? 4, mentionBloc: mention }, largeurTexte) : (e.blocMarque?.largeur ?? 4);
    const pm = proportionsMention(lLogo);
    const gauche = mention ? Math.min(Math.round(lLogo * 2.35 * TWIPS_CM), total - Math.round(4.5 * TWIPS_CM)) : Math.round(total * 0.58);
    const droite = total - gauche;
    const colLogo = mention ? Math.round((lLogo + pm.ecart) * TWIPS_CM) : gauche;
    const colMention = gauche - colLogo;
    // Corps en demi-points ; interligne exact. Word pose la ligne de base à 0,9 corps environ du haut d'une
    // ligne exacte de 1,2 corps (mesuré sur le rendu ; Marianne garde 0,4 corps sous la ligne de base).
    const corpsPt = (pm.corps / 2.54) * 72;
    const texteMention = mention
      ? lignesMention(mention)
          .map((l, i) => `<w:p><w:pPr><w:spacing w:before="${i === 0 ? Math.max(0, Math.round(((pm.premiereBase / 2.54) * 72 - 0.9 * corpsPt) * 20)) : 0}" w:after="0" w:line="${Math.round(corpsPt * pm.interligne * 20)}" w:lineRule="exact"/><w:ind w:left="${Math.round(pm.retrait * TWIPS_CM)}"/></w:pPr><w:r><w:rPr>${rFonts("Marianne")}<w:b/><w:sz w:val="${Math.max(8, Math.round(corpsPt * 2))}"/><w:szCs w:val="${Math.max(8, Math.round(corpsPt * 2))}"/></w:rPr><w:t xml:space="preserve">${echapper(l)}</w:t></w:r></w:p>`)
          .join("")
      : "";
    const filet = Math.min(24, Math.max(4, Math.round(((pm.filet / 2.54) * 72) * 8)));
    const cellule = (largeur: number, contenu: string, vAlign = "top", plus = "") => `<w:tc><w:tcPr><w:tcW w:w="${largeur}" w:type="dxa"/>${plus}<w:vAlign w:val="${vAlign}"/></w:tcPr>${contenu || "<w:p/>"}</w:tc>`;
    let bloc = "";
    if (e.blocMarque) {
      const rid = media(e.blocMarque.piece);
      const l = mention ? lLogo : Math.min(e.blocMarque.largeur, colLogo / TWIPS_CM);
      const h = e.blocMarque.largeurPx ? (l * e.blocMarque.hauteurPx) / e.blocMarque.largeurPx : 3;
      if (rid) bloc = `<w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>${dessin(rid, l, h, "Bloc-marque", null, "")}</w:p>`;
    }
    // §PAPIER-SERVICE-PROPORTIONS : avec une mention, le service suit le logo ; Word pose la ligne
    // de base à (interligne − 0,3) corps du haut d'une ligne exacte.
    const corpsServicePt = (pm.corpsService / 2.54) * 72;
    const service = e.service
      .split("\n")
      .map((l, i) =>
        mention
          ? `<w:p><w:pPr><w:spacing w:before="${i === 0 ? Math.max(0, Math.round(((pm.baseService / 2.54) * 72 - (pm.interligneService - 0.3) * corpsServicePt) * 20)) : 0}" w:after="0" w:line="${Math.round(corpsServicePt * pm.interligneService * 20)}" w:lineRule="exact"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${rFonts("Marianne")}<w:b/><w:sz w:val="${Math.round(corpsServicePt * 2)}"/><w:szCs w:val="${Math.round(corpsServicePt * 2)}"/></w:rPr><w:t xml:space="preserve">${echapper(l)}</w:t></w:r></w:p>`
          : `<w:p><w:pPr><w:spacing w:after="0" w:line="264" w:lineRule="auto"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${rFonts("Marianne")}<w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">${echapper(l)}</w:t></w:r></w:p>`,
      )
      .join("");
    // 0.78.0 (§ENTETE-POLICE) : la police de l'en-tête suit celle du document, sauf choix contraire.
    const policeEnTete = String(n.attrs?.police || reglages.police);
    const szSuivi = Math.round((Number(n.attrs?.tailleSuivi) || 8) * 2);
    const tailleDate = Number(n.attrs?.tailleDate) || 0;
    const rPrDate = `<w:rPr>${n.attrs?.police ? rFonts(policeEnTete) : ""}${tailleDate ? `<w:sz w:val="${tailleDate * 2}"/><w:szCs w:val="${tailleDate * 2}"/>` : ""}</w:rPr>`;
    const suivi = e.suivi
      .map((l, i) => `<w:p><w:pPr><w:spacing w:before="${i === 0 ? 800 : 0}" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr>${rFonts(policeEnTete)}${ligneSuiviForte(l, i) ? "<w:b/>" : ""}<w:sz w:val="${szSuivi}"/><w:szCs w:val="${szSuivi}"/></w:rPr><w:t xml:space="preserve">${echapper(l)}</w:t></w:r></w:p>`)
      .join("");
    const date =
      `<w:p><w:pPr><w:spacing w:before="800" w:after="0"/><w:jc w:val="right"/></w:pPr><w:r>${rPrDate}<w:t xml:space="preserve">${echapper(e.date)}</w:t></w:r></w:p>` +
      (e.adresse ?? []).map((l, i) => `<w:p><w:pPr><w:spacing w:before="${i === 0 ? 600 : 0}" w:after="0"/></w:pPr><w:r>${rPrDate}<w:t xml:space="preserve">${echapper(l)}</w:t></w:r></w:p>`).join("");
    const sansBord = ["top", "left", "bottom", "right", "insideH", "insideV"].map((c) => `<w:${c} w:val="nil"/>`).join("");
    corps.push(
      `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${sansBord}</w:tblBorders><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr>` +
        (mention
          ? `<w:tblGrid><w:gridCol w:w="${colLogo}"/><w:gridCol w:w="${colMention}"/><w:gridCol w:w="${droite}"/></w:tblGrid>` +
            `<w:tr>${cellule(colLogo, bloc, "top")}${cellule(colMention, texteMention, "top", `<w:tcBorders><w:left w:val="single" w:sz="${filet}" w:space="0" w:color="000000"/></w:tcBorders>`)}${cellule(droite, service, "top")}</w:tr>` +
            `<w:tr>${cellule(gauche, suivi, "top", '<w:gridSpan w:val="2"/>')}${cellule(droite, date)}</w:tr>`
          : `<w:tblGrid><w:gridCol w:w="${gauche}"/><w:gridCol w:w="${droite}"/></w:tblGrid>` +
            `<w:tr>${cellule(gauche, bloc, "center")}${cellule(droite, service, "center")}</w:tr>` +
            `<w:tr>${cellule(gauche, suivi)}${cellule(droite, date)}</w:tr>`) +
        `</w:tbl><w:p><w:pPr><w:spacing w:after="240"/></w:pPr></w:p>`,
    );
  };

  /** 0.117.0 (§ECRITS-TABLEAU-WORD) : un tableau, ses largeurs, ses fusions, ses couleurs et ses bordures. */
  const tableau = (n: Noeud) => {
    const rangees = n.content ?? [];
    // Où tombe chaque case, fusions en hauteur comprises.
    const grille: { x: Noeud; suite: boolean; c: number; w: number }[][] = rangees.map(() => []);
    const pris = rangees.map(() => new Set<number>());
    let nb = 0;
    rangees.forEach((r, l) => {
      let c = 0;
      for (const x of r.content ?? []) {
        while (pris[l].has(c)) c++;
        const [w, h] = [Number(x.attrs?.colspan) || 1, Number(x.attrs?.rowspan) || 1];
        for (let i = l; i < Math.min(rangees.length, l + h); i++) {
          grille[i].push({ x, suite: i > l, c, w });
          for (let j = c; j < c + w; j++) pris[i].add(j);
        }
        c += w;
        nb = Math.max(nb, c);
      }
    });
    if (!nb) return;
    const lus: number[] = Array.from({ length: nb }, () => 0);
    for (const y of grille.flat()) ((y.x.attrs?.colwidth as number[] | null) ?? []).forEach((v, i) => (lus[y.c + i] ||= Number(v) || 0));
    const connus = lus.filter(Boolean);
    const cmPage = (connus.reduce((a, b) => a + b, 0) * 2.54) / 96;
    // Une colonne sans largeur prend sa part de ce qui reste, comme à l'écran.
    const reste = connus.length === nb ? 0 : Math.max(1, largeurTexte - cmPage) / (nb - connus.length);
    const cm = lus.map((v) => (v ? (v * 2.54) / 96 : reste));
    const k = Math.min(1, largeurTexte / cm.reduce((a, b) => a + b, 0));
    const tw = cm.map((v) => Math.max(120, Math.round(v * k * TWIPS_CM)));
    const bord = (nom: string, t: string | undefined) => {
      const m = /^([\d.]+)px (\w+) #([0-9a-f]{6})$/i.exec(t ?? "");
      return m ? `<w:${nom} w:val="${m[2] === "solid" ? "single" : m[2]}" w:sz="${Math.max(4, Math.min(48, Math.round(Number(m[1]) * (m[2] === "double" ? 2 : 6))))}" w:space="0" w:color="${m[3].toUpperCase()}"/>` : `<w:${nom} w:val="nil"/>`;
    };
    const ancre = ancreEnAttente;
    ancreEnAttente = "";
    if (ancre) corps.push(`<w:p>${ancre}</w:p>`);
    const xml = grille.map((r, l) => {
      const cases = [...r].sort((a, b) => a.c - b.c).map(({ x, suite, c, w }) => {
        const a = x.attrs ?? {};
        const t = (a.traits as Traits | null) ?? { h: TRAIT_SIMPLE, b: TRAIT_SIMPLE, g: TRAIT_SIMPLE, d: TRAIT_SIMPLE };
        const fond = /^#[0-9a-f]{6}$/i.test(String(a.fond)) ? String(a.fond).slice(1).toUpperCase() : "";
        const debut = corps.length;
        if (!suite) blocs(x.content, { compact: true });
        const dedans = corps.splice(debut).join("");
        return (
          `<w:tc><w:tcPr><w:tcW w:w="${tw.slice(c, c + w).reduce((p, q) => p + q, 0)}" w:type="dxa"/>${w > 1 ? `<w:gridSpan w:val="${w}"/>` : ""}${Number(a.rowspan) > 1 ? `<w:vMerge${suite ? "" : ' w:val="restart"'}/>` : ""}` +
          `<w:tcBorders>${bord("top", t.h)}${bord("left", t.g)}${bord("bottom", t.b)}${bord("right", t.d)}</w:tcBorders>${fond ? `<w:shd w:val="clear" w:color="auto" w:fill="${fond}"/>` : ""}` +
          `<w:vAlign w:val="${a.haut === "middle" ? "center" : a.haut === "bottom" ? "bottom" : "top"}"/></w:tcPr>${dedans || "<w:p/>"}</w:tc>`
        );
      });
      const titres = r.length > 0 && r.every((y) => y.x.type === "tableHeader") && grille.slice(0, l).every((y) => y.every((z) => z.x.type === "tableHeader"));
      return `<w:tr><w:trPr><w:cantSplit/>${titres ? "<w:tblHeader/>" : ""}</w:trPr>${cases.join("")}</w:tr>`;
    });
    corps.push(
      `<w:tbl><w:tblPr><w:tblW w:w="${tw.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${tw.map((v) => `<w:gridCol w:w="${v}"/>`).join("")}</w:tblGrid>${xml.join("")}</w:tbl>` +
        '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/></w:pPr></w:p>',
    );
  };

  const blocs = (noeuds: Noeud[] | undefined, contexte: { style?: string; niveau?: number; compact?: boolean } = {}) => {
    for (const n of noeuds ?? []) {
      const style = contexte.style ? `<w:pStyle w:val="${contexte.style}"/>` : "";
      if (n.type === "paragraph") paragraphe(n, style, contexte.compact);
      else if (n.type === "heading") paragraphe(n, `<w:pStyle w:val="${Number(n.attrs?.level) >= 3 ? "Heading2" : "Heading1"}"/>`);
      else if (n.type === "image") image(n);
      else if (n.type === "enTete") enTete(n);
      else if (n.type === "signature") signature(n);
      else if (n.type === "table") tableau(n);
      else if (n.type === "horizontalRule") corps.push(`<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="DDDDDD"/></w:pBdr></w:pPr></w:p>`);
      else if (n.type === "blockquote") blocs(n.content, { ...contexte, style: "ARetenir" });
      else if (n.type === "bulletList" || n.type === "orderedList") {
        const niveau = contexte.niveau === undefined ? 0 : contexte.niveau + 1;
        let numId = 1;
        if (n.type === "orderedList") {
          // 0.29.7 : le niveau de la liste, pour que son premier numéro s'applique au bon niveau.
          numerotations.push([Number(n.attrs?.start) || 1, Math.min(niveau, 3)]);
          numId = numerotations.length + 1;
        }
        for (const item of n.content ?? []) {
          (item.content ?? []).forEach((enfant, i) => {
            if (enfant.type === "paragraph" && i === 0) {
              paragraphe(enfant, `${style}<w:numPr><w:ilvl w:val="${Math.min(niveau, 3)}"/><w:numId w:val="${numId}"/></w:numPr><w:spacing w:after="60"/>`);
            } else if (enfant.type === "paragraph") {
              paragraphe(enfant, `${style}<w:ind w:left="${425 + Math.min(niveau, 3) * 425}"/>`);
            } else blocs([enfant], { ...contexte, niveau });
          });
        }
      } else if (n.content) blocs(n.content, contexte);
    }
  };

  // 0.51.0 : une lettre par destinataire, chacune sur sa page (le saut de page suit la précédente).
  const tours: (((jeton: string) => string) | undefined)[] = ressources.lettres?.length ? ressources.lettres : [ressources.champ];
  tours.forEach((f, i) => {
    champCourant = f;
    if (i > 0) corps.push('<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>');
    // Le titre du document n'est repris en tête que s'il n'y a pas d'en-tête de courrier.
    if (doc.content?.[0]?.type !== "enTete") corps.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${echapper(titre)}</w:t></w:r></w:p>`);
    blocs(doc.content);
    if (ancreEnAttente) corps.push(`<w:p>${ancreEnAttente}</w:p>`);
    ancreEnAttente = "";
  });

  const numbering =
    `${ENTETE}<w:numbering ${W}>` +
    `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${niveaux(false)}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${niveaux(true)}</w:abstractNum>` +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
    numerotations.map(([debut, niveau], i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="${niveau}"><w:startOverride w:val="${debut}"/></w:lvlOverride></w:num>`).join("") +
    "</w:numbering>";
  const m = reglages.marges;
  const document =
    `${ENTETE}<w:document ${W}><w:body>${corps.join("")}` +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${Math.round(m.haut * TWIPS_CM)}" w:right="${Math.round(m.droite * TWIPS_CM)}" w:bottom="${Math.round(m.bas * TWIPS_CM)}" w:left="${Math.round(m.gauche * TWIPS_CM)}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rels =
    `${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
    liens.map((l, i) => `<Relationship Id="rIdLien${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${echapper(l)}" TargetMode="External"/>`).join("") +
    medias.map((x, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${x.nom}"/>`).join("") +
    "</Relationships>";
  const fichiers: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `${ENTETE}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(`${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(rels),
    "word/styles.xml": strToU8(styles(reglages.police, reglages.taille, reglages.interligne)),
    "word/numbering.xml": strToU8(numbering),
    "word/document.xml": strToU8(document),
  };
  for (const x of medias) fichiers[`word/media/${x.nom}`] = x.octets;
  return zipSync(fichiers, { level: 6 });
}

/**
 * §COURRIERS-ENTETE-WORD — Version 0.48.0 : l'en-tête seul, pour un courrier en nombre.
 *
 * Je fabrique un petit document qui ne contient que l'en-tête, avec les mêmes marges que le
 * courrier, et j'en reprends le tableau et l'image : l'en-tête des courriers est ainsi exactement
 * celui des documents de « Rédiger », sans deuxième façon de le dessiner.
 */
export function enTeteSeul(e: EnTeteResolu, image: ImageWord | null, marge: number): { xml: string; medias: { nom: string; octets: Uint8Array }[] } {
  const images = new Map<number, ImageWord>();
  if (e.blocMarque && image) images.set(e.blocMarque.piece, image);
  const doc: Noeud = { type: "doc", attrs: { marges: { haut: marge, bas: marge, gauche: marge, droite: marge } }, content: [{ type: "enTete", attrs: {} }] };
  const z = unzipSync(docxDepuisDocument(doc, "", { images, enTete: () => e }));
  const document = strFromU8(z["word/document.xml"]);
  const xml = document.slice(document.indexOf("<w:body>") + 8, document.lastIndexOf("<w:sectPr>"));
  const medias = Object.keys(z).filter((n) => n.startsWith("word/media/")).sort().map((n) => ({ nom: n.slice(11), octets: z[n] }));
  return { xml, medias };
}

/** Les pièces jointes images d'un texte (à aller chercher avant l'export). */
/** La couleur et la taille (points) d'une icône, d'après le texte qui l'entoure ; sa clé d'image. */
export function cleIcone(n: Noeud, tailleDocument: number): { cle: string; couleur: string; taille: number } {
  const style = (n.marks ?? []).find((m) => m.type === "textStyle")?.attrs ?? {};
  const couleur = typeof style.color === "string" && /^#[0-9a-f]{6}$/i.test(style.color) ? style.color.toLowerCase() : "#161616";
  const taille = typeof style.fontSize === "string" && parseFloat(style.fontSize) > 0 ? parseFloat(style.fontSize) : tailleDocument;
  return { cle: `${couleur}|${String(n.attrs?.dessin ?? "")}`, couleur, taille };
}

/** Les icônes d'un document, une par couleur et par dessin, à dessiner avant l'export. */
export function iconesDuDocument(doc: Noeud): { cle: string; dessin: string; couleur: string }[] {
  const t = reglagesDe(doc.attrs).taille;
  const vues = new Map<string, { cle: string; dessin: string; couleur: string }>();
  const parcourir = (n: Noeud) => {
    if (n.type === "icone" && n.attrs?.dessin) {
      const { cle, couleur } = cleIcone(n, t);
      vues.set(cle, { cle, dessin: String(n.attrs.dessin), couleur });
    }
    for (const e of n.content ?? []) parcourir(e);
  };
  parcourir(doc);
  return [...vues.values()];
}

export function piecesDuDocument(doc: Noeud): number[] {
  const pieces = new Set<number>();
  const parcourir = (n: Noeud) => {
    if (n.type === "image" && Number(n.attrs?.piece) > 0) pieces.add(Number(n.attrs!.piece));
    for (const e of n.content ?? []) parcourir(e);
  };
  parcourir(doc);
  return [...pieces];
}

/** Le nom du fichier : le titre, sans les caractères que Windows refuse. */
export function nomFichierWord(titre: string): string {
  return `${(titre || "Document").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)}.docx`;
}
