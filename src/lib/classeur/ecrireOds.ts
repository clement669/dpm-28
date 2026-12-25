/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ECRIRE-ODS — Version 0.110.0 : un classeur de l'outil → un fichier OpenDocument (.ods), pour
 * LibreOffice et les partenaires qui s'en servent. Valeurs, formules (dans l'écriture « of: » de la norme),
 * formats, polices, couleurs, bordures, fusions, largeurs, volets, filtres, listes déroulantes, notes, liens et
 * mises en forme conditionnelles simples.
 *
 * La norme ne connaît pas les tableaux nommés d'Excel : leurs références deviennent des adresses ordinaires
 * (§CLASSEUR-TABLEAUX), et leurs boutons de filtre restent.
 */
import { strToU8, zipSync } from "fflate";
import { lireFormat, montrer, Section, dateDe } from "./formats";
import { jetons, recoller, versOdf } from "./jetons";
import { Cellule, Classeur, estErreur, etendue, Feuille, RegleMfc, Style, Trait, Valeur } from "./modele";
import { versRegleFichier } from "./cocher";
import { cle, lettres, Plage } from "./refs";
import { cuire } from "./objetTableau";
import { enAdresses } from "./tableaux";
import { attr, coder, coderTexte } from "./xml";

const NS = Object.entries({ office: "office", style: "style", text: "text", table: "table", number: "datastyle", dc: "", fo: "xsl-fo-compatible", svg: "svg-compatible", config: "config", meta: "meta" })
  .map(([p, n]) => `xmlns:${p}="${p === "dc" ? "http://purl.org/dc/elements/1.1/" : `urn:oasis:names:tc:opendocument:xmlns:${n}:1.0`}"`)
  .concat('xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2"', 'xmlns:xlink="http://www.w3.org/1999/xlink"', 'xmlns:calcext="urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0"')
  .join(" ");
const ENTETE = '<?xml version="1.0" encoding="UTF-8"?>\n';
const nomOdf = (n: string) => (/^[\p{L}_][\p{L}\d_]*$/u.test(n) ? n : `'${n.replace(/'/g, "''")}'`);
const adresseOdf = (f: Feuille, l: number, c: number) => `$${nomOdf(f.nom)}.$${lettres(c)}$${l + 1}`;
const plageOdf = (f: Feuille, p: Plage) => `${nomOdf(f.nom)}.${lettres(p.c1)}${p.l1 + 1}:${nomOdf(f.nom)}.${lettres(p.c2)}${p.l2 + 1}`;

const EPAISSEUR: Record<string, string> = { hair: "0.25pt solid", thin: "0.5pt solid", medium: "1.5pt solid", thick: "2.5pt solid", double: "2.5pt double", dotted: "0.5pt dotted", dashed: "0.5pt dashed", dashDot: "0.5pt dash-dot", dashDotDot: "0.5pt dash-dot-dot", mediumDashed: "1.5pt dashed", mediumDashDot: "1.5pt dash-dot", mediumDashDotDot: "1.5pt dash-dot-dot", slantDashDot: "1.5pt dash-dot" };
const bord = (n: string, t: Trait | undefined) => (t ? ` ${n}="${EPAISSEUR[t.g] ?? "0.5pt solid"} #${t.c ?? "000000"}"` : "");

