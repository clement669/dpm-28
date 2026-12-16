/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ARRETE-XLSX — Version 0.92.0 : le classeur de l'arrêté, à la mise en page de la division.
 *
 * Je reproduis le fichier que la division signe : deux feuilles (« 1ère page Arrêté » et « Arrêté
 * Mesures ajustements »), Arial 11 sur la première page, Marianne sur le tableau (16 pour les
 * titres, 14 pour le texte, 12 en gras pour l'UAI), les sept bandes grises à bords épais, les
 * colonnes aux mêmes largeurs, l'A4 en portrait ajusté à la largeur, le bloc-marque en haut à
 * gauche. Les styles sont écrits une fois pour toutes, sans les petites irrégularités d'un fichier
 * retouché à la main pendant des années (une cellule restée en rouge, une bordure plus fine) : le
 * tableau sort net, et il reste un vrai classeur qu'on peut encore reprendre dans Excel.
 */
import { strToU8, zipSync } from "fflate";
import { avecAnnee, faitA, LigneArrete, libelleArrete, partiesArrete, sens, TextesArrete } from "./arrete";

export interface ImageArrete {
  octets: Uint8Array;
  type: "png" | "jpeg";
  /** Les proportions de l'image (pixels) : la hauteur suit la largeur posée. */
  largeurPx: number;
  hauteurPx: number;
}

const echapper = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/* §ARRETE-XLSX-STYLES — Les styles, déclarés par leur sens ; je les numérote à la volée. */

type Bord = "" | "thin" | "medium";
interface Style {
  police: "arial" | "marianne";
  taille: number;
  gras?: boolean;
  italique?: boolean;
  souligne?: boolean;
  gris?: boolean;
  bords?: [Bord, Bord, Bord, Bord]; // gauche, droite, haut, bas
  h?: "left" | "center" | "right";
  v?: "top" | "center";
  retrait?: number;
  retour?: boolean;
  reduire?: boolean;
  texte?: boolean;
}

class Styles {
  private polices: string[] = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
  private remplissages = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private bords: string[] = ["<border><left/><right/><top/><bottom/><diagonal/></border>"];
  private xfs: string[] = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  private index = new Map<string, number>();

  private ajout(liste: string[], x: string): number {
    const i = liste.indexOf(x);
    if (i >= 0) return i;
    liste.push(x);
    return liste.length - 1;
  }

  id(s: Style): number {
    const cle = JSON.stringify(s);
    const deja = this.index.get(cle);
    if (deja !== undefined) return deja;
    const nom = s.police === "arial" ? '<name val="Arial"/><family val="2"/>' : '<name val="Marianne"/>';
    const police = this.ajout(this.polices, `<font>${s.gras ? "<b/>" : ""}${s.italique ? "<i/>" : ""}${s.souligne ? "<u/>" : ""}<sz val="${s.taille}"/><color theme="1"/>${nom}</font>`);
    const fond = this.ajout(this.remplissages, s.gris ? '<fill><patternFill patternType="solid"><fgColor theme="0" tint="-0.249977111117893"/><bgColor indexed="64"/></patternFill></fill>' : '<fill><patternFill patternType="none"/></fill>');
    const b = s.bords ?? ["", "", "", ""];
    const trait = (nom: string, t: Bord) => (t ? `<${nom} style="${t}"><color indexed="64"/></${nom}>` : `<${nom}/>`);
    const bord = this.ajout(this.bords, `<border>${trait("left", b[0])}${trait("right", b[1])}${trait("top", b[2])}${trait("bottom", b[3])}<diagonal/></border>`);
    const al = [s.h ? `horizontal="${s.h}"` : "", `vertical="${s.v ?? "center"}"`, s.retour ? 'wrapText="1"' : "", s.retrait ? `indent="${s.retrait}"` : "", s.reduire ? 'shrinkToFit="1"' : ""].filter(Boolean).join(" ");
    const xf = `<xf numFmtId="${s.texte ? 49 : 0}" fontId="${police}" fillId="${fond}" borderId="${bord}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${al}/></xf>`;
    this.xfs.push(xf);
    const id = this.xfs.length - 1;
    this.index.set(cle, id);
    return id;
  }

  xml(): string {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${this.polices.length}">${this.polices.join("")}</fonts><fills count="${this.remplissages.length}">${this.remplissages.join("")}</fills><borders count="${this.bords.length}">${this.bords.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${this.xfs.length}">${this.xfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
}

/* §ARRETE-XLSX-FEUILLE — Une feuille : des lignes de cellules stylées, des fusions, une mise en page. */

type Valeur = string | number | null;
interface Cel {
  col: string;
  v: Valeur;
  s: number;
}
interface Rangee {
  ht?: number;
  cellules: Cel[];
}

function xmlCellule(c: Cel, r: number): string {
  const ref = `${c.col}${r}`;
  if (c.v === null || c.v === "") return `<c r="${ref}" s="${c.s}"/>`;
  if (typeof c.v === "number") return `<c r="${ref}" s="${c.s}"><v>${c.v}</v></c>`;
  return `<c r="${ref}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${echapper(c.v)}</t></is></c>`;
}

function xmlRangees(rangees: Rangee[]): string {
  return rangees.map((x, i) => `<row r="${i + 1}"${x.ht ? ` ht="${x.ht}" customHeight="1"` : ""}>${x.cellules.map((c) => xmlCellule(c, i + 1)).join("")}</row>`).join("");
}

/** Une hauteur de ligne qui laisse tenir un texte qui passe à la ligne (Excel ne l'ajuste pas seul sur une fusion). */
function hauteurTexte(texte: string, caracteresParLigne: number, hauteurLigne: number, minimum: number): number {
  const lignes = texte.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / caracteresParLigne)), 0);
  return Math.max(minimum, Math.round(lignes * hauteurLigne * 4) / 4);
}

