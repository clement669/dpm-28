/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-OBJET-TABLEAU — Version 0.114.0 : le tableau comme objet, à la façon d'Excel : il porte un nom, ses
 * colonnes aussi, et il s'étend quand on écrit juste en dessous ou juste à côté. Ici, rien ne modifie le classeur :
 * chaque fonction rend les gestes à faire (§CLASSEUR-OPERATIONS), ou de quoi décider.
 *
 * Le texte de la ligne des titres et le nom des colonnes sont toujours les mêmes (`accorder`) : Excel déclare
 * abîmé un fichier où ils diffèrent.
 */
import { deplacerColonnes } from "./graphique";
import { deplacerDansVues } from "./vues";
import { FAMILLES } from "./couleurs";
import { montrer } from "./formats";
import { jetons, recoller, recopier } from "./jetons";
import { Cellule, Classeur, CritereFiltre, Dim, Feuille, Style, TableauNomme, Trait } from "./modele";
import { Contenu, Op, Reglages } from "./operations";
import { aDesTitres, etendueDessinee, pleine, region, sansTotal, valeurDe } from "./parcourir";
import { cle, COLONNES_MAX, contient, dansPlage, ecrirePlage, Plage, seCroisent } from "./refs";
import { corps } from "./tableaux";

export const tableauEn = (f: Feuille, l: number, c: number) => f.tableaux.find((t) => dansPlage(t.plage, l, c));
const bas = (t: string) => t.toLocaleLowerCase("fr");

