/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ECRIRE-XLSX — Version 0.110.0 : un classeur de l'outil → un fichier Excel (.xlsx), formules et mise
 * en forme comprises. Chaque formule part avec son dernier résultat : le classeur se lit juste même en mode
 * protégé, où Excel ne calcule rien ; et il lui est demandé de tout recalculer à l'ouverture.
 *
 * Si l'on a encore le fichier d'origine, ses images, ses formes et ses graphiques, que l'outil ne sait pas
 * modifier, sont repris tels quels dans leur feuille (§CLASSEUR-ECRIRE-DESSINS).
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { NUMERO_DU_FORMAT } from "./formatsNumeros";
import { versRegleFichier } from "./cocher";
import { versFichier } from "./jetons";
import { allureDuStyle, pourFichier } from "./objetTableau";
import { NSD, xmlAncre, xmlGraphique } from "./ecrireGraphique";
import { marqueDe } from "./rabats";
import { Cellule, Classeur, CritereFiltre, Dim, estErreur, Feuille, RegleMfc, Style, TableauNomme, Trait, Valeur } from "./modele";
import { adresse, colonneDe, ecrirePlage, lettres, ligneDe, Plage } from "./refs";
import { Lien, liensDe, lireLiens } from "./lireXlsx";
import { attr, attrs, coder, coderTexte } from "./xml";

const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NSR = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";
/** Un texte garde ses espaces du bord et ses retours à la ligne. */
const texte = (t: string) => `<t${/^\s|\s$|\n/.test(t) ? ' xml:space="preserve"' : ""}>${coderTexte(t)}</t>`;
const couleur = (n: string, c: string | undefined) => (c ? `<${n} rgb="FF${c}"/>` : "");

/** Une table de styles : chaque morceau (police, fond, bordure, format) y est écrit une seule fois. */
class Table {
  private rangs = new Map<string, number>();
  constructor(depart: string[]) {
    depart.forEach((x) => this.rang(x));
  }
  rang(x: string): number {
    let r = this.rangs.get(x);
    if (r === undefined) this.rangs.set(x, (r = this.rangs.size));
    return r;
  }
  get liste() {
    return [...this.rangs.keys()];
  }
}

function xmlPolice(s: Style, defaut?: Classeur["defaut"], balise = "font", nom = "name"): string {
  const police = s.police ?? defaut?.police;
  const taille = s.taille ?? defaut?.taille;
  // L'ordre des balises est imposé par le format.
  return `<${balise}>${nom === "rFont" && police ? `<rFont val="${coder(police)}"/>` : ""}${s.gras ? "<b/>" : ""}${s.ital ? "<i/>" : ""}${s.barre ? "<strike/>" : ""}${nom === "rFont" ? couleur("color", s.coul ?? "000000") + (taille ? `<sz val="${taille}"/>` : "") : ""}${s.soul ? `<u${s.soul === "single" ? "" : ` val="${s.soul}"`}/>` : ""}${s.indice ? `<vertAlign val="${s.indice}"/>` : ""}${nom === "rFont" ? "" : (taille ? `<sz val="${taille}"/>` : "") + couleur("color", s.coul) + (police ? `<name val="${coder(police)}"/>` : "")}</${balise}>`;
}
function xmlFond(s: Style, dxf = false): string {
  if (!s.fond && !s.motif) return '<fill><patternFill patternType="none"/></fill>';
  if (s.motif) return `<fill><patternFill patternType="${coder(s.motif)}">${couleur("fgColor", s.motifCoul)}${couleur("bgColor", s.fond)}</patternFill></fill>`;
  return dxf ? `<fill><patternFill patternType="solid">${couleur("fgColor", s.fond)}${couleur("bgColor", s.fond)}</patternFill></fill>` : `<fill><patternFill patternType="solid">${couleur("fgColor", s.fond)}<bgColor indexed="64"/></patternFill></fill>`;
}
const trait = (n: string, t: Trait | undefined) => (t ? `<${n} style="${coder(t.g)}">${couleur("color", t.c) || '<color auto="1"/>'}</${n}>` : `<${n}/>`);
const xmlBords = (s: Style, dxf = false) => `<border${attr("diagonalUp", s.dm && 1)}${attr("diagonalDown", s.dd && 1)}>${trait("left", s.bg)}${trait("right", s.bd)}${trait("top", s.bh)}${trait("bottom", s.bb)}${dxf ? "" : trait("diagonal", s.dm ?? s.dd)}</border>`;
const xmlAlignement = (s: Style) => {
  const a = attrs({ horizontal: s.h, vertical: s.v, textRotation: s.rot, wrapText: s.renvoi, indent: s.retrait, shrinkToFit: s.reduit });
  return a ? `<alignment${a}/>` : "";
};
const xmlProtection = (s: Style) => (s.libre || s.masquee ? `<protection${s.libre ? ' locked="0"' : ""}${s.masquee ? ' hidden="1"' : ""}/>` : "");

