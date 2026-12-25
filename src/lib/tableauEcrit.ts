/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEAU-DEPUIS-CLASSEUR — Version 0.117.0 : un morceau de classeur changé en tableau de Rédiger (§ECRITS-TABLEAU),
 * avec ses couleurs et ses bordures, et le lien gardé avec ce classeur (§TABLEAU-LIE). Un tableau lié dit d'où il
 * vient ; il se relit dans le classeur et se remplace d'un bloc. Un tableau figé n'est qu'un tableau.
 */
import type { Noeud } from "./exportWord";
import type { LienTableau, Traits } from "./noeudTableau";
import { echelleDe } from "./classeur/axes";
import type { Moteur } from "./calcul/moteur";
import { Conditionnel } from "./classeur/conditionnel";
import { montrer } from "./classeur/formats";
import { nomDeFeuille } from "./classeur/jetons";
import { Classeur, classeurVide, Feuille, Style, Trait } from "./classeur/modele";
import { allureTableau, habiller } from "./classeur/objetTableau";
import { allureDe } from "./classeur/operations";
import { aDesTitres, valeurDe } from "./classeur/parcourir";
import { Colle, traitCss } from "./classeur/pressePapiers";
import { cle, dansPlage, ecrirePlage, lirePlage, Plage } from "./classeur/refs";

// ————— §TABLEAU-DEPUIS-CLASSEUR
/** Au-delà, un document devient lent à écrire et à enregistrer. */
export const CASES_MAX = 2000;
const POLICES_ECRIT = ["arial", "marianne"];

/** Le côté d'une case : le sien, ou celui que sa voisine lui a posé. */
const cote = (a: Trait | undefined, b: Trait | undefined) => (a ? traitCss(a) : b ? traitCss(b) : undefined);

/** Une plage du classeur en tableau de Rédiger, telle qu'on la voit : valeurs mises en forme, couleurs, bordures, fusions. */
export function tableauDepuis(cl: Classeur, moteur: Moteur | null, f: Feuille, p: Plage, plies: string[] = []): Noeud {
  const replies = (f.rabats ?? []).filter((r) => plies.includes(r.id));
  const ec = echelleDe(f, "c", undefined, 1, replies);
  const el = echelleDe(f, "l");
  const lignes = Array.from({ length: p.l2 - p.l1 + 1 }, (_, i) => p.l1 + i).filter((l) => el.taille(l) > 0);
  const colonnes = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => p.c1 + i).filter((c) => ec.taille(c) > 0);
  const cond = moteur && f.mfc.length ? new Conditionnel(moteur, f) : null;
  const allure = (l: number, c: number): Style | undefined => (l < 0 || c < 0 ? undefined : habiller(allureTableau(f.tableaux, l, c), allureDe(f, l, c)));
  const t = f.tableaux.find((x) => dansPlage(x.plage, p.l1, p.c1));
  const titres = t ? t.titres && t.plage.l1 === p.l1 : p.l2 > p.l1 && aDesTitres(f, p);
  const rangees = lignes.map((l, i): Noeud => {
    const cases: Noeud[] = [];
    for (const c of colonnes) {
      const u = f.fusions.find((x) => dansPlage(x, l, c));
      // D'une fusion, seule la première case visible est écrite.
      if (u && (l !== lignes.find((x) => x >= u.l1) || c !== colonnes.find((x) => x >= u.c1))) continue;
      const [a, b] = u ? [u.l1, u.c1] : [l, c];
      const ls = u ? lignes.filter((x) => x >= u.l1 && x <= u.l2) : [l];
      const cs = u ? colonnes.filter((x) => x >= u.c1 && x <= u.c2) : [c];
      const v = valeurDe(f, a, b);
      const x = f.cel.get(cle(a, b));
      const s = { ...allure(a, b), ...cond?.parure(a, b)?.s } as Style;
      const m = montrer(v, s.fmt);
      const [l2, c2] = [ls[ls.length - 1], cs[cs.length - 1]];
      const traits: Traits = {};
      const bords = { h: cote(s.bh, allure(l - 1, c)?.bb), b: cote(u ? allure(l2, c)?.bb : s.bb, allure(l2 + 1, c)?.bh), g: cote(s.bg, allure(l, c - 1)?.bd), d: cote(u ? allure(l, c2)?.bd : s.bd, allure(l, c2 + 1)?.bg) };
      for (const k of ["h", "b", "g", "d"] as const) if (bords[k]) traits[k] = bords[k]!.toLowerCase();
      const police = s.police ?? cl.defaut.police;
      const couleur = s.coul ?? "";
      const marks = [
        ...(s.gras ? [{ type: "bold" }] : []),
        ...(s.ital ? [{ type: "italic" }] : []),
        ...(s.soul ? [{ type: "underline" }] : []),
        ...(x?.lien && /^(https?:|mailto:)/i.test(x.lien) ? [{ type: "link", attrs: { href: x.lien } }] : []),
        { type: "textStyle", attrs: { fontSize: `${s.taille ?? cl.defaut.taille}pt`, ...(POLICES_ECRIT.includes(police.toLowerCase()) ? { fontFamily: /^marianne$/i.test(police) ? "Marianne" : "Arial" } : {}), ...(couleur && couleur !== "000000" ? { color: `#${couleur}` } : {}) } },
      ];
      const texte = m.t.split("\n").flatMap((y, n): Noeud[] => [...(n ? [{ type: "hardBreak" }] : []), ...(y ? [{ type: "text", text: y, marks }] : [])]);
      const h = s.h === "center" || s.h === "centerContinuous" ? "center" : s.h === "right" || s.h === "justify" || s.h === "left" ? s.h : typeof v === "number" ? "right" : typeof v === "boolean" ? "center" : null;
      cases.push({
        type: titres && i === 0 ? "tableHeader" : "tableCell",
        attrs: { colspan: cs.length, rowspan: ls.length, colwidth: cs.map((y) => Math.round(ec.taille(y))), fond: s.fond ? `#${s.fond.toLowerCase()}` : null, traits, haut: s.v === "top" ? null : s.v === "center" ? "middle" : "bottom" },
        content: [{ type: "paragraph", ...(h && h !== "left" ? { attrs: { textAlign: h } } : {}), ...(texte.length ? { content: texte } : {}) }],
      });
    }
    return { type: "tableRow", content: cases };
  });
  return { type: "table", content: rangees.filter((r) => r.content!.length) };
}