// ————— Allure
/** §CLASSEUR-TABLEAU-STYLES — Deux genres dans les couleurs de l'État : titres sur fond foncé, ou titres sur fond pâle. */
export const GENRES = ["soutenu", "clair"] as const;
export const STYLES_TABLEAU = GENRES.flatMap((g) => [1, 3, 4, 7, 9, 0].map((i) => ({ nom: `DSFR ${FAMILLES[i].nom} ${g}`, titre: `${FAMILLES[i].nom}, ${g}` })));
export const STYLE_DEFAUT = STYLES_TABLEAU[0].nom;
export interface AllureTableau {
  titres: Style;
  bande?: Style;
  total: Style;
  /** Un trait sous chaque ligne. */
  ligne?: Trait;
}
const OFFICE = ["000000", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"];
const PALES = ["D9D9D9", "D9E2F3", "FBE4D5", "EDEDED", "FFF2CC", "DEEAF6", "E2EFD9"];
/** Ce que dessine un style : l'un des nôtres, ou une teinte voisine pour un style d'Excel. */
export function allureDuStyle(nom: string | undefined): AllureTableau | null {
  if (!nom) return null;
  const m = /^DSFR (.+) (soutenu|clair)$/.exec(nom);
  const x = m && FAMILLES.find((f) => f.nom === m[1]);
  if (x) {
    const [pale, clair, , , fonce] = x.tons;
    return m[2] === "soutenu"
      ? { titres: { fond: fonce, coul: "FFFFFF", gras: true }, bande: { fond: pale }, total: { gras: true, bh: { g: "double", c: fonce } } }
      : { titres: { fond: clair, coul: fonce, gras: true }, total: { gras: true, bh: { g: "thin", c: fonce } }, ligne: { g: "thin", c: x.nom === "Gris" ? "DDDDDD" : clair } };
  }
  const e = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(nom);
  if (!e) return null;
  const i = (Number(e[2]) - 1) % 7;
  if (e[1] === "Light") return { titres: { gras: true, bb: { g: "thin", c: OFFICE[i] } }, bande: { fond: PALES[i] }, total: { gras: true, bh: { g: "thin", c: OFFICE[i] } } };
  return { titres: { fond: OFFICE[i], coul: "FFFFFF", gras: true }, bande: { fond: PALES[i] }, total: { gras: true, bh: { g: "double", c: OFFICE[i] } } };
}
/** L'allure que son tableau donne à une case ; celle de la case, si elle en a une, passe devant (`habiller`). */
export function allureTableau(ts: TableauNomme[], l: number, c: number): Style | undefined {
  const t = ts.length ? ts.find((x) => dansPlage(x.plage, l, c)) : undefined;
  const a = t && allureDuStyle(t.style);
  if (!t || !a) return undefined;
  if (t.titres && l === t.plage.l1) return a.titres;
  if (t.totaux && l === t.plage.l2) return a.total;
  const b = corps(t);
  const gras = (t.premiere && c === t.plage.c1) || (t.derniere && c === t.plage.c2) ? { gras: true as const } : {};
  const bande = (t.lignesAlternees && a.bande && (l - b.l1) % 2 === 0) || (t.colonnesAlternees && a.bande && (c - b.c1) % 2 === 0) ? a.bande : {};
  return { ...bande, ...(a.ligne ? { bb: a.ligne } : {}), ...gras };
}
/** Une case qui a son propre fond ne prend pas la couleur de texte du tableau : elle pourrait y être illisible. */
export function habiller(t: Style | undefined, s: Style | undefined): Style | undefined {
  if (!t || !s) return s ?? t;
  const r = { ...t, ...s };
  if (s.fond && !s.coul) delete r.coul;
  return r;
}
/** Le classeur, l'allure des tableaux écrite dans leurs cases : pour les formats qui ne connaissent pas ces styles. */
export function cuire(cl: Classeur): Classeur {
  if (!cl.feuilles.some((f) => f.tableaux.some((t) => allureDuStyle(t.style)))) return cl;
  return {
    ...cl,
    feuilles: cl.feuilles.map((f) => {
      if (!f.tableaux.length) return f;
      const cel = new Map(f.cel);
      for (const t of f.tableaux) for (let l = t.plage.l1; l <= t.plage.l2; l++) for (let c = t.plage.c1; c <= t.plage.c2; c++) {
        const s = habiller(allureTableau([t], l, c), f.cel.get(cle(l, c))?.s);
        if (s && Object.keys(s).length) cel.set(cle(l, c), { ...f.cel.get(cle(l, c)), s });
      }
      return { ...f, cel };
    }),
  };
}

// ————— Noms
/** Un nom de tableau permis par Excel : sans espace, qui ne ressemble pas à une adresse, et pas déjà pris. */
export function nomTableau(cl: Classeur, voulu: string, sauf?: string): string {
  let n = voulu.trim().replace(/[^\p{L}\d_.]+/gu, "_").replace(/^_+(?=.)|_+$/g, "") || "Tableau";
  if (!/^[\p{L}_]/u.test(n) || /^([A-Za-z]{1,3}\d+|[RrCcLl]\d*|[RrLl]\d*[Cc]\d*)$/.test(n)) n = `_${n}`;
  n = n.slice(0, 200);
  const pris = new Set([...cl.feuilles.flatMap((f) => f.tableaux.map((t) => t.nom)), ...cl.noms.map((x) => x.nom)].filter((x) => x !== sauf).map(bas));
  if (!pris.has(bas(n))) return n;
  let i = 2;
  while (pris.has(bas(`${n}_${i}`))) i++;
  return `${n}_${i}`;
}
const proteger = (t: string) => t.replace(/[[\]#']/g, "'$&");
const lire = (t: string) => t.replace(/'(.)/gs, "$1");
/** Une formule, après qu'une colonne (ou le tableau lui-même) a changé de nom. `dedans` : elle est écrite dans ce tableau. */
export function renommerDans(formule: string, tableau: string, dedans: boolean, colonnes: Map<string, string>, neuf?: string): string {
  if (!formule.includes("[") && !(neuf && bas(formule).includes(bas(tableau)))) return formule;
  let change = false;
  const js = jetons(formule).map((j) => {
    if (j.g === "nom" && neuf && bas(j.t) === bas(tableau)) return (change = true), { ...j, t: neuf };
    if (j.g !== "tableau") return j;
    const k = j.t.indexOf("[");
    const nom = j.t.slice(0, k);
    if (nom ? bas(nom) !== bas(tableau) : !dedans) return j;
    const dans = j.t.slice(k + 1, -1);
    const mettre = (x: string) => {
      const v = colonnes.get(bas(lire(x)));
      return v === undefined ? null : proteger(v);
    };
    let t = dans;
    const seule = /^(@?)([^[]*)$/s.exec(dans);
    if (seule && seule[2] && !seule[2].startsWith("#")) {
      const v = mettre(seule[2]);
      if (v !== null) t = seule[1] && /[^\p{L}\d_.]/u.test(v) ? `@[${v}]` : seule[1] + v;
    } else t = dans.replace(/\[((?:'.|[^\]'])*)\]/gs, (tout, x: string) => (x.startsWith("#") ? tout : ((v) => (v === null ? tout : `[${v}]`))(mettre(x))));
    const r = `${neuf && nom ? neuf : nom}[${t}]`;
    if (r !== j.t) change = true;
    return { ...j, t: r };
  });
  return change ? recoller(js) : formule;
}
/** Les gestes qui font suivre toutes les formules du classeur. */
function reecrire(cl: Classeur, tf: Feuille, t: TableauNomme, colonnes: Map<string, string>, neuf?: string): Op[] {
  const r: Op[] = [];
  for (const f of cl.feuilles) {
    const d: [number, number, Contenu][] = [];
    for (const [k, x] of f.cel) {
      if (x.f === undefined) continue;
      const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
      const n = renommerDans(x.f, t.nom, f === tf && dansPlage(t.plage, l, c), colonnes, neuf);
      if (n !== x.f) d.push([l, c, { v: x.v, f: n, lien: x.lien, mat: x.mat }]);
    }
    if (d.length) r.push({ o: "cel", f: f.id, d });
  }
  const noms = cl.noms.map((n) => ({ ...n, f: renommerDans(n.f, t.nom, false, colonnes, neuf) }));
  if (noms.some((n, i) => n.f !== cl.noms[i].f)) r.push({ o: "noms", v: noms });
  return r;
}
const unique = (voulu: string, pris: Set<string>) => {
  let n = voulu;
  for (let i = 2; pris.has(bas(n)); i++) n = `${voulu}${i}`;
  pris.add(bas(n));
  return n;
};
/** « Colonne3 », le premier numéro libre. */
const sansNom = (pris: Set<string>) => {
  let i = 1;
  while (pris.has(`colonne${i}`)) i++;
  pris.add(`colonne${i}`);
  return `Colonne${i}`;
};
const titreLu = (f: Feuille, l: number, c: number) => {
  const v = valeurDe(f, l, c);
  return v === null || v === "" ? "" : typeof v === "string" ? v : montrer(v, f.cel.get(cle(l, c))?.s?.fmt).t;
};
/** Les noms des colonnes d'après la ligne des titres : jamais vides, jamais deux fois le même. */
function nomsLus(f: Feuille, p: Plage, titres: boolean): string[] {
  const pris = new Set<string>();
  const lus = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => (titres ? titreLu(f, p.l1, p.c1 + i).slice(0, 255) : ""));
  const r = lus.map((t) => (t.trim() ? unique(t, pris) : ""));
  return r.map((t) => t || sansNom(pris));
}
const poserTitres = (f: Feuille, l: number, c1: number, noms: string[]): Op[] => {
  const d = noms.map((n, i): [number, number, Contenu] => [l, c1 + i, { v: n }]).filter(([, c, x]) => f.cel.get(cle(l, c))?.v !== x.v || f.cel.get(cle(l, c))?.f !== undefined);
  return d.length ? [{ o: "cel", f: f.id, d }] : [];
};
const changer = (f: Feuille, t: TableauNomme, plus: Partial<TableauNomme>): Op => ({ o: "prop", f: f.id, v: { tableaux: f.tableaux.map((x) => (x === t ? { ...x, ...plus } : x)) } });

/**
 * §CLASSEUR-TABLEAU-ACCORDER — Un titre vient d'être retapé, collé ou effacé ? La colonne prend ce nom, et les
 * formules qui la citaient suivent. Rien à faire la plupart du temps.
 */
export function accorder(cl: Classeur): Op[] {
  for (const f of cl.feuilles)
    for (const t of f.tableaux) {
      if (!t.titres) continue;
      const lus = nomsLus(f, t.plage, true);
      const titres = poserTitres(f, t.plage.l1, t.plage.c1, lus);
      const m = new Map(t.colonnes.flatMap((x, i) => (lus[i] !== undefined && x.nom !== lus[i] ? [[bas(x.nom), lus[i]] as const] : [])));
      if (!titres.length && !m.size) continue;
      const colonnes = t.colonnes.map((x, i) => ({ ...x, nom: lus[i] ?? x.nom, ...(x.formule ? { formule: renommerDans(x.formule, t.nom, true, m) } : {}) }));
      return [...titres, changer(f, t, { colonnes }), ...(m.size ? reecrire(cl, f, t, m) : [])];
    }
  return [];
}
export const renommerTableau = (cl: Classeur, f: Feuille, t: TableauNomme, voulu: string): Op[] => {
  const n = nomTableau(cl, voulu, t.nom);
  if (n === t.nom) return [];
  return [changer(f, t, { nom: n, colonnes: t.colonnes.map((x) => (x.formule ? { ...x, formule: renommerDans(x.formule, t.nom, true, new Map(), n) } : x)) }), ...reecrire(cl, f, t, new Map(), n)];
};

// ————— Créer
/** Pourquoi cette plage ne peut pas devenir un tableau, ou "". */
export function refusTableau(f: Feuille, p: Plage): string {
  if (f.tableaux.some((t) => seCroisent(t.plage, p))) return "Un tableau s'y trouve déjà.";
  if (f.fusions.some((x) => seCroisent(x, p))) return "Des cases fusionnées s'y trouvent : annulez la fusion avant de créer le tableau.";
  for (const [k, x] of f.cel) if (x.mat && x.mat[0] * x.mat[1] > 1 && seCroisent(p, { l1: Math.floor(k / COLONNES_MAX), c1: k % COLONNES_MAX, l2: Math.floor(k / COLONNES_MAX) + x.mat[0] - 1, c2: (k % COLONNES_MAX) + x.mat[1] - 1 })) return "Une formule y remplit plusieurs cases : un tableau ne peut pas la contenir.";
  return "";
}
/** Un tableau sur cette plage. Sans ligne de titres, on en insère une au-dessus. */
export function creerTableau(cl: Classeur, f: Feuille, p0: Plage, titres: boolean, nom = "Tableau", total = false): Op[] {
  const gestes: Op[] = [];
  let p = p0;
  if (!titres) {
    // Une ligne libre au-dessus reçoit les titres ; sinon, on en ajoute une.
    const libre = p.l1 > 0 && !Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => pleine(f, p.l1 - 1, p.c1 + i)).some(Boolean);
    if (libre) p = { ...p, l1: p.l1 - 1 };
    else {
      gestes.push({ o: "dec", f: f.id, axe: "l", a: p.l1, n: 1, nu: true });
      p = { ...p, l2: p.l2 + 1 };
    }
  }
  const noms = nomsLus(f, p0, titres);
  gestes.push(...(titres ? poserTitres(f, p.l1, p.c1, noms) : [{ o: "cel" as const, f: f.id, d: noms.map((n, i): [number, number, Contenu] => [p.l1, p.c1 + i, { v: n }]) }]));
  // Un filtre posé sur ces mêmes titres devient celui du tableau ; ailleurs, il reste.
  const x = f.filtre && seCroisent(f.filtre.plage, p) ? f.filtre : null;
  const reprend = x && x.plage.l1 === p.l1 && x.plage.c1 === p.c1 && x.plage.c2 === p.c2;
  const t: TableauNomme = { nom: nomTableau(cl, nom), plage: p, colonnes: noms.map((n) => ({ nom: n })), titres: true, totaux: total, filtre: reprend ? x.criteres.filter(() => !total || x.plage.l2 < p.l2) : [], style: STYLE_DEFAUT, lignesAlternees: true };
  // Des lignes insérées juste avant décalent les autres tableaux : on laisse l'insertion le faire, puis on ajoute le nôtre.
  const autres = gestes[0]?.o === "dec" ? f.tableaux.map((y) => (y.plage.l1 >= p0.l1 ? { ...y, plage: { ...y.plage, l1: y.plage.l1 + 1, l2: y.plage.l2 + 1 } } : y)) : f.tableaux;
  gestes.push({ o: "prop", f: f.id, v: { tableaux: [...autres, t], ...(x ? { filtre: null } : {}) } });
  // Un total déjà écrit sous les données entre dans le tableau : ses formules couvriront les lignes à venir.
  if (total) {
    const d: [number, number, Contenu][] = [];
    noms.forEach((n, i) => {
      const c = p.c1 + i;
      const y = f.cel.get(cle(p.l2, c));
      const m = /^(SUM|AVERAGE|COUNTA|MIN|MAX)\(([A-Z]+\d+:[A-Z]+\d+)\)$/.exec(y?.f?.replace(/\$/g, "") ?? "");
      const g = m && { SUM: "sum", AVERAGE: "average", COUNTA: "count", MIN: "min", MAX: "max" }[m[1]];
      if (g && m[2] === ecrirePlage({ l1: p.l1 + 1, l2: p.l2 - 1, c1: c, c2: c })) d.push([p.l2, c, { f: formuleTotal(g, n), v: y!.v }]);
    });
    if (d.length) gestes.push({ o: "cel", f: f.id, d });
  }
  return gestes;
}
/** §CLASSEUR-TABLEAU-PROPOSER — Un titre et des valeurs en dessous, autour de cette case, et pas encore de tableau ? */
export function proposerTableau(f: Feuille, l: number, c: number): Plage | null {
  if (!pleine(f, l, c) || tableauEn(f, l, c)) return null;
  const p = sansTotal(f, region(f, l, c));
  if (p.l2 - p.l1 < 2 || p.c2 - p.c1 > 199 || !dansPlage(p, l, c) || refusTableau(f, p) || !aDesTitres(f, p)) return null;
  // Tous les titres sont là : un trou en haut veut souvent dire que la première ligne est autre chose.
  for (let j = p.c1; j <= p.c2; j++) if (!pleine(f, p.l1, j)) return null;
  // Une seule colonne de textes ne prouve pas que le premier est un titre.
  if (p.c1 === p.c2 && typeof valeurDe(f, p.l1 + 1, p.c1) === "string" && !f.cel.get(cle(p.l1, p.c1))?.s) return null;
  return p;
}
/** Il redevient une plage ordinaire : valeurs, formules (en adresses) et couleurs restent. */
export function defaireTableau(cl: Classeur, f: Feuille, t: TableauNomme, enAdresses: (ref: string, ici: Feuille, l: number, c: number) => string): Op[] {
  const r: Op[] = [];
  for (const g of cl.feuilles) {
    const d: [number, number, Contenu][] = [];
    for (const [k, x] of g.cel) {
      if (x.f === undefined || !/\[/.test(x.f)) continue;
      const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
      const js = jetons(x.f);
      const cite = (j: (typeof js)[number]) => j.g === "tableau" && (j.t.startsWith("[") ? g === f && dansPlage(t.plage, l, c) : bas(j.t.slice(0, j.t.indexOf("["))) === bas(t.nom));
      if (js.some(cite)) d.push([l, c, { v: x.v, f: js.map((j) => (cite(j) ? enAdresses(j.t, g, l, c) : j.t)).join(""), lien: x.lien, mat: x.mat }]);
    }
    if (d.length) r.push({ o: "cel", f: g.id, d });
  }
  const s: [number, number, Style | null][] = [];
  for (let l = t.plage.l1; l <= t.plage.l2; l++) for (let c = t.plage.c1; c <= t.plage.c2; c++) {
    const a = allureTableau([t], l, c);
    if (a && Object.keys(a).length) s.push([l, c, habiller(a, f.cel.get(cle(l, c))?.s) ?? null]);
  }
  if (s.length) r.push({ o: "stys", f: f.id, d: s });
  return [...r, { o: "prop", f: f.id, v: { tableaux: f.tableaux.filter((x) => x !== t) } }];
}

// ————— S'étendre
/** Une seule colonne d'une plage de règles qui descend jusqu'au bas du tableau descend avec lui. */
function regles(f: Feuille, t: TableauNomme, n: number): Reglages {
  const b = corps(t);
  const suivre = (ps: Plage[]) => ps.map((p) => (p.l2 === b.l2 && p.c1 >= b.c1 && p.c2 <= b.c2 ? { ...p, l2: p.l2 + n } : p));
  const change = (ps: Plage[]) => suivre(ps).some((p, i) => p !== ps[i]);
  return {
    ...(f.valid.some((v) => change(v.plages)) ? { valid: f.valid.map((v) => ({ ...v, plages: suivre(v.plages) })) } : {}),
    ...(f.mfc.some((m) => change(m.plages)) ? { mfc: f.mfc.map((m) => ({ ...m, plages: suivre(m.plages) })) } : {}),
  };
}
/** La formule que répète toute une colonne, écrite pour la ligne qui suit le corps ; undefined s'il n'y en a pas. */
export function formuleColonne(f: Feuille, t: TableauNomme, c: number): string | undefined {
  const b = corps(t);
  const x = f.cel.get(cle(b.l2, c));
  if (x?.f === undefined || x.mat) return undefined;
  if (b.l2 > b.l1 && f.cel.get(cle(b.l2 - 1, c))?.f !== recopier(x.f, -1, 0)) return undefined;
  return recopier(x.f, 1, 0);
}
/** Les `n` lignes sous le corps entrent dans le tableau : allures, formules répétées, listes et cases à cocher. `garder` : ce qui vient d'y être écrit. */
export function ajouterLignes(f: Feuille, t: TableauNomme, n: number, garder = true): Op[] {
  const b = corps(t);
  const sty: [number, number, Style | null][] = [];
  const cel: [number, number, Contenu][] = [];
  for (let c = b.c1; c <= b.c2; c++) {
    const s = f.cel.get(cle(b.l2, c))?.s;
    const formule = formuleColonne(f, t, c);
    for (let i = 1; i <= n; i++) {
      const x = garder ? f.cel.get(cle(b.l2 + i, c)) : undefined;
      if (s && !x?.s) sty.push([b.l2 + i, c, s]);
      if (formule !== undefined && !(x && (x.v !== undefined || x.f !== undefined))) cel.push([b.l2 + i, c, { f: recopier(formule, i - 1, 0), v: null }]);
    }
  }
  const agrandi = { ...t, plage: { ...t.plage, l2: t.plage.l2 + (t.totaux ? 0 : n) } };
  return [
    ...(sty.length ? [{ o: "stys" as const, f: f.id, d: sty }] : []),
    { o: "prop", f: f.id, v: { ...regles(f, t, n), ...(t.totaux ? {} : { tableaux: f.tableaux.map((x) => (x === t ? agrandi : x)) }) } },
    ...(cel.length ? [{ o: "cel" as const, f: f.id, d: cel }] : []),
  ];
}
/** Ce qu'on s'apprête à écrire touche-t-il un tableau par le bas ou par la droite, là où c'est libre ? À demander avant d'écrire. */
export function accroche(f: Feuille, p: Plage): { nom: string; sens: "bas" | "droite" } | null {
  for (const t of f.tableaux) {
    const q = t.plage;
    const libre = (z: Plage) => {
      if (f.tableaux.some((x) => x !== t && seCroisent(x.plage, z)) || f.fusions.some((x) => seCroisent(x, z))) return false;
      for (let l = z.l1; l <= z.l2; l++) for (let c = z.c1; c <= z.c2; c++) if (pleine(f, l, c)) return false;
      return true;
    };
    if (!t.totaux && p.l1 === q.l2 + 1 && p.c1 >= q.c1 && p.c2 <= q.c2 && p.l2 - p.l1 < 20000 && libre({ ...q, l1: p.l1, l2: p.l2 })) return { nom: t.nom, sens: "bas" };
    if (t.titres && p.c1 === q.c2 + 1 && p.l1 >= q.l1 && p.l2 <= q.l2 && p.c2 - p.c1 < 200 && libre({ ...q, c1: p.c1, c2: p.c2 })) return { nom: t.nom, sens: "droite" };
  }
  return null;
}
/** Une fois l'écriture faite, le tableau l'absorbe. */
export function agrandir(f: Feuille, a: { nom: string; sens: "bas" | "droite" }, p: Plage): Op[] {
  const t = f.tableaux.find((x) => x.nom === a.nom);
  if (!t) return [];
  if (a.sens === "bas") return ajouterLignes(f, t, p.l2 - p.l1 + 1);
  const pris = new Set(t.colonnes.map((x) => bas(x.nom)));
  const neuves = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => {
    const lu = titreLu(f, t.plage.l1, p.c1 + i);
    return { nom: lu.trim() ? unique(lu, pris) : sansNom(pris) };
  });
  return [...poserTitres(f, t.plage.l1, p.c1, neuves.map((x) => x.nom)), changer(f, t, { plage: { ...t.plage, c2: p.c2 }, colonnes: [...t.colonnes, ...neuves] })];
}
/** Une formule tapée dans une colonne vide (ou qui remplace la formule commune) se recopie dans toute la colonne. À demander avant d'écrire. */
export function colonneAPropager(f: Feuille, l: number, c: number): string | null {
  const t = tableauEn(f, l, c);
  if (!t) return null;
  const b = corps(t);
  if (l < b.l1 || l > b.l2 || b.l1 === b.l2) return null;
  const ici = f.cel.get(cle(l, c));
  const commune = ici?.f;
  for (let i = b.l1; i <= b.l2; i++) {
    if (i === l) continue;
    const x = f.cel.get(cle(i, c));
    if (commune === undefined ? pleine(f, i, c) : x?.f !== recopier(commune, i - l, 0)) return null;
  }
  return commune === undefined && ici?.v !== undefined && ici.v !== null && ici.v !== "" ? null : t.nom;
}
export function propager(f: Feuille, nom: string, l: number, c: number): Op[] {
  const t = f.tableaux.find((x) => x.nom === nom);
  const x = f.cel.get(cle(l, c));
  if (!t || x?.f === undefined || x.mat) return [];
  const b = corps(t);
  const d: [number, number, Contenu][] = [];
  for (let i = b.l1; i <= b.l2; i++) if (i !== l) d.push([i, c, { f: recopier(x.f, i - l, 0), v: null, ...(x.s?.fmt && !f.cel.get(cle(i, c))?.s?.fmt ? { s: { fmt: x.s.fmt } } : {}) }]);
  const rang = c - t.plage.c1;
  // Excel garde la formule d'une colonne à part, sans adresse de case : on ne la lui confie que si elle n'en a pas.
  const sansAdresse = !jetons(x.f).some((j) => j.g === "ref");
  return [{ o: "cel", f: f.id, d }, changer(f, t, { colonnes: t.colonnes.map((y, i) => (i === rang ? { ...y, formule: sansAdresse ? x.f : undefined } : y)) })];
}

// ————— Total
export const TOTAUX: [string, string, number][] = [["sum", "Somme", 109], ["average", "Moyenne", 101], ["count", "Nombre de cases remplies", 103], ["min", "Le plus petit", 105], ["max", "Le plus grand", 104]];
const formuleTotal = (g: string, colonne: string) => `SUBTOTAL(${TOTAUX.find((x) => x[0] === g)![2]},[${proteger(colonne)}])`;
/** Le calcul que porte la ligne de total sous une colonne, d'après sa case. */
export function totalDe(f: Feuille, t: TableauNomme, i: number): string | null {
  const x = f.cel.get(cle(t.plage.l2, t.plage.c1 + i));
  return x?.f === undefined ? null : (TOTAUX.find(([g]) => formuleTotal(g, t.colonnes[i].nom) === x.f!.replace(`${t.nom}[`, "["))?.[0] ?? "autre");
}
/** Ajoute (ou retire) la ligne de total. Les nombres sont additionnés, sauf si leur colonne a déjà l'air d'un taux. */
export function basculerTotaux(f: Feuille, t: TableauNomme): Op[] {
  const p = t.plage;
  if (t.totaux) {
    const vides = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i): [number, number, Cellule | null] => [p.l2, p.c1 + i, null]);
    return [{ o: "pos", f: f.id, d: vides }, changer(f, t, { totaux: false, plage: { ...p, l2: p.l2 - 1 }, colonnes: t.colonnes.map((x) => ({ nom: x.nom, formule: x.formule, ...(x.champ ? { champ: x.champ } : {}) })) })];
  }
  const l = p.l2 + 1;
  const occupee = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => pleine(f, l, p.c1 + i)).some(Boolean) || f.tableaux.some((x) => x !== t && seCroisent(x.plage, { ...p, l1: l, l2: l }));
  const b = corps(t);
  let mot = false;
  const d: [number, number, Contenu][] = [];
  const colonnes = t.colonnes.map((x, i) => {
    const c = p.c1 + i;
    let nombres = 0;
    let autres = 0;
    for (let k = b.l1; k <= Math.min(b.l2, b.l1 + 500); k++) {
      const v = valeurDe(f, k, c);
      if (typeof v === "number") nombres++;
      else if (v !== null && v !== "") autres++;
    }
    const s = f.cel.get(cle(b.l1, c))?.s;
    const date = s?.fmt && /[dmy]{2}/i.test(s.fmt.replace(/"[^"]*"/g, ""));
    if (nombres && !autres && !date && i > 0) {
      const g = /%/.test(s?.fmt ?? "") || /\b(par|taux|moyen|moyenne|ratio)\b/i.test(x.nom) ? "average" : "sum";
      d.push([l, c, { f: formuleTotal(g, x.nom), v: null, ...(s?.fmt ? { s: { fmt: s.fmt } } : {}) }]);
      return x;
    }
    if (!mot) {
      mot = true;
      d.push([l, c, { v: "Total" }]);
    }
    return x;
  });
  const suivants = occupee ? f.tableaux.map((x) => (x.plage.l1 >= l ? { ...x, plage: { ...x.plage, l1: x.plage.l1 + 1, l2: x.plage.l2 + 1 } } : x)) : f.tableaux;
  return [
    ...(occupee ? [{ o: "dec" as const, f: f.id, axe: "l" as const, a: l, n: 1, nu: true as const }] : []),
    { o: "prop", f: f.id, v: { tableaux: suivants.map((x, i) => (f.tableaux[i] === t ? { ...t, totaux: true, plage: { ...p, l2: l }, colonnes } : x)) } },
    { o: "cel", f: f.id, d },
  ];
}
export function choisirTotal(f: Feuille, t: TableauNomme, i: number, g: string | null): Op[] {
  const fmt = f.cel.get(cle(corps(t).l1, t.plage.c1 + i))?.s?.fmt;
  return [{ o: "cel", f: f.id, d: [[t.plage.l2, t.plage.c1 + i, g ? { f: formuleTotal(g, t.colonnes[i].nom), v: null, ...(fmt && g !== "count" ? { s: { fmt } } : {}) } : null]] }];
}
/** Ce qu'Excel veut savoir de la ligne de total, lu dans ses cases : le fichier ne peut pas se contredire. */
export function pourFichier(f: Feuille, t: TableauNomme): TableauNomme {
  const noms = t.titres ? nomsLus(f, t.plage, true) : t.colonnes.map((x) => x.nom);
  return {
    ...t,
    colonnes: t.colonnes.map((x, i) => {
      const y: TableauNomme["colonnes"][number] = { nom: noms[i] ?? x.nom, formule: x.formule };
      if (!t.totaux) return y;
      const z = f.cel.get(cle(t.plage.l2, t.plage.c1 + i));
      const g = totalDe(f, t, i);
      if (g && g !== "autre") y.total = g === "count" ? "count" : g;
      else if (z?.f !== undefined) (y.total = "custom"), (y.totalFormule = z.f);
      else if (typeof z?.v === "string" && z.v) y.totalTexte = z.v;
      return y;
    }),
  };
}