class Styles {
  private polices: Table;
  private fonds = new Table([xmlFond({}), '<fill><patternFill patternType="gray125"/></fill>']);
  private bords = new Table([xmlBords({})]);
  private formats = new Map<string, number>();
  private xfs = new Table([]);
  private dxfs: string[] = [];
  private dejaVus = new Map<Style, number>();
  constructor(private defaut: Classeur["defaut"]) {
    this.polices = new Table([xmlPolice({}, defaut)]);
    this.xf({});
  }
  private format(f: string | undefined): number {
    if (!f) return 0;
    const connu = NUMERO_DU_FORMAT.get(f);
    if (connu !== undefined) return connu;
    let n = this.formats.get(f);
    if (n === undefined) this.formats.set(f, (n = 164 + this.formats.size));
    return n;
  }
  private xf(s: Style): number {
    const n = this.format(s.fmt);
    const p = this.polices.rang(xmlPolice(s, this.defaut));
    const f = this.fonds.rang(xmlFond(s));
    const b = this.bords.rang(xmlBords(s));
    const dedans = xmlAlignement(s) + xmlProtection(s);
    return this.xfs.rang(`<xf numFmtId="${n}" fontId="${p}" fillId="${f}" borderId="${b}" xfId="0"${attrs({ applyNumberFormat: n > 0, applyFont: p > 0, applyFill: f > 0, applyBorder: b > 0, applyAlignment: Boolean(xmlAlignement(s)), applyProtection: Boolean(xmlProtection(s)) })}${dedans ? `>${dedans}</xf>` : "/>"}`);
  }
  /** Le numéro d'un style de cellule (0 : l'allure par défaut). */
  de(s: Style | undefined): number {
    if (!s) return 0;
    let n = this.dejaVus.get(s);
    if (n === undefined) this.dejaVus.set(s, (n = this.xf(s)));
    return n;
  }
  /** Le numéro d'une allure de mise en forme conditionnelle : seulement ce qu'elle change. */
  difference(s: Style, bordsDedans = ""): number {
    const id = s.fmt ? this.format(s.fmt) : 0;
    const police = s.gras !== undefined || s.ital !== undefined || s.barre || s.soul || s.coul;
    const x = `<dxf>${police ? xmlPolice({ gras: s.gras, ital: s.ital, barre: s.barre, soul: s.soul, coul: s.coul }) : ""}${s.fmt ? `<numFmt numFmtId="${id}" formatCode="${coder(s.fmt)}"/>` : ""}${s.fond || s.motif ? xmlFond(s, true) : ""}${s.bh || s.bb || s.bg || s.bd ? xmlBords(s, true).replace("</border>", `${bordsDedans}</border>`) : ""}</dxf>`;
    const deja = this.dxfs.indexOf(x);
    return deja >= 0 ? deja : this.dxfs.push(x) - 1;
  }
  /** Nos styles de tableaux, qu'Excel ne connaît pas : on les lui décrit dans le fichier. */
  private tableaux = new Map<string, string>();
  tableau(nom: string | undefined): void {
    const a = nom?.startsWith("DSFR ") ? allureDuStyle(nom) : null;
    if (!nom || !a || this.tableaux.has(nom)) return;
    const e = (type: string, x: Style | undefined, dedans = "") => (x ? `<tableStyleElement type="${type}" dxfId="${this.difference(x, dedans)}"/>` : "");
    const parts = [a.ligne ? e("wholeTable", { bb: a.ligne }, trait("horizontal", a.ligne)) : "", e("headerRow", a.titres), e("totalRow", a.total), e("firstColumn", { gras: true }), e("lastColumn", { gras: true }), e("firstRowStripe", a.bande), e("firstColumnStripe", a.bande)].filter(Boolean);
    this.tableaux.set(nom, `<tableStyle name="${coder(nom)}" pivot="0" count="${parts.length}">${parts.join("")}</tableStyle>`);
  }
  xml(): string {
    const liste = (n: string, l: string[]) => `<${n} count="${l.length}">${l.join("")}</${n}>`;
    const f = [...this.formats].map(([code, id]) => `<numFmt numFmtId="${id}" formatCode="${coder(code)}"/>`);
    return `${ENTETE}<styleSheet xmlns="${NS}">${f.length ? liste("numFmts", f) : ""}${liste("fonts", this.polices.liste)}${liste("fills", this.fonds.liste)}${liste("borders", this.bords.liste)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${liste("cellXfs", this.xfs.liste)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${liste("dxfs", this.dxfs)}<tableStyles count="${this.tableaux.size}" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"${this.tableaux.size ? `>${[...this.tableaux.values()].join("")}</tableStyles>` : "/>"}</styleSheet>`;
  }
}

