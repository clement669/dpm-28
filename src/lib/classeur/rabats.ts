/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-RABATS — Version 0.114.0 : des colonnes voisines qu'on range et qu'on ressort d'un clic, sous un bouton
 * qui porte un nom (« Données écoles ») ou un simple « + ».
 *
 * Le rabat appartient au classeur ; être plié ou non appartient à chacun (§CLASSEUR-SESSION, `plies`) : replier une
 * partie du tableau ne la cache pas aux collègues qui y travaillent. `plie` dit seulement l'état de départ.
 *
 * Dans un fichier Excel, c'est un groupe de colonnes ; son nom, qu'Excel ne sait pas montrer, voyage dans le
 * commentaire d'un nom caché, et on le retrouve à l'ouverture.
 */
import { Classeur, Feuille, NomDefini, Rabat } from "./modele";
import { COLONNES_MAX, Decalage, decalerPlage, lettres } from "./refs";

export const rabatEn = (f: Feuille, c: number) => f.rabats?.find((r) => c >= r.c1 && c <= r.c2);
/** Les rabats après l'insertion ou la suppression de colonnes. */
export const suivreRabats = (rs: Rabat[], d: Decalage): Rabat[] =>
  d.axe === "l" ? rs : rs.flatMap((r) => {
    const p = decalerPlage({ l1: 0, l2: 0, c1: r.c1, c2: r.c2 }, d);
    return p ? [{ ...r, c1: p.c1, c2: p.c2 }] : [];
  });
export function refusRabat(f: Feuille, c1: number, c2: number): string {
  if (c2 - c1 > 499) return "C'est trop de colonnes pour un rabat.";
  return f.rabats?.some((r) => r.c1 <= c2 && r.c2 >= c1) ? "Une de ces colonnes est déjà dans un rabat." : "";
}

/** À l'ouverture d'un fichier : chaque suite de colonnes groupées devient un rabat. */
export function rabatsDuFichier(f: Feuille): void {
  const rs: Rabat[] = [];
  for (const c of [...f.cols.keys()].filter((k) => f.cols.get(k)!.niveau).sort((a, b) => a - b)) {
    const d = rs[rs.length - 1];
    if (d && d.c2 === c - 1) d.c2 = c;
    else rs.push({ id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, nom: "", c1: c, c2: c });
  }
  for (const r of rs) {
    const rangs = Array.from({ length: r.c2 - r.c1 + 1 }, (_, i) => r.c1 + i);
    const plie = rangs.every((c) => f.cols.get(c)?.cache);
    if (plie) r.plie = true;
    for (const c of rangs) {
      const { niveau, cache, ...d } = f.cols.get(c)!;
      const n = { ...d, ...(cache && !plie ? { cache } : {}), ...(niveau! > 1 ? { niveau } : {}) };
      if (Object.keys(n).length) f.cols.set(c, n);
      else f.cols.delete(c);
    }
  }
  if (rs.length) f.rabats = rs;
}
const MARQUE = "_dpm_rabat_";
/** Les noms des rabats, retrouvés parmi les noms du classeur ; deux rabats voisins, qu'Excel confond, se séparent de nouveau. */
export function nommerRabats(cl: Classeur, marques: { feuille: Feuille | undefined; nom: string; f: string; dit: string }[]): void {
  for (const m of marques) {
    const x = /\$([A-Z]+):\$([A-Z]+)$/.exec(m.f);
    if (!x || !m.feuille || !cl.feuilles.includes(m.feuille)) continue;
    const rang = (t: string) => [...t].reduce((n, k) => n * 26 + k.charCodeAt(0) - 64, 0) - 1;
    const [c1, c2] = [rang(x[1]), rang(x[2])];
    const de = rabatEn(m.feuille, c1);
    if (!de || c2 > de.c2) continue;
    const morceaux: Rabat[] = [
      ...(c1 > de.c1 ? [{ ...de, c2: c1 - 1 }] : []),
      { ...de, id: `${de.id}-${c1}`, c1, c2, nom: m.dit },
      ...(c2 < de.c2 ? [{ ...de, id: `${de.id}-${c2 + 1}`, c1: c2 + 1 }] : []),
    ];
    m.feuille.rabats = m.feuille.rabats!.flatMap((r) => (r === de ? morceaux : [r]));
  }
}
export const estMarque = (nom: string) => nom.startsWith(MARQUE);
/** Le nom caché qui garde celui d'un rabat dans le fichier. */
export const marqueDe = (r: Rabat, i: number, feuille: Feuille): NomDefini & { dit: string } => ({ nom: `${MARQUE}${i + 1}`, f: `'${feuille.nom.replace(/'/g, "''")}'!$${lettres(r.c1)}:$${lettres(Math.min(COLONNES_MAX - 1, r.c2))}`, feuille: feuille.id, cache: true, dit: r.nom });
