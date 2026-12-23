/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §IMAGE-ANNOTER — Version 0.101.0 : annoter une capture d'écran (pour une procédure, un signalement à
 * l'assistance) : flèches, encadrés, numéros qui se suivent, texte, et zones floutées pour de bon.
 * Les formes sont en pixels de l'image : l'écran et le fichier exporté les dessinent pareil.
 *
 * Ce fichier ne dépend pas du navigateur (testable).
 */

export type Trace = "fleche" | "cadre" | "numero" | "texte" | "flou";
export type Epaisseur = 1 | 2 | 3;

export interface Forme {
  id: number;
  trace: Trace;
  /** Départ (pointe de la flèche : en x2, y2). Pour un numéro ou un texte, seul x1, y1 compte. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  couleur: string;
  epaisseur: Epaisseur;
  texte?: string;
  numero?: number;
}

/** Les couleurs proposées, du DSFR : rouge Marianne d'abord, qui se voit sur une capture. */
export const COULEURS: { valeur: string; nom: string }[] = [
  { valeur: "#e1000f", nom: "Rouge Marianne" },
  { valeur: "#000091", nom: "Bleu France" },
  { valeur: "#ffca00", nom: "Jaune tournesol" },
  { valeur: "#161616", nom: "Noir" },
  { valeur: "#ffffff", nom: "Blanc" },
];

/** Le texte sur une pastille de cette couleur : blanc, sauf sur le jaune et le blanc. */
export const encreSur = (couleur: string) => (/^#(ffca00|ffffff)$/i.test(couleur) ? "#161616" : "#ffffff");

/** Les tailles, proportionnelles à l'image : une flèche reste visible sur un écran 4K comme sur une petite capture. */
export function tailles(l: number, h: number, e: Epaisseur): { trait: number; rayon: number; police: number; pixel: number } {
  const base = Math.max(1.5, Math.min(l, h) / 300);
  const trait = Math.round(base * [0, 1, 1.7, 2.6][e] * 10) / 10;
  return { trait, rayon: Math.round(base * 6 + trait * 2), police: Math.round(base * [0, 7, 9, 12][e]), pixel: Math.max(6, Math.round(Math.min(l, h) / 60)) };
}

/** La pointe d'une flèche : ses trois coins, et le point où le trait s'arrête (sous la pointe). */
export function pointe(f: Pick<Forme, "x1" | "y1" | "x2" | "y2">, trait: number): { coins: [number, number][]; fin: [number, number] } {
  const a = Math.atan2(f.y2 - f.y1, f.x2 - f.x1);
  const long = Math.min(trait * 4.5 + 6, Math.hypot(f.x2 - f.x1, f.y2 - f.y1) * 0.6);
  const ouvert = Math.PI / 7;
  const c = (d: number): [number, number] => [f.x2 - long * Math.cos(a + d), f.y2 - long * Math.sin(a + d)];
  const recul = long * Math.cos(ouvert) * 0.8;
  return { coins: [[f.x2, f.y2], c(ouvert), c(-ouvert)], fin: [f.x2 - recul * Math.cos(a), f.y2 - recul * Math.sin(a)] };
}

/** Un rectangle bien orienté (on peut tirer dans tous les sens). */
export const rect = (f: Pick<Forme, "x1" | "y1" | "x2" | "y2">) => ({ x: Math.min(f.x1, f.x2), y: Math.min(f.y1, f.y2), l: Math.abs(f.x2 - f.x1), h: Math.abs(f.y2 - f.y1) });

/** Le numéro suivant : un de plus que le plus grand déjà posé (on peut en effacer un sans tout renuméroter). */
export const numeroSuivant = (formes: Forme[]) => Math.max(0, ...formes.map((f) => f.numero ?? 0)) + 1;

/** Une forme trop petite (un clic sans glisser) ne compte pas, sauf numéro et texte qui se posent d'un clic. */
export const assezGrande = (f: Forme, trait: number) => f.trace === "numero" || f.trace === "texte" || Math.hypot(f.x2 - f.x1, f.y2 - f.y1) > trait * 3;

/** La forme sous un point (la dernière posée d'abord), avec une marge pour attraper un trait fin. */
export function formeSous(formes: Forme[], x: number, y: number, l: number, h: number): Forme | undefined {
  for (let i = formes.length - 1; i >= 0; i--) {
    const f = formes[i];
    const t = tailles(l, h, f.epaisseur);
    const m = Math.max(8, t.trait * 3);
    if (f.trace === "numero") {
      if (Math.hypot(x - f.x1, y - f.y1) <= t.rayon + m / 2) return f;
    } else if (f.trace === "texte") {
      const largeur = (f.texte || "Texte").length * t.police * 0.6;
      if (x >= f.x1 - m && x <= f.x1 + largeur + m && y >= f.y1 - t.police - m && y <= f.y1 + m) return f;
    } else if (f.trace === "fleche") {
      const dx = f.x2 - f.x1;
      const dy = f.y2 - f.y1;
      const k = Math.max(0, Math.min(1, ((x - f.x1) * dx + (y - f.y1) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - f.x1 - k * dx, y - f.y1 - k * dy) <= m) return f;
    } else {
      const r = rect(f);
      const dedans = x >= r.x - m && x <= r.x + r.l + m && y >= r.y - m && y <= r.y + r.h + m;
      // Un encadré se prend par son bord (on peut cliquer à travers) ; une zone floutée, partout.
      const bord = !(x > r.x + m && x < r.x + r.l - m && y > r.y + m && y < r.y + r.h - m);
      if (dedans && (f.trace === "flou" || bord)) return f;
    }
  }
  return undefined;
}

export const deplacee = (f: Forme, dx: number, dy: number): Forme => ({ ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy });
