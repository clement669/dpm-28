/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.21.2 : l'envoi d'une pièce jointe porte l'en-tête qu'exige Grist (§DONNEES-PIECES-ENVOI).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("app/plugin/grist-plugin-api", () => ({
  docApi: { getAccessToken: async () => ({ token: "jeton", baseUrl: "https://grist.exemple.fr/api/docs/abc" }) },
}));

import { transportWidget } from "./transport";

afterEach(() => vi.unstubAllGlobals());

describe("envoi d'une pièce jointe", () => {
  it("POST avec X-Requested-With, et le numéro renvoyé par Grist", async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return new Response("[42]", { status: 200 });
    });
    const id = await transportWidget.envoyerFichier(new File(["x"], "bloc.png", { type: "image/png" }));
    expect(id).toBe(42);
    expect(appels[0].url).toBe("https://grist.exemple.fr/api/docs/abc/attachments?auth=jeton");
    expect(appels[0].init.method).toBe("POST");
    expect((appels[0].init.headers as Record<string, string>)["X-Requested-With"]).toBe("XMLHttpRequest");
  });
  it("une coupure donne un message en français, pas « Failed to fetch »", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    await expect(transportWidget.envoyerFichier(new File(["x"], "a.png"))).rejects.toThrow(/n'a pas pu être envoyé à Grist/);
  });
});