/** La première page : service en haut à droite, les « Vu », l'autorité, « ARRÊTE », l'objet. */
function premierePage(t: TextesArrete, st: Styles, avecImage: boolean): string {
  const vu = st.id({ police: "arial", taille: 11, h: "left", retour: true });
  const service = st.id({ police: "arial", taille: 12, gras: true, h: "right", v: "top", retour: true, retrait: 1 });
  const arrete = st.id({ police: "arial", taille: 11.5, gras: true, souligne: true, h: "center" });
  const r: Rangee[] = [];
  const vide = (ht?: number) => r.push({ ht, cellules: [] });
  r.push({ ht: 15.75, cellules: [{ col: "F", v: t.service, s: service }] });
  while (r.length < 10) vide();
  const fusions = ["F1:H4"];
  // Chaque paragraphe occupe les colonnes B à H (≈ 80 caractères d'Arial 11 par ligne, en comptant large).
  const paragraphe = (texte: string, apres = 2) => {
    r.push({ ht: hauteurTexte(texte, 80, 15, 15), cellules: [{ col: "B", v: texte, s: vu }] });
    fusions.push(`B${r.length}:H${r.length}`);
    for (let i = 0; i < apres; i++) vide();
  };
  for (const v of t.vus.filter((x) => x.trim())) paragraphe(v.trim());
  vide();
  paragraphe(t.autorite.trim(), 1);
  vide(6);
  r.push({ ht: 21.75, cellules: [{ col: "A", v: "ARRÊTE", s: arrete }] });
  fusions.push(`A${r.length}:H${r.length}`);
  vide();
  vide();
  vide();
  paragraphe(avecAnnee(t.objet, t.rentree).trim(), 0);
  const fin = r.length;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:H${fin}"/><sheetViews><sheetView view="pageBreakPreview" zoomScaleSheetLayoutView="100" workbookViewId="0"/></sheetViews><sheetFormatPr baseColWidth="10" defaultRowHeight="15"/><cols><col min="1" max="1" width="3.42578125" customWidth="1"/><col min="2" max="4" width="11.42578125" customWidth="1"/><col min="5" max="5" width="18.7109375" customWidth="1"/><col min="6" max="6" width="11.42578125" customWidth="1"/><col min="7" max="7" width="10.140625" customWidth="1"/><col min="8" max="8" width="16" customWidth="1"/></cols><sheetData>${xmlRangees(r)}</sheetData><mergeCells count="${fusions.length}">${fusions.map((f) => `<mergeCell ref="${f}"/>`).join("")}</mergeCells><pageMargins left="0.70866141732283472" right="0.31496062992125984" top="0.74803149606299213" bottom="0.74803149606299213" header="0.31496062992125984" footer="0.31496062992125984"/><pageSetup paperSize="9" scale="98" orientation="portrait"/>${avecImage ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
}