/** Des cases collées (d'Excel, de LibreOffice, de « Calculer ») en tableau. Les largeurs, que rien ne dit, suivent les textes. */
export function tableauDepuisColle(x: Colle, base = { police: "Arial", taille: 10 }): Noeud | null {
  const w = Math.max(0, ...x.cases.map((l) => l.length));
  if (!w || w * x.cases.length > CASES_MAX) return null;
  const cl = classeurVide();
  cl.defaut = base;
  const f = cl.feuilles[0];
  x.cases.forEach((ligne, l) => ligne.forEach((y, c) => y && f.cel.set(cle(l, c), y)));
  f.fusions = x.fusions;
  for (let c = 0; c < w; c++) {
    let n = 4;
    x.cases.forEach((ligne, l) => {
      if (ligne[c] && !x.fusions.some((u) => u.c2 > u.c1 && dansPlage(u, l, c))) for (const y of montrer(ligne[c]!.v ?? null, ligne[c]!.s?.fmt).t.split("\n")) n = Math.max(n, y.length + (ligne[c]!.s?.gras ? 1 : 0));
    });
    f.cols.set(c, { t: Math.min(38, n + 2) });
  }
  return tableauDepuis(cl, null, f, { l1: 0, c1: 0, l2: x.cases.length - 1, c2: w - 1 });
}

/** Les largeurs des colonnes d'un tableau, en pixels ; null si elles ne sont pas toutes connues. */
export function largeursDe(t: Noeud): number[] | null {
  const r: number[] = [];
  const pris: number[] = [];
  for (const ligne of t.content ?? []) {
    let c = 0;
    for (const x of ligne.content ?? []) {
      while (pris[c] > 0) c++;
      const n = Number(x.attrs?.colspan) || 1;
      const w = x.attrs?.colwidth as (number | null)[] | null | undefined;
      for (let i = 0; i < n; i++) {
        r[c + i] ||= Number(w?.[i]) || 0;
        pris[c + i] = Number(x.attrs?.rowspan) || 1;
      }
      c += n;
    }
    for (let i = 0; i < pris.length; i++) pris[i] = Math.max(0, (pris[i] || 0) - 1);
  }
  return r.length && r.every((x) => x > 0) ? r : null;
}
/** Le même tableau avec d'autres largeurs, et un texte réduit d'autant s'il le faut (jamais sous 6 points). */
export function avecLargeurs(t: Noeud, l: number[], texte = 1): Noeud {
  const pris: number[] = [];
  const reduire = (n: Noeud): Noeud => ({
    ...n,
    ...(n.marks && texte < 1 ? { marks: n.marks.map((m) => (typeof m.attrs?.fontSize === "string" ? { ...m, attrs: { ...m.attrs, fontSize: `${Math.max(6, Math.round(parseFloat(m.attrs.fontSize) * texte * 2) / 2)}pt` } } : m)) } : {}),
    ...(n.content ? { content: n.content.map(reduire) } : {}),
  });
  return {
    ...t,
    content: (t.content ?? []).map((ligne) => {
      let c = 0;
      const content = (ligne.content ?? []).map((x) => {
        while (pris[c] > 0) c++;
        const n = Number(x.attrs?.colspan) || 1;
        const y = reduire({ ...x, attrs: { ...x.attrs, colwidth: l.slice(c, c + n) } });
        for (let i = 0; i < n; i++) pris[c + i] = Number(x.attrs?.rowspan) || 1;
        c += n;
        return y;
      });
      for (let i = 0; i < pris.length; i++) pris[i] = Math.max(0, (pris[i] || 0) - 1);
      return { ...ligne, content };
    }),
  };
}
/** À la largeur du texte de la page (en pixels), si le tableau la dépasse. */
export function ajuster(t: Noeud, max: number, toujours = false): Noeud {
  const l = largeursDe(t);
  const total = l?.reduce((a, b) => a + b, 0) ?? 0;
  if (!l || (total <= max && !toujours)) return t;
  const k = max / total;
  return avecLargeurs(t, l.map((x) => Math.max(12, Math.floor(x * k))), Math.max(0.6, k));
}

