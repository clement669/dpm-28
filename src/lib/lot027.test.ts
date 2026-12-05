/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.27.0 (lot 17b) : la messagerie chiffrée (§CHIFFREMENT, §TCHAT).
 */
import { describe, expect, it } from "vitest";
import {
  chiffrer, creerSecours, dechiffrer, empreinte, envelopper, genererCleConversation, genererPaire, genererSecret, nomDuPoste, normaliserSecret, ouvrirEnveloppe, ouvrirSecours, secretValide,
} from "../technique/chiffrement";
import type { Agent } from "./agents";
import {
  Conversation, dernieresLectures, enveloppesManquantes, envoiDiffereSuggere, lecteurs, MessageTchat, nonLusTchat, Poste, postesFiables, quandLisible, reactionsDe, titreConversation,
} from "./tchat";

const agent = (id: number, email: string, prenom = "A", nom = "B") => ({ id, email, prenom, nom, actif: true }) as unknown as Agent;
const poste = (x: Partial<Poste>): Poste => ({ id: 0, agent: 0, email: "", nature: "poste", nom: "", publique: { kty: "EC" }, priveeChiffree: "", etat: "confirme", creeLe: 0, confirmePar: "", confirmeLe: 0, ...x });
const conv = (x: Partial<Conversation>): Conversation => ({ id: 1, nature: "directe", nomChiffre: "", membres: [1, 2], version: 1, creePar: "", creeLe: 0, dernierMessage: 0, ...x });
const msg = (x: Partial<MessageTchat>): MessageTchat => ({ id: 0, conversation: 1, version: 1, auteur: "", quand: 0, visibleLe: 0, contenu: "", supprime: false, ...x });

describe("chiffrement", () => {
  it("scelle une clé de conversation pour un poste, et lui seul l'ouvre", async () => {
    const poste1 = await genererPaire();
    const autre = await genererPaire();
    const cle = await genererCleConversation();
    const env = await envelopper(cle, poste1.publique, "12:1");
    const ouverte = await ouvrirEnveloppe(env, poste1.privee, "12:1");
    const texte = await chiffrer({ t: "texte", texte: "Bonjour, c'est confidentiel ✅" }, ouverte, "12:1");
    expect(await dechiffrer(texte, cle, "12:1")).toEqual({ t: "texte", texte: "Bonjour, c'est confidentiel ✅" });
    await expect(ouvrirEnveloppe(env, autre.privee, "12:1")).rejects.toThrow();
    // Recopiée dans une autre conversation, l'enveloppe ne s'ouvre pas ; le message non plus.
    await expect(ouvrirEnveloppe(env, poste1.privee, "13:1")).rejects.toThrow();
    await expect(dechiffrer(texte, cle, "12:2")).rejects.toThrow();
  });
  it("garde une clé de secours derrière un secret", async () => {
    const s = genererSecret();
    expect(s).toMatch(/^([0-9A-Z]{5}-){7}[0-9A-Z]{5}$/);
    expect(secretValide(s.toLowerCase().replace(/-/g, " "))).toBe(true);
    expect(normaliserSecret("ab-cd o il")).toBe("ABCD011");
    const sec = await creerSecours(s, "Moi@x.fr");
    const cle = await genererCleConversation();
    const env = await envelopper(cle, sec.publique, "5:2");
    const privee = await ouvrirSecours(sec.priveeChiffree, s.toLowerCase(), "moi@x.fr");
    expect(await dechiffrer(await chiffrer("ok", await ouvrirEnveloppe(env, privee, "5:2"), "x"), cle, "x")).toBe("ok");
    await expect(ouvrirSecours(sec.priveeChiffree, genererSecret(), "moi@x.fr")).rejects.toThrow();
    expect(await empreinte(sec.publique)).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  });
  it("nomme le poste", () => {
    expect(nomDuPoste("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Safari/604.1")).toBe("Safari sur iPhone");
    expect(nomDuPoste("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120 Safari/537 Edg/120")).toBe("Edge sur Windows");
  });
});