/** §CLASSEUR-ECRIRE-ODS-FORMATS — Un format d'affichage, dans les mots de la norme. */
function xmlFormat(code: string, nom: string): string {
  const sections = lireFormat(code);
  const noms = sections.map((_, i) => (i === sections.length - 1 ? nom : `${nom}P${i}`));
  // La dernière partie porte le style ; les autres y sont rattachées par une condition sur la valeur.
  const conditions = sections.length === 1 ? [] : sections.map((s, i) => (s.condition ? `value()${s.condition.op === "<>" ? "!=" : s.condition.op}${s.condition.n}` : sections.length === 2 ? "value()>=0" : ["value()>0", "value()<0", "value()=0"][i]));
  return sections.map((s, i) => {
    const plie = i < sections.length - 1 ? ' style:volatile="true"' : "";
    const cartes = i === sections.length - 1 ? noms.slice(0, -1).map((n, k) => `<style:map style:condition="${coder(conditions[k])}" style:apply-style-name="${n}"/>`).join("") : "";
    return xmlSection(s, noms[i], plie, cartes);
  }).join("");
}
function xmlSection(s: Section, nom: string, plus: string, cartes: string): string {
  const couleur = s.couleur ? `<style:text-properties fo:color="#${s.couleur}"/>` : "";
  const lit = (t: string) => `<number:text>${coderTexte(t)}</number:text>`;
  if (s.date) {
    const jour = s.m.some((x) => x.k === "date" && /^[ymd]/.test(x.t));
    const dedans = s.m.map((x) => {
      if (x.k === "lit") return lit(x.t);
      if (x.k === "ampm") return "<number:am-pm/>";
      if (x.k === "ecoule") return `<number:${x.t[0] === "h" ? "hours" : x.t[0] === "m" ? "minutes" : "seconds"}${x.t.length > 1 ? ' number:style="long"' : ""}/>`;
      if (x.k !== "date") return "";
      const long = (n: number) => (x.t.split(".")[0].length >= n ? ' number:style="long"' : "");
      switch (x.t[0]) {
        case "y": return `<number:year${long(3)}/>`;
        case "m": return `<number:month${x.t.length > 2 ? ` number:textual="true"${long(4)}` : long(2)}/>`;
        case "d": return x.t.length > 2 ? `<number:day-of-week${long(4)}/>` : `<number:day${long(2)}/>`;
        case "h": return `<number:hours${long(2)}/>`;
        case "n": return `<number:minutes${long(2)}/>`;
        default: return `<number:seconds${long(2)}${attr("number:decimal-places", x.t.split(".")[1]?.length || undefined)}/>`;
      }
    }).join("");
    const g = jour ? "date-style" : "time-style";
    return `<number:${g} style:name="${nom}"${plus}${s.m.some((x) => x.k === "ecoule") ? ' number:truncate-on-overflow="false"' : ""}>${couleur}${dedans}${cartes}</number:${g}>`;
  }
  if (s.m.some((x) => x.k === "texte")) return `<number:text-style style:name="${nom}"${plus}>${couleur}${s.m.map((x) => (x.k === "lit" ? lit(x.t) : x.k === "texte" ? "<number:text-content/>" : "")).join("")}${cartes}</number:text-style>`;
  const pour = s.m.some((x) => x.k === "pour");
  const point = s.m.findIndex((x) => x.k === "point");
  const chiffres = s.m.map((x, i) => (x.k === "chiffre" ? i : -1)).filter((i) => i >= 0);
  const ent = chiffres.filter((i) => point < 0 || i < point);
  const dec = chiffres.filter((i) => point >= 0 && i > point);
  const est0 = (i: number) => (s.m[i] as { t: string }).t === "0";
  const premier0 = ent.findIndex(est0);
  const mini = premier0 < 0 ? 0 : ent.length - premier0;
  const exp = s.m.find((x) => x.k === "exp") as { n: number } | undefined;
  const milliers = s.m.some((x, i) => x.k === "virgule" && ent.some((e) => e < i) && ent.some((e) => e > i));
  const mille = s.m.filter((x, i) => x.k === "virgule" && !(ent.some((e) => e < i) && ent.some((e) => e > i))).length;
  const attrs = `${attr("number:decimal-places", dec.length)}${attr("number:min-decimal-places", dec.filter(est0).length)} number:min-integer-digits="${mini}"${milliers ? ' number:grouping="true"' : ""}${mille ? ` number:display-factor="${1000 ** mille}"` : ""}`;
  // Des textes entre les chiffres (« 02 37 18 19 20 ») se posent à une place comptée depuis la droite.
  const debut = chiffres[0] ?? -1;
  const fin = chiffres[chiffres.length - 1] ?? -1;
  const incrustes = s.m.map((x, i) => (x.k === "lit" && i > debut && i < (ent[ent.length - 1] ?? -1) ? `<number:embedded-text number:position="${ent.filter((e) => e > i).length}">${coderTexte(x.t)}</number:embedded-text>` : "")).join("");
  const fraction = s.m.findIndex((x) => x.k === "fraction");
  let pose = false;
  const dedans = s.m.map((x, i) => {
    if (x.k === "lit") return i > debut && i < fin ? "" : lit(x.t);
    if (x.k === "general") return "<number:number number:min-integer-digits=\"1\"/>";
    if (x.k === "pour") return lit("%");
    if (x.k === "chiffre" && !pose) {
      pose = true;
      if (fraction >= 0) return `<number:fraction number:min-integer-digits="0" number:min-numerator-digits="1" number:min-denominator-digits="${Math.max(1, chiffres.filter((k) => k > fraction).length)}"/>`;
      if (exp) return `<number:scientific-number${attr("number:decimal-places", dec.length)} number:min-integer-digits="${Math.max(1, mini)}" number:min-exponent-digits="${exp.n}"/>`;
      return `<number:number${attrs}${incrustes ? `>${incrustes}</number:number>` : "/>"}`;
    }
    return "";
  }).join("");
  const g = pour ? "percentage-style" : "number-style";
  return `<number:${g} style:name="${nom}"${plus}>${couleur}${dedans}${cartes}</number:${g}>`;
}

