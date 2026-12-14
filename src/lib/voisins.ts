/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-VOISINS — Lot L (0.64.0) : les autres dossiers en cours qui citent le même établissement
 * ou la même commune, pour ne pas écrire deux fois à la même mairie.
 *
 * Un dossier « cite » un établissement ou une commune quand il est rangé dans son contexte (repère
 * placé dans le dossier, une tâche ou un jalon), ou quand le nom d'une commune figure dans son titre.
 * Un établissement cité vaut aussi pour sa commune. Chaque voisin dit pourquoi il est là.
 */
import type { Dossier } from "../donnees/modele";
import { normaliser } from "../donnees/valeurs";
import { estClos } from "./referentiels";
import type { LigneRepere, Placement } from "./reperes";

export interface Citations {
  /** Clé de fiche → nom. */
  fiches: Map<string, string>;
  /** Code commune → nom. */
  communes: Map<string, string>;
}

export interface Voisin {
  dossier: Dossier;
  /** « Même établissement : École des Tilleuls », « Même commune : Chartres ». */
  pourquoi: string;
}

interface FicheMini {
  cle: string;
  nom: string;
  codeCommune: string;
  commune: string;
}

const mot = (texte: string, m: string) => new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(texte);

export function citationsDe(d: Pick<Dossier, "id" | "titre">, x: { reperes: LigneRepere[]; placements: Placement[]; fiches: FicheMini[]; communes: { code: string; nom: string }[] }): Citations {
  const fiches = new Map<string, string>();
  const communes = new Map<string, string>();
  const parId = new Map(x.reperes.map((r) => [r.id, r]));
  const parCle = new Map(x.fiches.map((f) => [f.cle, f]));
  const nomCommune = new Map(x.communes.map((c) => [c.code, c.nom]));
  for (const p of x.placements) {
    if (p.dossier !== d.id) continue;
    const r = parId.get(p.repere);
    if (!r) continue;
    if (r.type === "fiche") {
      const cle = String(r.cible.cle ?? "");
      const f = parCle.get(cle);
      fiches.set(cle, f?.nom ?? r.titre);
      if (f?.codeCommune) communes.set(f.codeCommune, f.commune);
    } else if (r.type === "commune") {
      const code = String(r.cible.code ?? "");
      communes.set(code, nomCommune.get(code) ?? r.titre);
    }
  }
  const titre = normaliser(d.titre);
  for (const c of x.communes) if (normaliser(c.nom).length >= 3 && mot(titre, normaliser(c.nom))) communes.set(c.code, c.nom);
  return { fiches, communes };
}

/** Les voisins d'un dossier : en cours, non archivés, cinq au plus ; l'établissement commun passe devant la commune. */
export function dossiersVoisins(d: Dossier, tous: Dossier[], citer: (d: Dossier) => Citations): Voisin[] {
  const moi = citer(d);
  if (!moi.fiches.size && !moi.communes.size) return [];
  const voisins: (Voisin & { rang: number })[] = [];
  for (const autre of tous) {
    if (autre.id === d.id || autre.archive || estClos(autre.avancement)) continue;
    const c = citer(autre);
    const fiche = [...c.fiches.keys()].find((k) => moi.fiches.has(k));
    if (fiche) {
      voisins.push({ dossier: autre, pourquoi: `Même établissement : ${moi.fiches.get(fiche)}`, rang: 0 });
      continue;
    }
    const commune = [...c.communes.keys()].find((k) => moi.communes.has(k));
    if (commune) voisins.push({ dossier: autre, pourquoi: `Même commune : ${moi.communes.get(commune)}`, rang: 1 });
  }
  return voisins
    .sort((a, b) => a.rang - b.rang || (a.dossier.echeance ?? Infinity) - (b.dossier.echeance ?? Infinity))
    .slice(0, 5)
    .map(({ rang: _r, ...v }) => v);
}
