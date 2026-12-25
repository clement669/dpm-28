/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-VERIFIER — Version 0.116.0 : ce qu'un regard attentif verrait dans une feuille : le résumé d'une
 * colonne, ce qui gêne les calculs (espaces en trop, nombres et dates écrits en texte, doublons), et les formules
 * qui ne ressemblent pas à leurs voisines. Rien n'est changé ici : chaque fonction dit ce qu'il y aurait à faire.
 */
import { joliNom } from "../annuaire";
import { estDate, montrer } from "./formats";
import { erreurFr, recopier, versFrancais } from "./jetons";
import { Cellule, estErreur, Feuille } from "./modele";
import { Contenu } from "./operations";
import { aDesTitres, pleine, region, sansTotal, utile, valeurDe } from "./parcourir";
import { adresse, cle, COLONNES_MAX, dansPlage, ecrirePlage, lettres, lirePlage, Plage } from "./refs";
import { lireDate, lireNombre } from "./saisie";
import { corps } from "./tableaux";

export interface Zone {
  donnees: Plage;
  /** La ligne des titres, ou -1. */
  titres: number;
}
/** Les données dont on parle : la sélection si elle compte plusieurs cases, sinon celles qui entourent la case active. */
export function zoneDe(f: Feuille, sel: Plage, l: number, c: number): Zone {
  const t = f.tableaux.find((x) => dansPlage(x.plage, l, c));
  const r = t ? t.plage : sansTotal(f, region(f, l, c));
  const titres = t ? (t.titres ? r.l1 : -1) : aDesTitres(f, r) ? r.l1 : -1;
  const donnees = t ? corps(t) : { ...r, l1: titres < 0 ? r.l1 : r.l1 + 1 };
  if (sel.l1 === sel.l2 && sel.c1 === sel.c2) return { donnees, titres };
  const s = utile(f, sel);
  const dedans = s.c1 >= r.c1 && s.c2 <= r.c2;
  // Des colonnes entières, ou une sélection qui commence à la ligne des titres.
  return { donnees: dedans ? { ...s, l1: Math.max(s.l1, donnees.l1), l2: Math.max(donnees.l1, Math.min(s.l2, donnees.l2)) } : s, titres: dedans ? titres : -1 };
}
const titreDe = (f: Feuille, z: Zone, c: number) => (z.titres < 0 ? "" : ((v) => (typeof v === "string" ? v : ""))(valeurDe(f, z.titres, c)).replace(/\s+/g, " ").trim());

// ————— Résumé
export interface Resume {
  titre: string;
  total: number;
  vides: number;
  nombres: number;
  erreurs: number;
  differentes: number;
  /** Les valeurs les plus fréquentes ; vide si toutes sont différentes. */
  frequentes: { t: string; n: number }[];
  chiffres?: { somme: number; moyenne: number; mediane: number; min: number; max: number; fmt?: string; date: boolean; tranches: { de: number; a: number; n: number }[] };
}
/** §CLASSEUR-VERIFIER-RESUME — Une colonne en un coup d'œil. Les lignes filtrées ou masquées ne comptent pas. */
export function resumer(f: Feuille, z: Zone, c: number): Resume | null {
  const n: number[] = [];
  const m = new Map<string, number>();
  const r: Resume = { titre: titreDe(f, z, c) || `Colonne ${lettres(c)}`, total: 0, vides: 0, nombres: 0, erreurs: 0, differentes: 0, frequentes: [] };
  let fmt: string | undefined;
  for (let l = z.donnees.l1; l <= z.donnees.l2; l++) {
    if (f.ligs.get(l)?.cache) continue;
    r.total++;
    const v = valeurDe(f, l, c);
    if (v === null || v === "") {
      r.vides++;
      continue;
    }
    const s = f.cel.get(cle(l, c))?.s?.fmt;
    if (estErreur(v)) r.erreurs++;
    else if (typeof v === "number") (n.push(v), (fmt ??= s));
    const t = montrer(v, s).t;
    m.set(t, (m.get(t) ?? 0) + 1);
  }
  if (r.total === r.vides) return null;
  r.nombres = n.length;
  r.differentes = m.size;
  if (m.size < r.total - r.vides) r.frequentes = [...m].map(([t, k]) => ({ t, n: k })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t, "fr", { numeric: true })).slice(0, 6);
  if (n.length > 1 && n.length >= (r.total - r.vides) / 2) {
    n.sort((a, b) => a - b);
    const [min, max] = [n[0], n[n.length - 1]];
    const somme = Number(n.reduce((a, b) => a + b, 0).toPrecision(15));
    const k = Math.min(8, Math.max(3, Math.ceil(Math.sqrt(n.length))));
    const tranches = max > min ? Array.from({ length: k }, (_, i) => ({ de: min + ((max - min) * i) / k, a: min + ((max - min) * (i + 1)) / k, n: 0 })) : [];
    for (const v of n) if (tranches.length) tranches[Math.min(k - 1, Math.floor(((v - min) / (max - min)) * k))].n++;
    r.chiffres = { somme, moyenne: somme / n.length, mediane: n.length % 2 ? n[(n.length - 1) / 2] : (n[n.length / 2 - 1] + n[n.length / 2]) / 2, min, max, fmt, date: estDate(fmt), tranches };
  }
  return r;
}