// ————— Déplacer une colonne
/** Pourquoi ces colonnes ne peuvent pas changer de place, ou "". */
export function refusColonnes(f: Feuille, z: Plage): string {
  if (f.fusions.some((x) => seCroisent(x, z) && (x.c1 !== x.c2 || !contient(z, x)))) return "Des cases fusionnées sur plusieurs colonnes s'y trouvent : annulez la fusion d'abord.";
  if (f.tableaux.some((t) => seCroisent(t.plage, z) && !contient(z, t.plage) && !(z.c1 >= t.plage.c1 && z.c2 <= t.plage.c2))) return "Une colonne ne peut pas entrer dans un tableau ni en sortir de cette façon : coupez-la puis collez-la.";
  for (const [k, x] of f.cel) if (x.mat && x.mat[1] > 1 && seCroisent(z, { l1: Math.floor(k / COLONNES_MAX), c1: k % COLONNES_MAX, l2: Math.floor(k / COLONNES_MAX) + x.mat[0] - 1, c2: (k % COLONNES_MAX) + x.mat[1] - 1 })) return "Une formule y remplit plusieurs colonnes : elle ne peut pas être coupée en deux.";
  return "";
}
/** Le tableau dont ces deux colonnes font partie, vu de la ligne `l` : on n'y déplace que lui. */
export function tableauDeColonnes(f: Feuille, a: number, b: number, l: number): TableauNomme | undefined {
  const ts = f.tableaux.filter((t) => [a, b].every((c) => c >= t.plage.c1 && c <= t.plage.c2));
  return ts.find((t) => l >= t.plage.l1 && l <= t.plage.l2) ?? (ts.length === 1 ? ts[0] : undefined);
}
/**
 * §CLASSEUR-TABLEAU-COLONNES — La colonne `de` prend la place `vers` ; celles d'entre les deux se décalent. Formules,
 * largeurs, listes déroulantes et couleurs automatiques suivent. `t` : seulement dans ce tableau ; sinon, toute la hauteur.
 */