/** Les textes, écrits une fois et désignés par leur rang. */
class Textes {
  private table = new Table([]);
  usages = 0;
  constructor(private defaut: Classeur["defaut"]) {}
  rang(c: Cellule): number {
    this.usages++;
    return this.table.rang(c.r ? c.r.map((m) => `<r>${m.s ? xmlPolice(m.s, this.defaut, "rPr", "rFont") : ""}${texte(m.t)}</r>`).join("") : texte(String(c.v)));
  }
  xml = () => `${ENTETE}<sst xmlns="${NS}" count="${this.usages}" uniqueCount="${this.table.liste.length}">${this.table.liste.map((x) => `<si>${x}</si>`).join("")}</sst>`;
}

function xmlCellule(ref: string, c: Cellule, valeur: Valeur | undefined, s: number, textes: Textes, etendueMat: string): string {
  const style = s ? ` s="${s}"` : "";
  if (c.f) {
    const f = `<f${c.mat ? ` t="array" ref="${etendueMat}"` : ""}>${coderTexte(versFichier(c.f))}</f>`;
    const v = valeur === undefined || valeur === null ? "" : `<v>${typeof valeur === "boolean" ? Number(valeur) : coderTexte(estErreur(valeur) ? (/^#(N\/A|REF!|VALUE!|NAME\?|NUM!|DIV\/0!|NULL!)$/.test(valeur.e) ? valeur.e : "#VALUE!") : String(valeur))}</v>`;
    const type = typeof valeur === "string" ? ' t="str"' : typeof valeur === "boolean" ? ' t="b"' : estErreur(valeur) ? ' t="e"' : "";
    return `<c r="${ref}"${style}${type}${c.mat ? ' cm="1"' : ""}>${f}${v}</c>`;
  }
  if (valeur === undefined || valeur === null || valeur === "") return style ? `<c r="${ref}"${style}/>` : "";
  if (typeof valeur === "number") return Number.isFinite(valeur) ? `<c r="${ref}"${style}><v>${valeur}</v></c>` : "";
  if (typeof valeur === "boolean") return `<c r="${ref}"${style} t="b"><v>${Number(valeur)}</v></c>`;
  if (estErreur(valeur)) return `<c r="${ref}"${style} t="e"><v>${coderTexte(valeur.e)}</v></c>`;
  return `<c r="${ref}"${style} t="s"><v>${textes.rang(c.r ? c : { v: valeur })}</v></c>`;
}

const xmlDim = (d: Dim | undefined, s: Styles) => (d ? `${d.s ? ` s="${s.de(d.s)}" customFormat="1"` : ""}${d.t !== undefined ? ` ht="${d.t}"${d.auto ? "" : ' customHeight="1"'}` : ""}${attr("hidden", d.cache)}${attr("outlineLevel", d.niveau)}` : "");

function xmlFiltre(plage: Plage, criteres: CritereFiltre[]): string {
  const dedans = criteres.map((k) => `<filterColumn colId="${k.c}">${k.conditions ? `<customFilters${attr("and", k.et)}>${k.conditions.map((x) => `<customFilter${x.op === "equal" ? "" : ` operator="${coder(x.op)}"`} val="${coder(x.v)}"/>`).join("")}</customFilters>` : `<filters${attr("blank", k.vides)}>${(k.valeurs ?? []).map((v) => `<filter val="${coder(v)}"/>`).join("")}</filters>`}</filterColumn>`).join("");
  return `<autoFilter ref="${ecrirePlage(plage)}"${dedans ? `>${dedans}</autoFilter>` : "/>"}`;
}

function xmlRegle(r: RegleMfc, s: Styles): string {
  const a = `type="${coder(r.type)}"${r.s ? ` dxfId="${s.difference(r.s)}"` : ""} priority="${r.priorite}"${attr("stopIfTrue", r.stop)}${attr("operator", r.op)}${attrs(r.autres ?? {})}`;
  const bornes = (r.bornes ?? []).map((b) => `<cfvo type="${coder(b.type)}"${attr("val", b.val)}/>`).join("");
  const couleurs = (r.couleurs ?? []).map((c) => couleur("color", c)).join("");
  const visuel = r.type === "colorScale" || r.type === "dataBar" ? `<${r.type}>${bornes}${couleurs}</${r.type}>` : r.type === "iconSet" ? `<iconSet${r.icones === "3TrafficLights1" ? "" : attr("iconSet", r.icones)}>${bornes}</iconSet>` : "";
  return `<cfRule ${a}>${r.formules.map((f) => `<formula>${coderTexte(versFichier(f))}</formula>`).join("")}${visuel}</cfRule>`;
}

