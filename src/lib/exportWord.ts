/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-WORD — Version 0.20.3 : un document ou une procédure, téléchargé en Word (.docx).
 *
 * Le fichier est fabriqué sur le poste, à partir du texte de l'éditeur (format JSON de ProseMirror).
 * J'ai voulu un vrai document Word, pas une imitation : les titres portent les styles « Titre 1 » et
 * « Titre 2 » (le volet de navigation de Word les reconnaît), les listes sont de vraies listes Word
 * (une liste numérotée repart à 1, une sous-liste se décale), les liens restent cliquables, et
 * l'encadré « À retenir » devient un paragraphe ombré, bordé de bleu France.
 */
import { strToU8, zipSync } from "fflate";
import { echapper } from "./word";

interface Noeud {
  type?: string;
  text?: string;
  content?: Noeud[];
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const BLEU = "000091";

/** Les styles : Normal, Titre (le nom du document), Titre 1 et 2, encadré, lien. */
const STYLES =
  `${ENTETE}<w:styles ${W}>` +
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
  `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:color w:val="161616"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>` +
  `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="${BLEU}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>` +
  '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>' +
  `<w:style w:type="paragraph" w:styleId="ARetenir"><w:name w:val="À retenir"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${BLEU}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F5F5FE"/><w:spacing w:before="60" w:after="60"/><w:ind w:left="227" w:right="113"/></w:pPr></w:style>` +
  `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${BLEU}"/><w:u w:val="single"/></w:rPr></w:style>` +
  "</w:styles>";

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

/** Le document Word d'un texte de l'éditeur, avec son titre. */
export function docxDepuisDocument(doc: Noeud, titre: string): Uint8Array {
  const liens: string[] = [];
  // Une liste numérotée = une numérotation propre (elle repart à son premier numéro) ; les puces se partagent la n° 1.
  const numerotations: number[] = [];
  const corps: string[] = [];

  const runs = (noeuds: Noeud[] | undefined): string =>
    (noeuds ?? [])
      .map((n) => {
        if (n.type === "hardBreak") return "<w:r><w:br/></w:r>";
        if (n.type !== "text" || !n.text) return "";
        const m = new Set((n.marks ?? []).map((x) => x.type));
        const lien = (n.marks ?? []).find((x) => x.type === "link")?.attrs?.href;
        const rPr = `<w:rPr>${lien ? '<w:rStyle w:val="Hyperlink"/>' : ""}${m.has("bold") ? "<w:b/>" : ""}${m.has("italic") ? "<w:i/>" : ""}${m.has("underline") && !lien ? '<w:u w:val="single"/>' : ""}</w:rPr>`;
        const r = `<w:r>${rPr}<w:t xml:space="preserve">${echapper(n.text)}</w:t></w:r>`;
        if (typeof lien !== "string" || !/^(https?:|mailto:|tel:)/i.test(lien)) return r;
        liens.push(lien);
        return `<w:hyperlink r:id="rIdLien${liens.length}">${r}</w:hyperlink>`;
      })
      .join("");

  const paragraphe = (n: Noeud, pPr = "") => corps.push(`<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${runs(n.content)}</w:p>`);

  const blocs = (noeuds: Noeud[] | undefined, contexte: { style?: string; niveau?: number } = {}) => {
    for (const n of noeuds ?? []) {
      const style = contexte.style ? `<w:pStyle w:val="${contexte.style}"/>` : "";
      if (n.type === "paragraph") paragraphe(n, style);
      else if (n.type === "heading") paragraphe(n, `<w:pStyle w:val="${Number(n.attrs?.level) >= 3 ? "Heading2" : "Heading1"}"/>`);
      else if (n.type === "horizontalRule") corps.push(`<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="DDDDDD"/></w:pBdr></w:pPr></w:p>`);
      else if (n.type === "blockquote") blocs(n.content, { ...contexte, style: "ARetenir" });
      else if (n.type === "bulletList" || n.type === "orderedList") {
        const niveau = contexte.niveau === undefined ? 0 : contexte.niveau + 1;
        let numId = 1;
        if (n.type === "orderedList") {
          numerotations.push(Number(n.attrs?.start) || 1);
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

  corps.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${echapper(titre)}</w:t></w:r></w:p>`);
  blocs(doc.content);

  const numbering =
    `${ENTETE}<w:numbering ${W}>` +
    `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${niveaux(false)}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${niveaux(true)}</w:abstractNum>` +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
    numerotations.map((debut, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="${debut}"/></w:lvlOverride></w:num>`).join("") +
    "</w:numbering>";
  const document =
    `${ENTETE}<w:document ${W}><w:body>${corps.join("")}` +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  const rels =
    `${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
    liens.map((l, i) => `<Relationship Id="rIdLien${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${echapper(l)}" TargetMode="External"/>`).join("") +
    "</Relationships>";
  return zipSync(
    {
      "[Content_Types].xml": strToU8(
        `${ENTETE}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
      ),
      "_rels/.rels": strToU8(`${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
      "word/_rels/document.xml.rels": strToU8(rels),
      "word/styles.xml": strToU8(STYLES),
      "word/numbering.xml": strToU8(numbering),
      "word/document.xml": strToU8(document),
    },
    { level: 6 },
  );
}

/** Le nom du fichier : le titre, sans les caractères que Windows refuse. */
export function nomFichierWord(titre: string): string {
  return `${(titre || "Document").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)}.docx`;
}
