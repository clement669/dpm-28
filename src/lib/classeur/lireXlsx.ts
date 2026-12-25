/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-LIRE-XLSX — Version 0.110.0 : un classeur Excel (.xlsx, .xlsm) → un classeur de l'outil
 * (§CLASSEUR-MODELE), avec ses formules et sa mise en forme, et la liste honnête de ce qui n'a pas pu suivre
 * (§CLASSEUR-CONSTAT). Rien n'est envoyé nulle part.
 *
 * Un .xlsx est une archive de fichiers XML : les styles et les textes sont rangés à part et désignés par leur
 * numéro ; chaque feuille cite les siens par une liste de liens (« rId1 »). Tout est relu une seule fois.
 */
import { strFromU8, unzipSync } from "fflate";
import { FORMATS_NUMEROTES } from "./formatsNumeros";
import { depuisFichier, recopier } from "./jetons";
import { estMarque, nommerRabats, rabatsDuFichier } from "./rabats";
import { Cellule, Classeur, CritereFiltre, Dim, Feuille, Impression, MiseEnForme, Morceau, nouvelleFeuille, NomDefini, RegleMfc, Style, style, TableauNomme, Trait, Validation, Valeur } from "./modele";
import { depuisRegleFichier } from "./cocher";
import { cle, colonne, lirePlage, Plage } from "./refs";
import { attributs, chemin, decoderExcel, fils, lireXml, Noeud, tous, vrai } from "./xml";

/** §CLASSEUR-CONSTAT — Ce que la traduction n'a pas su garder, dit en français. */
export interface Constat {
  /** Gardé à peu près : à relire. */
  approche: string[];
  /** Absent du classeur de l'outil (le fichier d'origine, lui, n'est jamais touché). */
  perdu: string[];
}
export interface ClasseurLu {
  classeur: Classeur;
  constat: Constat;
}

/** Les 64 couleurs numérotées des vieux classeurs. */
const INDEXEES = "000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF800000008000000080808000800080008080C0C0C08080809999FF993366FFFFCCCCFFFF660066FF80800066CCCCCCFF000080FF00FFFFFF0000FFFF800080800000008080 0000FF00CCFFCCFFFFCCFFCCFFFF9999CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF6600666699969696003366339966003300333300993300993366333399333333".replace(" ", "");

