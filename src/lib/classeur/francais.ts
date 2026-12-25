/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-FRANCAIS — Version 0.116.0 : « = moyenne CM2 si commune = Dreux », compris et réécrit en vraie formule.
 * Aucune intelligence artificielle : quelques tournures, et les titres des colonnes du classeur. Ce qui est compris
 * est dit avant d'être écrit, et rien n'est deviné : une colonne ou une valeur introuvable ne donne pas de formule.
 *
 * CM2, CE1 ou GS4 sont aussi des adresses de cases. Après un mot de calcul (« moyenne CM2 »), c'est la colonne ;
 * dans « =CM2/CE1 », la formule garde son sens d'adresses, et la lecture par colonnes est seulement proposée.
 */
import { jetons } from "./jetons";
import { Classeur, Feuille, Valeur } from "./modele";
import { ecrirePointee } from "./guide";
import { aDesTitres, region, sansTotal, valeurDe } from "./parcourir";
import { COLONNES_MAX, dansPlage, Plage } from "./refs";
import { lireDate, lireNombre } from "./saisie";
import { corps } from "./tableaux";

export interface Comprise {
  /** La formule, en français, prête à être écrite. */
  formule: string;
  /** Ce qui a été compris, en une phrase. */
  phrase: string;
  /** Un morceau à compléter (un nom de colonne) : le curseur se place là, la saisie continue. */
  curseur?: number;
}
export interface Lecture {
  liste: Comprise[];
  /** Ce qui est tapé n'a pas d'autre sens : Entrée peut prendre la proposition. */
  seule: boolean;
  /** Des mots reconnus, mais une colonne introuvable : de quoi s'en sortir. */
  manque?: string;
}

