/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-EXPLIQUER — Version 0.111.0 : une formule dite en une phrase (« Cherche D2 dans… et rapporte… »).
 * Les tournures sont dans le catalogue (§CALCUL-CATALOGUE) ; ce fichier les assemble.
 */
import { erreurFr, versFrancais } from "../classeur/jetons";
import { montrer } from "../classeur/formats";
import { estErreur, Valeur } from "../classeur/modele";
import { COLONNES_MAX, ecrirePlage, lettres, LIGNES_MAX, Plage } from "../classeur/refs";
import { Arbre, lireFormule } from "./ast";
import { fiche } from "./catalogue";

/** Le titre de la colonne que désigne une référence, s'il y en a un (l'écran sait le trouver). */
export type Titre = (feuille: string | undefined, p: Plage) => string;

const MAX = 320;
const OPERATEURS: Record<string, string> = { "+": "plus", "-": "moins", "*": "fois", "/": "divisé par", "^": "puissance", "&": "suivi de", "=": "est égal à", "<>": "est différent de", "<": "est plus petit que", ">": "est plus grand que", "<=": "est au plus", ">=": "est au moins" };
const COMPARE: Record<string, string> = { "<>": "différent de", "<": "moins de", ">": "plus de", "<=": "au plus", ">=": "au moins" };

function valeur(v: Valeur): string {
  if (v === null) return "rien";
  if (estErreur(v)) return erreurFr(v.e);
  if (typeof v === "string") return v === "" ? "rien (case vide)" : `« ${v} »`;
  return typeof v === "boolean" ? (v ? "vrai" : "faux") : montrer(v).t;
}
const reference = (feuille: string | undefined, p: Plage, titre: Titre) => {
  const t = titre(feuille, p);
  const colonnes = p.l1 === 0 && p.l2 === LIGNES_MAX - 1;
  const lignes = p.c1 === 0 && p.c2 === COLONNES_MAX - 1;
  const a = colonnes ? (p.c1 === p.c2 ? `la colonne ${lettres(p.c1)}` : `les colonnes ${lettres(p.c1)} à ${lettres(p.c2)}`) : lignes ? (p.l1 === p.l2 ? `la ligne ${p.l1 + 1}` : `les lignes ${p.l1 + 1} à ${p.l2 + 1}`) : ecrirePlage(p);
  return `${a}${feuille ? ` de « ${feuille} »` : ""}${t ? ` (${t})` : ""}`;
};
/** Un critère écrit en texte : « >24 » se dit « plus de 24 ». */
function critere(a: Arbre, dire: (a: Arbre) => string): string {
  if (a.t === "v" && typeof a.v === "string") {
    const m = /^(<>|<=|>=|<|>|=)([\s\S]*)$/.exec(a.v);
    if (m) return m[1] === "=" ? `« ${m[2]} »` : m[2] === "" && m[1] === "<>" ? "autre chose que rien" : `${COMPARE[m[1]]} ${m[2]}`;
  }
  return dire(a);
}

function dire(a: Arbre, titre: Titre, fond: number): string {
  const d = (x: Arbre) => dire(x, titre, fond + 1);
  /** Un calcul à l'intérieur d'un autre se met entre parenthèses, pour qu'on lise sans se tromper. */
  const dedans = (x: Arbre) => (x.t === "op" ? `(${d(x)})` : d(x));
  if (fond > 5) return "un calcul";
  switch (a.t) {
    case "v":
      return valeur(a.v);
    case "ref":
      return reference(a.feuille, a.p, titre);
    case "tab":
      return versFrancais(a.s).replace(/^=/, "");
    case "nom":
      return a.n.replace(/^_xlpm\./i, "");
    case "omis":
      return "rien";
    case "moins":
      return a.a.t === "v" ? `-${d(a.a)}` : `l'opposé de ${dedans(a.a)}`;
    case "pour":
      return `${d(a.a)} %`;
    case "mat":
      return "une liste";
    case "dieze":
      return `tout le résultat de ${d(a.a)}`;
    case "arobase":
      return d(a.a);
    case "appel":
      return "le résultat d'une fonction LAMBDA";
    case "op":
      return `${dedans(a.a)} ${OPERATEURS[a.o] ?? a.o} ${dedans(a.b)}`;
    case "f":
      break;
  }
  const nom = versFrancais(`${a.n}(`).replace(/^=?/, "").replace(/\($/, "");
  const f = fiche(nom);
  const args = a.a;
  if (a.n === ":" || !f) return "un calcul";
  const conditions = (de: number) => {
    const r: string[] = [];
    for (let i = de; i + 1 < args.length; i += 2) r.push(`${d(args[i])} vaut ${critere(args[i + 1], d)}`);
    return r.join(" et ");
  };
  if (!f.dit) return `${nom} (${f.aide.split(/[.;:]/)[0].toLowerCase()})`;
  const quoi: Record<string, string> = { somme: "la somme", moyenne: "la moyenne", max: "le plus grand", min: "le plus petit" };
  const special = /^\{\*:(\w+)\}$/.exec(f.dit)?.[1];
  if (special === "et" || special === "ou") return args.map((x) => dedans(x)).join(` ${special} `);
  if (special === "compte") return `le nombre de lignes où ${conditions(0)}`;
  if (special) return `${quoi[special]} de ${d(args[0])} pour les lignes où ${conditions(1)}`;
  // Une partie entre crochets ne se dit que si l'argument qu'elle cite est donné.
  const donne = (i: number) => args[i - 1] !== undefined && args[i - 1].t !== "omis";
  let t = f.dit.replace(/\[([^\]]*)\]/g, (_, x: string) => ([...x.matchAll(/\{(\d)\}/g)].every((m) => donne(Number(m[1]))) ? x : ""));
  const enCritere = /^(COUNTIF|SUMIF|AVERAGEIF)$/.test(a.n);
  t = t.replace(/\{\*\}/g, () => {
    const l = args.map(d);
    return l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}` : (l[0] ?? "");
  });
  // Un argument oublié (formule en cours d'écriture) se dit « … ».
  return t.replace(/\{(\d)\}/g, (_, i: string) => {
    const x = args[Number(i) - 1];
    return !x ? "…" : enCritere && i === "2" ? critere(x, d) : d(x);
  });
}

/** §CALCUL-EXPLIQUER-PHRASE — La phrase, ou "" si la formule n'en gagne pas (trop simple, trop longue, fausse). */
export function expliquer(formule: string, titre: Titre = () => ""): string {
  let a: Arbre;
  try {
    a = lireFormule(formule);
  } catch {
    return "";
  }
  if (a.t === "v") return "";
  let t = dire(a, titre, 0).replace(/ {2,}/g, " ").replace(/ ,/g, ",").replace(/\bde les /g, "des ").replace(/\bde le /g, "du ").trim();
  if (t.length > MAX) t = `${t.slice(0, MAX).replace(/\s+\S*$/, "")}…`;
  t = t[0].toLocaleUpperCase("fr") + t.slice(1);
  return /[….!?]$/.test(t) ? t : `${t}.`;
}