// ————— Nettoyage
export type GenreNettoyage = "espaces" | "nombres" | "dates" | "casse";
export interface Nettoyage {
  genre: GenreNettoyage;
  d: [number, number, Contenu][];
  exemples: { ou: string; avant: string; apres: string }[];
}
const sansEspaces = (t: string) => t.split("\n").map((x) => x.replace(/[ \t\u00a0\u202f\u2007]+/g, " ").trim()).join("\n");
/** Des chiffres qui sont un code : les convertir ferait perdre leur sens (« 28000 », « 0237… »). */
const CODES = /\b(uai|rne|codes?|cp|postal|insee|siret|siren|t[ée]l[ée]?(phone)?|n[°ºo]|num[ée]ro|r[ée]f[ée]rence|matricule|nir)\b|n°/i;
const NOMS: GenreNettoyage[] = ["espaces", "nombres", "dates", "casse"];
/** §CLASSEUR-VERIFIER-NETTOYER — Les corrections possibles, genre par genre, avec des exemples. Les formules ne sont jamais touchées. */
export function nettoyages(f: Feuille, z: Zone): Nettoyage[] {
  const r = new Map<GenreNettoyage, Nettoyage>(NOMS.map((g) => [g, { genre: g, d: [], exemples: [] }]));
  const p = z.donnees;
  const codes = new Set<number>();
  for (let c = p.c1; c <= p.c2; c++) if (CODES.test(titreDe(f, z, c))) codes.add(c);
  const ajouter = (g: GenreNettoyage, l: number, c: number, avant: string, x: Contenu, apres: string) => {
    const y = r.get(g)!;
    y.d.push([l, c, x]);
    if (y.exemples.length < 3 && !y.exemples.some((e) => e.avant === avant)) y.exemples.push({ ou: adresse(l, c), avant, apres });
  };
  for (const [k, x] of f.cel) {
    const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
    if (!dansPlage(p, l, c) || typeof x.v !== "string" || x.f !== undefined || !x.v) continue;
    const net = sansEspaces(x.v);
    // Un texte à plusieurs mises en forme les perdrait : on n'y touche pas.
    if (net !== x.v && !x.r) ajouter("espaces", l, c, x.v, { v: net }, net);
    if (!codes.has(c) && !(/^0\d/.test(net) && !/[/.-]/.test(net))) {
      const n = /\d/.test(net) ? lireNombre(net) : null;
      const d = n || !/\d{4}|\d\/\d+\/\d\d$/.test(net) ? null : lireDate(net);
      const y = n ?? d;
      if (y) {
        const fmt = y.fmt ?? "General";
        ajouter(n ? "nombres" : "dates", l, c, x.v, { v: y.v, s: { fmt } }, montrer(y.v, fmt).t);
        continue;
      }
    }
    if (!codes.has(c) && !x.r && !/\d/.test(net) && (net.match(/\p{L}/gu)?.length ?? 0) > 4 && net === net.toLocaleUpperCase("fr") && net !== net.toLocaleLowerCase("fr")) {
      const joli = joliNom(net);
      if (joli !== net) ajouter("casse", l, c, x.v, { v: joli }, joli);
    }
  }
  return NOMS.map((g) => r.get(g)!).filter((x) => x.d.length);
}
/** Les lignes qui répètent une ligne plus haut, sur toutes les colonnes de la zone. */
export function doublons(f: Feuille, z: Zone): number[] {
  const vues = new Set<string>();
  const r: number[] = [];
  const p = z.donnees;
  for (let l = p.l1; l <= p.l2; l++) {
    let vide = true;
    let t = "";
    for (let c = p.c1; c <= p.c2; c++) {
      const v = valeurDe(f, l, c);
      if (v !== null && v !== "") vide = false;
      t += `${typeof v === "string" ? sansEspaces(v).toLocaleLowerCase("fr") : JSON.stringify(v)}\u0001`;
    }
    if (vide) continue;
    if (vues.has(t)) r.push(l);
    vues.add(t);
  }
  return r;
}
/** Quelque chose d'autre, à côté, sur ces lignes : les supprimer entières l'emporterait. */
export function aCote(f: Feuille, lignes: number[], p: Plage): string {
  const s = new Set(lignes);
  for (const k of f.cel.keys()) {
    const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
    if (s.has(l) && (c < p.c1 || c > p.c2) && pleine(f, l, c)) return adresse(l, c);
  }
  return "";
}

