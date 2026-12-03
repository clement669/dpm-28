/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-COLONNES — Grist renvoie les tables « en colonnes » : { id: [1, 2], Email: ["a", "b"] }.
 * Ces fonctions les retournent en lignes, plus commodes : [{ id: 1, Email: "a" }, …].
 */
export type Ligne = { id: number } & Record<string, unknown>;
export type TableEnColonnes = Record<string, unknown[]>;

export function enLignes(table: TableEnColonnes | null | undefined): Ligne[] {
  if (!table || !Array.isArray(table.id)) return [];
  const noms = Object.keys(table);
  return table.id.map((_, i) => {
    const ligne: Record<string, unknown> = {};
    for (const nom of noms) ligne[nom] = table[nom]?.[i];
    return ligne as Ligne;
  });
}

/** Lit une valeur texte sans risque (null, nombre… deviennent une chaîne). */
export function texte(valeur: unknown): string {
  return valeur === null || valeur === undefined ? "" : String(valeur);
}
