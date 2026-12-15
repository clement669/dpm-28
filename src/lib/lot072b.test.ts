/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * 0.72.0 : les règles de la charte du Journal officiel (§REDACTION-CHARTE-JO).
 */
import { describe, expect, it } from "vitest";
import { ContexteRedaction, relire } from "./redaction";

const ctx: ContexteRedaction = { profil: "courrier" };
const jo = (texte: string) => relire(texte, ctx).filter((r) => r.regle.startsWith("jo.")).map((r) => `${r.regle}:${r.extrait}→${r.suggestions[0] ?? ""}`);

describe("charte du Journal officiel", () => {
  it("ordinaux, fractions", () => {
    expect(jo("le 2ème échelon, au XVIIIème siècle, le 1ier jour, 1/25e")).toEqual([
      "jo.ordinaux:2ème→2e", "jo.ordinaux:XVIIIème→XVIIIe", "jo.ordinaux:1ier→premier", "jo.ordinaux:1/25e→1/25",
    ]);
    expect(jo("le 2e échelon, au XVIIIe siècle")).toEqual([]);
  });
  it("trimestres et semestres en lettres", () => {
    expect(jo("au 1er trimestre et au 2nd semestre, puis le 3e trimestre")).toEqual(["jo.semestres:1er→premier", "jo.semestres:2nd→second", "jo.semestres:3e→troisième"]);
  });
  it("etc., points de suspension, parenthèses", () => {
    expect(jo("des tableaux, etc... et puis.... ( voir annexe )")).toEqual(["jo.etc:etc...→etc.", "jo.etc:....→…", "jo.parentheses:( →(", "jo.parentheses: )→)"]);
  });
  it("sigles, civilités, numéro, code postal, unités", () => {
    expect(jo("La S.N.C.F. écrit à Mr Durand et à Melle Roy.")).toEqual(["jo.sigles-points:S.N.C.F.→SNCF", "jo.civilites:Mr→Monsieur", "jo.civilites:Melle→Madame"]);
    expect(jo("la question N° 12 et le n°14")).toEqual(["jo.numero:N°→n°", "jo.numero:n°1→n°\u00a01"]);
    expect(jo("15 place de la République\n28 000 Chartres")).toEqual(["jo.code-postal:28 000→28000"]);
    expect(jo("à 12 kms, 20 Kg, 37°C")).toEqual(["jo.unites:kms→km", "jo.unites:Kg→kg", "jo.unites:7°C→7\u00a0°C"]);
    expect(jo("28000 Chartres, 12 km, 20 kg, 37 °C, n° 12, SNCF")).toEqual([]);
  });
});
