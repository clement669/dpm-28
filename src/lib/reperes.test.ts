/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-REPERES — Garde-fou des repères « § » : chacun est unique, et la table docs/REPERES.md
 * est à jour. En cas d'échec, lancez `node outils/reperes.mjs` et relisez le repère en double.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error : module JavaScript de l'outillage, sans déclaration de types.
import { genererReperes, RACINE, releverReperes } from "../../outils/reperes.mjs";

describe("repères du code", () => {
  it("n'a aucun repère en double", () => {
    const noms = (releverReperes() as { nom: string }[]).map((r) => r.nom);
    const doublons = noms.filter((n, i) => noms.indexOf(n) !== i);
    expect(doublons).toEqual([]);
  });

  it("a une table docs/REPERES.md à jour", () => {
    expect(readFileSync(join(RACINE, "docs", "REPERES.md"), "utf8")).toBe(genererReperes());
  });
});