const DECO = (s: Style) => `${s.gras ? ' fo:font-weight="bold"' : ""}${s.ital ? ' fo:font-style="italic"' : ""}${s.soul ? ` style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"${s.soul.startsWith("double") ? ' style:text-underline-type="double"' : ""}` : ""}${s.barre ? ' style:text-line-through-style="solid"' : ""}${s.coul ? ` fo:color="#${s.coul}"` : ""}${s.police ? ` style:font-name="${coder(s.police)}" fo:font-family="${coder(s.police)}"` : ""}${s.taille ? ` fo:font-size="${s.taille}pt"` : ""}${s.indice ? ` style:text-position="${s.indice === "superscript" ? "super" : "sub"} 58%"` : ""}`;
const H: Record<string, string> = { left: "start", center: "center", right: "end", justify: "justify", centerContinuous: "center", distributed: "justify" };

class StylesOdf {
  auto: string[] = [];
  communs: string[] = [];
  private noms = new Map<string, string>();
  private formats = new Map<string, string>();
  private compte: Record<string, number> = {};
  nommer(genre: string, xml: (nom: string) => string, cleX = xml("")): string {
    const k = genre + cleX;
    let n = this.noms.get(k);
    if (!n) {
      n = `${genre}${(this.compte[genre] = (this.compte[genre] ?? 0) + 1)}`;
      this.noms.set(k, n);
      this.auto.push(xml(n));
    }
    return n;
  }
  format(f: string): string {
    let n = this.formats.get(f);
    if (!n) {
      this.formats.set(f, (n = `N${100 + this.formats.size}`));
      this.auto.push(xmlFormat(f, n));
    }
    return n;
  }
  private proprietes(s: Style): string {
    const cel = `${s.fond ? ` fo:background-color="#${s.fond}"` : ""}${bord("fo:border-top", s.bh)}${bord("fo:border-bottom", s.bb)}${bord("fo:border-left", s.bg)}${bord("fo:border-right", s.bd)}${bord("style:diagonal-bl-tr", s.dm)}${bord("style:diagonal-tl-br", s.dd)}${s.v === "top" || s.v === "center" ? ` style:vertical-align="${s.v === "top" ? "top" : "middle"}"` : ""}${s.renvoi ? ' fo:wrap-option="wrap"' : ""}${s.reduit ? ' style:shrink-to-fit="true"' : ""}${s.rot && s.rot <= 180 ? ` style:rotation-angle="${s.rot <= 90 ? s.rot : 450 - s.rot}"` : ""}${s.rot === 255 ? ' style:direction="ttb"' : ""}${s.h ? ' style:text-align-source="fix"' : ""}${s.h === "fill" ? ' style:repeat-content="true"' : ""}${s.libre || s.masquee ? ` style:cell-protect="${s.libre ? "none" : "protected formula-hidden"}"` : ""}`;
    const par = `${s.h && H[s.h] ? ` fo:text-align="${H[s.h]}"` : ""}${s.retrait ? ` fo:margin-left="${(s.retrait * 0.318).toFixed(3)}cm"` : ""}`;
    const txt = DECO(s);
    return `${cel ? `<style:table-cell-properties${cel}/>` : ""}${par ? `<style:paragraph-properties${par}/>` : ""}${txt ? `<style:text-properties${txt}/>` : ""}`;
  }
  cellule(s: Style | undefined, cartes = ""): string {
    if (!s && !cartes) return "Default";
    const format = s?.fmt ? this.format(s.fmt) : "";
    return this.nommer("ce", (n) => `<style:style style:name="${n}" style:family="table-cell" style:parent-style-name="Default"${format ? ` style:data-style-name="${format}"` : ""}>${this.proprietes(s ?? {})}${cartes}</style:style>`);
  }
  /** Une allure de mise en forme conditionnelle : la norme la veut parmi les styles nommés. */
  condition(s: Style): string {
    const x = this.proprietes(s);
    const k = `mfc${x}`;
    let n = this.noms.get(k);
    if (!n) {
      n = `Condition_${this.communs.length + 1}`;
      this.noms.set(k, n);
      this.communs.push(`<style:style style:name="${n}" style:family="table-cell" style:parent-style-name="Default">${x}</style:style>`);
    }
    return n;
  }
  pages: string[] = [];
  /** La page d'impression d'une feuille : papier, sens, marges, ajustement à la page. */
  page(f: Feuille): string {
    const i = f.impression ?? {};
    const p = i.page ?? {};
    const paysage = p.orientation === "landscape";
    const [court, long] = p.paperSize === "8" ? ["29.7cm", "42cm"] : ["21cm", "29.7cm"];
    const marge = (n: string, defaut: number) => `${(Number(i.marges?.[n] ?? defaut) * 2.54).toFixed(2)}cm`;
    // « 0 page » en hauteur veut dire : autant qu'il en faut.
    const echelle = i.ajuster ? ` style:scale-to-X="${p.fitToWidth ?? 1}" style:scale-to-Y="${p.fitToHeight ?? 1}"` : p.scale ? ` style:scale-to="${p.scale}%"` : "";
    const centre = i.options?.horizontalCentered === "1" ? (i.options.verticalCentered === "1" ? "both" : "horizontal") : i.options?.verticalCentered === "1" ? "vertical" : "";
    const nom = `Page${this.pages.length + 1}`;
    this.pages.push(`<style:page-layout style:name="L${nom}"><style:page-layout-properties fo:page-width="${paysage ? long : court}" fo:page-height="${paysage ? court : long}" style:print-orientation="${paysage ? "landscape" : "portrait"}" fo:margin-top="${marge("top", 0.75)}" fo:margin-bottom="${marge("bottom", 0.75)}" fo:margin-left="${marge("left", 0.7)}" fo:margin-right="${marge("right", 0.7)}"${echelle}${centre ? ` style:table-centering="${centre}"` : ""}/><style:header-style/><style:footer-style/></style:page-layout>`);
    return nom;
  }
  texte(s: Style): string {
    return this.nommer("T", (n) => `<style:style style:name="${n}" style:family="text"><style:text-properties${DECO(s)}/></style:style>`);
  }
}