export function deplacerColonne(cl: Classeur, f: Feuille, de: number, vers: number, t?: TableauNomme): Op[] {
  const e = etendueDessinee(f);
  if (de === vers || (!e && !t)) return [];
  const z: Plage = { l1: t ? t.plage.l1 : 0, l2: t ? t.plage.l2 : e!.l2, c1: Math.min(de, vers), c2: Math.max(de, vers) };
  const sens = vers > de ? -1 : 1;
  const place = (c: number) => (c === de ? vers : c >= z.c1 && c <= z.c2 ? c + sens : c);
  let loin = Math.max(e?.c2 ?? 0, z.c2, ...f.tableaux.map((x) => x.plage.c2)) + 3;
  for (const x of [...f.cols.keys()]) if (x >= loin && x < 2000) loin = x + 1;
  if (loin >= COLONNES_MAX) return [];
  const col = (c: number): Plage => ({ l1: z.l1, l2: z.l2, c1: c, c2: c });
  const gestes: Op[] = [
    { o: "dep", f: f.id, p: col(de), f2: f.id, l: z.l1, c: loin },
    { o: "dep", f: f.id, p: { ...z, c1: vers > de ? de + 1 : vers, c2: vers > de ? vers : de - 1 }, f2: f.id, l: z.l1, c: vers > de ? de : vers + 1 },
    { o: "dep", f: f.id, p: col(loin), f2: f.id, l: z.l1, c: vers },
  ];
  // Les règles posées sur ces colonnes les suivent.
  const suivre = (ps: Plage[]) => ps.flatMap((p) => {
    if (!seCroisent(p, z) || (p.c1 <= z.c1 && p.c2 >= z.c2)) return [p];
    const r: Plage[] = [];
    for (let c = p.c1; c <= Math.min(p.c2, p.c1 + 500); c++) {
      const q = { ...p, c1: c, c2: c };
      if (c < z.c1 || c > z.c2) r.push(q);
      else {
        if (p.l1 < z.l1) r.push({ ...q, l2: z.l1 - 1 });
        r.push({ l1: Math.max(p.l1, z.l1), l2: t ? Math.min(p.l2, z.l2) : p.l2, c1: place(c), c2: place(c) });
        if (t && p.l2 > z.l2) r.push({ ...q, l1: z.l2 + 1 });
      }
    }
    return recoudre(r);
  });
  const v: Reglages = {};
  const touche = (ps: Plage[]) => ps.some((p) => seCroisent(p, z));
  if (f.valid.some((x) => touche(x.plages))) v.valid = f.valid.map((x) => ({ ...x, plages: suivre(x.plages) }));
  if (f.mfc.some((x) => touche(x.plages))) v.mfc = f.mfc.map((x) => ({ ...x, plages: suivre(x.plages) }));
  const criteres = (xs: CritereFiltre[], c0: number) => xs.map((x) => ({ ...x, c: place(c0 + x.c) - c0 })).sort((a, b) => a.c - b.c);
  if (f.tableaux.some((x) => seCroisent(x.plage, z)))
    v.tableaux = f.tableaux.map((x) => {
      if (!seCroisent(x.plage, z)) return x;
      const colonnes = [...x.colonnes];
      x.colonnes.forEach((y, i) => (colonnes[place(x.plage.c1 + i) - x.plage.c1] = y));
      return { ...x, colonnes, filtre: x.filtre && criteres(x.filtre, x.plage.c1) };
    });
  if (f.filtre && seCroisent(f.filtre.plage, z) && z.c1 >= f.filtre.plage.c1 && z.c2 <= f.filtre.plage.c2) v.filtre = { ...f.filtre, criteres: criteres(f.filtre.criteres, f.filtre.plage.c1) };
  if (f.rabats?.some((r) => r.c1 <= z.c2 && r.c2 >= z.c1))
    v.rabats = f.rabats.map((r) => {
      const dedans = (c: number) => c >= r.c1 && c <= r.c2;
      // Une colonne qui arrive au milieu d'un rabat y entre ; celle qui en sort le quitte.
      if (dedans(de) && (dedans(vers) || r.c1 === r.c2)) return r.c1 === r.c2 ? { ...r, c1: vers, c2: vers } : r;
      const rangs = Array.from({ length: r.c2 - r.c1 + 1 }, (_, i) => r.c1 + i).filter((c) => c !== de).map(place);
      return { ...r, c1: Math.min(...rangs), c2: Math.max(...rangs) };
    });
  if (f.graphiques?.length) v.graphiques = deplacerColonnes(f.graphiques, z, place);
  if (f.vues?.length) v.vues = deplacerDansVues(f.vues, z, place);
  if (Object.keys(v).length) gestes.push({ o: "prop", f: f.id, v });
  // Une largeur appartient à la colonne : elle voyage si rien d'autre que ce qui bouge n'occupe ces colonnes.
  const dims: [number, Dim | null][] = [];
  for (let c = z.c1; c <= z.c2; c++) {
    const x = f.cols.get(c) ?? null;
    if (JSON.stringify(x) !== JSON.stringify(f.cols.get(place(c)) ?? null)) dims.push([place(c), x]);
  }
  if (dims.length) gestes.push({ o: "dims", f: f.id, axe: "c", d: dims });
  // « D:D » désigne la colonne entière : elle doit suivre, elle aussi.
  if (!t)
    for (const g of cl.feuilles) {
      const d: [number, number, Contenu][] = [];
      for (const [k, x] of g.cel) {
        if (x.f === undefined) continue;
        let change = false;
        const js = jetons(x.f).map((j) => {
          const c = j.g === "ref" && j.b1!.l === null ? j.b1!.c : null;
          if (c === null || (j.feuille ?? g.nom).toLowerCase() !== f.nom.toLowerCase() || (j.b2 ?? j.b1!).c !== c || place(c) === c) return j;
          change = true;
          return { ...j, b1: { ...j.b1!, c: place(c) }, b2: j.b2 && { ...j.b2, c: place(c) } };
        });
        if (!change) continue;
        const [l, c] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
        d.push([l, g === f && l <= z.l2 ? place(c) : c, { v: x.v, f: recoller(js), lien: x.lien, mat: x.mat }]);
      }
      if (d.length) gestes.push({ o: "cel", f: g.id, d });
    }
  return gestes;
}
/** Des colonnes voisines de même hauteur ne font qu'une plage. */
function recoudre(ps: Plage[]): Plage[] {
  const r: Plage[] = [];
  for (const p of [...ps].sort((a, b) => a.l1 - b.l1 || a.l2 - b.l2 || a.c1 - b.c1)) {
    const d = r[r.length - 1];
    if (d && d.l1 === p.l1 && d.l2 === p.l2 && d.c2 === p.c1 - 1) r[r.length - 1] = { ...d, c2: p.c2 };
    else r.push(p);
  }
  return r;
}
/** Les noms de colonnes à montrer à la place de A, B, C : ceux du tableau qui passe sous la ligne `l`, ses titres étant sortis de l'écran. */
export function titresAuDessus(f: Feuille, l: number, fige: number): Map<number, { t: TableauNomme; nom: string }> {
  const r = new Map<number, { t: TableauNomme; nom: string }>();
  for (const t of f.tableaux) {
    if (!t.titres || t.plage.l1 >= l || t.plage.l1 < fige || l > t.plage.l2) continue;
    t.colonnes.forEach((x, i) => r.set(t.plage.c1 + i, { t, nom: x.nom.replace(/\s+/g, " ") }));
  }
  return r;
}
/** §CLASSEUR-TABLEAU-LIGNES — La plus longue ligne d'un titre, une fois renvoyé à la ligne dans cette largeur. */
export function plusLongueLigne(texte: string, renvoi: boolean, place: number, mesurer: (t: string) => number): number {
  let max = 0;
  for (const ligne of texte.split("\n")) {
    let en = "";
    for (const mot of renvoi ? ligne.split(/\s+/) : [ligne]) {
      const suite = en ? `${en} ${mot}` : mot;
      if (en && mesurer(suite) > place) (max = Math.max(max, mesurer(en))), (en = mot);
      else en = suite;
    }
    max = Math.max(max, mesurer(en));
  }
  return max;
}
