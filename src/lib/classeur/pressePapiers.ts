/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-PRESSE-PAPIERS — Version 0.111.0 : copier et coller, dans l'outil comme depuis et vers Excel.
 *
 * Copier dépose trois choses : du texte à tabulations (pour un courriel ou un bloc-notes), un tableau HTML mis en
 * forme (Excel, Word, Rédiger), et une marque qui permet, si l'on colle dans l'outil, de retrouver les cases
 * exactes, formules comprises. Coller lit d'abord la marque, sinon le tableau HTML d'Excel, sinon le texte.
 */
import { montrer } from "./formats";
import { recopier } from "./jetons";
import { Cellule, Classeur, estErreur, Feuille, Style, style, Trait } from "./modele";
import { allureTableau, habiller } from "./objetTableau";
import { allureDe, Op } from "./operations";
import { utile, valeurDe } from "./parcourir";
import { cle, Plage } from "./refs";
import { lireSaisie } from "./saisie";

/** Ce qu'on a copié : les cases, telles qu'elles étaient à ce moment. */
export interface Copie {
  marque: string;
  feuille: string;
  plage: Plage;
  /** Coupé : le coller déplacera les cases. */
  coupe: boolean;
  cases: (Cellule | undefined)[][];
  valeurs: Cellule[][];
  fusions: Plage[];
  texte: string;
  html: string;
}

const coder = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TRAIT_CSS: Record<string, string> = { thin: "1px solid", hair: "1px dotted", dotted: "1px dotted", dashed: "1px dashed", medium: "2px solid", thick: "3px solid", double: "3px double" };
export const traitCss = (t: Trait) => `${TRAIT_CSS[t.g] ?? (/^medium/.test(t.g) ? "2px dashed" : "1px dashed")} #${t.c ?? "000000"}`;
/** L'allure d'une cellule en règles CSS (pour le tableau HTML copié). */
export function css(s: Style | undefined, defaut: { police: string; taille: number }): string {
  const r = [`font-family:${s?.police ?? defaut.police}`, `font-size:${s?.taille ?? defaut.taille}pt`];
  if (!s) return r.join(";");
  if (s.gras) r.push("font-weight:700");
  if (s.ital) r.push("font-style:italic");
  if (s.soul || s.barre) r.push(`text-decoration:${[s.soul && "underline", s.barre && "line-through"].filter(Boolean).join(" ")}`);
  if (s.coul) r.push(`color:#${s.coul}`);
  if (s.fond) r.push(`background:#${s.fond}`);
  if (s.h) r.push(`text-align:${s.h === "center" || s.h === "centerContinuous" ? "center" : s.h === "right" ? "right" : s.h === "justify" ? "justify" : "left"}`);
  r.push(`vertical-align:${s.v === "top" ? "top" : s.v === "center" ? "middle" : "bottom"}`);
  if (s.renvoi) r.push("white-space:normal");
  for (const [k, c] of [["bh", "top"], ["bb", "bottom"], ["bg", "left"], ["bd", "right"]] as const) if (s[k]) r.push(`border-${c}:${traitCss(s[k]!)}`);
  if (s.fmt) r.push(`mso-number-format:'${s.fmt.replace(/['"\\#,.;/_@*()[\]-]/g, (x) => (x === '"' ? "\\0022" : `\\${x}`))}'`);
  return r.join(";");
}