const xmlTableau = (t: TableauNomme, id: number) =>
  `${ENTETE}<table xmlns="${NS}" id="${id}" name="${coder(t.nom)}" displayName="${coder(t.nom)}" ref="${ecrirePlage(t.plage)}"${t.titres ? "" : ' headerRowCount="0"'}${t.totaux ? ' totalsRowCount="1"' : ' totalsRowShown="0"'}>${t.filtre && t.titres ? xmlFiltre({ ...t.plage, l2: t.plage.l2 - (t.totaux ? 1 : 0) }, t.filtre) : ""}<tableColumns count="${t.colonnes.length}">${t.colonnes.map((c, i) => `<tableColumn id="${i + 1}" name="${coder(c.nom).replace(/&#10;/g, "_x000a_")}"${attr("totalsRowLabel", c.totalTexte)}${attr("totalsRowFunction", c.total)}>${c.formule ? `<calculatedColumnFormula>${coderTexte(versFichier(c.formule))}</calculatedColumnFormula>` : ""}${c.totalFormule ? `<totalsRowFormula>${coderTexte(versFichier(c.totalFormule))}</totalsRowFormula>` : ""}</tableColumn>`).join("")}</tableColumns>${t.style || t.lignesAlternees ? `<tableStyleInfo${attr("name", t.style)} showFirstColumn="${Number(Boolean(t.premiere))}" showLastColumn="${Number(Boolean(t.derniere))}" showRowStripes="${Number(Boolean(t.lignesAlternees))}" showColumnStripes="${Number(Boolean(t.colonnesAlternees))}"/>` : ""}</table>`;

/** Les liens d'une feuille vers ses autres fichiers. */
class Liens {
  private l: string[] = [];
  ajouter(type: string, cible: string, externe = false): string {
    this.l.push(`<Relationship Id="rId${this.l.length + 1}" Type="${type.includes("/") ? type : `${NSR}/${type}`}" Target="${coder(cible)}"${externe ? ' TargetMode="External"' : ""}/>`);
    return `rId${this.l.length}`;
  }
  get vide() {
    return !this.l.length;
  }
  xml = () => `${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${this.l.join("")}</Relationships>`;
}

