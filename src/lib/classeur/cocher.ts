/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-COCHER — Version 0.113.0 : les cases à cocher et les boutons à bascule. Une telle case contient VRAI ou
 * FAUX, comme n'importe quelle autre : les formules les comptent (=NB.SI(C2:C40;VRAI)), et Excel les relit. Seul
 * le dessin change ; il est porté par la règle de saisie de la case.
 */
import type { Contenu } from "./operations";
import { Feuille, Validation } from "./modele";
import { adresse, cle, dansPlage, Plage } from "./refs";

export type Forme = "case" | "bascule";
const TITRES: Record<Forme, string> = { case: "Case à cocher", bascule: "Bouton à bascule" };

export function formeEn(f: Feuille, l: number, c: number): Forme | undefined {
  // La première règle qui couvre la case l'emporte, comme pour une liste.
  const v = f.valid.find((x) => x.type !== "none" && x.plages.some((p) => dansPlage(p, l, c)));
  return v?.forme;
}
export const regleCocher = (forme: Forme): Omit<Validation, "plages"> => ({ type: "custom", forme, f1: "TRUE", videPermis: true, erreur: { genre: "stop", texte: "Cette case attend VRAI ou FAUX." } });

const OUI = /^(oui|o|x|vrai|true|1|ok|fait|✓|✔|☑|☒)$/i;
const NON = /^(non|n|faux|false|0|☐|-)$/i;
/** Ce que devient un contenu déjà là : « oui », « x » ou 1 se cochent ; un texte qu'on ne comprend pas reste (undefined). */
export function enCoche(v: unknown): boolean | undefined {
  if (typeof v === "boolean") return v;
  if (v === null || v === undefined || v === "") return false;
  const t = String(v).trim();
  return OUI.test(t) ? true : NON.test(t) ? false : undefined;
}
/** Les cases d'une plage, prêtes à cocher. Les formules et les textes sans rapport restent. */
export function convertir(f: Feuille, p: Plage): [number, number, Contenu][] {
  const d: [number, number, Contenu][] = [];
  for (let l = p.l1; l <= p.l2; l++)
    for (let c = p.c1; c <= p.c2; c++) {
      if (f.fusions.some((x) => dansPlage(x, l, c) && (x.l1 !== l || x.c1 !== c))) continue;
      const x = f.cel.get(cle(l, c));
      const v = x?.f !== undefined || f.repandu.has(cle(l, c)) ? undefined : enCoche(x?.v);
      if (v !== undefined && v !== x?.v) d.push([l, c, { v }]);
    }
  return d;
}

/** Dans un fichier : une règle « VRAI ou FAUX » qu'Excel comprend, et une invite qui dit ce que c'est. */
export function versRegleFichier(v: Validation): Validation {
  if (!v.forme) return v;
  const { forme, ...reste } = v;
  const a = adresse(Math.min(...v.plages.map((p) => p.l1)), Math.min(...v.plages.map((p) => p.c1)));
  return { ...reste, f1: `ISLOGICAL(${a})`, invite: { titre: TITRES[forme], texte: "VRAI : coché. FAUX : décoché." } };
}
export function depuisRegleFichier(v: Validation): Validation {
  const forme = v.type === "custom" && /^ISLOGICAL\(/i.test(v.f1 ?? "") && v.invite ? (Object.keys(TITRES) as Forme[]).find((k) => v.invite && v.invite.titre === TITRES[k]) : undefined;
  return forme ? { ...regleCocher(forme), plages: v.plages } : v;
}
