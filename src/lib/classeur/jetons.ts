/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-JETONS — Version 0.110.0 : une formule découpée en jetons, et tout ce qui s'en déduit sans la
 * calculer : la traduire (français, fichier Excel, LibreOffice), la recopier plus bas, la suivre quand on
 * insère une ligne, renommer une feuille.
 *
 * Dans un classeur, une formule est gardée dans l'écriture commune des tableurs : sans le signe égal, noms
 * anglais, virgules entre les arguments, point décimal. Le français n'est qu'une façon de la montrer et de la
 * lire (§CLASSEUR-JETONS-FRANCAIS), et le fichier une façon de l'écrire (§CLASSEUR-JETONS-FICHIER).
 */
import { ANGLAIS, FRANCAIS, PREFIXE_FICHIER } from "./nomsFonctions";
import { colonne, COLONNES_MAX, Decalage, decalerIndice, decalerIntervalle, lettres, LIGNES_MAX, Plage } from "./refs";

export type GenreJeton = "texte" | "nombre" | "logique" | "erreur" | "ref" | "fonction" | "nom" | "tableau" | "op" | "sep" | "colMat" | "ligMat" | "(" | ")" | "{" | "}" | "esp" | "inconnu";

export interface Borne {
  /** null : une colonne entière (ligne absente) ou une ligne entière (colonne absente). */
  l: number | null;
  c: number | null;
  /** « $ » devant la ligne, devant la colonne. */
  lf: boolean;
  cf: boolean;
}

export interface Jeton {
  g: GenreJeton;
  /** Le jeton dans l'écriture commune. */
  t: string;
  /** Sa place dans le texte lu (utile pour le colorier). */
  de: number;
  a: number;
  /** Pour une référence : sa feuille (sans apostrophes) et ses bornes. */
  feuille?: string;
  b1?: Borne;
  b2?: Borne;
}

const REF = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d{0,6})(?![\p{L}\d_.(!\\])/u;
const COLS = /^(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\p{L}\d_.(!])/u;
const LIGS = /^(\$?)([1-9]\d{0,6}):(\$?)([1-9]\d{0,6})(?![\p{L}\d_.(!])/u;
const FEUILLE = /^(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\d_.]*))!/u;
const IDENT = /^[\p{L}_\\][\p{L}\d_.\\?]*/u;
const ERREURS = ["#N/A", "#REF!", "#VALUE!", "#NAME?", "#NUM!", "#DIV/0!", "#NULL!", "#SPILL!", "#CALC!", "#GETTING_DATA"];
const ERREURS_FR: Record<string, string> = { "#VALEUR!": "#VALUE!", "#NOM?": "#NAME?", "#NOMBRE!": "#NUM!", "#NUL!": "#NULL!", "#EPARS!": "#SPILL!", "#PROPAGATION!": "#SPILL!" };
const VERS_ERREUR_FR = new Map([["#VALUE!", "#VALEUR!"], ["#NAME?", "#NOM?"], ["#NUM!", "#NOMBRE!"], ["#NULL!", "#NUL!"], ["#SPILL!", "#PROPAGATION!"]]);
/** Une erreur telle qu'on la lit en français. */
export const erreurFr = (e: string) => VERS_ERREUR_FR.get(e) ?? e;

const SPECIAUX: [string, string][] = [["#All", "#Tout"], ["#Headers", "#En-têtes"], ["#Data", "#Données"], ["#Totals", "#Totaux"], ["#This Row", "#Cette ligne"]];

const dansFeuille = (l: number, c: number) => l >= 0 && l < LIGNES_MAX && c >= 0 && c < COLONNES_MAX;

/** Le crochet fermant d'une référence de tableau (« Table[[#Data],[Élèves]] »), l'apostrophe servant d'échappement. */
function finCrochets(f: string, i: number): number {
  let n = 0;
  for (; i < f.length; i++) {
    if (f[i] === "'") i++;
    else if (f[i] === "[") n++;
    else if (f[i] === "]" && --n === 0) return i + 1;
  }
  return -1;
}

