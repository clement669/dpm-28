/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-COULEURS — Version 0.113.0 : les couleurs du tableur, tirées du DSFR, et celles qui vont ensemble : un
 * texte assez clair sur un fond foncé, un fond assez pâle sous un texte coloré. Le seuil est celui de
 * l'accessibilité (4,5 pour 1), si bien qu'une couleur proposée se lit toujours.
 */
import { etendue, Feuille } from "./modele";

/** Chaque famille, du ton le plus pâle au plus foncé. */
export interface Famille {
  nom: string;
  tons: string[];
}
export const FAMILLES: Famille[] = [
  { nom: "Gris", tons: ["F6F6F6", "DDDDDD", "929292", "666666", "161616"] },
  { nom: "Bleu France", tons: ["F5F5FE", "E3E3FD", "CACAFB", "6A6AF4", "000091"] },
  { nom: "Bleu cumulus", tons: ["F3F6FE", "DAE6FD", "B6CFFB", "417DC4", "3558A2"] },
  { nom: "Vert archipel", tons: ["E5FBFD", "A6F2FA", "60E0EB", "009099", "006A6F"] },
  { nom: "Vert émeraude", tons: ["E3FDEB", "9EF9BE", "6FE49D", "00A95F", "297254"] },
  { nom: "Vert bourgeon", tons: ["E6FEDA", "A9FB68", "95E257", "68A532", "447049"] },
  { nom: "Jaune tournesol", tons: ["FEF6E3", "FDE39C", "EFCB3A", "C8AA39", "716043"] },
  { nom: "Orange terre battue", tons: ["FEF4F2", "FDDFD8", "FCC0B0", "E4794A", "755348"] },
  { nom: "Rose tuile", tons: ["FEF4F3", "FDDFDB", "FCBFB7", "CE614A", "A94645"] },
  { nom: "Rouge Marianne", tons: ["FEF4F4", "FDDEDE", "FCBFBF", "E1000F", "C9191E"] },
  { nom: "Violet glycine", tons: ["FEF3FD", "FDDBFA", "FBB8F6", "A558A0", "6E445A"] },
  { nom: "Brun caramel", tons: ["FBF5F2", "F3E2D9", "EAC7B2", "C08C65", "845D48"] },
];
const TONS = ["très pâle", "pâle", "clair", "vif", "foncé"];
const TONS_GRIS = ["très clair", "clair", "moyen", "soutenu", "presque noir"];
export const BLANC = "FFFFFF";
const NOIR = "161616";

export function nomCouleur(c: string): string {
  if (c === BLANC) return "Blanc";
  for (const f of FAMILLES) {
    const i = f.tons.indexOf(c);
    if (i >= 0) return `${f.nom} ${(f.nom === "Gris" ? TONS_GRIS : TONS)[i]}`;
  }
  return `#${c}`;
}

const canaux = (c: string) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
/** La clarté perçue d'une couleur, de 0 (noir) à 1 (blanc), selon les règles d'accessibilité du web. */
export function clarte(c: string): number {
  const [r, v, b] = canaux(c).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}
export function contraste(a: string, b: string): number {
  const [x, y] = [clarte(a), clarte(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** La teinte (en degrés) et la vivacité d'une couleur. */
function teinte(c: string): { t: number; s: number } {
  const [r, v, b] = canaux(c);
  const [max, min] = [Math.max(r, v, b), Math.min(r, v, b)];
  const d = max - min;
  if (d < 0.03) return { t: 0, s: 0 };
  const t = max === r ? ((v - b) / d + 6) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  return { t: t * 60, s: d };
}
/** La famille d'une couleur : la sienne si elle vient du DSFR, sinon celle dont la teinte est la plus proche. */
export function familleDe(c: string): Famille {
  const sienne = FAMILLES.find((f) => f.tons.includes(c));
  if (sienne) return sienne;
  const { t, s } = teinte(c);
  if (s < 0.06) return FAMILLES[0];
  const ecart = (f: Famille) => {
    const d = Math.abs(teinte(f.tons[3]).t - t);
    return Math.min(d, 360 - d);
  };
  return FAMILLES.slice(1).reduce((a, b) => (ecart(b) < ecart(a) ? b : a));
}

/** §CLASSEUR-COULEURS-ASSORTIES — Les couleurs lisibles avec celle-ci : celles de sa famille d'abord, puis le noir ou le blanc. */
export function assorties(c: string): string[] {
  const f = familleDe(c);
  const sombre = clarte(c) < 0.18;
  // Sur un fond foncé, le ton pâle passe avant le presque blanc : il garde la couleur.
  const ordre = sombre ? [1, 0, 2, 3] : [4, 3];
  const autres = sombre ? [BLANC, ...FAMILLES.filter((x) => x !== f && x.nom !== "Gris").map((x) => x.tons[1])] : [NOIR, "000091", ...FAMILLES.filter((x) => x !== f && x.nom !== "Gris").map((x) => x.tons[4])];
  const r = [...new Set([...ordre.map((i) => f.tons[i]), ...autres])].filter((x) => x !== c && contraste(x, c) >= 4.5).slice(0, 6);
  // Quelques tons moyens n'atteignent 4,5 avec aucune couleur : le noir ou le blanc, au plus lisible.
  return r.length ? r : [contraste(BLANC, c) > contraste(NOIR, c) ? BLANC : NOIR];
}

/** Les couleurs déjà employées dans la feuille, les plus fréquentes d'abord. */
export function employees(f: Feuille, k: "fond" | "coul"): string[] {
  const n = new Map<string, number>();
  if (etendue(f).l < 0) return [];
  for (const x of f.cel.values()) {
    const c = x.s?.[k];
    if (c) n.set(c, (n.get(c) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
}