// ————— §TABLEAU-LIE
/** Où est maintenant la plage liée ; null si elle a disparu du classeur. */
export function plageLiee(cl: Classeur, l: LienTableau): { f: Feuille; p: Plage } | null {
  let f = cl.feuilles.find((x) => x.id === l.feuille);
  let p = lirePlage(l.ref);
  const nom = l.nom && cl.noms.find((n) => n.nom === l.nom);
  if (nom) {
    const m = /^(?:'((?:[^']|'')+)'|([^'!]+))!(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)$/.exec(nom.f);
    if (!m) return null;
    const feuille = (m[1]?.replace(/''/g, "'") ?? m[2]).toLowerCase();
    f = cl.feuilles.find((x) => x.nom.toLowerCase() === feuille);
    p = lirePlage(m[3].replace(/\$/g, ""));
  }
  if (!f || !p) return null;
  const t = l.entier && f.tableaux.find((x) => x.plage.l1 === p.l1 && x.plage.c1 === p.c1);
  return { f, p: t ? t.plage : p };
}
/** Le nom caché qui suivra la plage dans le classeur, et le lien à poser dans le document. */
export function lier(cl: Classeur, f: Feuille, p: Plage, o: { classeur: number; titre: string; mode: LienTableau["mode"]; plies?: string[]; suivre: boolean }): { lien: LienTableau; noms: Classeur["noms"] | null } {
  const entier = f.tableaux.some((t) => t.plage.l1 === p.l1 && t.plage.c1 === p.c1 && t.plage.l2 === p.l2 && t.plage.c2 === p.c2);
  const absolue = `${nomDeFeuille(f.nom)}!${ecrirePlage(p).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2")}`;
  const deja = cl.noms.find((n) => n.nom.startsWith("_dpm_lien_") && n.f === absolue);
  const nom = o.suivre ? (deja?.nom ?? `_dpm_lien_${Math.random().toString(36).slice(2, 8)}`) : undefined;
  return {
    lien: { classeur: o.classeur, titre: o.titre, feuille: f.id, ref: ecrirePlage(p), mode: o.mode, ...(nom ? { nom } : {}), ...(entier ? { entier: true as const } : {}), ...(o.plies?.length ? { plies: o.plies } : {}) },
    noms: nom && !deja ? [...cl.noms, { nom, f: absolue, cache: true }] : null,
  };
}
/** Le tableau lié, relu dans son classeur ; null si la plage n'y est plus. */
export function relireLie(cl: Classeur, moteur: Moteur, l: LienTableau, largeur: number): Noeud | null {
  const x = plageLiee(cl, l);
  if (!x || (x.p.l2 - x.p.l1 + 1) * (x.p.c2 - x.p.c1 + 1) > CASES_MAX * 2) return null;
  const t = tableauDepuis(cl, moteur, x.f, x.p, l.plies);
  return t.content!.length ? { ...ajuster(t, largeur), attrs: { lien: l } } : null;
}
/** Les textes d'un tableau, case par case, et ce qui fait son allure : pour dire si le classeur a changé, et de combien. */
export function empreinte(t: Noeud): { textes: string[]; tout: string } {
  const textes: string[] = [];
  const net = (n: Noeud): unknown => {
    if (n.type === "tableCell" || n.type === "tableHeader") textes.push(texteDe(n));
    // Les largeurs se règlent dans le document : elles ne comptent pas.
    const attrs = Object.entries(n.attrs ?? {}).filter(([k, v]) => k !== "colwidth" && k !== "lien" && v !== null && v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, v && typeof v === "object" ? Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)) : v]);
    const marks = (n.marks ?? []).map((m) => [m.type, Object.entries(m.attrs ?? {}).filter(([k, v]) => v !== null && v !== undefined && (m.type !== "link" || k === "href")).sort(([a], [b]) => (a < b ? -1 : 1))]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
    return [n.type, attrs, marks, n.text, (n.content ?? []).map(net)];
  };
  const tout = JSON.stringify(net(t));
  return { textes, tout };
}
const texteDe = (n: Noeud): string => (n.type === "text" ? (n.text ?? "") : n.type === "hardBreak" ? "\n" : (n.content ?? []).map(texteDe).join(""));
/** Combien de cases ont changé entre deux tableaux ; 0 : les mêmes ; -1 : l'allure seulement. */
export function ecart(avant: Noeud, apres: Noeud): number {
  const [a, b] = [empreinte(avant), empreinte(apres)];
  if (a.tout === b.tout) return 0;
  let n = Math.abs(a.textes.length - b.textes.length);
  for (let i = 0; i < Math.min(a.textes.length, b.textes.length); i++) if (a.textes[i] !== b.textes[i]) n++;
  return n || -1;
}
