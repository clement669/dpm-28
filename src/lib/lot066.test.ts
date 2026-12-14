/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.66.0 (lot H) : proposer le logiciel pour Windows (§LOGICIEL-PROPOSER).
 */
import { describe, expect, it } from "vitest";
import { ABSENT_APRES_MS, appairageEnAttente, appareilConcerne, etatLogiciel, fenetreAuLancement, noterPassage, signalAEcrire } from "./logiciel";
import { lireParametres } from "./parametres";

const t = Date.UTC(2026, 11, 14, 20);
const vierge = { code: "", telecharge: 0, plusTard: 0, nePlus: false };

describe("0.66.0 — le logiciel proposé à tous", () => {
  it("ne le propose que dans le navigateur d'un PC Windows", () => {
    expect(appareilConcerne("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131", 0)).toBe(true);
    expect(appareilConcerne("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", 5)).toBe(false);
    expect(appareilConcerne("Mozilla/5.0 (Linux; Android 15) Mobile", 5)).toBe(false);
    expect(appareilConcerne("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
  });
  it("suit la logique : jamais téléchargé, téléchargé, présent", () => {
    expect(etatLogiciel(vierge, [], t)).toBe("jamais");
    expect(fenetreAuLancement(vierge, [], t)).toBe(true);
    expect(fenetreAuLancement({ ...vierge, plusTard: t + 1000 }, [], t)).toBe(false);
    expect(fenetreAuLancement({ ...vierge, nePlus: true }, [], t)).toBe(false);
    expect(etatLogiciel({ ...vierge, telecharge: t - 1000 }, [], t)).toBe("telecharge");
    const liste = noterPassage([], "abc", "0.13.0", t - 1000);
    expect(etatLogiciel({ ...vierge, telecharge: 1, code: "abc" }, liste, t)).toBe("present");
    expect(etatLogiciel({ ...vierge, telecharge: 1, code: "abc" }, liste, t + ABSENT_APRES_MS)).toBe("telecharge");
  });
  it("écrit le signal de vie avec mesure, et repère une demande d'appairage", () => {
    const liste = noterPassage([], "abc", "0.13.0", t);
    expect(signalAEcrire(liste, "abc", "0.13.0", t + 3600_000)).toBe(false);
    expect(signalAEcrire(liste, "abc", "0.13.1", t + 3600_000)).toBe(true);
    expect(signalAEcrire(liste, "abc", "0.13.0", t + 13 * 3600_000)).toBe(true);
    const demande = noterPassage(liste, "abc", "0.13.0", t, t);
    expect(appairageEnAttente(vierge, demande, t + 60_000)?.code).toBe("abc");
    expect(appairageEnAttente({ ...vierge, code: "abc" }, demande, t + 60_000)).toBeUndefined();
    expect(appairageEnAttente(vierge, demande, t + 3600_000)).toBeUndefined();
  });
  it("garde les logiciels dans les réglages", () => {
    expect(lireParametres('{"logiciels":[{"code":"abc","vu":5,"version":"1","appairage":0},{"x":1}]}').logiciels).toEqual([{ code: "abc", vu: 5, version: "1", appairage: 0 }]);
  });
});
