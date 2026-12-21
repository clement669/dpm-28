/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-93 — Version 0.93.0 : les quatre finitions de Rédiger. La police des champs (§CHAMP-POLICE), ma
 * police (§ECRITS-MA-POLICE), l'objet en gras (§OBJET-GRAS), les panneaux sur petit écran
 * (§PANNEAU-PETIT-ECRAN). Données fictives uniquement.
 */
import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { INTERLIGNES, POLICES, REGLAGES_PAR_DEFAUT, schemaProcedure, TAILLES } from "./editeurProcedure";
import { avecMaPolice, INTERLIGNES_DOCUMENT, libelleMaPolice, lireMaPolice, POLICE_OUTIL, POLICES_DOCUMENT, TAILLES_DOCUMENT } from "./maPolice";
import { lireParametres, ecrireParametres, PARAMETRES_PAR_DEFAUT } from "./parametres";
import { marquesIci } from "./noeudChamp";
import { documentDepuisCourrier } from "./courrierVersEcrit";
import { aRetenir, dansLaFenetre, estPetitEcran } from "../components/PanneauDeplacable";

describe("un champ posé prend la police du texte où il arrive (§CHAMP-POLICE)", () => {
  const schema = schemaProcedure();
  const arial14 = schema.marks.textStyle.create({ fontFamily: "Arial", fontSize: "14pt" });
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [schema.text("Bonjour ", [arial14, schema.marks.bold.create()]), schema.text("lien", [schema.marks.link.create({ href: "https://exemple.fr" }), arial14])]),
  ]);
  const noms = (m: readonly { type: { name: string } }[]) => m.map((x) => x.type.name).sort();

  it("au curseur : police, taille et gras ; jamais le lien", () => {
    const fin = EditorState.create({ schema, doc, selection: TextSelection.create(doc, 1 + "Bonjour lien".length) });
    expect(noms(marquesIci(fin))).toEqual(["textStyle"]);
    const milieu = EditorState.create({ schema, doc, selection: TextSelection.create(doc, 4) });
    expect(noms(marquesIci(milieu))).toEqual(["bold", "textStyle"]);
    expect(marquesIci(milieu).find((m) => m.type.name === "textStyle")?.attrs.fontSize).toBe("14pt");
  });

  it("à une position (champ tapé ou déposé) : le texte qui commence là", () => {
    const s = EditorState.create({ schema, doc });
    expect(noms(marquesIci(s, 1))).toEqual(["bold", "textStyle"]);
  });

  it("une sélection remplacée par un champ : l'habit de ses premiers mots", () => {
    const s = EditorState.create({ schema, doc, selection: TextSelection.create(doc, 1, 8) });
    expect(noms(marquesIci(s))).toEqual(["bold", "textStyle"]);
  });

  it("un champ porte la marque, et l'export Word la lit déjà", () => {
    const champ = schema.nodes.champ.create({ jeton: "Commune" }, null, [arial14]);
    expect(champ.marks[0].attrs.fontFamily).toBe("Arial");
  });
});

describe("ma police pour les nouveaux documents (§ECRITS-MA-POLICE)", () => {
  it("les listes restent d'accord avec celles de l'éditeur", () => {
    expect([...POLICES_DOCUMENT]).toEqual([...POLICES]);
    expect(TAILLES_DOCUMENT).toEqual(TAILLES);
    expect(INTERLIGNES_DOCUMENT).toEqual(INTERLIGNES);
    expect(POLICE_OUTIL).toEqual({ police: REGLAGES_PAR_DEFAUT.police, taille: REGLAGES_PAR_DEFAUT.taille, interligne: REGLAGES_PAR_DEFAUT.interligne });
  });

  it("lue prudemment, absente par défaut, retenue dans les réglages", () => {
    expect(PARAMETRES_PAR_DEFAUT.maPolice).toBeNull();
    expect(lireParametres("{}").maPolice).toBeNull();
    expect(lireMaPolice({ police: "Comic", taille: 500, interligne: 1.5 })).toEqual({ police: "Arial", taille: 11, interligne: 1.5 });
    const p = { ...PARAMETRES_PAR_DEFAUT, maPolice: { police: "Marianne" as const, taille: 12, interligne: 1.5 } };
    expect(lireParametres(ecrireParametres(p)).maPolice).toEqual({ police: "Marianne", taille: 12, interligne: 1.5 });
  });

  it("habille un départ, sans toucher à ce que le modèle fixe", () => {
    const ma = { police: "Marianne" as const, taille: 12, interligne: 1.5 };
    expect(avecMaPolice({ type: "doc" } as { type: string; attrs?: Record<string, unknown> }, ma).attrs).toEqual({ police: "Marianne", taille: 12, interligne: 1.5 });
    expect(avecMaPolice({ type: "doc", attrs: { police: "Arial", taille: null } }, ma).attrs).toEqual({ police: "Arial", taille: 12, interligne: 1.5 });
    const d = { type: "doc" };
    expect(avecMaPolice(d, null)).toBe(d);
  });

  it("se dit en clair", () => {
    expect(libelleMaPolice(POLICE_OUTIL)).toBe("Arial 11 pt");
    expect(libelleMaPolice({ police: "Marianne", taille: 10.5, interligne: 1.5 })).toBe("Marianne 10,5 pt, interligne 1,5");
  });
});

describe("toute la ligne d'objet en gras (§OBJET-GRAS)", () => {
  it("un courrier ouvert dans Rédiger", () => {
    const d = documentDepuisCourrier({ objet: "Mesures de carte scolaire à «Commune»", texte: "Texte.", signature: "" });
    const objet = d.content![1].content!;
    expect(objet.length).toBeGreaterThan(1);
    for (const n of objet) expect(n.marks?.some((m) => m.type === "bold")).toBe(true);
  });
});

describe("les panneaux de Rédiger sur un autre écran (§PANNEAU-PETIT-ECRAN)", () => {
  it("rangé contre le bord droit d'un grand écran, il reste contre le bord droit d'un petit", () => {
    const pose = { x: 1920 - 340 - 8, y: 300, l: 340, h: 500 };
    const r = aRetenir(pose, 1920, 1080);
    expect(r.fx).toBe(1);
    const ici = dansLaFenetre(r, 1366, 768);
    expect(ici.x + ici.l).toBe(1366 - 8);
    expect(ici.y + ici.h!).toBeLessThanOrEqual(768 - 8);
  });

  it("le panneau entier tient dans la fenêtre, d'après sa vraie hauteur", () => {
    const ici = dansLaFenetre({ x: 50, y: 700, l: 480 }, 1366, 768, 300);
    expect(ici.y + 300).toBeLessThanOrEqual(768 - 8);
    // Plus haut que la fenêtre : il s'aligne en haut.
    expect(dansLaFenetre({ x: 50, y: 700, l: 480 }, 1366, 600, 900).y).toBe(8);
  });

  it("une place d'avant (sans proportions) est recalée", () => {
    const ici = dansLaFenetre({ x: 1550, y: 450, l: 340, h: 560 }, 1366, 768);
    expect(ici.x).toBe(1366 - 340 - 8);
    expect(ici.y + ici.h!).toBeLessThanOrEqual(768 - 8);
  });

  it("sur petit écran, les panneaux restent dans la page", () => {
    expect(estPetitEcran(1000, 800)).toBe(true);
    expect(estPetitEcran(1366, 600)).toBe(true);
    expect(estPetitEcran(1366, 768)).toBe(false);
  });
});