// ————— Formules
export interface Suspecte {
  l: number;
  c: number;
  genre: "erreur" | "differente" | "nombre" | "incomplete";
  texte: string;
  /** La formule qu'on attendrait là. */
  correction?: string;
}
const vide = (x: Cellule | undefined) => x?.f === undefined && (x?.v === undefined || x.v === null || x.v === "");
/** §CLASSEUR-VERIFIER-FORMULES — Les erreurs, et ce qui rompt une suite de formules : un oubli le plus souvent. */
export function suspectes(f: Feuille): Suspecte[] {
  const r: Suspecte[] = [];
  const voisines = (l: number, c: number, dl: number, dc: number) => {
    const a = f.cel.get(cle(l - dl, c - dc));
    const b = f.cel.get(cle(l + dl, c + dc));
    if (l < dl || c < dc || a?.f === undefined || b?.f === undefined || a.mat || b.mat) return null;
    return recopier(a.f, 2 * dl, 2 * dc) === b.f ? recopier(a.f, dl, dc) : null;
  };
  for (const [k, x] of f.cel) {
    const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
    if (vide(x) || x.mat) continue;
    if (x.v !== undefined && estErreur(x.v)) {
      r.push({ l, c, genre: "erreur", texte: `Le calcul donne ${erreurFr(x.v.e)}.` });
      continue;
    }
    const col = voisines(l, c, 1, 0);
    const attendue = col ?? (f.cel.get(cle(l - 1, c))?.f === undefined ? voisines(l, c, 0, 1) : null);
    if (attendue !== null && x.f !== attendue && (x.f !== undefined || typeof x.v === "number")) {
      // Une somme sous des formules suit une autre logique que ses voisines du dessus et du dessous : rare, mais voulu.
      r.push(x.f === undefined
        ? { l, c, genre: "nombre", texte: "Un nombre tapé au milieu de formules : il ne changera plus.", correction: attendue }
        : { l, c, genre: "differente", texte: `Une autre formule que ses voisines, qui auraient donné ${versFrancais(attendue)}`, correction: attendue });
      continue;
    }
    const m = x.f && /^(SUM|AVERAGE|MIN|MAX|COUNTA?|SUBTOTAL)\((\d+,)?([A-Z]+\d+:[A-Z]+\d+)\)$/.exec(x.f);
    const p = m && lirePlage(m[3]);
    if (!m || !p || p.c1 !== p.c2 || p.l2 >= l) continue;
    // Des nombres ajoutés sous la plage, au-dessus du total : la plage ne les prend pas.
    let fin = p.l2;
    while (fin + 1 < l && typeof valeurDe(f, fin + 1, p.c1) === "number" && f.cel.get(cle(fin + 1, p.c1))?.f === undefined) fin++;
    if (fin > p.l2) r.push({ l, c, genre: "incomplete", texte: `Le calcul s'arrête à ${adresse(p.l2, p.c1)} : ${fin - p.l2 > 1 ? `${fin - p.l2} nombres` : "un nombre"} en dessous ${fin - p.l2 > 1 ? "sont oubliés" : "est oublié"}.`, correction: `${m[1]}(${m[2] ?? ""}${ecrirePlage({ ...p, l2: fin })})` });
  }
  return r.sort((a, b) => a.l - b.l || a.c - b.c).slice(0, 200);
}