function xmlFeuille(f: Feuille, active: boolean, s: Styles, textes: Textes, liens: Liens, tableaux: string[], dessin: string, notes: string): string {
  const parLigne = new Map<number, number[]>();
  for (const k of f.cel.keys()) {
    const l = ligneDe(k);
    const r = parLigne.get(l);
    if (r) r.push(k);
    else parLigne.set(l, [k]);
  }
  for (const k of f.repandu.keys()) {
    if (f.cel.has(k)) continue;
    const l = ligneDe(k);
    const r = parLigne.get(l);
    if (r) r.push(k);
    else parLigne.set(l, [k]);
  }
  for (const l of f.ligs.keys()) if (!parLigne.has(l)) parLigne.set(l, []);
  let l2 = 0;
  let c2 = 0;
  const lignes = [...parLigne.keys()].sort((a, b) => a - b).map((l) => {
    l2 = Math.max(l2, l);
    const cellules = parLigne.get(l)!.sort((a, b) => a - b).map((k) => {
      const c = f.cel.get(k) ?? {};
      const col = colonneDe(k);
      c2 = Math.max(c2, col);
      const v = c.f || c.v !== undefined ? c.v : f.repandu.get(k);
      return xmlCellule(adresse(l, col), c, v, s.de(c.s), textes, c.mat ? ecrirePlage({ l1: l, c1: col, l2: l + c.mat[0] - 1, c2: col + c.mat[1] - 1 }) : "");
    }).join("");
    return `<row r="${l + 1}"${xmlDim(f.ligs.get(l), s)}>${cellules}</row>`;
  }).join("");
  // Les colonnes voisines de même allure se décrivent ensemble.
  const cols: string[] = [];
  // Un rabat devient un groupe de colonnes, avec son petit « + » au-dessus de la feuille.
  const colonnes = new Map(f.cols);
  for (const r of f.rabats ?? []) for (let c = r.c1; c <= r.c2; c++) colonnes.set(c, { ...f.cols.get(c), niveau: f.cols.get(c)?.niveau ?? 1, ...(r.plie ? { cache: true as const } : {}) });
  const rangs = [...colonnes.keys()].sort((a, b) => a - b);
  for (let i = 0; i < rangs.length; ) {
    const d = colonnes.get(rangs[i])!;
    const cleDim = JSON.stringify(d);
    let j = i;
    while (j + 1 < rangs.length && rangs[j + 1] === rangs[j] + 1 && JSON.stringify(colonnes.get(rangs[j + 1])) === cleDim) j++;
    cols.push(`<col min="${rangs[i] + 1}" max="${rangs[j] + 1}" width="${d.t ?? f.largeurDefaut ?? 10.7109375}"${d.s ? ` style="${s.de(d.s)}"` : ""}${attr("hidden", d.cache)}${d.t !== undefined ? ' customWidth="1"' : ""}${attr("outlineLevel", d.niveau)}/>`);
    i = j + 1;
  }
  const g = f.figer;
  const volet = g && (g.l || g.c) ? `<pane${attr("xSplit", g.c || undefined)}${attr("ySplit", g.l || undefined)} topLeftCell="${adresse(g.l, g.c)}" activePane="${g.l && g.c ? "bottomRight" : g.l ? "bottomLeft" : "topRight"}" state="frozen"/>` : "";
  const i = f.impression ?? {};
  const niveauL = Math.max(0, ...[...f.ligs.values()].map((d) => d.niveau ?? 0));
  const niveauC = Math.max(0, ...[...colonnes.values()].map((d) => d.niveau ?? 0));
  const hyper = [...f.cel].filter(([, c]) => c.lien).map(([k, c]) => {
    const ref = adresse(ligneDe(k), colonneDe(k));
    return c.lien!.startsWith("#") ? `<hyperlink ref="${ref}" location="${coder(c.lien!.slice(1))}"/>` : `<hyperlink ref="${ref}" r:id="${liens.ajouter("hyperlink", c.lien!, true)}"/>`;
  });
  const mfc = f.mfc.filter((m) => m.plages.length && m.regles.length);
  const valid = f.valid.filter((v) => v.plages.length).map(versRegleFichier);
  const sauts = (n: string, l: number[] | undefined, max: number) => (l?.length ? `<${n} count="${l.length}" manualBreakCount="${l.length}">${l.map((k) => `<brk id="${k}" max="${max}" man="1"/>`).join("")}</${n}>` : "");
  // L'ordre des blocs est imposé par le format : un bloc déplacé, et Excel propose de « réparer » le classeur.
  return `${ENTETE}<worksheet xmlns="${NS}" xmlns:r="${NSR}">${f.onglet || i.ajuster ? `<sheetPr>${couleur("tabColor", f.onglet)}${i.ajuster ? '<pageSetUpPr fitToPage="1"/>' : ""}</sheetPr>` : ""}<dimension ref="A1:${adresse(l2, c2)}"/><sheetViews><sheetView${f.sansQuadrillage ? ' showGridLines="0"' : ""}${active ? ' tabSelected="1"' : ""}${attr("zoomScale", f.zoom)}${attr("zoomScaleNormal", f.zoom)} workbookViewId="0">${volet}</sheetView></sheetViews><sheetFormatPr${attr("defaultColWidth", f.largeurDefaut)} defaultRowHeight="${f.hauteurDefaut ?? 15}"${attr("customHeight", f.hauteurImposee)}${attr("outlineLevelRow", niveauL || undefined)}${attr("outlineLevelCol", niveauC || undefined)}/>${cols.length ? `<cols>${cols.join("")}</cols>` : ""}<sheetData>${lignes}</sheetData>${f.protection ? `<sheetProtection${attrs(f.protection)}/>` : ""}${f.filtre ? xmlFiltre(f.filtre.plage, f.filtre.criteres) : ""}${f.fusions.length ? `<mergeCells count="${f.fusions.length}">${f.fusions.map((p) => `<mergeCell ref="${ecrirePlage(p)}"/>`).join("")}</mergeCells>` : ""}${mfc.map((m) => `<conditionalFormatting sqref="${m.plages.map(ecrirePlage).join(" ")}">${m.regles.map((r) => xmlRegle(r, s)).join("")}</conditionalFormatting>`).join("")}${valid.length ? `<dataValidations count="${valid.length}">${valid.map((v) => `<dataValidation${attrs({ type: v.type === "none" ? undefined : v.type, errorStyle: v.erreur ? v.erreur.genre : undefined, operator: v.op, allowBlank: v.videPermis, showDropDown: v.sansFleche, showInputMessage: Boolean(v.invite), showErrorMessage: Boolean(v.erreur), errorTitle: v.erreur ? v.erreur.titre : undefined, error: v.erreur ? v.erreur.texte : undefined, promptTitle: v.invite ? v.invite.titre : undefined, prompt: v.invite ? v.invite.texte : undefined, sqref: v.plages.map(ecrirePlage).join(" ") })}>${v.f1 ? `<formula1>${coderTexte(versFichier(v.f1))}</formula1>` : ""}${v.f2 ? `<formula2>${coderTexte(versFichier(v.f2))}</formula2>` : ""}</dataValidation>`).join("")}</dataValidations>` : ""}${hyper.length ? `<hyperlinks>${hyper.join("")}</hyperlinks>` : ""}${i.options ? `<printOptions${attrs(i.options)}/>` : ""}${i.marges ? `<pageMargins${attrs(i.marges)}/>` : ""}${i.page ? `<pageSetup${attrs(i.page)}/>` : ""}${i.entete ? `<headerFooter${attrs(i.entete.attrs)}>${Object.entries(i.entete.textes).map(([n, t]) => `<${n}>${coderTexte(t)}</${n}>`).join("")}</headerFooter>` : ""}${sauts("rowBreaks", i.sautsLignes, 16383)}${sauts("colBreaks", i.sautsColonnes, 1048575)}${dessin}${notes}${tableaux.length ? `<tableParts count="${tableaux.length}">${tableaux.map((id) => `<tablePart r:id="${id}"/>`).join("")}</tableParts>` : ""}</worksheet>`;
}

