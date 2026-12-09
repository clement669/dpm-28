/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-0-39 — Tests des versions 0.39 : écoles fragiles, structures pédagogiques, marge par école.
 */
import { describe, expect, it } from "vitest";
import { lireContexte } from "../technique/historique";
import { FRAGILITE_DEFAUT, fragiliteDe, lireFragilite, seuilAssoupli, texteCriteres } from "./fragilite";
import { diagnostic, texteDiagnostic } from "./seuils";

const ecole = (x: Partial<{ ep: "" | "REP" | "REP+"; rural: boolean; ruralEloigne: boolean; ter: boolean; ips: number | null }> = {}) => ({ ep: "" as const, rural: false, ruralEloigne: false, ter: false, ips: null, ...x });

describe("Écoles fragiles (§FRAGILITE)", () => {
  it("repère les critères et additionne les tolérances, jusqu'au plafond", () => {
    const f = fragiliteDe([ecole({ ruralEloigne: true, ter: true, ips: 85 })], FRAGILITE_DEFAUT);
    expect(f.criteres).toEqual(["ruralEloigne", "rural", "ter", "ips"]);
    // 1 + 0,5 + 1 + 1 = 3,5, plafonné à 2.
    expect(f.tolerance).toBe(2);
    expect(texteCriteres(f.criteres)).toBe("Rural éloigné, TER, IPS faible");
  });
  it("ne compte pas l'éducation prioritaire par défaut (elle a ses seuils), mais la repère", () => {
    const f = fragiliteDe([ecole({ ep: "REP+" })], FRAGILITE_DEFAUT);
    expect(f).toEqual({ criteres: ["repPlus"], tolerance: 0 });
  });
  it("prend les critères d'un RPI dans toutes ses écoles", () => {
    const f = fragiliteDe([ecole(), ecole({ rural: true })], FRAGILITE_DEFAUT);
    expect(f).toEqual({ criteres: ["rural"], tolerance: 0.5 });
  });
  it("IPS faible : strictement sous le seuil réglé", () => {
    expect(fragiliteDe([ecole({ ips: 90 })], FRAGILITE_DEFAUT).criteres).toEqual([]);
    expect(fragiliteDe([ecole({ ips: 89.9 })], FRAGILITE_DEFAUT).criteres).toEqual(["ips"]);
  });
  it("abaisse les seuils, l'ouverture seulement si on l'a choisi", () => {
    const f = { criteres: ["ter" as const], tolerance: 1.5 };
    expect(seuilAssoupli({ ouverture: 27, fermeture: 20 }, f, FRAGILITE_DEFAUT)).toEqual({ ouverture: 25.5, fermeture: 18.5 });
    expect(seuilAssoupli({ ouverture: 27, fermeture: 20 }, f, { ...FRAGILITE_DEFAUT, ouvertures: false })).toEqual({ ouverture: 27, fermeture: 18.5 });
  });
  it("relit des réglages abîmés sans erreur", () => {
    const r = lireFragilite({ tolerances: { ter: "1,5", rural: "abc", ips: 99 }, plafond: -3, ipsFaible: "88", ouvertures: "oui" });
    expect(r.tolerances.ter).toBe(1.5);
    expect(r.tolerances.rural).toBe(FRAGILITE_DEFAUT.tolerances.rural);
    expect(r.tolerances.ips).toBe(5);
    expect(r.plafond).toBe(0);
    expect(r.ipsFaible).toBe(88);
    expect(r.ouvertures).toBe(true);
  });
  it("une fermeture évitée par la tolérance n'est plus signalée ; le texte dit le seuil abaissé", () => {
    // 3 classes, 56 élèves : 18,7 par classe, sous la fermeture à 19.
    expect(diagnostic(56, 3, { ouverture: 26, fermeture: 19 }, 0)?.signal).toBe("fermeture");
    const base = { ouverture: 26, fermeture: 19 };
    const assoupli = seuilAssoupli(base, { criteres: ["ruralEloigne"], tolerance: 1 }, FRAGILITE_DEFAUT);
    expect(diagnostic(56, 3, assoupli, 0, base)).toBeNull();
    const d = diagnostic(50, 3, assoupli, 0, base)!;
    expect(d.signal).toBe("fermeture");
    expect(d.seuilBase).toBe(19);
    expect(texteDiagnostic(d).long).toContain("Seuil abaissé de 19 à 18 pour une école fragile.");
  });
});

describe("Contexte publié (IPS, TER)", () => {
  it("garde l'IPS le plus récent, ignore « NS » et les UAI invalides", () => {
    const c = lireContexte(
      [
        { rentree_scolaire: "2023-2024", uai: "0280001a", ips: "91.5" },
        { rentree_scolaire: "2024-2025", uai: "0280001A", ips: "88.2" },
        { rentree_scolaire: "2024-2025", uai: "0280002B", ips: "NS" },
        { rentree_scolaire: "2024-2025", uai: "XX", ips: "100" },
      ],
      [{ uai: "0280003C" }, { uai: "0280003C" }, { uai: "" }],
    );
    expect(c).toEqual({ ips: [["0280001A", 88.2]], ipsAn: "2024-2025", ter: ["0280003C"] });
  });
});

import { classesNecessaires, effectifsStructure, repartir, STRUCTURES_DEFAUT, texteStructure } from "./structures";

const eff = (x: Partial<Record<"tps" | "ps" | "ms" | "gs" | "cp" | "ce1" | "ce2" | "cm1" | "cm2", number>>) => effectifsStructure(x);