export function copier(cl: Classeur, f: Feuille, selection: Plage, coupe: boolean): Copie {
  const p = utile(f, selection);
  // On ne copie que ce que l'on voit : une ligne filtrée ou masquée reste de côté.
  const lignes = Array.from({ length: p.l2 - p.l1 + 1 }, (_, i) => p.l1 + i).filter((l) => coupe || !f.ligs.get(l)?.cache);
  const colonnes = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => p.c1 + i).filter((c) => coupe || !f.cols.get(c)?.cache);
  const marque = `dpm-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const contigu = lignes.length === p.l2 - p.l1 + 1 && colonnes.length === p.c2 - p.c1 + 1;
  const fusions = contigu ? f.fusions.filter((x) => x.l1 >= p.l1 && x.l2 <= p.l2 && x.c1 >= p.c1 && x.c2 <= p.c2) : [];
  const lu = (l: number, c: number) => montrer(valeurDe(f, l, c), allureDe(f, l, c)?.fmt).t;
  const cases = lignes.map((l) =>
    colonnes.map((c) => {
      const x = f.cel.get(cle(l, c));
      const s = allureDe(f, l, c);
      return x ?? (s ? { s } : undefined);
    }),
  );
  const valeurs = lignes.map((l) => colonnes.map((c): Cellule => ({ v: valeurDe(f, l, c), s: allureDe(f, l, c) })));
  const protege = (t: string) => (/[\t\n"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const texte = lignes.map((l) => colonnes.map((c) => protege(lu(l, c))).join("\t")).join("\r\n");
  const html = `<meta charset="utf-8"><table data-dpm="${marque}" style="border-collapse:collapse">${lignes
    .map(
      (l) =>
        `<tr>${colonnes
          .map((c) => {
            const u = fusions.find((x) => l >= x.l1 && l <= x.l2 && c >= x.c1 && c <= x.c2);
            if (u && (u.l1 !== l || u.c1 !== c)) return "";
            const s = habiller(allureTableau(f.tableaux, l, c), allureDe(f, l, c));
            const nombre = typeof valeurDe(f, l, c) === "number" && !s?.h ? ";text-align:right" : "";
            return `<td${u ? ` rowspan="${u.l2 - u.l1 + 1}" colspan="${u.c2 - u.c1 + 1}"` : ""} style="${coder(css(s, cl.defaut) + nombre)}">${coder(lu(l, c)).replace(/\n/g, "<br>")}</td>`;
          })
          .join("")}</tr>`,
    )
    .join("")}</table>`;
  return { marque, feuille: f.id, plage: contigu ? p : { l1: p.l1, c1: p.c1, l2: p.l1 + lignes.length - 1, c2: p.c1 + colonnes.length - 1 }, coupe, cases, valeurs, fusions, texte, html };
}

/** Du texte à tabulations en cases ; les guillemets d'Excel protègent tabulations et retours à la ligne. */
export function lireTexte(t: string): string[][] {
  const r: string[][] = [[]];
  let i = 0;
  const s = t.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  while (i <= s.length) {
    let x = "";
    if (s[i] === '"') {
      const m = /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(s.slice(i, i + 40000));
      if (m) {
        x = m[1].replace(/""/g, '"');
        i += m[0].length;
        r[r.length - 1].push(x);
        if (i >= s.length) break;
        if (s[i++] === "\n") r.push([]);
        continue;
      }
    }
    const fin = s.slice(i).search(/[\t\n]/);
    x = fin < 0 ? s.slice(i) : s.slice(i, i + fin);
    r[r.length - 1].push(x);
    if (fin < 0) break;
    i += fin + 1;
    if (s[i - 1] === "\n") r.push([]);
  }
  return r;
}

export interface Colle {
  cases: (Cellule | undefined)[][];
  fusions: Plage[];
}
const RVB = /rgba?\((\d+),\s*(\d+),\s*(\d+)/;
const NOMMEES: Record<string, string> = { black: "000000", white: "FFFFFF", red: "FF0000", yellow: "FFFF00", green: "008000", blue: "0000FF", gray: "808080", silver: "C0C0C0", orange: "FFA500", purple: "800080", navy: "000080", maroon: "800000", lime: "00FF00", aqua: "00FFFF", teal: "008080", olive: "808000", fuchsia: "FF00FF" };
function couleur(t: string | undefined): string | undefined {
  if (!t) return undefined;
  const h = /#([0-9a-f]{6})\b/i.exec(t);
  if (h) return h[1].toUpperCase();
  const c = /#([0-9a-f]{3})\b/i.exec(t);
  if (c) return [...c[1]].map((x) => x + x).join("").toUpperCase();
  const m = RVB.exec(t);
  if (m) return m.slice(1, 4).map((x) => Number(x).toString(16).padStart(2, "0")).join("").toUpperCase();
  return NOMMEES[t.trim().split(/\s+/)[0].toLowerCase()];
}
function bord(t: string | undefined): Trait | undefined {
  if (!t || /none|hidden/.test(t)) return undefined;
  const e = /([\d.]+)(pt|px)/.exec(t);
  const l = e ? Number(e[1]) * (e[2] === "pt" ? 4 / 3 : 1) : 1;
  if (l === 0) return undefined;
  const c = couleur(t.replace(/^\s*[\d.]+(pt|px)\s*\w+/, ""));
  return { g: /double/.test(t) ? "double" : /dotted/.test(t) ? "dotted" : /dashed/.test(t) ? "dashed" : l > 2.5 ? "thick" : l > 1.5 ? "medium" : "thin", ...(c && c !== "000000" ? { c } : {}) };
}
const regles = (t: string) => {
  const r: Record<string, string> = {};
  // Un point-virgule entre guillemets (format de nombre) ne sépare pas deux règles.
  for (const x of t.match(/(?:"[^"]*"|'[^']*'|[^;"'])+/g) ?? []) {
    const i = x.indexOf(":");
    if (i > 0) r[x.slice(0, i).trim().toLowerCase()] = x.slice(i + 1).trim();
  }
  return r;
};
const FORMATS_NOMMES: Record<string, string> = { general: "", percent: "0.00%", standard: "#,##0.00", fixed: "0.00", "short date": "dd/mm/yyyy", "long date": "dddd d mmmm yyyy", "short time": "hh:mm", "medium date": "dd-mmm-yy", scientific: "0.00E+00", currency: '#,##0.00 "€"' };
/** Le format de nombre qu'Excel écrit dans ses styles : « \#\,\#\#0\.00 », « Percent », « \@ ». */
export function formatMso(t: string | undefined): string | undefined {
  if (!t) return undefined;
  const nu = t.replace(/^["']|["']$/g, "");
  const n = FORMATS_NOMMES[nu.toLowerCase()];
  if (n !== undefined) return n || undefined;
  const f = nu.replace(/\\([0-9A-Fa-f]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, "$1").replace(/^\[\$-[0-9A-Fa-f]+\]/, "");
  return /^\[ENG\]/.test(f) ? f.slice(5) : f || undefined;
}
/** L'allure que disent des règles CSS. */
export function depuisCss(r: Record<string, string>, base: { police: string; taille: number }): Partial<Style> {
  const s: Partial<Style> = {};
  const police = r["font-family"]?.split(",")[0].replace(/["']/g, "").trim();
  if (police && police.toLowerCase() !== base.police.toLowerCase() && !/^(inherit|initial|sans-serif|serif)$/i.test(police)) s.police = police;
  const taille = /([\d.]+)(pt|px)/.exec(r["font-size"] ?? "");
  if (taille) {
    const t = Math.round(Number(taille[1]) * (taille[2] === "px" ? 0.75 : 1) * 2) / 2;
    if (t !== base.taille) s.taille = t;
  }
  if (/bold|[6-9]00/.test(r["font-weight"] ?? "")) s.gras = true;
  if (/italic/.test(r["font-style"] ?? "")) s.ital = true;
  const deco = r["text-decoration"] ?? "";
  if (/underline/.test(deco)) s.soul = "single";
  if (/line-through/.test(deco)) s.barre = true;
  const c = couleur(r.color);
  if (c && c !== "000000") s.coul = c;
  const f = couleur(r["background-color"] ?? r.background);
  if (f && f !== "FFFFFF") s.fond = f;
  const h = r["text-align"];
  if (h === "center" || h === "right" || h === "left" || h === "justify") s.h = h;
  if (r["vertical-align"] === "middle") s.v = "center";
  else if (r["vertical-align"] === "top") s.v = "top";
  if (r["white-space"] === "normal") s.renvoi = true;
  for (const [k, cote] of [["bh", "top"], ["bb", "bottom"], ["bg", "left"], ["bd", "right"]] as const) {
    const t = bord(r[`border-${cote}`] ?? r.border);
    if (t) s[k] = t;
  }
  const fmt = formatMso(r["mso-number-format"]);
  if (fmt) s.fmt = fmt;
  return s;
}

/** La marque de l'outil dans un tableau copié, s'il y en a une. */
export const marqueDe = (html: string) => /data-dpm="([^"]+)"/.exec(html)?.[1];

/** §CLASSEUR-COLLER-HTML — Un tableau HTML (Excel, LibreOffice, une page, un courriel) en cases ; null s'il n'y en a pas. */
export function lireHtml(html: string, base: { police: string; taille: number }): Colle | null {
  if (!/<table/i.test(html)) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (!table) return null;
  // Excel range ses allures dans des classes (« .xl65 »), déclarées en tête.
  const classes = new Map<string, Record<string, string>>();
  for (const b of doc.querySelectorAll("style"))
    for (const m of (b.textContent ?? "").replace(/<!--|-->|\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for (const n of m[1].split(",")) classes.set(n.trim().toLowerCase(), { ...classes.get(n.trim().toLowerCase()), ...regles(m[2]) });
  const cases: (Cellule | undefined)[][] = [];
  const fusions: Plage[] = [];
  const pris = new Set<string>();
  const lignes = [...table.querySelectorAll("tr")].filter((x) => x.closest("table") === table);
  lignes.forEach((tr, l) => {
    cases[l] ??= [];
    let c = 0;
    for (const td of [...tr.children].filter((x) => /^T[DH]$/.test(x.tagName)) as HTMLTableCellElement[]) {
      while (pris.has(`${l}:${c}`)) c++;
      const r = { ...classes.get(td.tagName.toLowerCase()), ...Object.assign({}, ...[...td.classList].map((n) => classes.get(`.${n.toLowerCase()}`) ?? {})), ...regles(td.getAttribute("style") ?? "") } as Record<string, string>;
      if (td.getAttribute("bgcolor")) r["background-color"] ??= td.getAttribute("bgcolor")!;
      if (td.getAttribute("align")) r["text-align"] ??= td.getAttribute("align")!.toLowerCase();
      if (td.tagName === "TH" || (td.children.length === 1 && /^(B|STRONG)$/.test(td.children[0].tagName))) r["font-weight"] ??= "bold";
      // Une couleur posée sur le texte entier par une balise intérieure.
      const seul = td.children.length === 1 && td.textContent?.trim() === td.children[0].textContent?.trim() ? regles(td.children[0].getAttribute("style") ?? "") : {};
      const s = depuisCss({ ...r, ...seul }, base);
      const copie = td.cloneNode(true) as HTMLElement;
      copie.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
      const brut = (copie.textContent ?? "").replace(/[ \t]*\r?\n[ \t]+(?=\S)/g, " ").replace(/\u00a0/g, " ");
      const texte = brut.trim();
      const v = lireSaisie(texte === "" ? "" : texte, s.fmt === "@" ? "@" : undefined);
      const lien = td.querySelector("a[href]")?.getAttribute("href") ?? "";
      const x: Cellule = { v: v.v, s: style({ ...(v.fmt && !s.fmt ? { fmt: v.fmt } : {}), ...s }), ...(/^(https?|mailto):/i.test(lien) ? { lien } : {}) };
      cases[l][c] = x.v !== null || x.s ? x : undefined;
      const h = Math.min(Math.max(1, td.rowSpan || 1), 1000);
      const w = Math.min(Math.max(1, td.colSpan || 1), 500);
      if (h > 1 || w > 1) fusions.push({ l1: l, c1: c, l2: l + h - 1, c2: c + w - 1 });
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) pris.add(`${l + i}:${c + j}`);
      c += w;
    }
  });
  while (cases.length && !cases[cases.length - 1].some(Boolean)) cases.pop();
  return cases.length ? { cases, fusions } : null;
}
export function depuisTexte(t: string): Colle {
  return { cases: lireTexte(t).map((l) => l.map((x) => {
    const s = lireSaisie(x);
    return x === "" ? undefined : { v: s.v, s: style(s.fmt ? { fmt: s.fmt } : null) };
  })), fusions: [] };
}

export type FaconColler = "tout" | "valeurs" | "formules" | "allure" | "transposer";
/** Les cases où tomber : la sélection entière si elle est un multiple de ce qu'on colle. */
export function cible(sel: Plage, h: number, w: number): Plage {
  const H = sel.l2 - sel.l1 + 1;
  const W = sel.c2 - sel.c1 + 1;
  return { l1: sel.l1, c1: sel.c1, l2: sel.l1 + (H % h === 0 ? H : h) - 1, c2: sel.c1 + (W % w === 0 ? W : w) - 1 };
}
/** §CLASSEUR-COLLER — Les gestes qui collent, et la plage remplie. `interne` : ce qui a été copié dans l'outil. */
export function coller(f: Feuille, sel: Plage, x: Colle | Copie, facon: FaconColler, interne: boolean): { gestes: Op[]; plage: Plage } {
  const copie = "marque" in x ? x : null;
  let src = facon === "valeurs" && copie ? copie.valeurs : x.cases;
  let fusions = facon === "tout" || facon === "transposer" ? x.fusions.map((p) => (copie ? { l1: p.l1 - copie.plage.l1, c1: p.c1 - copie.plage.c1, l2: p.l2 - copie.plage.l1, c2: p.c2 - copie.plage.c1 } : p)) : [];
  const w0 = Math.max(1, ...src.map((l) => l.length));
  if (facon === "transposer") {
    const t = src;
    src = Array.from({ length: w0 }, (_, c) => t.map((l) => l[c]));
    fusions = fusions.map((p) => ({ l1: p.c1, c1: p.l1, l2: p.c2, c2: p.l2 }));
  }
  const h = src.length;
  const w = Math.max(1, ...src.map((l) => l.length));
  const p = cible(sel, h, w);
  const d: [number, number, Cellule | null][] = [];
  const allures: [number, number, Style | null][] = [];
  for (let l = p.l1; l <= p.l2; l++)
    for (let c = p.c1; c <= p.c2; c++) {
      const i = (l - p.l1) % h;
      const j = (c - p.c1) % w;
      const y = src[i]?.[j];
      const ici = allureDe(f, l, c);
      if (facon === "allure") {
        allures.push([l, c, y?.s ?? null]);
        continue;
      }
      const note = f.cel.get(cle(l, c))?.note;
      let n: Cellule = { ...(y ?? {}) };
      delete n.note;
      if (n.f !== undefined && copie) {
        const [ol, oc] = facon === "transposer" ? [copie.plage.l1 + j, copie.plage.c1 + i] : [copie.plage.l1 + i, copie.plage.c1 + j];
        n = { ...n, f: recopier(n.f, l - ol, c - oc), v: null };
      }
      // Coller des valeurs garde l'allure d'arrivée, sauf un format de date ou de nombre là où il n'y en a pas.
      if (facon === "valeurs" || facon === "formules") {
        const fmt = !ici?.fmt && y?.s?.fmt;
        n = { ...n, r: undefined, lien: undefined, s: fmt ? style({ ...ici, fmt }) : ici };
      } else if (!interne) n.s = style({ ...ici, ...n.s });
      if (estErreur(n.v) && n.f === undefined && n.v.e === "#BOUCLE!") n.v = null;
      d.push([l, c, Object.keys(n).length || note ? { ...n, ...(note ? { note } : {}) } : null]);
    }
  const gestes: Op[] = facon === "allure" ? [{ o: "stys", f: f.id, d: allures }] : [{ o: "pos", f: f.id, d }];
  if (fusions.length || (facon === "tout" && f.fusions.some((u) => u.l1 >= p.l1 && u.l2 <= p.l2 && u.c1 >= p.c1 && u.c2 <= p.c2))) {
    if (f.fusions.length) gestes.unshift({ o: "fus", f: f.id, p, oui: false });
    for (let l = p.l1; l <= p.l2; l += h) for (let c = p.c1; c <= p.c2; c += w) for (const u of fusions) gestes.push({ o: "fus", f: f.id, p: { l1: l + u.l1, c1: c + u.c1, l2: l + u.l2, c2: c + u.c2 }, oui: true });
  }
  return { gestes, plage: p };
}
