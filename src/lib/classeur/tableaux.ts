/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-TABLEAUX — Version 0.110.0 : ce que désigne « Écoles[Élèves] » ou « [@Élèves] » : le rectangle de
 * cellules, trouvé d'après les tableaux nommés du classeur.
 */
import { nomDeFeuille } from "./jetons";
import { Classeur, Feuille, TableauNomme } from "./modele";
import { dansPlage, lettres, Plage } from "./refs";

export interface Vise {
  feuille: Feuille;
  plage: Plage;
}

export function trouverTableau(cl: Classeur, nom: string): { f: Feuille; t: TableauNomme } | null {
  const n = nom.toLocaleLowerCase("fr");
  for (const f of cl.feuilles) for (const t of f.tableaux) if (t.nom.toLocaleLowerCase("fr") === n) return { f, t };
  return null;
}
/** Le corps d'un tableau : ses lignes, sans titres ni totaux. */
export const corps = (t: TableauNomme): Plage => ({ ...t.plage, l1: t.plage.l1 + (t.titres ? 1 : 0), l2: t.plage.l2 - (t.totaux ? 1 : 0) });

/** Découpe « [[#Data],[Élèves]:[Classes]] » en parties, sans leurs crochets. */
function parties(spec: string): string[] {
  const r: string[] = [];
  let i = 0;
  const lire = () => {
    let t = "";
    for (; i < spec.length && spec[i] !== "]"; i++) {
      if (spec[i] === "'") i++;
      t += spec[i] ?? "";
    }
    i++;
    return t;
  };
  while (i < spec.length) {
    if (spec[i] === "[") {
      i++;
      r.push(lire());
    } else {
      if (spec[i] === ":" || spec[i] === "@") r.push(spec[i]);
      i++;
    }
  }
  return r;
}

/** Le rectangle visé par une référence de tableau, écrite dans la cellule (feuille `ici`, ligne `l`, colonne `c`) ; un code d'erreur sinon. */
export function viser(cl: Classeur, ref: string, ici: Feuille, l: number, c: number): Vise | string {
  const k = ref.indexOf("[");
  const nom = k < 0 ? ref : ref.slice(0, k);
  const dedans = nom ? trouverTableau(cl, nom) : (() => {
    const t = ici.tableaux.find((x) => dansPlage(x.plage, l, c));
    return t ? { f: ici, t } : null;
  })();
  if (!dedans) return "#NAME?";
  const { f, t } = dedans;
  const b = corps(t);
  let interieur = k < 0 ? "" : ref.slice(k + 1, -1).trim();
  let ligne = false;
  const zones = new Set<string>();
  const cols: string[] = [];
  if (interieur.startsWith("@")) {
    ligne = true;
    interieur = interieur.slice(1).trim();
  }
  if (interieur.startsWith("[")) {
    for (const p of parties(interieur)) {
      if (p === ":") continue;
      if (p === "@") ligne = true;
      else if (/^#this row$/i.test(p)) ligne = true;
      else if (p.startsWith("#")) zones.add(p.slice(1).toLowerCase());
      else cols.push(p);
    }
  } else if (/^#/.test(interieur)) {
    if (/^#this row$/i.test(interieur)) ligne = true;
    else zones.add(interieur.slice(1).toLowerCase());
  } else if (interieur) cols.push(interieur.replace(/'(.)/g, "$1"));
  const rang = (n: string) => t.colonnes.findIndex((x) => x.nom.toLocaleLowerCase("fr") === n.toLocaleLowerCase("fr"));
  const rangs = cols.map(rang);
  if (rangs.some((r) => r < 0)) return "#REF!";
  const c1 = rangs.length ? t.plage.c1 + Math.min(...rangs) : t.plage.c1;
  const c2 = rangs.length ? t.plage.c1 + Math.max(...rangs) : t.plage.c2;
  if (ligne) return f === ici && l >= b.l1 && l <= b.l2 ? { feuille: f, plage: { l1: l, l2: l, c1, c2 } } : "#VALUE!";
  if (!zones.size) return { feuille: f, plage: { l1: b.l1, l2: b.l2, c1, c2 } };
  let l1 = Infinity;
  let l2 = -1;
  const etendre = (a: number, z: number) => {
    l1 = Math.min(l1, a);
    l2 = Math.max(l2, z);
  };
  if (zones.has("all")) etendre(t.plage.l1, t.plage.l2);
  if (zones.has("headers") && t.titres) etendre(t.plage.l1, t.plage.l1);
  if (zones.has("data")) etendre(b.l1, b.l2);
  if (zones.has("totals") && t.totaux) etendre(t.plage.l2, t.plage.l2);
  return l2 < 0 ? "#REF!" : { feuille: f, plage: { l1, l2, c1, c2 } };
}

/** La même, en adresses ordinaires (« Annuaire!$B$2:$B$90 »), pour les formats sans tableaux nommés. */
export function enAdresses(cl: Classeur, ref: string, ici: Feuille, l: number, c: number): string {
  const v = viser(cl, ref, ici, l, c);
  if (typeof v === "string") return v;
  const p = v.plage;
  const f = v.feuille === ici ? "" : `${nomDeFeuille(v.feuille.nom)}!`;
  return p.l1 === p.l2 && p.c1 === p.c2 ? `${f}$${lettres(p.c1)}$${p.l1 + 1}` : `${f}$${lettres(p.c1)}$${p.l1 + 1}:$${lettres(p.c2)}$${p.l2 + 1}`;
}