/** Découpe une formule (sans son signe égal). `fr` : dans son écriture française. */
export function jetons(f: string, fr = false): Jeton[] {
  const r: Jeton[] = [];
  let i = 0;
  let accolades = 0;
  const pose = (g: GenreJeton, t: string, n: number, plus?: Partial<Jeton>) => {
    r.push({ g, t, de: i, a: i + n, ...plus });
    i += n;
  };
  while (i < f.length) {
    const reste = f.slice(i, i + 300);
    const x = f[i];
    if (/\s/.test(x)) {
      const n = /^\s+/.exec(f.slice(i))![0].length;
      pose("esp", f.slice(i, i + n), n);
      continue;
    }
    if (x === '"') {
      const m = /^"(?:[^"]|"")*"/.exec(f.slice(i));
      if (m) pose("texte", m[0], m[0].length);
      else pose("inconnu", f.slice(i), f.length - i);
      continue;
    }
    if (x === "#") {
      const haut = reste.toUpperCase();
      const e = [...ERREURS, ...Object.keys(ERREURS_FR)].find((k) => haut.startsWith(k));
      if (e) pose("erreur", ERREURS_FR[e] ?? e, e.length);
      else pose("op", "#", 1); // B2# : tout ce que B2 a rempli
      continue;
    }
    const mf = FEUILLE.exec(reste);
    const saut = mf ? mf[0].length : 0;
    const feuille = mf ? (mf[1] !== undefined ? mf[1].replace(/''/g, "'") : mf[2]) : undefined;
    const suite = saut ? reste.slice(saut) : reste;
    const cols = COLS.exec(suite);
    const ligs = !cols && LIGS.exec(suite);
    const m = !cols && !ligs && REF.exec(suite);
    if (cols && colonne(cols[2].toUpperCase()) < COLONNES_MAX && colonne(cols[4].toUpperCase()) < COLONNES_MAX) {
      const b1 = { l: null, c: colonne(cols[2].toUpperCase()), lf: false, cf: Boolean(cols[1]) };
      const b2 = { l: null, c: colonne(cols[4].toUpperCase()), lf: false, cf: Boolean(cols[3]) };
      pose("ref", "", saut + cols[0].length, { feuille, b1, b2 });
    } else if (ligs) {
      const b1 = { l: Number(ligs[2]) - 1, c: null, lf: Boolean(ligs[1]), cf: false };
      const b2 = { l: Number(ligs[4]) - 1, c: null, lf: Boolean(ligs[3]), cf: false };
      pose("ref", "", saut + ligs[0].length, { feuille, b1, b2 });
    } else if (m && dansFeuille(Number(m[4]) - 1, colonne(m[2].toUpperCase()))) {
      const borne = (k: RegExpExecArray): Borne => ({ l: Number(k[4]) - 1, c: colonne(k[2].toUpperCase()), lf: Boolean(k[3]), cf: Boolean(k[1]) });
      let n = m[0].length;
      let b2: Borne | undefined;
      const deux = /^\s*:\s*/.exec(suite.slice(n));
      const m2 = deux && REF.exec(suite.slice(n + deux[0].length));
      if (m2 && dansFeuille(Number(m2[4]) - 1, colonne(m2[2].toUpperCase()))) {
        b2 = borne(m2);
        n += deux[0].length + m2[0].length;
      }
      pose("ref", "", saut + n, { feuille, b1: borne(m), b2 });
    } else if (saut && /^#REF!/i.test(suite)) pose("erreur", "#REF!", saut + 5);
    else if (saut) pose("nom", (/^'/.test(reste) ? `'${feuille!.replace(/'/g, "''")}'` : feuille!) + "!" + (IDENT.exec(suite)?.[0] ?? ""), saut + (IDENT.exec(suite)?.[0].length ?? 0), { feuille });
    else if (/\d/.test(x) || (x === (fr ? "," : ".") && /\d/.test(f[i + 1] ?? ""))) {
      const n = (fr ? /^(?:\d+(?:,\d*)?|,\d+)(?:E[+-]?\d+)?/i : /^(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?/i).exec(reste)![0];
      pose("nombre", n.replace(",", ".").toUpperCase(), n.length);
    } else if (IDENT.test(reste)) {
      const id = IDENT.exec(reste)![0];
      const haut = id.toUpperCase();
      const apres = f.slice(i + id.length);
      if (/^\s*\(/.test(apres)) {
        const nu = haut.replace(/^(_XLFN\.|_XLWS\.|_XLUDF\.)+/, "");
        pose("fonction", fr ? ANGLAIS.get(sansAccents(nu)) ?? nu : nu, id.length);
      } else if (apres.startsWith("[")) {
        const fin = finCrochets(f, i + id.length);
        if (fin < 0) pose("inconnu", f.slice(i), f.length - i);
        else pose("tableau", id + specFr(f.slice(i + id.length, fin), fr), fin - i);
      } else if (haut === "TRUE" || haut === "FALSE" || (fr && (haut === "VRAI" || haut === "FAUX"))) pose("logique", haut === "VRAI" ? "TRUE" : haut === "FAUX" ? "FALSE" : haut, id.length);
      else pose("nom", id.replace(/^_xlpm\./i, ""), id.length);
    } else if (x === "[") {
      const fin = finCrochets(f, i);
      if (fin < 0) pose("inconnu", f.slice(i), f.length - i);
      else pose("tableau", specFr(f.slice(i, fin), fr), fin - i);
    } else if (x === "{" || x === "}") {
      accolades += x === "{" ? 1 : -1;
      pose(x, x, 1);
    } else if (x === "(" || x === ")") pose(x, x, 1);
    else if (accolades > 0 && (x === ";" || x === (fr ? "." : ",") || (fr && x === "\\"))) pose(x === ";" ? "ligMat" : "colMat", x === ";" ? ";" : ",", 1);
    else if (x === (fr ? ";" : ",")) pose("sep", ",", 1);
    else if (/^(<>|<=|>=)/.test(reste)) pose("op", reste.slice(0, 2), 2);
    else if ("+-*/^&=<>%:@".includes(x)) pose("op", x, 1);
    else pose("inconnu", x, 1);
  }
  for (const j of r) if (j.g === "ref") j.t = ecrireRef(j);
  return r;
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "");
const specFr = (t: string, fr: boolean) => (fr ? SPECIAUX.reduce((s, [en, f]) => s.replace(new RegExp(f, "gi"), en), t).replace(/;/g, ",") : t);
const versSpecFr = (t: string) => SPECIAUX.reduce((s, [en, f]) => s.replace(new RegExp(en, "gi"), f), t).replace(/\],\[/g, "];[");

/** Un nom de feuille dans une formule : entre apostrophes s'il le faut. */
export function nomDeFeuille(nom: string): string {
  const simple = /^[\p{L}_][\p{L}\d_.]*$/u.test(nom) && !/^(\$?[A-Za-z]{1,3}\$?\d{1,7}|[RrCc]\d*|TRUE|FALSE|VRAI|FAUX)$/i.test(nom);
  return simple ? nom : `'${nom.replace(/'/g, "''")}'`;
}

const ecrireBorne = (b: Borne) => (b.c === null ? "" : (b.cf ? "$" : "") + lettres(b.c)) + (b.l === null ? "" : (b.lf ? "$" : "") + (b.l + 1));
export function ecrireRef(j: Pick<Jeton, "feuille" | "b1" | "b2">): string {
  const f = j.feuille === undefined ? "" : `${nomDeFeuille(j.feuille)}!`;
  return f + ecrireBorne(j.b1!) + (j.b2 ? `:${ecrireBorne(j.b2)}` : "");
}

/** Recolle des jetons dans l'écriture commune. */
export const recoller = (js: Jeton[]) => js.map((j) => (j.g === "ref" ? ecrireRef(j) : j.t)).join("");

/** §CLASSEUR-JETONS-FRANCAIS — L'écriture commune → « =RECHERCHEX($B2;Effectifs!$A:$A) », et retour. */
export function versFrancais(f: string): string {
  const js = jetons(f);
  return `=${js
    .map((j) => {
      if (j.g === "fonction") return FRANCAIS.get(j.t) ?? j.t;
      if (j.g === "sep") return ";";
      if (j.g === "colMat") return ".";
      if (j.g === "nombre") return j.t.replace(".", ",");
      if (j.g === "logique") return j.t === "TRUE" ? "VRAI" : "FAUX";
      if (j.g === "erreur") return erreurFr(j.t);
      if (j.g === "tableau") return versSpecFr(j.t);
      return j.t;
    })
    .join("")}`;
}
/** Ce qu'une personne a tapé (« =SOMME(A1;B2) », noms anglais admis) → l'écriture commune, sans le signe égal. */
export function depuisFrancais(t: string): string {
  return recoller(jetons(t.replace(/^\s*[=+]/, ""), true)).trim();
}

/**
 * §CLASSEUR-JETONS-FICHIER — Dans un .xlsx, les fonctions arrivées après Excel 2007 portent un préfixe (sans
 * lui, la cellule affiche #NOM?), et les variables de LET et de LAMBDA aussi.
 */
export function versFichier(f: string): string {
  const js = jetons(f);
  if (!js.some((j) => (j.g === "fonction" && (PREFIXE_FICHIER.has(j.t) || j.t === "LET" || j.t === "LAMBDA")) || (j.g === "op" && (j.t === "#" || j.t === "@")))) return recoller(js);
  const variables = variablesDe(js);
  const r: string[] = [];
  js.forEach((j, i) => {
    if (j.g === "fonction" && variables.has(j.t)) r.push(`_xlpm.${j.t}`);
    else if (j.g === "fonction") r.push((PREFIXE_FICHIER.get(j.t) ?? "") + j.t);
    else if (j.g === "nom" && variables.has(j.t.toUpperCase())) r.push(`_xlpm.${j.t}`);
    else if (j.g === "op" && j.t === "#") r.push(`_xlfn.ANCHORARRAY(${r.pop() ?? ""})`);
    else if (j.g === "op" && j.t === "@" && js[i + 1]?.g === "ref") r.push("_xlfn.SINGLE(");
    else if (j.g === "ref" && js[i - 1]?.g === "op" && js[i - 1].t === "@") r.push(`${ecrireRef(j)})`);
    else if (j.g === "op" && j.t === "@") r.push("");
    else r.push(j.g === "ref" ? ecrireRef(j) : j.t);
  });
  return r.join("");
}

/** Les noms posés par LET(nom, …) et LAMBDA(nom, …), en capitales. */
function variablesDe(js: Jeton[]): Set<string> {
  const v = new Set<string>();
  const pile: { f: string; arg: number }[] = [];
  const utiles = js.filter((j) => j.g !== "esp");
  utiles.forEach((j, i) => {
    if (j.g === "(") pile.push({ f: utiles[i - 1]?.g === "fonction" ? utiles[i - 1].t : "", arg: 0 });
    else if (j.g === ")") pile.pop();
    else if (j.g === "sep" && pile.length) pile[pile.length - 1].arg++;
    const p = pile[pile.length - 1];
    if (j.g === "nom" && p && utiles[i + 1]?.g === "sep" && ((p.f === "LET" && p.arg % 2 === 0) || p.f === "LAMBDA")) v.add(j.t.toUpperCase());
  });
  return v;
}

/** L'écriture d'un fichier Excel → l'écriture commune (préfixes retirés, ANCHORARRAY(B2) → B2#). */
export function depuisFichier(f: string): string {
  const js = jetons(f);
  const r: Jeton[] = [];
  for (let i = 0; i < js.length; i++) {
    const j = js[i];
    if (j.g === "fonction" && (j.t === "ANCHORARRAY" || j.t === "SINGLE") && js[i + 1]?.g === "(") {
      let n = 0;
      let k = i + 1;
      for (; k < js.length; k++) {
        if (js[k].g === "(") n++;
        if (js[k].g === ")" && --n === 0) break;
      }
      const dedans = js.slice(i + 2, k);
      const op: Jeton = { g: "op", t: j.t === "SINGLE" ? "@" : "#", de: 0, a: 0 };
      r.push(...(j.t === "SINGLE" ? [op, ...dedans] : [...dedans, op]));
      i = k;
    } else r.push(j.g === "fonction" ? { ...j, t: j.t.replace(/^_XLPM\./, "") } : j);
  }
  return recoller(r);
}

/** La formule recopiée `dl` lignes plus bas et `dc` colonnes à droite : ce qui n'a pas de « $ » suit. */
export function recopier(f: string, dl: number, dc: number): string {
  if (!dl && !dc) return f;
  return recoller(
    jetons(f).map((j) => {
      if (j.g !== "ref") return j;
      const bouge = (b?: Borne) => b && { ...b, l: b.l === null || b.lf ? b.l : b.l + dl, c: b.c === null || b.cf ? b.c : b.c + dc };
      const b1 = bouge(j.b1)!;
      const b2 = bouge(j.b2);
      const hors = [b1, b2].some((b) => b && !dansFeuille(b.l ?? 0, b.c ?? 0));
      return hors ? { ...j, g: "erreur" as const, t: "#REF!" } : { ...j, b1, b2 };
    }),
  );
}

/**
 * La formule après une insertion ou une suppression dans la feuille `feuille` ; `ici` est la feuille où elle se
 * trouve (une référence sans feuille la désigne). Ce qui a été supprimé devient #REF!, comme dans Excel.
 */
export function suivreDecalage(f: string, d: Decalage, feuille: string, ici: string): string {
  if (!f.includes(feuille.replace(/'/g, "''")) && !memeNom(ici, feuille)) return f;
  let change = false;
  const js = jetons(f).map((j) => {
    if (j.g !== "ref" || !memeNom(j.feuille ?? ici, feuille)) return j;
    const k = d.axe;
    const max = k === "l" ? LIGNES_MAX : COLONNES_MAX;
    const i1 = j.b1![k];
    if (i1 === null) return j;
    if (!j.b2) {
      const n = decalerIndice(i1, d);
      if (n === i1) return j;
      change = true;
      return n < 0 || n >= max ? { ...j, g: "erreur" as const, t: "#REF!" } : { ...j, b1: { ...j.b1!, [k]: n } };
    }
    const i2 = j.b2[k]!;
    const r = decalerIntervalle(Math.min(i1, i2), Math.max(i1, i2), d, max);
    if (r && r[0] === Math.min(i1, i2) && r[1] === Math.max(i1, i2)) return j;
    change = true;
    if (!r) return { ...j, g: "erreur" as const, t: "#REF!" };
    return i1 <= i2 ? { ...j, b1: { ...j.b1!, [k]: r[0] }, b2: { ...j.b2, [k]: r[1] } } : { ...j, b1: { ...j.b1!, [k]: r[1] }, b2: { ...j.b2, [k]: r[0] } };
  });
  return change ? recoller(js) : f;
}

const memeNom = (a: string, b: string) => a === b || a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

/** Une feuille change de nom (`vers` null : elle est supprimée, ce qui la citait devient #REF!). */
export function suivreFeuille(f: string, de: string, vers: string | null): string {
  if (!f.toLocaleLowerCase("fr").includes(de.replace(/'/g, "''").toLocaleLowerCase("fr"))) return f;
  return recoller(
    jetons(f).map((j) => {
      if (j.feuille === undefined || !memeNom(j.feuille, de)) return j;
      if (vers === null) return { ...j, g: "erreur" as const, t: "#REF!" };
      if (j.g === "ref") return { ...j, feuille: vers };
      return { ...j, t: `${nomDeFeuille(vers)}!${j.t.slice(j.t.lastIndexOf("!") + 1)}` };
    }),
  );
}

/**
 * Des cases déplacées (couper-coller) de `src` vers `dst` : ce qui les désignait les suit. `ici` est la feuille où la
 * formule se trouvait, `la` celle où elle se trouve maintenant (différente si la formule fait partie du voyage).
 */
export function suivreDeplacement(f: string, src: { nom: string; p: Plage }, dst: { nom: string; l: number; c: number }, ici: string, la: string): string {
  let change = false;
  const js = jetons(f).map((j) => {
    if (j.g !== "ref") return j;
    const feuille = j.feuille ?? ici;
    const [a, b] = [j.b1!, j.b2 ?? j.b1!];
    if (a.l !== null && a.c !== null && b.l !== null && b.c !== null && memeNom(feuille, src.nom)) {
      const [l1, l2, c1, c2] = [Math.min(a.l, b.l), Math.max(a.l, b.l), Math.min(a.c, b.c), Math.max(a.c, b.c)];
      if (l1 >= src.p.l1 && l2 <= src.p.l2 && c1 >= src.p.c1 && c2 <= src.p.c2) {
        const va = (x: Borne): Borne => ({ ...x, l: x.l! + dst.l - src.p.l1, c: x.c! + dst.c - src.p.c1 });
        change = true;
        return { ...j, feuille: memeNom(dst.nom, la) && (j.feuille === undefined || !memeNom(src.nom, dst.nom)) ? undefined : dst.nom, b1: va(a), b2: j.b2 && va(j.b2) };
      }
    }
    if (j.feuille === undefined && !memeNom(ici, la)) {
      change = true;
      return { ...j, feuille: ici };
    }
    return j;
  });
  return change ? recoller(js) : f;
}

/** §CLASSEUR-JETONS-ODF — L'écriture d'un classeur LibreOffice : « of:=SUM([.A1:.B2];['Mes écoles'.C1]) ». */
export function versOdf(f: string, tableau?: (t: string) => string): string {
  const nom = (n: string) => (/^[\p{L}_][\p{L}\d_]*$/u.test(n) ? n : `'${n.replace(/'/g, "''")}'`);
  const js = jetons(tableau ? recoller(jetons(f).map((j) => (j.g === "tableau" ? { ...j, t: tableau(j.t) } : j))) : f);
  return `of:=${js
    .map((j) => {
      if (j.g === "ref") {
        const feuille = j.feuille === undefined ? "" : `$${nom(j.feuille)}`;
        return `[${feuille}.${ecrireBorne(j.b1!)}${j.b2 ? `:.${ecrireBorne(j.b2)}` : ""}]`;
      }
      if (j.g === "sep") return ";";
      if (j.g === "colMat") return ";";
      if (j.g === "ligMat") return "|";
      if (j.g === "logique") return `${j.t}()`;
      if (j.g === "fonction") return NOMS_ODF[j.t] ?? j.t;
      if (j.g === "op" && (j.t === "@" || j.t === "#")) return "";
      return j.t;
    })
    .join("")}`;
}
const MS = (n: string) => `COM.MICROSOFT.${n}`;
const NOMS_ODF: Record<string, string> = {
  ...Object.fromEntries(["XLOOKUP", "XMATCH", "FILTER", "SORT", "SORTBY", "UNIQUE", "SEQUENCE", "RANDARRAY", "LET", "CONCAT", "TEXTJOIN", "IFS", "SWITCH", "MAXIFS", "MINIFS", "TEXTBEFORE", "TEXTAFTER", "TEXTSPLIT", "VSTACK", "HSTACK", "TAKE", "DROP", "CHOOSEROWS", "CHOOSECOLS", "TOCOL", "TOROW", "WRAPROWS", "WRAPCOLS", "EXPAND", "STDEV.S", "STDEV.P", "VAR.S", "VAR.P", "RANK.EQ", "RANK.AVG", "PERCENTILE.INC", "PERCENTILE.EXC", "QUARTILE.INC", "QUARTILE.EXC", "MODE.SNGL"].map((n) => [n, MS(n)])),
  ISOWEEKNUM: "ISOWEEKNUM",
};