/** Sans accents ni majuscules, à longueur égale : les positions restent celles du texte tapé. */
const nu = (t: string) => t.normalize("NFC").replace(/[\u2019\u02bc]/g, "'").replace(/\s/g, " ").replace(/\p{L}/gu, (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()[0] ?? x);
interface Mot {
  t: string;
  de: number;
  a: number;
}
const VIDES = new Set(["de", "des", "du", "d", "la", "le", "les", "l", "colonne", "un", "une"]);
const mots = (t: string): Mot[] => [...t.matchAll(/[\p{L}\d]+/gu)].map((m) => ({ t: m[0], de: m.index, a: m.index + m[0].length }));
const racine = (t: string) => (t.length > 3 && !/\d/.test(t) ? t.replace(/[sx]$/, "") : t);
const LIAISONS = /^(?:,?\s*)(?:si|ou|quand|lorsque|pour|avec|dont|a|au|aux|dans|en|sur)\s+/;

/** Une colonne du classeur qu'on peut nommer. */
export interface Colonne {
  nom: string;
  mots: string[];
  f: Feuille;
  donnees: Plage;
  /** « le tableau Effectifs », ou « A1:F20 » pour des données ordinaires. */
  ou: string;
  /** Les colonnes voisines : celles où l'on cherche une condition. */
  groupe: number;
  proche: number;
}
export function colonnesDe(cl: Classeur, ici: Feuille, l: number, c: number): Colonne[] {
  const r: Colonne[] = [];
  let groupe = 0;
  const ajouter = (f: Feuille, donnees: Plage, noms: string[], ou: string, proche: number) => {
    groupe++;
    noms.forEach((nom, i) => {
      const m = mots(nu(nom)).map((x) => x.t);
      const utiles = m.filter((x) => !VIDES.has(x));
      if (m.length) r.push({ nom: nom.replace(/\s+/g, " ").trim(), mots: utiles.length ? utiles : m, f, donnees: { ...donnees, c1: donnees.c1 + i, c2: donnees.c1 + i }, ou, groupe, proche });
    });
  };
  for (const f of [ici, ...cl.feuilles.filter((x) => x !== ici && !x.etat)]) {
    for (const t of f.tableaux) if (corps(t).l2 >= corps(t).l1) ajouter(f, corps(t), t.colonnes.map((x) => x.nom), `le tableau « ${t.nom} »`, f !== ici ? 3 : dansPlage(t.plage, l, c) ? 0 : 1);
    if (f !== ici) continue;
    // Des données avec leurs titres, sans être un tableau : on les prend aussi, sur cette feuille.
    const vues: Plage[] = f.tableaux.map((t) => t.plage);
    let n = 0;
    for (const [k, x] of f.cel) {
      if (typeof x.v !== "string" || !x.v || x.f !== undefined || n >= 40) continue;
      const [i, j] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
      if (vues.some((p) => dansPlage(p, i, j))) continue;
      const p = region(f, i, j);
      vues.push(p);
      n++;
      const q = sansTotal(f, p);
      if (q.l2 <= q.l1 || q.c2 - q.c1 > 200 || !aDesTitres(f, q)) continue;
      const noms = Array.from({ length: q.c2 - q.c1 + 1 }, (_, d) => ((v) => (typeof v === "string" ? v : ""))(valeurDe(f, q.l1, q.c1 + d)));
      ajouter(f, { ...q, l1: q.l1 + 1 }, noms, "cette feuille", dansPlage(p, l, c) ? 0 : 2);
    }
  }
  return r;
}

/** Les colonnes que nomme le début de `t` : le nom entier d'abord (le plus long), sinon ses premières lettres. */
function lireColonne(t: string, cols: Colonne[]): { col: Colonne; a: number; exact: boolean }[] {
  const ms = mots(t);
  let debut = 0;
  while (debut < ms.length - 1 && VIDES.has(ms[debut].t)) debut++;
  const exacts: { col: Colonne; a: number; n: number; mot: boolean }[] = [];
  const partiels: { col: Colonne; a: number; n: number }[] = [];
  for (const col of cols) {
    let i = debut;
    let j = 0;
    let mot = true;
    for (; j < col.mots.length && i < ms.length; i++) {
      if (VIDES.has(ms[i].t) && ms[i].t !== col.mots[j]) continue;
      if (racine(ms[i].t) !== racine(col.mots[j])) break;
      if (ms[i].t !== col.mots[j]) mot = false;
      j++;
    }
    if (j === col.mots.length) exacts.push({ col, a: ms[i - 1].a, n: j, mot });
    else if (i < ms.length ? col.mots[j].startsWith(ms[i].t) && ms[i].t.length >= 2 : j > 0) partiels.push({ col, a: i < ms.length ? ms[i].a : ms[ms.length - 1].a, n: j + 1 });
  }
  if (exacts.length) {
    const n = Math.max(...exacts.map((x) => x.n));
    return exacts.filter((x) => x.n === n).sort((a, b) => a.col.proche - b.col.proche || Number(b.mot) - Number(a.mot)).map((x) => ({ col: x.col, a: x.a, exact: true }));
  }
  const n = Math.max(0, ...partiels.map((x) => x.n));
  return partiels.filter((x) => x.n === n).sort((a, b) => a.col.proche - b.col.proche).map((x) => ({ col: x.col, a: x.a, exact: false }));
}

// ————— Conditions
interface Condition {
  col: Colonne;
  critere: string;
  dite: string;
}
const COMPARER: [RegExp, string, string][] = [
  [/^(?:(?:est|sont) )?(?:superieure?s? ou egale?s? a |au moins |>=)\s*/, ">=", "au moins"],
  [/^(?:(?:est|sont) )?(?:inferieure?s? ou egale?s? a |au plus |<=)\s*/, "<=", "au plus"],
  [/^(?:(?:est|sont) )?(?:differente?s? de |<>)\s*|^(?:n'est pas|n'a pas|pas|autre que) /, "<>", "différent de"],
  [/^(?:(?:est|sont) )?(?:superieure?s? a |plus grande?s? que |plus de |>)\s*/, ">", "plus de"],
  [/^(?:(?:est|sont) )?(?:inferieure?s? a |plus petite?s? que |moins de |<)\s*/, "<", "moins de"],
  [/^(?:contient|contenant) /, "*", "contient"],
  [/^commen(?:ce|cant) par /, "^", "commence par"],
  [/^(?:(?:est|sont) )?(?:egale?s? a |=)\s*|^(?:est|sont|vaut) |^:\s*/, "=", "est"],
];
/** Les valeurs différentes d'une colonne, telles qu'elles sont écrites. */
function valeursDe(col: Colonne): Map<string, Valeur> {
  const r = new Map<string, Valeur>();
  for (let l = col.donnees.l1; l <= Math.min(col.donnees.l2, col.donnees.l1 + 5000); l++) {
    const v = valeurDe(col.f, l, col.donnees.c1);
    if (v !== null && v !== "" && typeof v !== "object") r.set(nu(String(v)).trim(), v);
  }
  return r;
}
const guillemets = (t: string) => `"${t.replace(/"/g, '""')}"`;
const nombreFr = (n: number) => String(n).replace(".", ",");
/** « ~ » protège les signes qui veulent dire « n'importe quoi » dans un critère. */
const proteger = (t: string) => t.replace(/[~*?]/g, "~$&");

/** Lit une condition ; plusieurs lectures quand la valeur n'est pas finie d'écrire (« commune = d »). */
function lireCondition(brut: string, cols: Colonne[]): Condition[] {
  const plein = nu(brut);
  const sans = LIAISONS.test(plein) ? plein.replace(LIAISONS, "") : plein.trimStart();
  const ici = brut.slice(plein.length - sans.length);
  const r: Condition[] = [];
  for (const x of lireColonne(sans, cols)) {
    const reste = sans.slice(x.a).trimStart();
    const texte = ici.slice(ici.length - reste.length);
    const op = COMPARER.find(([m]) => m.test(`${reste} `));
    // Une colonne à demi nommée ne compte que si une comparaison la suit : « à Lucé » n'est pas « Lu… ».
    if (!op && !x.exact) continue;
    const long = op ? Math.min(op[0].exec(`${reste} `)![0].length, reste.length) : 0;
    const v = texte.slice(long).trim().replace(/^["«]\s*|\s*["»]$/g, "");
    if (!v) continue;
    const signe = op?.[1] ?? "=";
    const connues = valeursDe(x.col);
    const chiffree = [...connues.values()].some((y) => typeof y === "number");
    const date = chiffree ? lireDate(v) : null;
    const nombre = date ?? (chiffree || /[<>]/.test(signe) ? lireNombre(v) : null);
    const dite = (y: string) => `${x.col.nom} ${op?.[2] ?? "est"} ${y}`;
    if (nombre && typeof nombre.v === "number" && !"*^".includes(signe)) {
      const n = nombre.v;
      const s = signe === "=" ? "" : signe;
      const d = date ? new Date((n - 25569) * 86400000) : null;
      const val = d ? `DATE(${d.getUTCFullYear()};${d.getUTCMonth() + 1};${d.getUTCDate()})` : nombreFr(n);
      r.push({ col: x.col, critere: s ? (d || !Number.isInteger(n) ? `"${s}"&${val}` : `"${s}${n}"`) : val, dite: dite(v) });
      continue;
    }
    if (/^[<>]=?$/.test(signe) && signe !== "<>") continue;
    if (signe === "*" || signe === "^") {
      r.push({ col: x.col, critere: guillemets(`${signe === "*" ? "*" : ""}${proteger(v)}*`), dite: dite(`« ${v} »`) });
      continue;
    }
    for (const y of proches(connues, v)) r.push({ col: x.col, critere: guillemets(`${signe === "<>" ? "<>" : ""}${proteger(y)}`), dite: dite(`« ${y} »`) });
  }
  if (r.length) return r;
  // « à Dreux » : la valeur seule suffit, si une colonne la contient.
  const seule = ici.trim().replace(/^["«]\s*|\s*["»]$/g, "");
  if (nu(seule).length < 2 || /^[\d\s,.]+$/.test(seule)) return r;
  for (const col of cols) for (const y of proches(valeursDe(col), seule).slice(0, 3)) r.push({ col, critere: guillemets(proteger(y)), dite: `${col.nom} est « ${y} »` });
  return r;
}
/** La valeur telle qu'elle est écrite dans la colonne ; à défaut, celles qui commencent ainsi. */
function proches(connues: Map<string, Valeur>, v: string): string[] {
  const k = nu(v).trim();
  const juste = connues.get(k);
  if (juste !== undefined) return typeof juste === "string" ? [juste] : [];
  return [...connues].filter(([x, y]) => typeof y === "string" && x.startsWith(k)).slice(0, 5).map(([, y]) => y as string);
}

// ————— Calculs
const CALCULS: { m: RegExp; f: string; si?: string; dit: string; feminin?: true }[] = [
  { m: /^(?:la )?(?:somme|total|additionner|addition|cumul)\b/, f: "SOMME", si: "SOMME.SI.ENS", dit: "La somme" },
  { m: /^(?:la )?(?:moyenne|moy)\b/, f: "MOYENNE", si: "MOYENNE.SI.ENS", dit: "La moyenne" },
  { m: /^(?:le )?(?:minimum|mini|min|plus petite?|plus faible)\b/, f: "MIN", si: "MIN.SI.ENS", dit: "Le plus petit nombre" },
  { m: /^(?:le )?(?:maximum|maxi|max|plus grande?|plus eleve)\b/, f: "MAX", si: "MAX.SI.ENS", dit: "Le plus grand nombre" },
  { m: /^(?:la )?mediane\b/, f: "MEDIANE", dit: "La médiane" },
  { m: /^(?:le )?(?:nombre|nb|combien|compter|compte)\b/, f: "NBVAL", si: "NB.SI.ENS", dit: "Le nombre" },
];
const MAX = 6;

/** §CLASSEUR-FRANCAIS-LIRE — Ce que veut dire ce texte ; null si ce n'est pas du français courant. */
export function comprendre(texte: string, curseur: number, cl: Classeur, ici: Feuille, l: number, c: number): Lecture | null {
  if (!texte.startsWith("=") || texte.length < 3 || texte.length > 300) return null;
  const crochet = completerColonne(texte, curseur, cl, ici, l, c);
  if (crochet) return crochet;
  if (/[()[\]!;{}]/.test(texte)) return null;
  const brut = texte.slice(1).trimStart();
  const t = nu(brut);
  const calcul = CALCULS.find((x) => x.m.test(t));
  const suite = calcul && t.slice(calcul.m.exec(t)![0].length);
  if (calcul && suite !== undefined) {
    if (!/^\s+\S/.test(suite)) return null;
    const cols = colonnesDe(cl, ici, l, c);
    const liste = calculer(calcul, brut.slice(brut.length - suite.length), cols, ici, l, c);
    if (liste.length) return { liste, seule: true };
    const proches = [...new Set(cols.filter((x) => x.proche <= 2).map((x) => x.nom))];
    return proches.length ? { liste, seule: true, manque: `Je ne retrouve pas « ${brut.slice(brut.length - suite.length).trim()} » dans vos titres : ${proches.slice(0, 8).join(", ")}${proches.length > 8 ? "…" : ""}.` } : null;
  }
  // « élèves / classes » : un calcul entre colonnes, sur la ligne où l'on est.
  if (!/[\p{L}]{2}/u.test(t) || !/[-+*/:]|\b(?:par|fois|plus|moins)\b/.test(t)) return null;
  const liste = ligne(brut, colonnesDe(cl, ici, l, c), ici, l, c);
  if (!liste.length) return null;
  const connus = new Set(cl.noms.map((n) => n.nom.toLowerCase()));
  let seule = true;
  try {
    // Rien que des adresses, des nombres et des noms connus : la formule a déjà un sens.
    seule = jetons(texte.slice(1), true).some((j) => (j.g === "nom" && !connus.has(j.t.toLowerCase())) || j.g === "inconnu") || / (?:par|fois|plus|moins|divise) /.test(t);
  } catch {
    /* illisible comme formule : seule lecture possible */
  }
  return { liste, seule };
}

function calculer(calcul: (typeof CALCULS)[number], brut: string, cols: Colonne[], ici: Feuille, l: number, c: number): Comprise[] {
  const t = nu(brut);
  const ref = (x: Colonne) => ecrirePointee(x.donnees, x.f, ici, { l, c });
  // Une formule dans la colonne qu'elle additionne se compterait elle-même.
  const boucle = (x: Colonne) => x.f === ici && dansPlage(x.donnees, l, c);
  const r: Comprise[] = [];
  const ajouter = (formule: string, phrase: string) => {
    if (r.length < MAX && !r.some((x) => x.formule === formule)) r.push({ formule, phrase });
  };
  const compte = calcul.f === "NBVAL";
  const combiner = (conds: Condition[][], fn: (x: Condition[]) => void, pris: Condition[] = []): void => {
    if (pris.length === conds.length) return fn(pris);
    for (const x of conds[pris.length].slice(0, 5)) if (!pris.length || x.col.groupe === pris[0].col.groupe) combiner(conds, fn, [...pris, x]);
  };
  const conditions = (reste: string, groupe: Colonne[]) => {
    const parts = reste.split(/\s+et\s+(?=\S)/i);
    // « Nogent et Dreux » : on ne coupe que si chaque morceau se comprend.
    const lues = parts.map((x) => lireCondition(x, groupe));
    return lues.every((x) => x.length) ? lues : [lireCondition(reste, groupe)];
  };
  const suffixe = (x: Condition[]) => `, pour les lignes où ${x.map((y) => y.dite).join(" et ")}`;
  const arguments_ = (x: Condition[]) => x.map((y) => `${ref(y.col)};${y.critere}`).join(";");
  for (const x of lireColonne(t, cols)) {
    if (boucle(x.col)) continue;
    const reste = brut.slice(x.a);
    const voisines = cols.filter((y) => y.groupe === x.col.groupe);
    const ou = ` dans ${x.col.ou}`;
    if (compte && /^\s*(?:differente?s?|distincte?s?|uniques?)\s*$/.test(nu(reste))) {
      ajouter(`=NBVAL(UNIQUE(${ref(x.col)}))`, `Le nombre de valeurs différentes de « ${x.col.nom} »${ou}`);
    } else if (!reste.trim()) {
      ajouter(`=${calcul.f}(${ref(x.col)})`, compte ? `Le nombre de cases remplies de « ${x.col.nom} »${ou}` : `${calcul.dit} de « ${x.col.nom} »${ou}`);
    } else if (calcul.si && x.exact) {
      combiner(conditions(reste, voisines), (k) => {
        if (k.some((y) => boucle(y.col))) return;
        if (compte) ajouter(`=NB.SI.ENS(${arguments_(k)})`, `Le nombre de lignes${suffixe(k).replace(", pour les lignes", "")}${ou}`);
        else ajouter(`=${calcul.si}(${ref(x.col)};${arguments_(k)})`, `${calcul.dit} de « ${x.col.nom} »${suffixe(k)}${ou}`);
      });
    }
  }
  if (r.length || !compte) return r;
  // « combien d'écoles à Dreux », « nombre si classes > 5 » : ce qu'on compte n'est pas forcément une colonne.
  const lie = /\s(?:si|où|ou|quand|pour|avec|dont|à|a|dans)\s/i.exec(brut);
  if (lie) for (const g of new Set(cols.map((x) => x.groupe))) {
    const voisines = cols.filter((y) => y.groupe === g);
    combiner(conditions(brut.slice(lie.index), voisines), (k) => {
      if (k.length && !k.some((y) => boucle(y.col))) ajouter(`=NB.SI.ENS(${arguments_(k)})`, `Le nombre de lignes où ${k.map((y) => y.dite).join(" et ")}, dans ${voisines[0].ou}`);
    });
  }
  return r;
}

const SIGNES: [RegExp, string, string][] = [
  [/^\s*(?:divises? par |par |\/|:)\s*/, "/", "divisé par"],
  [/^\s*(?:multiplies? par |fois |\*|x )\s*/, "*", "fois"],
  [/^\s*(?:plus |\+)\s*/, "+", "plus"],
  [/^\s*(?:moins |-)\s*/, "-", "moins"],
];
function ligne(brut: string, cols: Colonne[], ici: Feuille, l: number, c: number): Comprise[] {
  // Dans les données, ou juste à leur droite : c'est de cette ligne qu'il s'agit.
  const groupes = [...new Set(cols.filter((x) => x.f === ici && l >= x.donnees.l1 && l <= x.donnees.l2).map((x) => x.groupe))];
  for (const g of groupes) {
    const voisines = cols.filter((x) => x.groupe === g);
    let reste = brut;
    let formule = "=";
    let phrase = "";
    let nb = 0;
    let ok = true;
    for (let i = 0; ok; i++) {
      const t = nu(reste);
      const n = i ? /^\d+(?:[.,]\d+)?/.exec(t) : null;
      if (n) {
        formule += n[0].replace(".", ",");
        phrase += n[0].replace(".", ",");
        reste = reste.slice(n[0].length);
      } else {
        const x = lireColonne(t, voisines).find((y) => y.exact && !(y.col.donnees.c1 === c));
        if (!x || !/^\s*(?:(?:de|des|du|la|le|les|d'|l')\s*)*[\p{L}\d]/u.test(t)) ok = false;
        else {
          formule += ecrirePointee({ l1: l, l2: l, c1: x.col.donnees.c1, c2: x.col.donnees.c1 }, ici, ici, { l, c });
          phrase += `« ${x.col.nom} »`;
          reste = reste.slice(x.a);
          nb++;
        }
      }
      if (!ok || !reste.trim()) break;
      const s = SIGNES.find(([m]) => m.test(nu(reste)));
      if (!s) ok = false;
      else {
        formule += s[1];
        phrase += ` ${s[2]} `;
        reste = reste.slice(s[0].exec(nu(reste))![0].length);
        if (!reste) ok = false;
      }
    }
    if (ok && nb && /[-+*/]/.test(formule)) return [{ formule, phrase: `${phrase}, sur cette ligne` }];
  }
  return [];
}

/** « Effectifs[él » : les colonnes du tableau dont on vient d'ouvrir le crochet. */
function completerColonne(texte: string, curseur: number, cl: Classeur, ici: Feuille, l: number, c: number): Lecture | null {
  const m = /([\p{L}_][\p{L}\d_.]*)?\[(@?)([^[\]]*)$/u.exec(texte.slice(0, curseur));
  if (!m || /^[^\]]*\]/.test(texte.slice(curseur)) || (texte.slice(0, curseur).match(/"/g)?.length ?? 0) % 2) return null;
  const t = m[1] ? cl.feuilles.flatMap((f) => f.tableaux).find((x) => nu(x.nom) === nu(m[1])) : ici.tableaux.find((x) => dansPlage(x.plage, l, c));
  if (!t) return null;
  const debut = nu(m[3]);
  const avant = texte.slice(0, curseur - m[3].length);
  const liste = t.colonnes.filter((x) => nu(x.nom).includes(debut)).sort((a, b) => Number(nu(b.nom).startsWith(debut)) - Number(nu(a.nom).startsWith(debut))).slice(0, 10).map((x): Comprise => {
    const nom = x.nom.replace(/[[\]#']/g, "'$&");
    const mis = m[2] && /[^\p{L}\d_.]/u.test(nom) ? `[${nom}]]` : `${nom}]`;
    return { formule: avant + mis + texte.slice(curseur), phrase: x.nom.replace(/\s+/g, " "), curseur: avant.length + mis.length };
  });
  return liste.length ? { liste, seule: true } : null;
}