const espaces = (t: string) => coderTexte(t).replace(/\t/g, "<text:tab/>").replace(/ {2,}/g, (e) => ` <text:s text:c="${e.length - 1}"/>`).replace(/^ /, "<text:s/>");
const lignesTexte = (t: string) => t.split("\n").map((x) => `<text:p>${espaces(x)}</text:p>`).join("");

function contenu(c: Cellule, montre: string, st: StylesOdf): string {
  if (c.lien) {
    const cible = c.lien.startsWith("#") ? c.lien.replace(/!/, ".") : c.lien;
    return `<text:p><text:a xlink:type="simple" xlink:href="${coder(cible)}">${espaces(montre)}</text:a></text:p>`;
  }
  if (c.r) {
    const lignes: string[] = [""];
    for (const m of c.r)
      m.t.split("\n").forEach((t, i) => {
        if (i) lignes.push("");
        if (t) lignes[lignes.length - 1] += m.s ? `<text:span text:style-name="${st.texte(m.s)}">${espaces(t)}</text:span>` : `<text:span>${espaces(t)}</text:span>`;
      });
    return lignes.map((l) => `<text:p>${l}</text:p>`).join("");
  }
  return lignesTexte(montre);
}

function valeurOdf(v: Valeur | undefined, fmt: string | undefined): string {
  if (typeof v === "number") {
    const s = fmt ? lireFormat(fmt)[0] : undefined;
    if (s?.date && v >= 0) {
      const d = dateDe(v);
      const heure = `${String(d.h).padStart(2, "0")}:${String(d.mn).padStart(2, "0")}:${String(d.s).padStart(2, "0")}`;
      if (s.m.some((x) => x.k === "date" && /^[ymd]/.test(x.t))) return ` office:value-type="date" office:date-value="${d.a}-${String(d.m).padStart(2, "0")}-${String(d.j).padStart(2, "0")}${d.secondes ? `T${heure}` : ""}"`;
      const total = Math.round(v * 86400);
      return ` office:value-type="time" office:time-value="PT${String(Math.floor(total / 3600)).padStart(2, "0")}H${String(Math.floor(total / 60) % 60).padStart(2, "0")}M${String(total % 60).padStart(2, "0")}S"`;
    }
    return ` office:value-type="${s?.m.some((x) => x.k === "pour") ? "percentage" : "float"}" office:value="${v}"`;
  }
  if (typeof v === "boolean") return ` office:value-type="boolean" office:boolean-value="${v}"`;
  if (typeof v === "string") return ' office:value-type="string"';
  if (estErreur(v)) return ' office:value-type="string" office:string-value="" calcext:value-type="error"';
  return "";
}