/** Les notes d'une feuille : leur texte, et la petite bulle qu'Excel dessine (dans un vieux langage, le VML). */
function notesDe(f: Feuille): { xml: string; vml: string } | null {
  const n = [...f.cel].filter(([, c]) => c.note).map(([k, c]) => ({ l: ligneDe(k), c: colonneDe(k), note: c.note! })).sort((a, b) => a.l - b.l || a.c - b.c);
  if (!n.length) return null;
  const auteurs = [...new Set(n.map((x) => x.note.par ?? ""))];
  return {
    xml: `${ENTETE}<comments xmlns="${NS}"><authors>${auteurs.map((a) => `<author>${coderTexte(a)}</author>`).join("")}</authors><commentList>${n.map((x) => `<comment ref="${adresse(x.l, x.c)}" authorId="${auteurs.indexOf(x.note.par ?? "")}"><text><r><rPr><sz val="9"/><rFont val="Arial"/></rPr>${texte(x.note.t)}</r></text></comment>`).join("")}</commentList></comments>`,
    vml: `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>${n.map((x, i) => `<v:shape id="_x0000_s${1025 + i}" type="#_x0000_t202" style="position:absolute;width:150pt;height:${Math.min(300, 20 + 12 * Math.ceil(x.note.t.length / 28 + x.note.t.split("\n").length))}pt;z-index:${i + 1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"/><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:AutoFill>False</x:AutoFill><x:Row>${x.l}</x:Row><x:Column>${x.c}</x:Column></x:ClientData></v:shape>`).join("")}</xml>`,
  };
}

/** §CLASSEUR-ECRIRE-DESSINS — Les images, formes et graphiques du fichier d'origine, recopiés sans y toucher. */
class Origine {
  private archive: Record<string, Uint8Array> = {};
  private types = new Map<string, string>();
  readonly parDefaut = new Map<string, string>();
  readonly repris = new Map<string, string>();
  constructor(octets: Uint8Array | undefined, private fichiers: Record<string, Uint8Array>) {
    if (!octets) return;
    try {
      this.archive = unzipSync(octets, { filter: (f) => /^xl\/(drawings|charts|media|diagrams|theme|worksheets\/_rels)\/|^\[Content_Types\]/.test(f.name) });
    } catch {
      return;
    }
    const ct = this.archive["[Content_Types].xml"] ? strFromU8(this.archive["[Content_Types].xml"]) : "";
    for (const m of ct.matchAll(/<Override\b[^>]*?PartName="\/([^"]+)"[^>]*?ContentType="([^"]+)"|<Override\b[^>]*?ContentType="([^"]+)"[^>]*?PartName="\/([^"]+)"/g)) this.types.set(m[1] ?? m[4], m[2] ?? m[3]);
    for (const m of ct.matchAll(/<Default\b[^>]*?Extension="([^"]+)"[^>]*?ContentType="([^"]+)"|<Default\b[^>]*?ContentType="([^"]+)"[^>]*?Extension="([^"]+)"/g)) this.parDefaut.set((m[1] ?? m[4]).toLowerCase(), m[2] ?? m[3]);
  }
  private liens(chemin: string): Lien[] {
    const x = this.archive[liensDe(chemin)];
    return x ? lireLiens(strFromU8(x), chemin) : [];
  }
  /** Recopie un fichier et tout ce qu'il cite. */
  private copier(chemin: string) {
    if (this.repris.has(chemin) || !this.archive[chemin]) return;
    this.repris.set(chemin, this.types.get(chemin) ?? "");
    this.fichiers[chemin] = this.archive[chemin];
    const liens = this.liens(chemin);
    if (!liens.length) return;
    this.fichiers[liensDe(chemin)] = this.archive[liensDe(chemin)];
    for (const l of liens) if (!l.externe) this.copier(l.cible);
  }
  /** Le dessin d'une feuille d'origine, s'il ne contient que ce qu'on sait rendre ; son chemin. */
  dessin(feuille: string | undefined): string | null {
    const d = feuille && this.liens(feuille).find((l) => l.type === "drawing")?.cible;
    if (!d || !this.archive[d]) return null;
    // Une cible absente (graphique d'un genre inconnu) rendrait le fichier illisible : on s'abstient.
    const complet = (c: string, vus: Set<string>): boolean => vus.has(c) || (vus.add(c), Boolean(this.archive[c]) && this.liens(c).every((l) => l.externe || complet(l.cible, vus)));
    if (!complet(d, new Set())) return null;
    this.copier(d);
    return d;
  }
  /** Le contenu d'un dessin repris et ses liens, pour y ajouter les graphiques faits ici. */
  lire = (chemin: string) => ({ xml: strFromU8(this.fichiers[chemin]), liens: this.fichiers[liensDe(chemin)] ? strFromU8(this.fichiers[liensDe(chemin)]) : null });
  existe = (chemin: string) => Boolean(this.archive[chemin]);
  theme(): string | null {
    const t = Object.keys(this.archive).find((n) => /^xl\/theme\/theme\d*\.xml$/.test(n));
    if (t) this.copier(t);
    return t ?? null;
  }
}