/** La feuille de l'article 1 : le tableau en sept parties, l'article 2 et la signature. */
function feuilleMesures(t: TextesArrete, lignes: LigneArrete[], st: Styles): { xml: string; fin: number } {
  const M = (s: Omit<Style, "police">) => st.id({ police: "marianne", ...s });
  const titre = M({ taille: 16, gras: true, h: "left" });
  const intro = M({ taille: 16, h: "left", v: "center", retour: true });
  // En-tête du tableau.
  const eUai = M({ taille: 16, gras: true, h: "left", retrait: 1, bords: ["medium", "thin", "medium", "medium"] });
  const eEcole = M({ taille: 16, gras: true, h: "center", bords: ["", "", "medium", "medium"] });
  const ePlus = M({ taille: 14, gras: true, h: "center", bords: ["medium", "thin", "medium", "medium"] });
  const eMoins = M({ taille: 14, gras: true, h: "center", bords: ["thin", "medium", "medium", "medium"] });
  const eObs = M({ taille: 16, gras: true, h: "center", bords: ["", "medium", "medium", "medium"] });
  // Bandes grises.
  const gTitre = M({ taille: 14, gras: true, italique: true, gris: true, h: "left", retrait: 1, bords: ["medium", "", "medium", "medium"] });
  const gTitreSuite = M({ taille: 14, gras: true, italique: true, gris: true, h: "left", retrait: 1, bords: ["", "", "medium", "medium"] });
  const gPlus = M({ taille: 14, gras: true, gris: true, h: "center", bords: ["medium", "thin", "medium", "medium"] });
  const gMoins = M({ taille: 14, gras: true, gris: true, h: "center", bords: ["thin", "medium", "medium", "medium"] });
  const gObs = M({ taille: 14, gris: true, h: "right", bords: ["", "medium", "medium", "medium"] });
  // Lignes du tableau (la dernière ferme le cadre d'un trait épais).
  const ligne = (dernier: boolean) => {
    const bas: Bord = dernier ? "medium" : "thin";
    return {
      uai: M({ taille: 12, gras: true, h: "left", retrait: 1, reduire: true, texte: true, bords: ["medium", "thin", "thin", bas] }),
      ecole: M({ taille: 14, h: "left", reduire: true, texte: true, bords: ["thin", "", "thin", bas] }),
      plus: M({ taille: 14, h: "center", bords: ["medium", "thin", "thin", bas] }),
      moins: M({ taille: 14, h: "center", bords: ["thin", "medium", "thin", bas] }),
      obs: M({ taille: 14, h: "right", retrait: 1, reduire: true, texte: true, bords: ["", "medium", "thin", bas] }),
    };
  };
  const courante = ligne(false);
  const derniere = ligne(true);
  const fait = M({ taille: 16, gras: true, h: "right", retrait: 1 });
  const qualite = M({ taille: 16, gras: true, h: "right", retour: true, retrait: 1 });
  const article2 = M({ taille: 16, h: "left", retour: true });

  const r: Rangee[] = [];
  const fusions: string[] = [];
  r.push({ ht: 24.75, cellules: [{ col: "B", v: "ARTICLE 1 :", s: titre }] });
  fusions.push("B1:F1");
  r.push({ ht: 30, cellules: [{ col: "B", v: avecAnnee(t.article1, t.rentree), s: intro }] });
  r.push({ ht: 18, cellules: [] });
  fusions.push("B2:F3");
  r.push({ ht: 27.95, cellules: [{ col: "B", v: "N° UAI", s: eUai }, { col: "C", v: "Commune - école", s: eEcole }, { col: "D", v: "+", s: ePlus }, { col: "E", v: "−", s: eMoins }, { col: "F", v: "Observations", s: eObs }] });

  const parties = partiesArrete(lignes);
  const total = parties.reduce((n, p) => n + p.lignes.length, 0);
  let vu = 0;
  for (const p of parties) {
    r.push({ ht: 22.5, cellules: [{ col: "B", v: p.titre, s: gTitre }, { col: "C", v: null, s: gTitreSuite }, { col: "D", v: "+", s: gPlus }, { col: "E", v: "−", s: gMoins }, { col: "F", v: null, s: gObs }] });
    fusions.push(`B${r.length}:C${r.length}`);
    for (const l of p.lignes) {
      vu++;
      const s = vu === total ? derniere : courante;
      const cote = sens(l);
      r.push({
        ht: 38.25,
        cellules: [
          { col: "B", v: l.uai, s: s.uai },
          { col: "C", v: l.libelle?.trim() || libelleArrete(l.commune, l.ecole), s: s.ecole },
          { col: "D", v: cote === "plus" ? l.quantite : null, s: s.plus },
          { col: "E", v: cote === "moins" ? l.quantite : null, s: s.moins },
          { col: "F", v: l.observation, s: s.obs },
        ],
      });
    }
  }
  if (!total) {
    r.push({ ht: 38.25, cellules: [{ col: "B", v: null, s: derniere.uai }, { col: "C", v: "Aucune mesure.", s: derniere.ecole }, { col: "D", v: null, s: derniere.plus }, { col: "E", v: null, s: derniere.moins }, { col: "F", v: null, s: derniere.obs }] });
  }
  r.push({ ht: 70.5, cellules: [{ col: "B", v: "ARTICLE 2 :", s: titre }] });
  fusions.push(`B${r.length}:F${r.length}`);
  r.push({ ht: 36, cellules: [] });
  r.push({ ht: hauteurTexte(t.article2, 150, 21, 40), cellules: [{ col: "B", v: t.article2.trim(), s: article2 }] });
  fusions.push(`B${r.length}:F${r.length}`);
  r.push({ ht: 16.5, cellules: [] });
  r.push({ ht: 24.75, cellules: [{ col: "B", v: faitA(t), s: fait }] });
  fusions.push(`B${r.length}:F${r.length}`);
  r.push({ ht: 21.75, cellules: [] });
  const lignesQualite = Math.max(1, t.qualite.split("\n").length);
  r.push({ ht: 24 * lignesQualite, cellules: [{ col: "B", v: t.qualite.trim(), s: qualite }] });
  fusions.push(`B${r.length}:F${r.length}`);
  for (let i = 0; i < 4; i++) r.push({ ht: 24.75, cellules: [] });
  r.push({ ht: 24.75, cellules: [{ col: "B", v: t.signataire.trim() || null, s: fait }] });
  fusions.push(`B${r.length}:F${r.length}`);
  const fin = r.length;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="B1:F${fin}"/><sheetViews><sheetView tabSelected="1" view="pageBreakPreview" zoomScale="55" zoomScaleNormal="70" zoomScaleSheetLayoutView="55" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr baseColWidth="10" defaultRowHeight="18.75"/><cols><col min="1" max="1" width="0.85546875" customWidth="1"/><col min="2" max="2" width="14.85546875" customWidth="1"/><col min="3" max="3" width="70.7109375" customWidth="1"/><col min="4" max="5" width="7.85546875" customWidth="1"/><col min="6" max="6" width="95" customWidth="1"/><col min="7" max="7" width="0.85546875" customWidth="1"/></cols><sheetData>${xmlRangees(r)}</sheetData><mergeCells count="${fusions.length}">${fusions.map((f) => `<mergeCell ref="${f}"/>`).join("")}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0" right="0" top="0.35433070866141736" bottom="0.35433070866141736" header="0.31496062992125984" footer="0.31496062992125984"/><pageSetup paperSize="9" fitToWidth="1" fitToHeight="0" orientation="portrait"/></worksheet>`;
  return { xml, fin };
}