const OPS: Record<string, string> = { equal: "=", notEqual: "!=", lessThan: "<", lessThanOrEqual: "<=", greaterThan: ">", greaterThanOrEqual: ">=" };
/** Une condition dans les mots de LibreOffice, ou null si elle n'a pas d'équivalent. */
function conditionOdf(r: RegleMfc, odf: (f: string) => string): string | null {
  const [a, b] = r.formules.map(odf);
  const t = r.autres?.text !== undefined ? `"${r.autres.text.replace(/"/g, '""')}"` : "";
  if (r.type === "cellIs") return r.op === "between" ? `between(${a},${b})` : r.op === "notBetween" ? `not-between(${a},${b})` : OPS[r.op ?? ""] ? `${OPS[r.op!]}${a}` : null;
  if (r.type === "duplicateValues") return "duplicate";
  if (r.type === "uniqueValues") return "unique";
  if (r.type === "containsText" && t) return `contains-text(${t})`;
  if (r.type === "notContainsText" && t) return `not-contains-text(${t})`;
  if (r.type === "beginsWith" && t) return `begins-with(${t})`;
  if (r.type === "endsWith" && t) return `ends-with(${t})`;
  if (r.type === "aboveAverage") return r.autres?.aboveAverage === "0" ? "below-average" : "above-average";
  if (r.type === "top10") return `${r.autres?.bottom === "1" ? "bottom" : "top"}-${r.autres?.percent === "1" ? "percent" : "elements"}(${r.autres?.rank ?? 10})`;
  return a ? `formula-is(${a})` : null;
}

