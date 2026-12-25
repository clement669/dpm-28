/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-PAGES — Version 0.113.0 : découper une feuille en pages à imprimer. Aucune ligne ni colonne n'est coupée
 * en deux ; les sauts de page posés dans Excel sont respectés, et les titres reviennent en tête de chaque page.
 */
import type { Echelle } from "./axes";
import { Classeur, Feuille } from "./modele";
import { aDesTitres, region } from "./parcourir";
import { lirePlage, Plage } from "./refs";

export type Ajustement = "largeur" | "page" | "reelle";
export interface PageTableur {
  /** Les lignes et colonnes montrées ; `titres` : les lignes répétées au-dessus. */
  p: Plage;
  titres: { l1: number; l2: number } | null;
}
export interface Decoupage {
  echelle: number;
  pages: PageTableur[];
}

/** Regroupe des lignes (ou colonnes) visibles en paquets qui tiennent dans `place`. */
function paquets(e: Echelle, a: number, b: number, place: (rang: number) => number, sauts: Set<number>): [number, number][] {
  const r: [number, number][] = [];
  let debut = a;
  let somme = 0;
  for (let i = a; i <= b; i++) {
    const t = e.taille(i);
    if (i > debut && somme > 0 && (somme + t > place(r.length) + 0.5 || sauts.has(i))) {
      r.push([debut, i - 1]);
      debut = i;
      somme = 0;
    }
    somme += t;
  }
  if (somme > 0) r.push([debut, b]);
  return r;
}

export function decouper(o: { el: Echelle; ec: Echelle; plage: Plage; w: number; h: number; ajuster: Ajustement; titres: { l1: number; l2: number } | null; sautsLignes?: number[]; sautsColonnes?: number[] }): Decoupage {
  const { el, ec, plage: p, w, h } = o;
  const W = ec.debut(p.c2 + 1) - ec.debut(p.c1);
  const H = el.debut(p.l2 + 1) - el.debut(p.l1);
  if (W <= 0 || H <= 0) return { echelle: 1, pages: [] };
  const echelle = o.ajuster === "reelle" ? 1 : o.ajuster === "largeur" ? Math.min(1, w / W) : Math.min(1, w / W, h / H);
  // Des titres plus hauts que la moitié de la page ne laisseraient plus de place au reste.
  const ht = o.titres ? el.debut(o.titres.l2 + 1) - el.debut(o.titres.l1) : 0;
  const titres = o.titres && ht < h / echelle / 2 ? o.titres : null;
  // Une ligne « répétée » n'est ajoutée qu'aux pages qui commencent après elle.
  const lignes = paquets(el, p.l1, p.l2, (n) => h / echelle - (n && titres ? ht : 0), new Set(o.ajuster === "page" ? [] : o.sautsLignes));
  const colonnes = paquets(ec, p.c1, p.c2, () => w / echelle, new Set(o.ajuster === "reelle" ? o.sautsColonnes : []));
  return { echelle, pages: colonnes.flatMap(([c1, c2]) => lignes.map(([l1, l2]): PageTableur => ({ p: { l1, c1, l2, c2 }, titres: titres && l1 > titres.l2 ? titres : null }))) };
}

/** Une zone gardée par Excel dans un nom réservé (« Feuil1!$A$1:$F$40 »), ou null. */
function reserve(cl: Classeur, f: Feuille, nom: string): string | null {
  const n = cl.noms.find((x) => x.nom === nom && x.feuille === f.id);
  return n ? n.f : null;
}
export function zoneImpression(cl: Classeur, f: Feuille): Plage | null {
  const t = reserve(cl, f, "_xlnm.Print_Area");
  // Plusieurs zones : on imprime alors toute la feuille, sans choisir à la place de l'agent.
  return t && !t.includes(",") ? lirePlage(t.slice(t.lastIndexOf("!") + 1).replace(/\$/g, "")) : null;
}
/** §CLASSEUR-PAGES-TITRES — Les lignes à répéter : celles qu'Excel répète, sinon les lignes figées, sinon la ligne de titres du tableau. */
export function lignesTitres(cl: Classeur, f: Feuille, p: Plage): { l1: number; l2: number } | null {
  const m = /\$(\d+):\$(\d+)\s*$/.exec(reserve(cl, f, "_xlnm.Print_Titles") ?? "");
  if (m) return { l1: Number(m[1]) - 1, l2: Number(m[2]) - 1 };
  if (f.figer?.l && f.figer.l > p.l1 && f.figer.l <= p.l2) return { l1: p.l1, l2: f.figer.l - 1 };
  const objet = f.tableaux.find((x) => x.titres && x.plage.l1 >= p.l1 && x.plage.l1 < p.l2);
  const t = f.filtre?.plage ?? objet?.plage ?? region(f, p.l1, p.c1);
  return t.l1 >= p.l1 && t.l1 < p.l2 && (f.filtre || objet || aDesTitres(f, t)) ? { l1: t.l1, l2: t.l1 } : null;
}