/** Le dessin de la première page : le bloc-marque, posé en haut à gauche, 9 cm de large. */
function dessin(img: ImageArrete): string {
  const cx = 3390900; // 9,4 cm, la largeur du bloc-marque dans le fichier de la division
  const cy = Math.round((cx * img.hauteurPx) / Math.max(1, img.largeurPx));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>104775</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Bloc-marque" descr="Bloc-marque"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="104775" y="38100"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
}

/** Le classeur de l'arrêté, prêt à être enregistré. */
export function classeurArrete(t: TextesArrete, lignes: LigneArrete[], image: ImageArrete | null = null): Uint8Array {
  const st = new Styles();
  const p1 = premierePage(t, st, !!image);
  const p2 = feuilleMesures(t, lignes, st);
  const noms = ["1ère page Arrêté", "Arrêté Mesures ajustements"];
  const ext = image?.type === "png" ? "png" : "jpeg";
  const f: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${image ? `<Default Extension="${ext}" ContentType="image/${ext}"/>` : ""}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${image ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ""}</Types>`,
    ),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="1"/></bookViews><sheets>${noms.map((n, i) => `<sheet name="${echapper(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="1">'${noms[1]}'!$A$1:$G$${p2.fin}</definedName></definedNames></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(p1),
    "xl/worksheets/sheet2.xml": strToU8(p2.xml),
    "xl/styles.xml": strToU8(st.xml()),
  };
  if (image) {
    f["xl/worksheets/_rels/sheet1.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
    f["xl/drawings/drawing1.xml"] = strToU8(dessin(image));
    f["xl/drawings/_rels/drawing1.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.${ext}"/></Relationships>`);
    f[`xl/media/image1.${ext}`] = image.octets;
  }
  return zipSync(f, { level: 6 });
}