function xmlFeuille(cl: Classeur, f: Feuille, st: StylesOdf, validations: Map<string, string>): string {
  const { l: L, c: C } = etendue(f);
  const odf = (t: string, l: number, c: number) => versOdf(t, (x) => enAdresses(cl, x, f, l, c));
  const colonnes = Math.max(C, ...[...f.cols].filter(([, d]) => d.t !== undefined || d.cache).map(([k]) => k), 0) + 1;
  const lignes = Math.max(L, ...[...f.ligs].filter(([, d]) => d.t !== undefined || d.cache).map(([k]) => k), 0) + 1;
  // Une largeur se compte en caractères chez Excel (7 pixels, plus 5 de marge), en centimètres ici.
  const cm = (car: number) => ((Math.trunc(car * 7 + 0.5) * 2.54) / 96).toFixed(3);
  let cols = "";
  for (let c = 0; c < colonnes; ) {
    const d = f.cols.get(c);
    let n = 1;
    while (c + n < colonnes && JSON.stringify(f.cols.get(c + n)) === JSON.stringify(d)) n++;
    const s = st.nommer("co", (x) => `<style:style style:name="${x}" style:family="table-column"><style:table-column-properties fo:break-before="auto" style:column-width="${cm(d?.t ?? f.largeurDefaut ?? 10.71)}cm"/></style:style>`);
    cols += `<table:table-column table:style-name="${s}"${n > 1 ? ` table:number-columns-repeated="${n}"` : ""}${d?.cache ? ' table:visibility="collapse"' : ""} table:default-cell-style-name="${st.cellule(d?.s)}"/>`;
    c += n;
  }
  const fusions = new Map(f.fusions.map((p) => [cle(p.l1, p.c1), p]));
  const couvertes = new Set<number>();
  for (const p of f.fusions) for (let l = p.l1; l <= Math.min(p.l2, lignes); l++) for (let c = p.c1; c <= Math.min(p.c2, colonnes); c++) if (l !== p.l1 || c !== p.c1) couvertes.add(cle(l, c));
  const regle = new Map<number, string>();
  f.valid.forEach((v) => {
    const nom = validations.get(JSON.stringify([f.id, v.type, v.f1, v.plages]));
    if (nom) for (const p of v.plages) for (let l = p.l1; l <= Math.min(p.l2, lignes - 1); l++) for (let c = p.c1; c <= Math.min(p.c2, colonnes - 1); c++) regle.set(cle(l, c), nom);
  });
  const corps: string[] = [];
  let vide = 0;
  let vieux = "";
  const vider = () => {
    if (vide) corps.push(vieux.replace("<table:table-row", `<table:table-row${vide > 1 ? ` table:number-rows-repeated="${vide}"` : ""}`));
    vide = 0;
  };
  for (let l = 0; l < lignes; l++) {
    const d = f.ligs.get(l);
    const s = st.nommer("ro", (x) => `<style:style style:name="${x}" style:family="table-row"><style:table-row-properties style:row-height="${d?.t ?? f.hauteurDefaut ?? 15}pt" fo:break-before="${f.impression?.sautsLignes?.includes(l) ? "page" : "auto"}" style:use-optimal-row-height="${d?.t === undefined || d.auto ? "true" : "false"}"/></style:style>`);
    const cellules: string[] = [];
    let n = 0;
    let creux = "";
    const poser = () => {
      if (n) cellules.push(creux.replace(/^(<table:[\w-]+)/, `$1${n > 1 ? ` table:number-columns-repeated="${n}"` : ""}`));
      n = 0;
    };
    let rien = true;
    for (let c = 0; c < colonnes; c++) {
      const k = cle(l, c);
      const x = f.cel.get(k);
      const v = x?.f || x?.v !== undefined ? x.v : f.repandu.get(k);
      const balise = couvertes.has(k) ? "table:covered-table-cell" : "table:table-cell";
      const allure = x?.s ?? (x ? undefined : d?.s ?? undefined);
      let tete = `<${balise}${allure || (x && f.cols.get(c)?.s) ? ` table:style-name="${st.cellule(allure)}"` : ""}${regle.has(k) ? ` table:content-validation-name="${regle.get(k)}"` : ""}`;
      const p = fusions.get(k);
      if (p) tete += ` table:number-columns-spanned="${p.c2 - p.c1 + 1}" table:number-rows-spanned="${p.l2 - p.l1 + 1}"`;
      if (x?.f) tete += ` table:formula="${coder(odf(x.f, l, c))}"${x.mat ? ` table:number-matrix-columns-spanned="${x.mat[1]}" table:number-matrix-rows-spanned="${x.mat[0]}"` : ""}`;
      if (v === undefined && !x?.f && !x?.note && !p) {
        if (/ table:(style|content)/.test(tete) || couvertes.has(k)) rien = false;
        const y = `${tete}/>`;
        if (y !== creux) poser();
        creux = y;
        n++;
        continue;
      }
      rien = false;
      poser();
      const montre = montrer(v, x?.s?.fmt).t;
      const note = x?.note ? `<office:annotation>${x.note.par ? `<dc:creator>${coderTexte(x.note.par)}</dc:creator>` : ""}${lignesTexte(x.note.t)}</office:annotation>` : "";
      cellules.push(`${tete}${valeurOdf(v, x?.s?.fmt)}>${note}${v === undefined || v === null || v === "" ? "" : contenu(x ?? {}, montre, st)}</${balise}>`);
    }
    poser();
    const ligne = `<table:table-row table:style-name="${s}"${d?.cache ? ' table:visibility="collapse"' : ""}>${cellules.join("")}</table:table-row>`;
    // Des lignes vides et pareilles se comptent, elles ne se répètent pas.
    if (rien && ligne === vieux) vide++;
    else {
      vider();
      if (rien) {
        vieux = ligne;
        vide = 1;
      } else {
        vieux = "";
        corps.push(ligne);
      }
    }
  }
  vider();
  const conditions = f.mfc.flatMap((m) => {
    const base = m.plages[0];
    if (!base) return [];
    const versBase = (t: string) => odf(t, base.l1, base.c1).replace(/^of:=/, "");
    const dedans = [...m.regles].sort((a, b) => a.priorite - b.priorite).flatMap((r) => {
      if (r.type === "colorScale") return [`<calcext:color-scale>${(r.bornes ?? []).map((b, i) => `<calcext:color-scale-entry calcext:value="${coder(b.val ?? "0")}" calcext:type="${{ min: "minimum", max: "maximum", num: "number", percent: "percent", percentile: "percentile", formula: "formula" }[b.type] ?? "number"}" calcext:color="#${r.couleurs?.[i] ?? "FFFFFF"}"/>`).join("")}</calcext:color-scale>`];
      const c = r.s && conditionOdf(r, versBase);
      return c ? [`<calcext:condition calcext:apply-style-name="${st.condition(r.s!)}" calcext:value="${coder(c)}" calcext:base-cell-address="${coder(`${nomOdf(f.nom)}.${lettres(base.c1)}${base.l1 + 1}`)}"/>`] : [];
    });
    return dedans.length ? [`<calcext:conditional-format calcext:target-range-address="${coder(m.plages.map((p) => plageOdf(f, p)).join(" "))}">${dedans.join("")}</calcext:conditional-format>`] : [];
  });
  const zone = cl.noms.find((n) => n.nom === "_xlnm.Print_Area" && n.feuille === f.id);
  const zones = zone ? jetons(zone.f).filter((j) => j.g === "ref" && j.b1!.l !== null && j.b1!.c !== null).map((j) => plageOdf(f, { l1: j.b1!.l!, c1: j.b1!.c!, l2: (j.b2 ?? j.b1!).l!, c2: (j.b2 ?? j.b1!).c! })) : [];
  const page = st.page(f);
  const ta = st.nommer("ta", (x) => `<style:style style:name="${x}" style:family="table" style:master-page-name="${page}"><style:table-properties table:display="${f.etat ? "false" : "true"}" style:writing-mode="lr-tb"${f.onglet ? ` table:tab-color="#${f.onglet}"` : ""}/></style:style>`);
  return `<table:table table:name="${coder(f.nom)}" table:style-name="${ta}"${zones.length ? ` table:print-ranges="${coder(zones.join(" "))}"` : ""}>${cols}${corps.join("")}${conditions.length ? `<calcext:conditional-formats>${conditions.join("")}</calcext:conditional-formats>` : ""}</table:table>`;
}

