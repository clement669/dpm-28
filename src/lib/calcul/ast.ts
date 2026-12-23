/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-ARBRE — Version 0.111.0 : une formule lue comme un arbre d'opérations, prête à être calculée
 * (§CALCUL-MOTEUR). « SOMME(A1:A3)*2 » devient : multiplier, à gauche la somme d'une plage, à droite 2.
 */
import { jetons, Jeton } from "../classeur/jetons";
import type { Valeur } from "../classeur/modele";
import { COLONNES_MAX, LIGNES_MAX, Plage } from "../classeur/refs";

export type Arbre =
  | { t: "v"; v: Valeur }
  | { t: "ref"; feuille?: string; p: Plage; un: boolean }
  | { t: "tab"; s: string }
  | { t: "nom"; n: string; feuille?: string }
  | { t: "f"; n: string; a: Arbre[] }
  | { t: "op"; o: string; a: Arbre; b: Arbre }
  | { t: "moins"; a: Arbre }
  | { t: "pour"; a: Arbre }
  | { t: "mat"; h: number; w: number; d: Valeur[] }
  | { t: "dieze"; a: Arbre }
  | { t: "arobase"; a: Arbre }
  | { t: "appel"; f: Arbre; a: Arbre[] }
  | { t: "omis" };

/** Une formule mal écrite : le message est destiné à la personne. */
export class FormuleFausse extends Error {
  constructor(
    message: string,
    /** Où, dans le texte lu. */
    readonly ou: number,
  ) {
    super(message);
  }
}

const RANG: Record<string, number> = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 };

const connus = new Map<string, Arbre | FormuleFausse>();
/** L'arbre d'une formule dans l'écriture commune (gardé : la même formule ne se relit pas). */
export function lireFormule(f: string): Arbre {
  let r = connus.get(f);
  if (!r) {
    try {
      r = analyser(jetons(f));
    } catch (e) {
      if (!(e instanceof FormuleFausse)) throw e;
      r = e;
    }
    if (connus.size > 200000) connus.clear();
    connus.set(f, r);
  }
  if (r instanceof FormuleFausse) throw r;
  return r;
}