/** Éclaircit (teinte > 0) ou assombrit une couleur, comme Excel : sur sa clarté. */
export function teinter(rvb: string, teinte: number): string {
  if (!teinte) return rvb;
  const [r, v, b] = [0, 2, 4].map((i) => parseInt(rvb.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  let l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = d === 0 ? 0 : max === r ? ((v - b) / d + (v < b ? 6 : 0)) / 6 : max === v ? ((b - r) / d + 2) / 6 : ((r - v) / d + 4) / 6;
  l = teinte < 0 ? l * (1 + teinte) : l * (1 - teinte) + teinte;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t: number) => {
    const x = (t + 1) % 1;
    return x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
  };
  return (s === 0 ? [l, l, l] : [canal(h + 1 / 3), canal(h), canal(h - 1 / 3)]).map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

type Couleur = (x: Noeud | undefined) => string | undefined;
function lecteurCouleurs(theme: Noeud | undefined, palette: string[]): Couleur {
  const schema = chemin(theme, "theme/themeElements/clrScheme");
  const de = (n: string) => {
    const x = fils(schema, n)?.e[0];
    return (x?.n === "sysClr" ? x.a.lastClr : x?.a.val)?.toUpperCase();
  };
  // Excel numérote le clair avant le foncé, à l'inverse du fichier de thème.
  const couleurs = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"].map((n, i) => de(n) ?? ["FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47", "0563C1", "954F72"][i]);
  return (x) => {
    if (!x) return undefined;
    const t = Number(x.a.tint ?? 0);
    let c: string | undefined;
    if (x.a.rgb) c = x.a.rgb.slice(-6).toUpperCase();
    else if (x.a.theme !== undefined) c = couleurs[Number(x.a.theme)];
    else if (x.a.indexed !== undefined) {
      const i = Number(x.a.indexed);
      c = palette[i] ?? (i < 64 ? INDEXEES.slice(i * 6, i * 6 + 6) : undefined);
    }
    return c && /^[0-9A-F]{6}$/.test(c) ? teinter(c, t) : undefined;
  };
}

function lirePolice(x: Noeud | undefined, couleur: Couleur): Style {
  if (!x) return {};
  const drapeau = (n: string) => {
    const k = fils(x, n);
    return k ? k.a.val === undefined || vrai(k.a.val) : undefined;
  };
  const soul = fils(x, "u");
  return {
    police: (fils(x, "name") ?? fils(x, "rFont"))?.a.val,
    taille: Number(fils(x, "sz")?.a.val) || undefined,
    gras: drapeau("b"),
    ital: drapeau("i"),
    barre: drapeau("strike"),
    soul: soul && soul.a.val !== "none" ? ((soul.a.val as Style["soul"]) ?? "single") : undefined,
    indice: /^(super|sub)script$/.test(fils(x, "vertAlign")?.a.val ?? "") ? (fils(x, "vertAlign")!.a.val as Style["indice"]) : undefined,
    coul: couleur(fils(x, "color")),
  };
}
function lireFond(x: Noeud | undefined, couleur: Couleur, dxf = false): Style {
  const p = fils(x, "patternFill");
  if (!p) {
    // Un dégradé : on en garde la première couleur.
    const d = tous(fils(x, "gradientFill"), "stop")[0];
    return d ? { fond: couleur(fils(d, "color")) } : {};
  }
  const genre = p.a.patternType ?? (dxf ? "solid" : "none");
  if (genre === "none") return {};
  const avant = couleur(fils(p, "fgColor"));
  const arriere = couleur(fils(p, "bgColor"));
  // Dans une mise en forme conditionnelle, la couleur d'un aplat est celle du fond.
  if (genre === "solid") return { fond: dxf ? arriere ?? avant : avant ?? "FFFFFF" };
  return { fond: arriere, motif: genre, motifCoul: avant };
}
function lireBords(x: Noeud | undefined, couleur: Couleur): Style {
  const trait = (n: string): Trait | undefined => {
    const k = fils(x, n);
    return k?.a.style && k.a.style !== "none" ? { g: k.a.style, c: couleur(fils(k, "color")) } : undefined;
  };
  const diagonale = trait("diagonal");
  return { bh: trait("top"), bb: trait("bottom"), bg: trait("left") ?? trait("start"), bd: trait("right") ?? trait("end"), dm: vrai(x?.a.diagonalUp) ? diagonale : undefined, dd: vrai(x?.a.diagonalDown) ? diagonale : undefined };
}
function lireAlignement(x: Noeud | undefined): Style {
  const a = fils(x, "alignment")?.a ?? {};
  const p = fils(x, "protection")?.a ?? {};
  return {
    h: a.horizontal && a.horizontal !== "general" ? (a.horizontal as Style["h"]) : undefined,
    v: a.vertical && a.vertical !== "bottom" ? (a.vertical as Style["v"]) : undefined,
    renvoi: vrai(a.wrapText),
    reduit: vrai(a.shrinkToFit),
    retrait: Number(a.indent) || undefined,
    rot: Number(a.textRotation) || undefined,
    libre: p.locked !== undefined && !vrai(p.locked),
    masquee: vrai(p.hidden),
  };
}

interface Styles {
  defaut: Classeur["defaut"];
  cellules: (Style | undefined)[];
  dxf: (Style | undefined)[];
  couleur: Couleur;
}
function lireStyles(xml: Noeud, theme: Noeud | undefined): Styles {
  const racine = fils(xml, "styleSheet");
  const palette = tous(chemin(racine, "colors/indexedColors"), "rgbColor").map((c) => c.a.rgb?.slice(-6).toUpperCase());
  const couleur = lecteurCouleurs(theme, palette);
  const formats = new Map(tous(fils(racine, "numFmts"), "numFmt").map((f) => [Number(f.a.numFmtId), f.a.formatCode ?? ""]));
  const polices = tous(fils(racine, "fonts"), "font").map((f) => lirePolice(f, couleur));
  const fonds = tous(fils(racine, "fills"), "fill").map((f) => lireFond(f, couleur));
  const bords = tous(fils(racine, "borders"), "border").map((b) => lireBords(b, couleur));
  const xfs = tous(fils(racine, "cellXfs"), "xf");
  // L'allure par défaut est celle du style « Normal ».
  const normal = tous(fils(racine, "cellStyleXfs"), "xf")[Number(tous(fils(racine, "cellStyles"), "cellStyle").find((s) => s.a.builtinId === "0")?.a.xfId ?? 0)];
  const base = polices[Number(normal?.a.fontId ?? 0)] ?? {};
  const defaut = { police: base.police ?? "Calibri", taille: base.taille ?? 11 };
  const sansDefaut = (s: Style): Style => ({ ...s, police: s.police === defaut.police ? undefined : s.police, taille: s.taille === defaut.taille ? undefined : s.taille, coul: s.coul === "000000" ? undefined : s.coul });
  const formatDe = (id: number) => formats.get(id) ?? FORMATS_NUMEROTES[id];
  return {
    defaut,
    couleur,
    cellules: xfs.map((x) => style({ ...sansDefaut(polices[Number(x.a.fontId ?? 0)] ?? {}), ...fonds[Number(x.a.fillId ?? 0)], ...bords[Number(x.a.borderId ?? 0)], ...lireAlignement(x), fmt: formatDe(Number(x.a.numFmtId ?? 0)) })),
    dxf: tous(fils(racine, "dxfs"), "dxf").map((x) => {
      const f = fils(x, "numFmt");
      return style({ ...lirePolice(fils(x, "font"), couleur), ...lireFond(fils(x, "fill"), couleur, true), ...lireBords(fils(x, "border"), couleur), ...lireAlignement(x), fmt: f?.a.formatCode ?? formatDe(Number(f?.a.numFmtId ?? 0)) });
    }),
  };
}

/** Un texte partagé ou direct : tout d'un bloc, ou en morceaux aux allures différentes. */
function lireTexte(x: Noeud | undefined, s: Styles): { v: string; r?: Morceau[] } {
  const bouts = tous(x, "r");
  if (!bouts.length) return { v: decoderExcel(fils(x, "t")?.t ?? "") };
  const r = bouts.map((b): Morceau => {
    const p = lirePolice(fils(b, "rPr"), s.couleur);
    return { t: decoderExcel(fils(b, "t")?.t ?? ""), s: style({ ...p, police: p.police === s.defaut.police ? undefined : p.police, taille: p.taille === s.defaut.taille ? undefined : p.taille, coul: p.coul === "000000" ? undefined : p.coul }) };
  });
  const v = r.map((m) => m.t).join("");
  return r.some((m) => m.s) ? { v, r } : { v };
}

const plagesDe = (t: string | undefined): Plage[] => (t ?? "").split(/[\s,]+/).map(lirePlage).filter((p): p is Plage => p !== null);
const formuleDe = (x: Noeud | undefined): string | undefined => {
  const t = x && (x.t.trim() || fils(x, "f")?.t.trim());
  return t ? depuisFichier(t) : undefined;
};

function lireFiltres(x: Noeud | undefined): CritereFiltre[] {
  return tous(x, "filterColumn").flatMap((c): CritereFiltre[] => {
    const f = fils(c, "filters");
    const perso = fils(c, "customFilters");
    const rang = Number(c.a.colId);
    if (f) return [{ c: rang, valeurs: tous(f, "filter").map((v) => v.a.val ?? ""), vides: vrai(f.a.blank) || undefined }];
    if (perso) return [{ c: rang, conditions: tous(perso, "customFilter").map((k) => ({ op: k.a.operator ?? "equal", v: k.a.val ?? "" })), et: vrai(perso.a.and) || undefined }];
    return [];
  });
}

function lireTableau(x: Noeud): TableauNomme | null {
  const t = fils(x, "table");
  const plage = lirePlage(t?.a.ref ?? "");
  if (!t || !plage) return null;
  const allure = fils(t, "tableStyleInfo")?.a ?? {};
  const auto = fils(t, "autoFilter");
  return {
    nom: t.a.displayName ?? t.a.name ?? "Tableau",
    plage,
    titres: t.a.headerRowCount !== "0",
    totaux: Number(t.a.totalsRowCount ?? 0) > 0,
    colonnes: tous(fils(t, "tableColumns"), "tableColumn").map((c) => ({ nom: decoderExcel(c.a.name ?? ""), formule: formuleDe(fils(c, "calculatedColumnFormula")), total: c.a.totalsRowFunction, totalTexte: c.a.totalsRowLabel, totalFormule: formuleDe(fils(c, "totalsRowFormula")) })),
    filtre: auto ? lireFiltres(auto) : null,
    style: allure.name,
    lignesAlternees: vrai(allure.showRowStripes),
    colonnesAlternees: vrai(allure.showColumnStripes),
    premiere: vrai(allure.showFirstColumn),
    derniere: vrai(allure.showLastColumn),
  };
}

function lireValidation(x: Noeud): Validation {
  const a = x.a;
  return depuisRegleFichier({
    plages: plagesDe(a.sqref ?? fils(x, "sqref")?.t),
    type: a.type ?? "none",
    op: a.operator,
    f1: formuleDe(fils(x, "formula1")),
    f2: formuleDe(fils(x, "formula2")),
    videPermis: vrai(a.allowBlank),
    // Le nom de l'attribut dit le contraire de ce qu'il fait : présent, il cache la flèche.
    sansFleche: vrai(a.showDropDown),
    erreur: vrai(a.showErrorMessage) ? { titre: a.errorTitle, texte: a.error, genre: a.errorStyle } : false,
    invite: vrai(a.showInputMessage) && (a.prompt || a.promptTitle) ? { titre: a.promptTitle, texte: a.prompt } : false,
  });
}

const ATTRS_REGLE = new Set(["type", "dxfId", "priority", "stopIfTrue", "operator"]);
function lireMfc(x: Noeud, s: Styles): MiseEnForme {
  return {
    plages: plagesDe(x.a.sqref),
    regles: tous(x, "cfRule").map((r): RegleMfc => {
      const visuel = fils(r, "colorScale") ?? fils(r, "dataBar") ?? fils(r, "iconSet");
      return {
        type: r.a.type ?? "",
        op: r.a.operator,
        formules: tous(r, "formula").map((f) => depuisFichier(f.t)),
        s: r.a.dxfId !== undefined ? s.dxf[Number(r.a.dxfId)] : undefined,
        priorite: Number(r.a.priority ?? 1),
        stop: vrai(r.a.stopIfTrue) || undefined,
        autres: Object.fromEntries(Object.entries(r.a).filter(([k]) => !ATTRS_REGLE.has(k))),
        bornes: visuel && tous(visuel, "cfvo").map((c) => ({ type: c.a.type ?? "num", val: c.a.val })),
        couleurs: visuel && tous(visuel, "color").map((c) => s.couleur(c) ?? "FFFFFF"),
        icones: visuel?.n === "iconSet" ? visuel.a.iconSet ?? "3TrafficLights1" : undefined,
      };
    }),
  };
}

function lireImpression(x: Noeud): Impression | undefined {
  const i: Impression = {};
  const marges = fils(x, "pageMargins");
  const page = fils(x, "pageSetup");
  const options = fils(x, "printOptions");
  const entete = fils(x, "headerFooter");
  if (marges) i.marges = marges.a;
  if (page) i.page = Object.fromEntries(Object.entries(page.a).filter(([k]) => !k.includes(":")));
  if (options) i.options = options.a;
  if (vrai(chemin(x, "sheetPr/pageSetUpPr")?.a.fitToPage)) i.ajuster = true;
  if (entete) i.entete = { attrs: entete.a, textes: Object.fromEntries(entete.e.map((e) => [e.n, e.t])) };
  const sauts = (n: string) => tous(fils(x, n), "brk").map((b) => Number(b.a.id));
  if (fils(x, "rowBreaks")) i.sautsLignes = sauts("rowBreaks");
  if (fils(x, "colBreaks")) i.sautsColonnes = sauts("colBreaks");
  return Object.keys(i).length ? i : undefined;
}

/** Les cellules et les lignes : la grande part du fichier, lue d'un trait, sans arbre. */
function lireCellules(xml: string, f: Feuille, s: Styles, textes: { v: string; r?: Morceau[] }[], decalage: number) {
  const partagees = new Map<string, { f: string; l: number; c: number }>();
  const repandues: { p: Plage; l: number; c: number }[] = [];
  const re = /<(?:\w+:)?row\b([^>]*?)(\/?)>|<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  let l = -1;
  let c = -1;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[1] !== undefined) {
      const a = attributs(m[1]);
      l = a.r ? Number(a.r) - 1 : l + 1;
      c = -1;
      const d: Dim = {};
      if (a.ht && (vrai(a.customHeight) || vrai(a.hidden) || Number(a.ht) !== f.hauteurDefaut)) {
        d.t = Number(a.ht);
        if (!vrai(a.customHeight)) d.auto = true;
      }
      if (vrai(a.hidden)) d.cache = true;
      if (vrai(a.customFormat) && a.s) d.s = s.cellules[Number(a.s)];
      if (Number(a.outlineLevel) > 0) d.niveau = Number(a.outlineLevel);
      if (Object.keys(d).length) f.ligs.set(l, d);
      continue;
    }
    const a = attributs(m[3]);
    const ref = /^([A-Z]+)(\d+)$/.exec(a.r ?? "");
    c = ref ? colonne(ref[1]) : c + 1;
    const cel: Cellule = {};
    const st = a.s ? s.cellules[Number(a.s)] : undefined;
    if (st) cel.s = st;
    const dedans = m[4] ?? "";
    const brut = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(dedans)?.[1];
    let v: Valeur | undefined;
    if (a.t === "s") {
      const t = textes[Number(brut)];
      v = t?.v;
      if (t?.r) cel.r = t.r;
    } else if (a.t === "inlineStr") {
      const t = lireTexte(fils(lireXml(dedans), "is"), s);
      v = t.v;
      if (t.r) cel.r = t.r;
    } else if (brut !== undefined) {
      if (a.t === "str") v = decoderExcel(brut);
      else if (a.t === "e") v = { e: decoderExcel(brut) };
      else if (a.t === "b") v = brut.trim() === "1";
      else if (a.t === "d") v = (Date.parse(`${brut.replace(/Z$/, "")}Z`) || 0) / 86400000 + 25569;
      else {
        const n = Number(brut);
        v = !Number.isFinite(n) ? undefined : decalage && st?.fmt && /[dy]/i.test(st.fmt.replace(/"[^"]*"|\[[^\]]*\]/g, "")) ? n + decalage : n;
      }
    }
    const mf = /<(?:\w+:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?f>)/.exec(dedans);
    if (mf) {
      const fa = attributs(mf[1]);
      const texte = decoderExcel(mf[2] ?? "").trim();
      if (fa.t === "shared" && fa.si !== undefined) {
        if (texte) {
          cel.f = depuisFichier(texte);
          partagees.set(fa.si, { f: cel.f, l, c });
        } else {
          const p = partagees.get(fa.si);
          if (p) cel.f = recopier(p.f, l - p.l, c - p.c);
        }
      } else if (texte && fa.t !== "dataTable") cel.f = depuisFichier(texte);
      // Les autres cases d'une formule matricielle ne portent que des résultats.
      const etale = fa.t === "array" ? lirePlage(fa.ref ?? "") : null;
      if (cel.f && etale) {
        cel.mat = [etale.l2 - l + 1, etale.c2 - c + 1];
        if (cel.mat[0] * cel.mat[1] > 1) repandues.push({ p: etale, l, c });
      }
    }
    if (v !== undefined && v !== "") cel.v = v;
    else if (v === "" && cel.f) cel.v = "";
    if (cel.s || cel.v !== undefined || cel.f) f.cel.set(cle(l, c), cel);
  }
  for (const { p, l, c } of repandues)
    for (let i = p.l1; i <= p.l2; i++)
      for (let j = p.c1; j <= p.c2; j++) {
        const k = cle(i, j);
        const x = f.cel.get(k);
        if ((i === l && j === c) || !x || x.f) continue;
        if (x.v !== undefined) f.repandu.set(k, x.v);
        if (x.s) f.cel.set(k, { s: x.s });
        else f.cel.delete(k);
      }
}

const dossierDe = (c: string) => c.slice(0, c.lastIndexOf("/") + 1);
/** Le chemin d'une cible, vue depuis un fichier de l'archive (« ../tables/table1.xml »). */
export function resoudre(depuis: string, cible: string): string {
  if (cible.startsWith("/")) return cible.slice(1);
  const r = dossierDe(depuis).split("/").filter(Boolean);
  for (const m of cible.split("/")) {
    if (m === "..") r.pop();
    else if (m !== ".") r.push(m);
  }
  return r.join("/");
}
export const liensDe = (chemin: string) => `${dossierDe(chemin)}_rels/${chemin.slice(chemin.lastIndexOf("/") + 1)}.rels`;
export interface Lien {
  id: string;
  type: string;
  cible: string;
  externe: boolean;
}
export const lireLiens = (xml: string, depuis: string): Lien[] =>
  xml ? tous(fils(lireXml(xml), "Relationships"), "Relationship").map((r) => ({ id: r.a.Id ?? "", type: (r.a.Type ?? "").replace(/^.*\//, ""), externe: r.a.TargetMode === "External", cible: r.a.TargetMode === "External" ? r.a.Target ?? "" : resoudre(depuis, r.a.Target ?? "") })) : [];

const pluriel = (n: number, un: string, des: string) => (n > 1 ? `${n} ${des}` : `1 ${un}`);

/** §CLASSEUR-LIRE — Lit un .xlsx ou un .xlsm. Lève une erreur claire si ce n'en est pas un. */
export function lireXlsx(octets: Uint8Array): ClasseurLu {
  // Un classeur protégé par un mot de passe n'est plus une archive, mais un vieux fichier composé.
  if (octets[0] === 0xd0 && octets[1] === 0xcf) throw new Error("Ce classeur est protégé par un mot de passe, ou c'est un ancien .xls. Ouvrez-le dans Excel et enregistrez-en une copie au format .xlsx, sans mot de passe.");
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(octets, { filter: (f) => /\.(xml|rels)$/i.test(f.name) && !/^(customXml|docProps)\//.test(f.name) });
  } catch {
    throw new Error("Ce fichier n'est pas un classeur Excel lisible (.xlsx ou .xlsm).");
  }
  const noms = Object.keys(archive);
  const parNom = new Map(noms.map((n) => [n.toLowerCase(), n]));
  const lire = (c: string) => {
    const n = parNom.get(c.toLowerCase());
    return n ? strFromU8(archive[n]).replace(/^\uFEFF/, "") : "";
  };
  const racine = lireLiens(lire("_rels/.rels"), "").find((l) => l.type === "officeDocument")?.cible ?? "xl/workbook.xml";
  const xmlClasseur = fils(lireXml(lire(racine)), "workbook");
  if (!xmlClasseur) throw new Error("Ce fichier n'est pas un classeur Excel lisible (.xlsx ou .xlsm).");
  const liens = lireLiens(lire(liensDe(racine)), racine);
  const cible = (type: string) => liens.find((l) => l.type === type)?.cible ?? "";
  const s = lireStyles(lireXml(lire(cible("styles"))), cible("theme") ? lireXml(lire(cible("theme"))) : undefined);
  const xmlTextes = lire(cible("sharedStrings"));
  const textes: { v: string; r?: Morceau[] }[] = [];
  const reSi = /<(?:\w+:)?si\s*(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g;
  const reSimple = /^\s*<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>\s*$/;
  for (let m = reSi.exec(xmlTextes); m; m = reSi.exec(xmlTextes)) {
    const simple = reSimple.exec(m[1] ?? "");
    textes.push(simple ? { v: decoderExcel(simple[1]) } : lireTexte(lireXml(m[1] ?? ""), s));
  }
  // Les classeurs nés sur un vieux Mac comptent les jours depuis 1904.
  const decalage = vrai(fils(xmlClasseur, "workbookPr")?.a.date1904) ? 1462 : 0;

  const constat: Constat = { approche: [], perdu: [] };
  const compte = { dessins: 0, graphiques: 0, controles: 0, croises: 0, sparklines: 0, mfcRecentes: 0 };
  const classeur: Classeur = { feuilles: [], noms: [], defaut: s.defaut };
  const ordre: (Feuille | null)[] = [];
  tous(fils(xmlClasseur, "sheets"), "sheet").forEach((x, i) => {
    const lien = liens.find((l) => l.id === (x.a["r:id"] ?? x.a.id));
    const xml = lien ? lire(lien.cible) : "";
    if (!lien || lien.type !== "worksheet" || !xml) {
      ordre.push(null);
      constat.perdu.push(`La feuille « ${x.a.name} » n'est pas une feuille de calcul (graphique seul ou ancienne macro).`);
      return;
    }
    const f = nouvelleFeuille(x.a.name ?? `Feuille ${i + 1}`, `f${i + 1}`);
    ordre.push(f);
    classeur.feuilles.push(f);
    f.origine = lien.cible;
    if (x.a.state === "hidden" || x.a.state === "veryHidden") f.etat = x.a.state;
    const debut = xml.search(/<(?:\w+:)?sheetData\b/);
    const finBalise = /<\/(?:\w+:)?sheetData>/.exec(xml);
    const avant = xml.slice(0, debut);
    const apres = finBalise ? xml.slice(finBalise.index + finBalise[0].length) : xml.slice(debut).replace(/^<[^>]*>/, "");
    const w = fils(lireXml(debut < 0 ? xml : avant + apres), "worksheet");
    if (!w) return;
    const fmt = fils(w, "sheetFormatPr")?.a ?? {};
    f.hauteurDefaut = Number(fmt.defaultRowHeight) || undefined;
    if (vrai(fmt.customHeight)) f.hauteurImposee = true;
    f.largeurDefaut = Number(fmt.defaultColWidth) || (Number(fmt.baseColWidth) ? Number(fmt.baseColWidth) + 0.7109375 : undefined);
    f.onglet = s.couleur(chemin(w, "sheetPr/tabColor"));
    const vue = chemin(w, "sheetViews/sheetView");
    if (vue?.a.showGridLines === "0" || vue?.a.showGridLines === "false") f.sansQuadrillage = true;
    if (Number(vue?.a.zoomScale) && vue?.a.zoomScale !== "100") f.zoom = Number(vue!.a.zoomScale);
    const volet = fils(vue, "pane")?.a;
    if (volet && /^frozen/.test(volet.state ?? "")) {
      // Les volets figés comptent des lignes à partir de la première visible.
      const haut = lirePlage(vue?.a.topLeftCell ?? "A1");
      f.figer = { l: Number(volet.ySplit ?? 0) + (haut?.l1 ?? 0) * (volet.ySplit ? 1 : 0), c: Number(volet.xSplit ?? 0) + (haut?.c1 ?? 0) * (volet.xSplit ? 1 : 0) };
    }
    for (const c of tous(fils(w, "cols"), "col")) {
      const d: Dim = {};
      if (c.a.width && (vrai(c.a.customWidth) || Number(c.a.width) !== f.largeurDefaut)) d.t = Number(c.a.width);
      if (vrai(c.a.hidden)) d.cache = true;
      if (c.a.style && s.cellules[Number(c.a.style)]) d.s = s.cellules[Number(c.a.style)];
      if (Number(c.a.outlineLevel) > 0) d.niveau = Number(c.a.outlineLevel);
      if (Object.keys(d).length) for (let k = Number(c.a.min) - 1; k < Number(c.a.max); k++) f.cols.set(k, d);
    }
    if (debut >= 0) lireCellules(finBalise ? xml.slice(debut, finBalise.index) : "", f, s, textes, decalage);
    f.fusions = tous(fils(w, "mergeCells"), "mergeCell").map((m) => lirePlage(m.a.ref ?? "")).filter((p): p is Plage => p !== null);
    const auto = fils(w, "autoFilter");
    const plageFiltre = lirePlage(auto?.a.ref ?? "");
    if (auto && plageFiltre) f.filtre = { plage: plageFiltre, criteres: lireFiltres(auto) };
    const protection = fils(w, "sheetProtection");
    if (protection) f.protection = protection.a;
    f.impression = lireImpression(w);
    f.valid = tous(fils(w, "dataValidations"), "dataValidation").map(lireValidation);
    f.mfc = tous(w, "conditionalFormatting").map((m) => lireMfc(m, s)).filter((m) => m.regles.length);
    for (const e of tous(fils(w, "extLst"), "ext").flatMap((e) => e.e)) {
      // Les listes qui citent une autre feuille sont rangées à part par Excel : même contenu, autre tiroir.
      if (e.n === "dataValidations") f.valid.push(...tous(e, "dataValidation").map(lireValidation));
      else if (e.n === "conditionalFormattings") compte.mfcRecentes += tous(e, "conditionalFormatting").filter((m) => !tous(m, "cfRule").every((r) => r.a.type === "dataBar")).length;
      else if (e.n === "sparklineGroups") compte.sparklines++;
    }
    f.valid = f.valid.filter((v) => v.plages.length);
    // Ce que la feuille cite : tableaux, liens, notes, dessins.
    const siens = lireLiens(lire(liensDe(lien.cible)), lien.cible);
    for (const h of tous(fils(w, "hyperlinks"), "hyperlink")) {
      const externe = siens.find((l) => l.id === (h.a["r:id"] ?? h.a.id))?.cible;
      const adresse = externe ? externe + (h.a.location ? `#${h.a.location}` : "") : h.a.location ? `#${h.a.location}` : "";
      const p = lirePlage(h.a.ref ?? "");
      if (!adresse || !p) continue;
      for (let l = p.l1; l <= Math.min(p.l2, p.l1 + 999); l++) for (let c = p.c1; c <= Math.min(p.c2, p.c1 + 99); c++) f.cel.set(cle(l, c), { ...f.cel.get(cle(l, c)), lien: adresse });
    }
    for (const l of siens) {
      if (l.type === "table") {
        const t = lireTableau(lireXml(lire(l.cible)));
        if (t) f.tableaux.push(t);
      } else if (l.type === "comments") {
        const com = fils(lireXml(lire(l.cible)), "comments");
        const auteurs = tous(fils(com, "authors"), "author").map((a) => a.t);
        for (const n of tous(fils(com, "commentList"), "comment")) {
          const p = lirePlage(n.a.ref ?? "");
          if (!p) continue;
          const par = auteurs[Number(n.a.authorId ?? 0)] ?? "";
          let t = lireTexte(fils(n, "text"), s).v.trim();
          // Excel répète le nom de l'auteur au début de sa note.
          if (par && t.startsWith(`${par}:`)) t = t.slice(par.length + 1).trim();
          if (/^tc=\{/.test(par)) t = t.replace(/^\[[^\]]*\][\s\S]*?(Commentaire|Comment)\s*:\s*/i, "");
          if (t) f.cel.set(cle(p.l1, p.c1), { ...f.cel.get(cle(p.l1, p.c1)), note: { t, par: par && !/^tc=/.test(par) ? par : undefined } });
        }
      } else if (l.type === "drawing") {
        const d = lire(l.cible);
        const objets = (d.match(/<(?:\w+:)?(?:pic|sp|cxnSp)\b/g) ?? []).length;
        compte.graphiques += (d.match(/<(?:\w+:)?graphicFrame\b/g) ?? []).length;
        compte.dessins += objets;
      } else if (l.type === "pivotTable") compte.croises++;
      else if (/^(ctrlProp|control|oleObject)$/.test(l.type)) compte.controles++;
    }
  });
  if (!classeur.feuilles.length) throw new Error("Ce classeur ne contient aucune feuille de calcul.");
  classeur.feuilles.forEach(rabatsDuFichier);
  const marques: Parameters<typeof nommerRabats>[1] = [];
  for (const x of tous(fils(xmlClasseur, "definedNames"), "definedName")) {
    if (estMarque(x.a.name ?? "")) {
      marques.push({ feuille: ordre[Number(x.a.localSheetId)] ?? undefined, nom: x.a.name!, f: x.t.trim(), dit: x.a.comment ?? "" });
      continue;
    }
    const n: NomDefini = { nom: x.a.name ?? "", f: depuisFichier(x.t.trim()) };
    if (!n.nom || !n.f || n.nom === "_xlnm._FilterDatabase") continue;
    if (x.a.localSheetId !== undefined) {
      const f = ordre[Number(x.a.localSheetId)];
      if (!f) continue;
      n.feuille = f.id;
    }
    if (vrai(x.a.hidden)) n.cache = true;
    classeur.noms.push(n);
  }
  nommerRabats(classeur, marques);

  if (noms.some((n) => /vbaProject/i.test(n)) || /vbaProject/.test(strFromU8(archive["[Content_Types].xml"] ?? new Uint8Array()))) constat.perdu.push("Les macros ne tournent pas ici, et le fichier rendu n'en contient pas.");
  if (compte.croises) constat.perdu.push(`${pluriel(compte.croises, "tableau croisé dynamique est figé", "tableaux croisés dynamiques sont figés")} : les chiffres restent, sans actualisation.`);
  if (liens.some((l) => l.type === "externalLink")) constat.perdu.push("Des formules citent un autre classeur : leur dernier résultat est gardé, il ne se mettra plus à jour.");
  if (noms.some((n) => /queryTable|connections\.xml/i.test(n))) constat.perdu.push("La connexion à une source de données (Power Query) n'est pas gardée ; les données, elles, sont là.");
  if (compte.controles) constat.perdu.push(`${pluriel(compte.controles, "objet incorporé ou bouton n'est pas gardé", "objets incorporés ou boutons ne sont pas gardés")}.`);
  if (compte.sparklines) constat.perdu.push("Les petites courbes dans les cellules (sparklines) ne sont pas gardées.");
  if (compte.mfcRecentes) constat.approche.push("Des mises en forme conditionnelles qui citent une autre feuille, ou à icônes récentes, ne sont pas gardées.");
  if (compte.graphiques) constat.approche.push(`${pluriel(compte.graphiques, "graphique ne se voit pas ici", "graphiques ne se voient pas ici")} : rendu${compte.graphiques > 1 ? "s" : ""} tel${compte.graphiques > 1 ? "s" : ""} quel${compte.graphiques > 1 ? "s" : ""} au fichier Excel.`);
  if (compte.dessins) constat.approche.push(`${pluriel(compte.dessins, "image ou forme ne se voit pas ici", "images ou formes ne se voient pas ici")} : rendue${compte.dessins > 1 ? "s" : ""} telle${compte.dessins > 1 ? "s" : ""} quelle${compte.dessins > 1 ? "s" : ""} au fichier Excel.`);
  return { classeur, constat };
}
