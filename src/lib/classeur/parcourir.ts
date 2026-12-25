/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-PARCOURIR — Version 0.111.0 : se déplacer dans une feuille et y reconnaître un tableau, comme on en
 * a l'habitude : Ctrl + flèche saute au bord des données, Ctrl + A prend le tableau autour de la case.
 */
import { Classeur, estErreur, etendue, Feuille, Valeur } from "./modele";
import { Axe, cle, COLONNES_MAX, dansPlage, lettres, LIGNES_MAX, Plage, seCroisent } from "./refs";

/** La valeur d'une case, qu'elle soit saisie, calculée ou remplie par la formule d'une voisine. */
export const valeurDe = (f: Feuille, l: number, c: number): Valeur => {
  const k = cle(l, c);
  const x = f.cel.get(k);
  return (x?.f === undefined && (x?.v === undefined || x.v === null) ? f.repandu.get(k) : x.v) ?? null;
};
export const pleine = (f: Feuille, l: number, c: number) => {
  const v = valeurDe(f, l, c);
  return (v !== null && v !== "") || f.cel.get(cle(l, c))?.f !== undefined;
};

/** Ctrl + flèche : le bord du bloc de données, ou le début du suivant, ou le bord de la feuille. */
export function sauter(f: Feuille, l: number, c: number, axe: Axe, sens: 1 | -1): number {
  const fin = etendue(f);
  const max = axe === "l" ? LIGNES_MAX - 1 : COLONNES_MAX - 1;
  const bord = axe === "l" ? fin.l : fin.c;
  const a = (i: number) => (axe === "l" ? pleine(f, i, c) : pleine(f, l, i));
  let i = axe === "l" ? l : c;
  if (sens === 1 ? i >= max : i <= 0) return i;
  if (a(i) && a(i + sens)) {
    while (i + sens >= 0 && i + sens <= max && a(i + sens)) i += sens;
    return i;
  }
  i += sens;
  while (i > 0 && i < max && !a(i)) {
    if (sens === 1 && i > bord) return max;
    i += sens;
  }
  return i;
}

/** §CLASSEUR-REGION — Le tableau autour d'une case : on s'étend tant qu'une voisine, même en diagonale, est remplie. */
export function region(f: Feuille, l: number, c: number): Plage {
  const p = { l1: l, c1: c, l2: l, c2: c };
  const fin = etendue(f);
  const ligne = (i: number) => {
    if (i < 0 || i > fin.l) return false;
    for (let j = Math.max(0, p.c1 - 1); j <= Math.min(fin.c, p.c2 + 1); j++) if (pleine(f, i, j)) return true;
    return false;
  };
  const colonne = (j: number) => {
    if (j < 0 || j > fin.c) return false;
    for (let i = Math.max(0, p.l1 - 1); i <= Math.min(fin.l, p.l2 + 1); i++) if (pleine(f, i, j)) return true;
    return false;
  };
  for (let change = true; change; ) {
    change = false;
    while (ligne(p.l1 - 1)) (p.l1--, (change = true));
    while (ligne(p.l2 + 1)) (p.l2++, (change = true));
    while (colonne(p.c1 - 1)) (p.c1--, (change = true));
    while (colonne(p.c2 + 1)) (p.c2++, (change = true));
  }
  // La case de départ, vide au bord du tableau, n'en fait pas partie.
  const videLigne = (i: number) => !Array.from({ length: p.c2 - p.c1 + 1 }, (_, j) => pleine(f, i, p.c1 + j)).some(Boolean);
  const videColonne = (j: number) => !Array.from({ length: p.l2 - p.l1 + 1 }, (_, i) => pleine(f, p.l1 + i, j)).some(Boolean);
  while (p.l1 < p.l2 && videLigne(p.l1)) p.l1++;
  while (p.l2 > p.l1 && videLigne(p.l2)) p.l2--;
  while (p.c1 < p.c2 && videColonne(p.c1)) p.c1++;
  while (p.c2 > p.c1 && videColonne(p.c2)) p.c2--;
  return p;
}

/** Le rectangle de tout ce qui se voit dans la feuille : contenus, fonds et bordures. null si elle est vide. */
export function etendueDessinee(f: Feuille): Plage | null {
  let r: Plage | null = null;
  const voir = (l: number, c: number) => {
    r = r ? { l1: Math.min(r.l1, l), c1: Math.min(r.c1, c), l2: Math.max(r.l2, l), c2: Math.max(r.c2, c) } : { l1: l, c1: c, l2: l, c2: c };
  };
  for (const [k, x] of f.cel) if ((x.v !== undefined && x.v !== null && x.v !== "") || x.f !== undefined || x.s?.fond || x.s?.bh || x.s?.bb || x.s?.bg || x.s?.bd) voir(Math.floor(k / COLONNES_MAX), k % COLONNES_MAX);
  for (const k of f.repandu.keys()) voir(Math.floor(k / COLONNES_MAX), k % COLONNES_MAX);
  if (r) for (const p of f.fusions) if (seCroisent(p, r)) (voir(p.l1, p.c1), voir(p.l2, p.c2));
  return r;
}

/** La première ligne d'un tableau est-elle celle des titres ? Des textes en haut, autre chose en dessous. */
export function aDesTitres(f: Feuille, p: Plage): boolean {
  if (p.l2 <= p.l1) return false;
  let textes = 0;
  let preuves = 0;
  for (let c = p.c1; c <= p.c2; c++) {
    const v = valeurDe(f, p.l1, c);
    if (v === null || v === "") continue;
    if (typeof v !== "string") return false;
    textes++;
    const d = valeurDe(f, p.l1 + 1, c);
    const a = f.cel.get(cle(p.l1, c))?.s;
    const b = f.cel.get(cle(p.l1 + 1, c))?.s;
    if ((d !== null && typeof d !== "string") || Boolean(a?.gras) !== Boolean(b?.gras) || a?.fond !== b?.fond) preuves++;
  }
  return textes > 0 && (preuves > 0 || textes === p.c2 - p.c1 + 1);
}

