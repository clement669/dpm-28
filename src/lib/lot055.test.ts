/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.55.0 : les nouveautés d'une mise à jour, tirées du journal (§POSTE-MAJ-NOUVEAUTES).
 */
import { describe, expect, it } from "vitest";
import { nouveautes } from "../poste/MiseAJour";

const NOTES = `## 0.55.0 — des toasts (14 décembre 2026)

- **Toasts** : plus doux.

## 0.54.0 — un courriel (14 décembre 2026)

- **Documents** : un courriel
  sur deux lignes.

## 0.53.1 — Thunderbird (14 décembre 2026)

- Le mode d'emploi.
`;

describe("0.55.0 — Voir les nouveautés", () => {
  it("ne garde que les versions plus récentes que celle du poste", () => {
    expect(nouveautes(NOTES, "0.53.1").map((v) => v.numero)).toEqual(["0.55.0", "0.54.0"]);
    expect(nouveautes(NOTES, "0.55.0")).toEqual([]);
  });
  it("borne les nouveautés d'une mise à jour faite", () => {
    const v = nouveautes(NOTES, "0.53.0", "0.54.0");
    expect(v.map((x) => x.numero)).toEqual(["0.54.0", "0.53.1"]);
    expect(v[0].points).toEqual(["**Documents** : un courriel sur deux lignes."]);
  });
  it("une ancienne note sans journal ne donne rien", () => {
    expect(nouveautes("Pilotage DPM pour Windows 0.10.8", "0.53.0")).toEqual([]);
  });
});
