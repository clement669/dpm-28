/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Albert en relecteur (§ALBERT-RELECTURE) : ce qui part, et ce qui revient en remarques.
 */
import { describe, expect, it } from "vitest";
import { lireRelecture, paragraphesARelire } from "./albertRelecture";

const p = "Par contre, il faut que les écoles de «Commune» répondent avant le 15 janvier.";

describe("relecture par Albert", () => {
  it("place les remarques sur le passage cité mot pour mot", () => {
    const r = lireRelecture('Voici : [{"extrait":"Par contre","suggestion":"En revanche","type":"style","message":"Tournure orale."}]', p);
    expect(r).toHaveLength(1);
    expect(p.slice(r[0].debut, r[0].fin)).toBe("Par contre");
    expect(r[0].origine).toBe("albert");
    expect(r[0].suggestions).toEqual(["En revanche"]);
  });
  it("écarte l'introuvable, l'identique, le champ perdu et le JSON cassé", () => {
    const r = lireRelecture(
      '[{"extrait":"pas dans le texte","suggestion":"x"},{"extrait":"il faut","suggestion":"il faut"},{"extrait":"de «Commune»","suggestion":"de la commune"}]',
      p,
    );
    expect(r).toEqual([]);
    expect(lireRelecture("pas de tableau", p)).toEqual([]);
  });
  it("ne garde que les paragraphes achevés et assez longs", () => {
    const t = `Court.\n${p}\nUn paragraphe en cours d'écriture sans point final pour l'instant`;
    const l = paragraphesARelire(t);
    expect(l).toHaveLength(1);
    expect(t.slice(l[0].debut, l[0].debut + l[0].texte.length)).toBe(p);
  });
});
