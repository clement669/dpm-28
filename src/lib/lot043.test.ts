/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-43 — Tests de la version 0.43 : les logements neufs (Sitadel), la superposition des courbes.
 */
import { describe, expect, it } from "vitest";
import { lireDido, lireTableauLogements } from "./logements";
import { lireCsv } from "./naissances";
import { caler, decalageNaissances, serieContexte } from "./superposition";

describe("Logements neufs (§LOGEMENTS)", () => {
  it("lit les lignes de DiDo : « Tous Logements » seulement, commencés absents s'ils ne sont pas connus", () => {
    const l = lireDido([
      { ANNEE: "2025", COMM: "28085", TYPE_LGT: "Tous Logements", LOG_AUT: 211, LOG_COM: null },
      { ANNEE: "2024", COMM: "28085", TYPE_LGT: "Tous Logements", LOG_AUT: 180, LOG_COM: 150 },
      { ANNEE: "2024", COMM: "28085", TYPE_LGT: "Individuel pur", LOG_AUT: 12, LOG_COM: 10 },
      { ANNEE: "2024", COMM: "45234", TYPE_LGT: "Tous Logements", LOG_AUT: 5, LOG_COM: 5 },
    ]);
    expect([...l.autorises.get("28085")!]).toEqual([[2025, 211], [2024, 180]]);
    expect([...l.commences.get("28085")!]).toEqual([[2024, 150]]);
    expect(l.autorises.has("45234")).toBe(false);
  });
  it("lit le CSV téléchargé sur DiDo (guillemets, « ; »)", () => {
    const t = '"ANNEE";"COMM";"TYPE_LGT";"LOG_AUT";"LOG_COM";"SDP_AUT";"SDP_COM"\n"2025";"28001";"Tous Logements";1;;104;\n"2024";"28001";"Tous Logements";3;2;300;210\n';
    const l = lireTableauLogements(lireCsv(t));
    expect([...l.autorises.get("28001")!]).toEqual([[2025, 1], [2024, 3]]);
    expect([...l.commences.get("28001")!]).toEqual([[2024, 2]]);
  });
});

describe("Superposition des courbes (§SUPERPOSITION)", () => {
  const n = new Map([
    ["28085", new Map([[2020, 400], [2021, 380], [2022, 360]])],
    ["28218", new Map([[2020, 100], [2021, 120]])],
  ]);
  it("décale les naissances de l'âge d'entrée et additionne les communes avec leur poids", () => {
    expect(decalageNaissances("ecoles")).toBe(3);
    expect(decalageNaissances("colleges")).toBe(11);
    expect(serieContexte(n, new Map([["28085", 1], ["28218", 0.5]]), [2023, 2024, 2025, 2026], 3)).toEqual([
      { an: 2023, source: 2020, valeur: 450 },
      { an: 2024, source: 2021, valeur: 440 },
      { an: 2025, source: 2022, valeur: 360 },
    ]);
    expect(serieContexte(n, null, [2021], 0)).toEqual([{ an: 2021, source: 2021, valeur: 500 }]);
  });
  it("part du même point que la courbe affichée à leur première rentrée commune", () => {
    const c = caler(
      [{ an: 2023, source: 2020, valeur: 400 }, { an: 2024, source: 2021, valeur: 300 }],
      [{ an: 2022, valeur: 100, nature: "publiee" }, { an: 2023, valeur: 110, nature: "publiee" }, { an: 2024, valeur: 108, nature: "publiee" }],
    );
    expect(c.map((p) => p.indice)).toEqual([110, 82.5]);
    expect(caler([{ an: 2030, source: 2027, valeur: 5 }], [{ an: 2022, valeur: 100, nature: "publiee" }])).toEqual([]);
  });
});