/** L'arbre de jetons déjà découpés (l'écriture française, pour situer une faute de frappe). */
export function analyser(tous: Jeton[]): Arbre {
  const js = tous.filter((j) => j.g !== "esp");
  const fin = tous.length ? tous[tous.length - 1].a : 0;
  let i = 0;
  const faute = (m: string, j = js[i]) => new FormuleFausse(m, j ? j.de : fin);

  function expression(rang: number): Arbre {
    let g = unaire();
    for (;;) {
      const j = js[i];
      const r = j?.g === "op" ? RANG[j.t] : undefined;
      if (r === undefined || r < rang) return g;
      i++;
      g = { t: "op", o: j.t, a: g, b: expression(r + 1) };
    }
  }
  // Comme dans Excel, le signe passe avant la puissance : -2^2 vaut 4.
  function unaire(): Arbre {
    const j = js[i];
    if (j?.g === "op" && (j.t === "-" || j.t === "+" || j.t === "@")) {
      i++;
      const a = unaire();
      return j.t === "-" ? { t: "moins", a } : j.t === "@" ? { t: "arobase", a } : a;
    }
    return suffixe();
  }
  function suffixe(): Arbre {
    let a = primaire();
    for (;;) {
      const j = js[i];
      if (j?.g === "op" && j.t === "%") a = { t: "pour", a };
      else if (j?.g === "op" && j.t === "#") a = { t: "dieze", a };
      else if (j?.g === "op" && j.t === ":") {
        i++;
        a = { t: "f", n: ":", a: [a, primaire()] };
        continue;
      } else if (j?.g === "(" && a.t === "f" && (a.n === "LAMBDA" || a.n === "(")) {
        a = { t: "appel", f: a, a: args() };
        continue;
      } else return a;
      i++;
    }
  }
  /** Les arguments, depuis la parenthèse ouvrante. */
  function args(): Arbre[] {
    const ouvrante = js[i];
    i++;
    const r: Arbre[] = [];
    if (js[i]?.g === ")") {
      i++;
      return r;
    }
    for (;;) {
      const j = js[i];
      if (!j) throw faute("Il manque une parenthèse fermante.", ouvrante);
      if (j.g === "sep" || j.g === ")") r.push({ t: "omis" });
      else r.push(expression(1));
      const k = js[i];
      if (k?.g === "sep") {
        i++;
        continue;
      }
      if (k?.g === ")") {
        i++;
        return r;
      }
      throw k ? faute(`« ${k.t} » n'est pas attendu ici : il manque sans doute un point-virgule ou un opérateur.`) : faute("Il manque une parenthèse fermante.", ouvrante);
    }
  }
  function primaire(): Arbre {
    const j = js[i];
    if (!j) throw faute("La formule n'est pas finie.");
    i++;
    switch (j.g) {
      case "nombre":
        return { t: "v", v: Number(j.t) };
      case "texte":
        return { t: "v", v: j.t.slice(1, -1).replace(/""/g, '"') };
      case "logique":
        return { t: "v", v: j.t === "TRUE" };
      case "erreur":
        return { t: "v", v: { e: j.t } };
      case "ref": {
        const a = j.b1!;
        const b = j.b2 ?? a;
        const l = [a.l ?? 0, b.l ?? LIGNES_MAX - 1];
        const c = [a.c ?? 0, b.c ?? COLONNES_MAX - 1];
        return { t: "ref", feuille: j.feuille, p: { l1: Math.min(...l), l2: Math.max(...l), c1: Math.min(...c), c2: Math.max(...c) }, un: !j.b2 };
      }
      case "tableau":
        return { t: "tab", s: j.t };
      case "nom": {
        const k = j.t.lastIndexOf("!");
        return { t: "nom", n: j.t.slice(k + 1), feuille: j.feuille };
      }
      case "fonction":
        return { t: "f", n: j.t, a: args() };
      case "(": {
        const a = expression(1);
        if (js[i]?.g !== ")") throw js[i]?.g === "sep" ? faute("Un point-virgule n'a pas sa place entre ces parenthèses.") : faute("Il manque une parenthèse fermante.", j);
        i++;
        return a.t === "f" && a.n === "LAMBDA" ? { t: "f", n: "(", a: [a] } : a;
      }
      case "{": {
        const lignes: Valeur[][] = [[]];
        for (;;) {
          let k = js[i++];
          const signe = k?.g === "op" && (k.t === "-" || k.t === "+") ? k.t : "";
          if (signe) k = js[i++];
          if (!k || !["nombre", "texte", "logique", "erreur"].includes(k.g)) throw faute("Entre accolades, seules des valeurs sont permises.", k ?? j);
          lignes[lignes.length - 1].push(k.g === "nombre" ? Number(signe + k.t) : k.g === "texte" ? k.t.slice(1, -1).replace(/""/g, '"') : k.g === "logique" ? k.t === "TRUE" : { e: k.t });
          const s = js[i++];
          if (s?.g === "}") break;
          if (s?.g === "ligMat") lignes.push([]);
          else if (s?.g !== "colMat") throw faute("Il manque une accolade fermante.", j);
        }
        if (lignes.some((x) => x.length !== lignes[0].length)) throw faute("Entre accolades, toutes les lignes ont le même nombre de valeurs.", j);
        return { t: "mat", h: lignes.length, w: lignes[0].length, d: lignes.flat() };
      }
      case "sep":
      case ")":
        throw faute(j.g === ")" ? "Une valeur manque avant cette parenthèse." : "Une valeur manque avant ce point-virgule.", j);
      case "inconnu":
        throw faute(j.t.startsWith('"') ? "Il manque un guillemet fermant." : j.t === "," ? "En français, les arguments se séparent par un point-virgule." : `« ${j.t.slice(0, 12)} » n'a pas de sens dans une formule.`, j);
      default:
        throw faute(`Une valeur manque avant « ${j.t} ».`, j);
    }
  }
  const r = expression(1);
  if (i < js.length) throw js[i].g === ")" ? faute("Une parenthèse fermante est en trop.") : js[i].g === "sep" ? faute("Un point-virgule n'a pas sa place ici.") : faute(`« ${js[i].t} » n'est pas attendu ici : il manque sans doute un opérateur.`);
  return r;
}
