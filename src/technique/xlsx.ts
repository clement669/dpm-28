/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXPORT-XLSX — L'écriture d'un classeur Excel (.xlsx) dans le navigateur, sans service extérieur.
 *
 * Un .xlsx n'est jamais qu'une poignée de fichiers XML compressés : on les écrit nous-mêmes, et
 * fflate les met en archive. Le résultat s'ouvre dans Excel comme dans LibreOffice. Les dates
 * deviennent des « numéros de série » Excel (jours depuis le 30 décembre 1899, merci à Lotus 1-2-3).
 */
import { gagnerXp } from "./experience";
import { strToU8, zipSync } from "fflate";

/** Le résultat d'une formule, tel qu'Excel l'affiche avant tout recalcul. */
type Resultat = string | number | boolean;
/**
 * 0.109.0 (§EXPORT-XLSX-FORMULES) : une cellule peut porter un nombre et son format d'affichage, ou une vraie
 * formule, écrite comme dans le fichier (noms anglais, virgules : voir §FORMULES), avec son résultat : le
 * classeur se lit ainsi juste même en mode protégé, où Excel ne calcule rien.
 */
export type Cellule =
  | string
  | number
  | boolean
  | null
  | undefined
  | { date: number }
  | { dateHeure: number }
  | { n: number; format: string }
  | { formule: string; resultat: Resultat; format?: string; matricielle?: boolean };

export interface Feuille {
  nom: string;
  colonnes: string[];
  lignes: Cellule[][];
  /** 0.109.0 : les colonnes ajoutées par l'outil, dont le titre se distingue (fond clair). */
  ajoutees?: number[];
}

/** Les formats d'affichage d'un classeur, chacun devenant un style (à partir du cinquième). */
type Formats = Map<string, number>;
const PREMIER_STYLE_LIBRE = 5;
function styleDe(format: string | undefined, formats: Formats): string {
  if (!format) return "";
  let s = formats.get(format);
  if (s === undefined) formats.set(format, (s = PREMIER_STYLE_LIBRE + formats.size));
  return ` s="${s}"`;
}

const echapper = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/** Lettres de colonne : 0 → A, 26 → AA. */
export function lettre(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Date Grist (secondes à minuit UTC) → numéro de série Excel. */
export const serieDate = (s: number) => s / 86400 + 25569;
/** Date et heure Grist (secondes) → numéro de série Excel, à l'heure locale. */
export const serieDateHeure = (s: number) => (s - new Date(s * 1000).getTimezoneOffset() * 60) / 86400 + 25569;

export function nomFeuille(nom: string, deja: Set<string>): string {
  let n = nom.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || "Feuille";
  let i = 2;
  while (deja.has(n.toLowerCase())) n = `${nom.slice(0, 28)} ${i++}`;
  deja.add(n.toLowerCase());
  return n;
}

function cellule(c: Cellule, ref: string, formats: Formats): string {
  if (c === null || c === undefined || c === "") return "";
  if (typeof c === "number") return Number.isFinite(c) ? `<c r="${ref}"><v>${c}</v></c>` : "";
  if (typeof c === "boolean") return `<c r="${ref}" t="b"><v>${c ? 1 : 0}</v></c>`;
  if (typeof c === "object" && "formule" in c) {
    const s = styleDe(typeof c.resultat === "number" ? c.format : undefined, formats);
    const type = typeof c.resultat === "string" ? ' t="str"' : typeof c.resultat === "boolean" ? ' t="b"' : "";
    const v = typeof c.resultat === "boolean" ? Number(c.resultat) : echapper(String(c.resultat));
    return `<c r="${ref}"${s}${type}><f${c.matricielle ? ` t="array" ref="${ref}"` : ""}>${echapper(c.formule)}</f><v>${v}</v></c>`;
  }
  if (typeof c === "object" && "n" in c) return Number.isFinite(c.n) ? `<c r="${ref}"${styleDe(c.format, formats)}><v>${c.n}</v></c>` : "";
  if (typeof c === "object" && "date" in c) return `<c r="${ref}" s="2"><v>${serieDate(c.date)}</v></c>`;
  if (typeof c === "object" && "dateHeure" in c) return `<c r="${ref}" s="3"><v>${serieDateHeure(c.dateHeure)}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${echapper(String(c))}</t></is></c>`;
}

function largeur(colonne: string, valeurs: Cellule[]): number {
  const vues = valeurs.slice(0, 200).map((v) => (typeof v === "object" && v && "formule" in v ? v.resultat : typeof v === "object" && v && "n" in v ? "00/00/0000" : v));
  const l = Math.max(colonne.length, ...vues.map((v) => (typeof v === "string" ? Math.min(60, v.length) : typeof v === "object" && v ? 16 : String(v ?? "").length)));
  return Math.min(62, Math.max(8, l + 2));
}

function xmlFeuille(f: Feuille, formats: Formats): string {
  const cols = f.colonnes.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${largeur(c, f.lignes.map((l) => l[i]))}" customWidth="1"/>`).join("");
  const entete = `<row r="1">${f.colonnes.map((c, i) => `<c r="${lettre(i)}1" t="inlineStr" s="${f.ajoutees?.includes(i) ? 4 : 1}"><is><t>${echapper(c)}</t></is></c>`).join("")}</row>`;
  const lignes = f.lignes.map((l, j) => `<row r="${j + 2}">${l.map((c, i) => cellule(c, `${lettre(i)}${j + 2}`, formats)).join("")}</row>`).join("");
  const filtre = f.colonnes.length ? `<autoFilter ref="A1:${lettre(f.colonnes.length - 1)}${f.lignes.length + 1}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${entete}${lignes}</sheetData>${filtre}</worksheet>`;
}

const styles = (formats: Formats) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${2 + formats.size}"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/>${[...formats.keys()].map((f, i) => `<numFmt numFmtId="${166 + i}" formatCode="${echapper(f)}"/>`).join("")}</numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF000091"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF000091"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3E3FD"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${PREMIER_STYLE_LIBRE + formats.size}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>${[...formats.keys()].map((_, i) => `<xf numFmtId="${166 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Construit le classeur et renvoie ses octets. */
export function classeur(feuilles: Feuille[]): Uint8Array {
  const noms = new Set<string>();
  const nommees = feuilles.map((f) => ({ ...f, nom: nomFeuille(f.nom, noms) }));
  const formats: Formats = new Map();
  // Les feuilles d'abord : c'est en les écrivant qu'on découvre leurs formats.
  const pages = nommees.map((f) => strToU8(xmlFeuille(f, formats)));
  const fichiers: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${nommees.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nommees.map((f, i) => `<sheet name="${echapper(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${nommees.some((f) => f.colonnes.length) ? `<definedNames>${nommees.map((f, i) => (f.colonnes.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${echapper(f.nom).replace(/'/g, "''")}'!$A$1:$${lettre(f.colonnes.length - 1)}$${f.lignes.length + 1}</definedName>` : "")).join("")}</definedNames>` : ""}</workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nommees.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${nommees.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(styles(formats)),
  };
  pages.forEach((p, i) => (fichiers[`xl/worksheets/sheet${i + 1}.xml`] = p));
  return zipSync(fichiers, { level: 6 });
}

/** Propose le fichier au téléchargement. */
export function telecharger(octets: Uint8Array, nom: string, type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
  gagnerXp("fichier");
  const url = URL.createObjectURL(new Blob([octets as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