/** Étend une sélection pour qu'elle ne coupe aucune fusion. */
export function avecFusions(f: Feuille, p: Plage): Plage {
  let r = p;
  for (let change = true; change; ) {
    change = false;
    for (const x of f.fusions) {
      if (!seCroisent(x, r) || (x.l1 >= r.l1 && x.l2 <= r.l2 && x.c1 >= r.c1 && x.c2 <= r.c2)) continue;
      r = { l1: Math.min(r.l1, x.l1), c1: Math.min(r.c1, x.c1), l2: Math.max(r.l2, x.l2), c2: Math.max(r.c2, x.c2) };
      change = true;
    }
  }
  return r;
}
export const fusionEn = (f: Feuille, l: number, c: number) => f.fusions.find((p) => dansPlage(p, l, c));

/** Une sélection de lignes ou de colonnes entières, ramenée à ce qui est occupé. */
export function utile(f: Feuille, p: Plage): Plage {
  const e = etendue(f);
  return { l1: p.l1, c1: p.c1, l2: Math.max(p.l1, Math.min(p.l2, e.l)), c2: Math.max(p.c1, Math.min(p.c2, e.c)) };
}

/**
 * §CLASSEUR-PARCOURIR-TOTAL — Le même tableau, sans ses lignes de total : triées avec les autres, elles se
 * retrouveraient au milieu, et leurs formules désigneraient n'importe quoi.
 */
export function sansTotal(f: Feuille, p: Plage): Plage {
  let l2 = p.l2;
  const total = (l: number) => {
    for (let c = p.c1; c <= p.c2; c++) {
      const x = f.cel.get(cle(l, c));
      if (x?.f === undefined ? typeof x?.v === "string" && /^\s*(sous-|grand )?(total|totaux)\b/i.test(x.v) : new RegExp(`^(SUM|AVERAGE|SUBTOTAL|COUNTA?|MAX|MIN)\\((\\d+,)?\\$?${lettres(c)}\\$?\\d+:\\$?${lettres(c)}\\$?\\d+\\)$`).test(x.f)) return true;
    }
    return false;
  };
  while (l2 > p.l1 + 1 && l2 > p.l2 - 3 && total(l2)) l2--;
  return { ...p, l2 };
}

export interface Bilan {
  remplies: number;
  nombres: number;
  somme: number;
  min: number;
  max: number;
  /** Les cases en erreur : la somme les ignore, on le dit. */
  erreurs: number;
  /** Le format de la première case chiffrée, pour écrire la somme comme elle. */
  fmt?: string;
}
/** §CLASSEUR-BILAN — Ce que dit la barre du bas : nombre de cases remplies, somme, moyenne. */
export function bilan(f: Feuille, plages: Plage[]): Bilan {
  const b: Bilan = { remplies: 0, nombres: 0, somme: 0, min: Infinity, max: -Infinity, erreurs: 0 };
  const vues = new Set<number>();
  const voir = (l: number, c: number, k: number) => {
    if (vues.has(k) || f.ligs.get(l)?.cache || f.cols.get(c)?.cache) return;
    vues.add(k);
    const v = valeurDe(f, l, c);
    if (v === null || v === "") return;
    b.remplies++;
    if (estErreur(v)) b.erreurs++;
    if (typeof v !== "number") return;
    b.nombres++;
    b.somme += v;
    b.min = Math.min(b.min, v);
    b.max = Math.max(b.max, v);
    b.fmt ??= f.cel.get(k)?.s?.fmt;
  };
  for (const p of plages) {
    if ((p.l2 - p.l1 + 1) * (p.c2 - p.c1 + 1) <= f.cel.size + f.repandu.size) for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) voir(l, c, cle(l, c));
    else
      for (const m of [f.cel, f.repandu])
        for (const k of m.keys()) {
          const l = Math.floor(k / COLONNES_MAX);
          if (dansPlage(p, l, k % COLONNES_MAX)) voir(l, k % COLONNES_MAX, k);
        }
  }
  b.somme = Number(b.somme.toPrecision(15));
  return b;
}

/** Les cases qui contiennent ce texte, feuille après feuille, à partir de celle qu'on regarde. */
export function chercher(cl: Classeur, texte: string, depuis: string, montrer: (v: Valeur, fmt?: string) => string): { f: string; l: number; c: number }[] {
  const nu = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = nu(texte.trim());
  if (!q) return [];
  const rang = Math.max(0, cl.feuilles.findIndex((f) => f.id === depuis));
  return [...cl.feuilles.slice(rang), ...cl.feuilles.slice(0, rang)]
    .filter((f) => !f.etat)
    .flatMap((f) =>
      [...new Set([...f.cel.keys(), ...f.repandu.keys()])]
        .sort((a, b) => a - b)
        .filter((k) => {
          const v = valeurDe(f, Math.floor(k / COLONNES_MAX), k % COLONNES_MAX);
          return v !== null && v !== "" && (nu(montrer(v, f.cel.get(k)?.s?.fmt)).includes(q) || nu(String(typeof v === "object" ? v.e : v).replace(".", typeof v === "number" ? "," : ".")).includes(q));
        })
        .map((k) => ({ f: f.id, l: Math.floor(k / COLONNES_MAX), c: k % COLONNES_MAX })),
    );
}
