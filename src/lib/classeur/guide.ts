/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-GUIDE — Version 0.111.0 : aider pendant qu'on tape une formule. À partir du texte et de la place du
 * curseur : la fonction en cours et l'argument attendu, les noms proposés, les références à colorier dans la
 * grille, l'endroit où un clic sur une case écrirait son adresse, et la faute s'il y en a une.
 */
import { analyser, FormuleFausse } from "../calcul/ast";
import { completer, fiche, FicheFonction } from "../calcul/catalogue";
import { Jeton, jetons, nomDeFeuille } from "./jetons";
import { Classeur, Feuille } from "./modele";
import { corps, viser } from "./tableaux";
import { COLONNES_MAX, contient, dansPlage, ecrirePlage, lettres, LIGNES_MAX, Plage } from "./refs";

/** Une référence du texte : sa place, sa case, sa couleur (rang dans la palette). */
export interface RefEcrite {
  de: number;
  a: number;
  feuille: string;
  p: Plage;
  teinte: number;
}
export interface Guide {
  jetons: Jeton[];
  refs: RefEcrite[];
  /** La fonction dont on écrit les arguments, et le rang de l'argument. */
  fonction?: { f: FicheFonction; rang: number };
  /** Des noms de fonction à proposer, et le morceau de texte qu'ils remplaceraient. */
  propositions?: { liste: FicheFonction[]; de: number; a: number };
  /** Un clic sur une case écrit son adresse ici (en remplaçant ce morceau). */
  pointer?: { de: number; a: number };
}

export const plageDuJeton = (j: Jeton): Plage => {
  const b2 = j.b2 ?? j.b1!;
  const b1 = j.b1!;
  const l = [b1.l ?? 0, b2.l ?? LIGNES_MAX - 1];
  const c = [b1.c ?? 0, b2.c ?? COLONNES_MAX - 1];
  return { l1: Math.min(...l), l2: Math.max(...l), c1: Math.min(...c), c2: Math.max(...c) };
};
export const TEINTES = 6;

/** `texte` commence par « = » ; `ici` : la feuille où l'on écrit. */
export function guider(texte: string, curseur: number, ici: Feuille, cl: Classeur, ou?: { l: number; c: number }): Guide {
  const js = jetons(texte.slice(1), true).map((j) => ({ ...j, de: j.de + 1, a: j.a + 1 }));
  const teintes = new Map<string, number>();
  const refs: RefEcrite[] = [];
  for (const j of js) {
    // « Effectifs[Élèves] » se colorie comme une plage ordinaire.
    const v = j.g === "tableau" ? viser(cl, j.t, ici, ou?.l ?? -1, ou?.c ?? -1) : null;
    if (v && typeof v !== "string") {
      const k = `${v.feuille.id}:${ecrirePlage(v.plage)}`;
      if (!teintes.has(k)) teintes.set(k, teintes.size % TEINTES);
      refs.push({ de: j.de, a: j.a, feuille: v.feuille.id, p: v.plage, teinte: teintes.get(k)! });
    }
    if (j.g !== "ref") continue;
    const f = j.feuille ? cl.feuilles.find((x) => x.nom.toLowerCase() === j.feuille!.toLowerCase()) : ici;
    if (!f) continue;
    const p = plageDuJeton(j);
    const k = `${f.id}:${ecrirePlage(p)}`;
    if (!teintes.has(k)) teintes.set(k, teintes.size % TEINTES);
    refs.push({ de: j.de, a: j.a, feuille: f.id, p, teinte: teintes.get(k)! });
  }
  const g: Guide = { jetons: js, refs };
  // La fonction dont la parenthèse est ouverte au curseur.
  const pile: { nom: string; rang: number }[] = [];
  for (let i = 0; i < js.length; i++) {
    const j = js[i];
    if (j.a > curseur && j.de >= curseur) break;
    if (j.g === "(") {
      const avant = js.slice(0, i).reverse().find((x) => x.g !== "esp");
      pile.push({ nom: avant?.g === "fonction" ? texte.slice(avant.de, avant.a) : "", rang: 0 });
    } else if (j.g === "{") pile.push({ nom: "", rang: 0 });
    else if (j.g === ")" || j.g === "}") pile.pop();
    else if (j.g === "sep" && pile.length) pile[pile.length - 1].rang++;
  }
  const ouverte = pile[pile.length - 1];
  const fi = ouverte?.nom ? fiche(ouverte.nom) : undefined;
  if (fi) g.fonction = { f: fi, rang: ouverte.rang };
  // Le mot en cours d'écriture.
  const mot = js.find((j) => j.de < curseur && j.a >= curseur);
  if (mot && mot.a === curseur && (mot.g === "nom" || mot.g === "fonction" || (mot.g === "ref" && /^[A-Za-z]{1,3}\d*$/.test(texte.slice(mot.de, mot.a))) || mot.g === "logique" || mot.g === "inconnu")) {
    const debut = texte.slice(mot.de, mot.a);
    const liste = /^[\p{L}][\p{L}\d.]*$/u.test(debut) && !/^[A-Za-z]{1,3}\d+$/.test(debut) ? completer(debut) : [];
    if (liste.length) g.propositions = { liste, de: mot.de, a: mot.a };
  }
  // Là où une référence a sa place : après un signe, un séparateur, une parenthèse ; ou sur celle qu'on vient de pointer.
  const avant = js.filter((j) => j.a <= curseur && j.g !== "esp").pop();
  const apres = js.find((j) => j.de >= curseur && j.g !== "esp");
  const place = !avant || (avant.g === "op" && avant.t !== "%" && avant.t !== "#") || ["sep", "(", "{", "colMat", "ligMat"].includes(avant.g);
  if (place && (!apres || [")", "sep", "op", "}"].includes(apres.g))) g.pointer = { de: curseur, a: curseur };
  return g;
}