describe("Structures pédagogiques (§STRUCTURES)", () => {
  it("répartit en niveaux voisins, en partageant un niveau au besoin", () => {
    const s = repartir(eff({ cp: 24, ce1: 22, ce2: 27, cm1: 25, cm2: 23 }), 5, STRUCTURES_DEFAUT)!;
    expect(s.tient).toBe(true);
    expect(s.classes.reduce((t, c) => t + c.eleves, 0)).toBe(121);
    expect(s.effectifMax).toBeLessThanOrEqual(28);
    expect(s.niveauxMax).toBeLessThanOrEqual(2);
  });
  it("compte la TPS avec la PS", () => {
    expect(eff({ tps: 4, ps: 10 }).ps).toBe(14);
  });
  it("l'exemple de Clément : peu d'élèves aux deux bouts, la moyenne ne suffit pas", () => {
    // 3 PS, 20 MS, 15 GS, 2 CM2 en 3 classes : 13,3 de moyenne ; en 2 classes, un cours GS-CM2 serait absurde
    // mais les niveaux vides entre les deux ne comptent pas : MS-GS 35 dépasse 28.
    const e = eff({ ps: 3, ms: 20, gs: 15, cm2: 2 });
    expect(repartir(e, 3, STRUCTURES_DEFAUT)!.tient).toBe(true);
    expect(repartir(e, 1, STRUCTURES_DEFAUT)).toBeNull();
  });
  it("refuse un cours à 4 niveaux quand l'école a assez de classes pour l'éviter", () => {
    // 8 niveaux, 6 classes : au plus 3 niveaux par classe ; 5 classes de 25 ou moins.
    const e = eff({ ps: 3, ms: 20, gs: 15, cp: 18, ce1: 20, ce2: 17, cm1: 15, cm2: 2 });
    const cinq = repartir(e, 5, STRUCTURES_DEFAUT)!;
    expect(cinq.tient).toBe(true);
    expect(texteStructure(cinq).split(" · ")).toHaveLength(5);
    // 2 classes pour 5 niveaux : 3 niveaux admis ; mais 25 CM2 imposent un CP-CE1-CE2-CM1.
    const d = repartir(eff({ cp: 5, ce1: 5, ce2: 5, cm1: 5, cm2: 25 }), 2, { ...STRUCTURES_DEFAUT, niveauxMax: 2 })!;
    expect(d.niveauxMax).toBe(4);
    expect(d.tient).toBe(false);
  });
  it("admet la classe unique d'une petite école (le nombre de classes l'impose)", () => {
    const e = eff({ ps: 3, ms: 2, gs: 3, cp: 2, ce1: 3, ce2: 2, cm1: 3, cm2: 2 });
    const s = repartir(e, 1, STRUCTURES_DEFAUT)!;
    expect(s.niveauxMax).toBe(8);
    expect(s.tient).toBe(true);
  });
  it("dédouble GS, CP et CE1 en éducation prioritaire", () => {
    const e = eff({ gs: 24, cp: 22, ce1: 25 });
    expect(classesNecessaires(e, STRUCTURES_DEFAUT, true)).toBe(2 + 2 + 3);
    expect(classesNecessaires(e, STRUCTURES_DEFAUT, false)).toBe(3);
    const s = repartir(e, 7, STRUCTURES_DEFAUT, true)!;
    expect(s.classes.every((c) => c.parts.length === 1 && c.eleves <= 12)).toBe(true);
  });
  it("calcule vite une grande école", () => {
    const e = eff({ ps: 40, ms: 45, gs: 42, cp: 50, ce1: 48, ce2: 52, cm1: 47, cm2: 49 });
    const t = performance.now();
    expect(classesNecessaires(e, STRUCTURES_DEFAUT)).toBe(14);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe("Diagnostic et structure", () => {
  it("dit une fermeture à revoir et une ouverture exigée par la structure", () => {
    const f = texteDiagnostic({ signal: "fermeture", eleves: 3, seuil: 19, structure: "fermetureImpossible", raison: "il faudrait un cours à 4 niveaux" });
    expect(f.court).toBe("Fermeture à revoir");
    expect(f.long).toContain("il faudrait un cours à 4 niveaux");
    expect(texteDiagnostic({ signal: "ouverture", eleves: 0, seuil: 26, structure: "ouvertureNecessaire", raison: "x" }).court).toBe("Ouverture (structure)");
  });
});

import { justesseEcole, type Controle } from "./projections";

describe("Marge propre à chaque école (§PROJECTIONS-MARGE-ECOLE)", () => {
  const ctl = (an: number, ecarts: Record<string, number>): Controle => ({ an, ecoles: 2, projete: 0, reel: 0, biais: 0, erreurMoyenne: 0, erreurRelative: 0.05, parEcole: new Map(Object.entries(ecarts)) });
  it("tempère l'écart propre par l'écart attendu selon le nombre de contrôles", () => {
    const c = [ctl(2026, { A: -4, B: 10 }), ctl(2025, { A: -6 }), ctl(2024, { A: -2 })];
    const a = justesseEcole(c, "A", 100);
    // Propre 4 (moyenne de 4, 6, 2) ; commune 5 ; poids 3/5 : 0,6 × 4 + 0,4 × 5 = 4,4.
    expect(a).toMatchObject({ propre: 4, commune: 5, marge: 4, sens: "dessous" });
    expect(a.ecarts.map((x) => x.an)).toEqual([2026, 2025, 2024]);
    // Un seul contrôle de 10 : 1/3 × 10 + 2/3 × 5 ≈ 6,7.
    expect(justesseEcole(c, "B", 100)).toMatchObject({ propre: 10, marge: 7, sens: null });
  });
  it("sans contrôle, reprend l'écart d'une école de cette taille", () => {
    expect(justesseEcole([], "Z", 200)).toMatchObject({ propre: null, commune: 10, marge: 10 });
  });
});