export function ecrireOds(brut: Classeur, o: { active?: string; titre?: string } = {}): Uint8Array {
  // La norme n'a pas de styles de tableaux : leurs couleurs sont écrites dans les cases.
  const cl = cuire(brut);
  const st = new StylesOdf();
  // Les règles de saisie, écrites une fois pour tout le classeur.
  const validations = new Map<string, string>();
  const xmlValidations = cl.feuilles.flatMap((f) => f.valid.flatMap((brute) => {
    const v = versRegleFichier(brute);
    const base = v.plages[0];
    const odf = (t: string | undefined) => (t ? versOdf(t, (x) => enAdresses(cl, x, f, base.l1, base.c1)).replace(/^of:=/, "") : "");
    const op = OPS[v.op ?? "between"];
    const borne = (quoi: string) => (op ? `${quoi}()${op}${odf(v.f1)}` : `${quoi}-is-${v.op === "notBetween" ? "not-" : ""}between(${odf(v.f1)},${odf(v.f2)})`);
    let condition: string;
    if (v.type === "list") {
      const mots = /^"([\s\S]*)"$/.exec(v.f1 ?? "");
      condition = mots ? `cell-content-is-in-list(${mots[1].split(",").map((m) => `"${m.trim()}"`).join(";")})` : `cell-content-is-in-list(${odf(v.f1)})`;
    } else if (v.type === "textLength") condition = borne("cell-content-text-length");
    else if (v.type === "custom") condition = `is-true-formula(${odf(v.f1)})`;
    else if (v.type === "whole" || v.type === "decimal" || v.type === "date" || v.type === "time") condition = `cell-content-is-${{ whole: "whole-number", decimal: "decimal-number", date: "date", time: "time" }[v.type]}() and ${borne("cell-content")}`;
    else return [];
    const nom = `val${validations.size + 1}`;
    validations.set(JSON.stringify([f.id, brute.type, brute.f1, brute.plages]), nom);
    const genre = { warning: "warning", information: "information" }[(v.erreur && v.erreur.genre) || ""] ?? "stop";
    return [`<table:content-validation table:name="${nom}" table:condition="${coder(`of:${condition}`)}" table:allow-empty-cell="${v.videPermis !== false}"${v.sansFleche ? ' table:display-list="none"' : ""} table:base-cell-address="${coder(adresseOdf(f, base.l1, base.c1))}">${v.invite ? `<table:help-message table:display="true"${attr("table:title", v.invite.titre)}>${lignesTexte(v.invite.texte ?? "")}</table:help-message>` : ""}${v.erreur ? `<table:error-message table:display="true" table:message-type="${genre}"${attr("table:title", v.erreur.titre)}>${lignesTexte(v.erreur.texte ?? "")}</table:error-message>` : ""}</table:content-validation>`];
  }));
  const feuilles = cl.feuilles.map((f) => xmlFeuille(cl, f, st, validations)).join("");
  const premiere = cl.feuilles[0];
  const noms = cl.noms.filter((n) => !n.nom.startsWith("_xlnm.") && !n.feuille).map((n) => {
    const js = jetons(n.f);
    const base = adresseOdf(premiere, 0, 0);
    if (js.length === 1 && js[0].g === "ref" && js[0].b1!.l !== null && js[0].b1!.c !== null) return `<table:named-range table:name="${coder(n.nom)}" table:base-cell-address="${coder(base)}" table:cell-range-address="${coder(versOdf(recoller(js)).slice(5, -1))}"/>`;
    return `<table:named-expression table:name="${coder(n.nom)}" table:base-cell-address="${coder(base)}" table:expression="${coder(versOdf(n.f, (x) => enAdresses(cl, x, premiere, 0, 0)))}"/>`;
  });
  const filtres = cl.feuilles.flatMap((f) => [...(f.filtre ? [{ nom: `__filtre_${f.id}`, p: f.filtre.plage }] : []), ...f.tableaux.filter((t) => t.titres).map((t) => ({ nom: t.nom, p: { ...t.plage, l2: t.plage.l2 - (t.totaux ? 1 : 0) }, sans: !t.filtre }))].map((x) => `<table:database-range table:name="${coder(x.nom)}" table:target-range-address="${coder(plageOdf(f, x.p))}"${"sans" in x && x.sans ? "" : ' table:display-filter-buttons="true"'}/>`));
  const contenus = `${ENTETE}<office:document-content ${NS} office:version="1.3"><office:automatic-styles>${st.auto.join("")}</office:automatic-styles><office:body><office:spreadsheet>${xmlValidations.length ? `<table:content-validations>${xmlValidations.join("")}</table:content-validations>` : ""}${feuilles}${noms.length ? `<table:named-expressions>${noms.join("")}</table:named-expressions>` : ""}${filtres.length ? `<table:database-ranges>${filtres.join("")}</table:database-ranges>` : ""}</office:spreadsheet></office:body></office:document-content>`;
  const styles = `${ENTETE}<office:document-styles ${NS} office:version="1.3"><office:styles><style:default-style style:family="table-cell"><style:text-properties style:font-name="${coder(cl.defaut.police)}" fo:font-family="${coder(cl.defaut.police)}" fo:font-size="${cl.defaut.taille}pt" fo:language="fr" fo:country="FR"/></style:default-style><style:style style:name="Default" style:family="table-cell"/>${st.communs.join("")}</office:styles><office:automatic-styles>${st.pages.join("")}</office:automatic-styles><office:master-styles>${st.pages.map((_, i) => `<style:master-page style:name="Page${i + 1}" style:page-layout-name="LPage${i + 1}"><style:header style:display="false"/><style:footer style:display="false"/></style:master-page>`).join("")}</office:master-styles></office:document-styles>`;
  const item = (n: string, t: string, v: string | number | boolean) => `<config:config-item config:name="${n}" config:type="${t}">${coderTexte(String(v))}</config:config-item>`;
  const vues = cl.feuilles.map((f) => {
    const g = f.figer;
    return `<config:config-item-map-entry config:name="${coder(f.nom)}">${g?.c ? item("HorizontalSplitMode", "short", 2) + item("HorizontalSplitPosition", "int", g.c) + item("PositionRight", "int", g.c) : ""}${g?.l ? item("VerticalSplitMode", "short", 2) + item("VerticalSplitPosition", "int", g.l) + item("PositionBottom", "int", g.l) : ""}${g ? item("ActiveSplitRange", "short", g.l && g.c ? 3 : g.l ? 2 : 1) : ""}${item("ZoomValue", "int", f.zoom ?? 100)}${item("ShowGrid", "boolean", !f.sansQuadrillage)}</config:config-item-map-entry>`;
  }).join("");
  const ouverte = cl.feuilles.find((f) => f.id === o.active) ?? cl.feuilles.find((f) => !f.etat) ?? premiere;
  const reglages = `${ENTETE}<office:document-settings ${NS} office:version="1.3"><office:settings><config:config-item-set config:name="ooo:view-settings"><config:config-item-map-indexed config:name="Views"><config:config-item-map-entry>${item("ViewId", "string", "view1")}<config:config-item-map-named config:name="Tables">${vues}</config:config-item-map-named>${item("ActiveTable", "string", ouverte.nom)}</config:config-item-map-entry></config:config-item-map-indexed></config:config-item-set></office:settings></office:document-settings>`.replace("xmlns:config=", 'xmlns:ooo="http://openoffice.org/2004/office" xmlns:config=');
  const meta = `${ENTETE}<office:document-meta ${NS} office:version="1.3"><office:meta><meta:generator>Pilotage DPM</meta:generator>${o.titre ? `<dc:title>${coderTexte(o.titre)}</dc:title>` : ""}</office:meta></office:document-meta>`;
  const manifeste = `${ENTETE}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>${["content", "styles", "settings", "meta"].map((n) => `<manifest:file-entry manifest:full-path="${n}.xml" manifest:media-type="text/xml"/>`).join("")}</manifest:manifest>`;
  // Le genre du fichier vient en premier, sans compression : c'est à cela qu'on reconnaît un OpenDocument.
  return zipSync({ mimetype: [strToU8("application/vnd.oasis.opendocument.spreadsheet"), { level: 0 }], "content.xml": strToU8(contenus), "styles.xml": strToU8(styles), "settings.xml": strToU8(reglages), "meta.xml": strToU8(meta), "META-INF/manifest.xml": strToU8(manifeste) }, { level: 6 });
}