/** L'adresse à écrire pour une case ou une plage pointée à la souris. */
export function ecrirePointee(p: Plage, feuille: Feuille, ici: Feuille, ou?: { l: number; c: number }): string {
  // §CLASSEUR-GUIDE-COLONNE — Version 0.114.0 : dans un tableau, on écrit le nom de la colonne plutôt que son adresse.
  for (const t of feuille.tableaux) {
    const b = corps(t);
    if (!contient(b, p)) continue;
    const nom = (c: number) => t.colonnes[c - t.plage.c1].nom.replace(/[[\]#']/g, "'$&");
    const dedans = Boolean(ou && feuille === ici && dansPlage(b, ou.l, ou.c));
    if (dedans && p.l1 === p.l2 && p.c1 === p.c2 && p.l1 === ou!.l) return /[^\p{L}\d_.]/u.test(nom(p.c1)) ? `[@[${nom(p.c1)}]]` : `[@${nom(p.c1)}]`;
    if (p.l1 === b.l1 && p.l2 === b.l2 && b.l2 > b.l1) return `${dedans ? "" : t.nom}[${p.c1 === p.c2 ? nom(p.c1) : `[${nom(p.c1)}]:[${nom(p.c2)}]`}]`;
  }
  const a = p.l1 === 0 && p.l2 === LIGNES_MAX - 1 ? `${lettres(p.c1)}:${lettres(p.c2)}` : p.c1 === 0 && p.c2 === COLONNES_MAX - 1 ? `${p.l1 + 1}:${p.l2 + 1}` : ecrirePlage(p);
  return feuille === ici ? a : `${nomDeFeuille(feuille.nom)}!${a}`;
}

/** F4 : A1, $A$1, A$1, $A1, puis A1 de nouveau. */
export function fixer(texte: string, curseur: number): { texte: string; curseur: number } | null {
  const j = jetons(texte.slice(1), true).map((x) => ({ ...x, de: x.de + 1, a: x.a + 1 })).find((x) => x.g === "ref" && x.de <= curseur && x.a >= curseur);
  if (!j) return null;
  const mot = texte.slice(j.de, j.a);
  const coupe = mot.lastIndexOf("!") + 1;
  const b = j.b1!;
  const [lf, cf] = !b.lf && !b.cf ? [true, true] : b.lf && b.cf ? [true, false] : b.lf ? [false, true] : [false, false];
  const neuf = mot.slice(0, coupe) + mot.slice(coupe).split(":").map((x) => {
    const m = /^\$?([A-Za-z]*)\$?(\d*)$/.exec(x);
    return m ? `${m[1] && cf ? "$" : ""}${m[1].toUpperCase()}${m[2] && lf ? "$" : ""}${m[2]}` : x;
  }).join(":");
  return { texte: texte.slice(0, j.de) + neuf + texte.slice(j.a), curseur: j.de + neuf.length };
}

/** §CLASSEUR-GUIDE-FAUTE — Relit une formule avant de l'accepter ; ferme les parenthèses oubliées à la fin. */
export function relire(texte: string): { texte: string } | { faute: string; ou: number } {
  const essai = (t: string) => {
    try {
      analyser(jetons(t.slice(1), true));
      return null;
    } catch (e) {
      if (e instanceof FormuleFausse) return e;
      throw e;
    }
  };
  let t = texte.trimEnd();
  let e = essai(t);
  for (let i = 0; e && i < 12 && /parenthèse fermante/.test(e.message); i++) {
    t += ")";
    e = essai(t);
  }
  if (!e) return { texte: t };
  const f = essai(texte)!;
  return { faute: f.message, ou: f.ou + 1 };
}