export interface OptionsXlsx {
  /** Le fichier d'origine, pour y reprendre images et graphiques. */
  origine?: Uint8Array;
  /** La feuille ouverte en premier (son id). */
  active?: string;
  titre?: string;
}

export function ecrireXlsx(cl: Classeur, o: OptionsXlsx = {}): Uint8Array {
  const fichiers: Record<string, Uint8Array> = {};
  const s = new Styles(cl.defaut);
  const textes = new Textes(cl.defaut);
  const origine = new Origine(o.origine, fichiers);
  const types: [string, string][] = [["xl/workbook.xml", `${TYPE}.sheet.main+xml`], ["xl/styles.xml", `${TYPE}.styles+xml`], ["xl/sharedStrings.xml", `${TYPE}.sharedStrings+xml`]];
  const visibles = cl.feuilles.filter((f) => !f.etat);
  const active = Math.max(0, cl.feuilles.indexOf(visibles.find((f) => f.id === o.active) ?? visibles[0] ?? cl.feuilles[0]));
  let nTableaux = 0;
  let nRabats = 0;
  let nNotes = 0;
  let nGraphiques = 0;
  /** §CLASSEUR-ECRIRE-GRAPHIQUES — Les graphiques faits ici, en vrais graphiques d'Excel, avec ceux du fichier d'origine. */
  const poserGraphiques = (f: Feuille, repris: string | null): string | null => {
    if (!f.graphiques?.length) return repris;
    const ancien = repris ? origine.lire(repris) : null;
    const ancres: string[] = [];
    const liens: string[] = [];
    for (const g of f.graphiques) {
      // Un classeur déjà passé par l'outil a ses propres « chartDpm » : on prend le premier numéro libre.
      do nGraphiques++; while (origine.existe(`xl/charts/chartDpm${nGraphiques}.xml`));
      const n = nGraphiques;
      fichiers[`xl/charts/chartDpm${n}.xml`] = strToU8(xmlGraphique(f, g));
      types.push([`xl/charts/chartDpm${n}.xml`, "application/vnd.openxmlformats-officedocument.drawingml.chart+xml"]);
      liens.push(`<Relationship Id="rIdDpm${n}" Type="${NSR}/chart" Target="/xl/charts/chartDpm${n}.xml"/>`);
      ancres.push(xmlAncre(g, `rIdDpm${n}`, 9000 + n));
    }
    const chemin = repris ?? `xl/drawings/dessinDpm${nGraphiques}.xml`;
    const fin = /<\/((?:\w+:)?)wsDr>\s*$/;
    const complet = ancien && fin.test(ancien.xml);
    if (ancien && !complet) return repris;
    fichiers[chemin] = strToU8(ancien ? ancien.xml.replace(fin, (x) => ancres.join("") + x) : `${ENTETE}<xdr:wsDr xmlns:xdr="${NSD}/spreadsheetDrawing">${ancres.join("")}</xdr:wsDr>`);
    fichiers[liensDe(chemin)] = strToU8(ancien?.liens ? ancien.liens.replace(/<\/Relationships>\s*$/, (x) => liens.join("") + x).replace(/<Relationships([^>]*)\/>\s*$/, (_, a: string) => `<Relationships${a}>${liens.join("")}</Relationships>`) : `${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${liens.join("")}</Relationships>`);
    if (!repris) types.push([chemin, "application/vnd.openxmlformats-officedocument.drawing+xml"]);
    return chemin;
  };
  cl.feuilles.forEach((f, i) => {
    const chemin = `xl/worksheets/sheet${i + 1}.xml`;
    const liens = new Liens();
    const dessin = poserGraphiques(f, origine.dessin(f.origine));
    const dessinXml = dessin ? `<drawing r:id="${liens.ajouter("drawing", `/${dessin}`)}"/>` : "";
    const notes = notesDe(f);
    let notesXml = "";
    if (notes) {
      const n = ++nNotes;
      fichiers[`xl/comments${n}.xml`] = strToU8(notes.xml);
      fichiers[`xl/drawings/notes${n}.vml`] = strToU8(notes.vml);
      types.push([`xl/comments${n}.xml`, `${TYPE}.comments+xml`]);
      liens.ajouter("comments", `/xl/comments${n}.xml`);
      notesXml = `<legacyDrawing r:id="${liens.ajouter("vmlDrawing", `/xl/drawings/notes${n}.vml`)}"/>`;
    }
    const tableaux = f.tableaux.map((t) => {
      const n = ++nTableaux;
      s.tableau(t.style);
      fichiers[`xl/tables/table${n}.xml`] = strToU8(xmlTableau(pourFichier(f, t), n));
      types.push([`xl/tables/table${n}.xml`, `${TYPE}.table+xml`]);
      return liens.ajouter("table", `/xl/tables/table${n}.xml`);
    });
    fichiers[chemin] = strToU8(xmlFeuille(f, i === active, s, textes, liens, tableaux, dessinXml, notesXml));
    types.push([chemin, `${TYPE}.worksheet+xml`]);
    if (!liens.vide) fichiers[liensDe(chemin)] = strToU8(liens.xml());
  });
  const rang = new Map(cl.feuilles.map((f, i) => [f.id, i]));
  const noms = cl.noms.filter((n) => n.feuille === undefined || rang.has(n.feuille)).map((n) => `<definedName name="${coder(n.nom)}"${n.feuille === undefined ? "" : ` localSheetId="${rang.get(n.feuille)}"`}${attr("hidden", n.cache)}>${coderTexte(versFichier(n.f))}</definedName>`);
  cl.feuilles.forEach((f, i) => {
    f.rabats?.filter((r) => r.nom).forEach((r) => {
      const m = marqueDe(r, nRabats++, f);
      noms.push(`<definedName name="${m.nom}" comment="${coder(m.dit)}" localSheetId="${i}" hidden="1">${coderTexte(m.f)}</definedName>`);
    });
    // Excel retrouve le filtre d'une feuille par un nom caché.
    if (f.filtre) noms.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${coderTexte(f.nom.replace(/'/g, "''"))}'!$${lettres(f.filtre.plage.c1)}$${f.filtre.plage.l1 + 1}:$${lettres(f.filtre.plage.c2)}$${f.filtre.plage.l2 + 1}</definedName>`);
  });
  const matricielles = cl.feuilles.some((f) => [...f.cel.values()].some((c) => c.mat && c.f));
  const theme = origine.theme();
  const liens = new Liens();
  const feuilles = cl.feuilles.map((f, i) => `<sheet name="${coder(f.nom)}" sheetId="${i + 1}"${attr("state", f.etat)} r:id="${liens.ajouter("worksheet", `worksheets/sheet${i + 1}.xml`)}"/>`).join("");
  liens.ajouter("styles", "styles.xml");
  liens.ajouter("sharedStrings", "sharedStrings.xml");
  if (theme) {
    liens.ajouter("theme", `/${theme}`);
    if (!origine.repris.get(theme)) origine.repris.set(theme, "application/vnd.openxmlformats-officedocument.theme+xml");
  }
  if (matricielles) {
    // Sans ce fichier, Excel prendrait FILTRE ou UNIQUE pour une ancienne formule {matricielle} de taille fixe.
    liens.ajouter("sheetMetadata", "metadata.xml");
    types.push(["xl/metadata.xml", `${TYPE}.sheetMetadata+xml`]);
    fichiers["xl/metadata.xml"] = strToU8(`${ENTETE}<metadata xmlns="${NS}" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>`);
  }
  fichiers["xl/workbook.xml"] = strToU8(`${ENTETE}<workbook xmlns="${NS}" xmlns:r="${NSR}"><workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"${attr("activeTab", active || undefined)}/></bookViews><sheets>${feuilles}</sheets>${noms.length ? `<definedNames>${noms.join("")}</definedNames>` : ""}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  fichiers["xl/_rels/workbook.xml.rels"] = strToU8(liens.xml());
  fichiers["xl/styles.xml"] = strToU8(s.xml());
  fichiers["xl/sharedStrings.xml"] = strToU8(textes.xml());
  const racine = new Liens();
  racine.ajouter("officeDocument", "xl/workbook.xml");
  if (o.titre) {
    racine.ajouter("http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml");
    fichiers["docProps/core.xml"] = strToU8(`${ENTETE}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${coderTexte(o.titre)}</dc:title></cp:coreProperties>`);
    types.push(["docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"]);
  }
  fichiers["_rels/.rels"] = strToU8(racine.xml());
  const extensions = new Map([["rels", "application/vnd.openxmlformats-package.relationships+xml"], ["xml", "application/xml"], ...(nNotes ? [["vml", "application/vnd.openxmlformats-officedocument.vmlDrawing"] as [string, string]] : [])]);
  for (const [n, t] of origine.repris) {
    if (t) types.push([n, t]);
    else {
      const e = n.slice(n.lastIndexOf(".") + 1).toLowerCase();
      if (origine.parDefaut.has(e)) extensions.set(e, origine.parDefaut.get(e)!);
    }
  }
  const contenus = `${ENTETE}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${[...extensions].map(([e, t]) => `<Default Extension="${coder(e)}" ContentType="${coder(t)}"/>`).join("")}${types.map(([n, t]) => `<Override PartName="/${coder(n)}" ContentType="${coder(t)}"/>`).join("")}</Types>`;
  // La liste des contenus vient en tête de l'archive : certains lecteurs l'y attendent.
  return zipSync({ "[Content_Types].xml": strToU8(contenus), ...fichiers }, { level: 6 });
}