describe("messagerie", () => {
  const moi = agent(1, "moi@x.fr", "Clément", "Gagnot");
  const helene = agent(2, "helene@x.fr", "Hélène", "Morin");
  it("ne remet les clés qu'aux postes fiables", () => {
    const postes = [
      poste({ id: 1, agent: 1, email: "moi@x.fr", confirmePar: "premier", creeLe: 1 }),
      poste({ id: 2, agent: 1, email: "moi@x.fr", confirmePar: "poste:1", creeLe: 2 }),
      poste({ id: 3, agent: 1, email: "intrus@x.fr", confirmePar: "poste:1", creeLe: 3 }),
      poste({ id: 4, agent: 1, email: "moi@x.fr", confirmePar: "premier", creeLe: 4 }),
      poste({ id: 5, agent: 1, email: "moi@x.fr", nature: "secours", confirmePar: "poste:2", creeLe: 5 }),
      poste({ id: 6, agent: 1, email: "moi@x.fr", confirmePar: "secours", creeLe: 6 }),
      poste({ id: 7, agent: 1, email: "moi@x.fr", etat: "attente", creeLe: 7 }),
      poste({ id: 8, agent: 1, email: "moi@x.fr", confirmePar: "poste:5", creeLe: 8 }),
    ];
    expect(postesFiables(postes, moi).map((p) => p.id)).toEqual([1, 2, 5, 6]);
    const c = conv({ membres: [1, 2] });
    const ph = [poste({ id: 20, agent: 2, email: "helene@x.fr", confirmePar: "premier" })];
    expect(enveloppesManquantes(c, 1, [moi, helene], [...postes, ...ph], [{ id: 1, conversation: 1, version: 1, poste: 1, contenu: "" }]).map((p) => p.id)).toEqual([2, 5, 6, 20]);
  });
  it("nomme, compte et accuse réception", () => {
    expect(titreConversation(conv({}), [moi, helene], 1)).toBe("Hélène Morin");
    expect(titreConversation(conv({ nature: "groupe", membres: [1, 2] }), [moi, helene], 1)).toBe("Hélène");
    expect(titreConversation(conv({ nature: "groupe" }), [moi, helene], 1, "Équipe 2D")).toBe("Équipe 2D");
    const c = conv({});
    const ms = [msg({ id: 10, auteur: "helene@x.fr" }), msg({ id: 11, auteur: "helene@x.fr" }), msg({ id: 12, auteur: "moi@x.fr" }), msg({ id: 13, auteur: "helene@x.fr", visibleLe: 9e9 }), msg({ id: 14, auteur: "helene@x.fr" })];
    const lectures = [{ id: 1, conversation: 1, agent: 1, dernierLu: 10, quand: 0 }, { id: 2, conversation: 1, agent: 2, dernierLu: 12, quand: 0 }];
    const contenus = new Map<number, never>([[14, { t: "reaction", cible: 12, emoji: "👍" } as never]]);
    expect(nonLusTchat(ms, lectures, c, moi, 1000, contenus)).toBe(1);
    expect(lecteurs(ms[2], c, lectures, [moi, helene]).map((a) => a.id)).toEqual([2]);
    expect([...dernieresLectures(ms.slice(0, 3), c, lectures, [moi, helene])].map(([id, as]) => [id, as.map((a) => a.id)])).toEqual([[10, [1]], [12, [2]]]);
  });
  it("tient les réactions", () => {
    const ms = [msg({ id: 2, auteur: "a" }), msg({ id: 3, auteur: "b" }), msg({ id: 4, auteur: "a" })];
    const contenus = new Map<number, never>([
      [2, { t: "reaction", cible: 1, emoji: "👍" } as never],
      [3, { t: "reaction", cible: 1, emoji: "👍" } as never],
      [4, { t: "reaction", cible: 1, emoji: "👍", retire: true } as never],
    ]);
    expect([...reactionsDe(1, ms, contenus)]).toEqual([["👍", ["b"]]]);
  });
  it("suggère l'envoi différé hors des horaires", () => {
    expect(envoiDiffereSuggere(new Date(2026, 11, 4, 10, 0))).toBeNull();
    expect(envoiDiffereSuggere(new Date(2026, 11, 4, 18, 0))).toEqual(new Date(2026, 11, 7, 8, 30)); // vendredi soir → lundi
    expect(envoiDiffereSuggere(new Date(2026, 11, 8, 6, 50))).toEqual(new Date(2026, 11, 8, 8, 30)); // tôt le matin → le jour même
    expect(envoiDiffereSuggere(new Date(2026, 11, 24, 19, 0))).toEqual(new Date(2026, 11, 28, 8, 30)); // Noël, puis le week-end
    expect(quandLisible(new Date(2026, 11, 5, 8, 30), new Date(2026, 11, 4, 18))).toBe("demain à 8 h 30");
  });
});
