/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Tests de la version 0.28.0 (lot 17c) : les repères dans la messagerie (§ICI, §TCHAT).
 */
import { describe, expect, it } from "vitest";
import { cleRepere, lienRepere, repereDossier, reperePage } from "./reperes";
import { apercu, directVivant, libelleOption, reponseEnTete, votesDe, encoderMentions, epingles, estCache, mentionne, MessageTchat, morceauxMessage, motEnCours, suiveurs, texteEnClair } from "./tchat";

describe("repères dans la messagerie", () => {
  it("désigne une page de l'outil", () => {
    const p = reperePage("#/calendrier", "Calendrier");
    expect(cleRepere(p)).toBe("page:#/calendrier");
    expect(lienRepere(p)).toBe("#/calendrier");
    expect(p.titre).toBe("Calendrier");
    expect(reperePage("", "").titre).toBe("Pilotage DPM");
  });
  it("résume un message et reconnaît les contenus de service", () => {
    const d = repereDossier({ id: 3, titre: "Carte scolaire 2027" });
    expect(apercu({ t: "repere", repere: d, ici: true })).toBe("Où j'en suis : Carte scolaire 2027");
    expect(apercu({ t: "repere", repere: d })).toBe("Repère : Carte scolaire 2027");
    expect(apercu({ t: "texte", texte: "Bonjour" })).toBe("Bonjour");
    expect(estCache({ t: "reaction", cible: 1, emoji: "👍" })).toBe(true);
    expect(estCache({ t: "repere", repere: d })).toBe(false);
  });
  it("dit si un partage en direct est vivant, et qui le suit", () => {
    const d = repereDossier({ id: 3, titre: "Carte scolaire 2027" });
    expect(directVivant({ t: "repere", repere: d, direct: { actif: true, depuis: 0, le: 1000 } }, 1100)).toBe(true);
    expect(directVivant({ t: "repere", repere: d, direct: { actif: true, depuis: 0, le: 1000 } }, 1200)).toBe(false);
    expect(directVivant({ t: "repere", repere: d, direct: { actif: false, depuis: 0, le: 1000 } }, 1001)).toBe(false);
    const msg = (id: number, auteur: string): MessageTchat => ({ id, conversation: 1, version: 1, auteur, quand: id, visibleLe: 0, contenu: "", supprime: false });
    const liste = [msg(2, "a@x.fr"), msg(3, "b@x.fr"), msg(4, "a@x.fr")];
    const contenus = new Map([
      [2, { t: "suivi" as const, cible: 1, actif: true }],
      [3, { t: "suivi" as const, cible: 1, actif: true }],
      [4, { t: "suivi" as const, cible: 1, actif: false }],
    ]);
    expect(suiveurs(1, liste, contenus)).toEqual(["b@x.fr"]);
  });
  it("code et relit les mentions", () => {
    const d = repereDossier({ id: 3, titre: "Carte scolaire 2027" });
    const e = encoderMentions("Bonjour @Hélène Morin, vois #Carte scolaire 2027 et @Hélène Mori", [
      { texte: "@Hélène Morin", agent: 12 },
      { texte: "#Carte scolaire 2027", repere: d },
    ]);
    expect(e.texte).toBe("Bonjour @[[a:12]], vois #[[r:0]] et @Hélène Mori");
    expect(e.reperes).toEqual([d]);
    expect(morceauxMessage(e.texte, e.reperes)).toEqual(["Bonjour ", { agent: 12 }, ", vois ", { repere: d }, " et @Hélène Mori"]);
    const c = { t: "texte" as const, texte: e.texte, reperes: e.reperes };
    expect(texteEnClair(c, () => "Hélène")).toBe("Bonjour @Hélène, vois #Carte scolaire 2027 et @Hélène Mori");
    expect(mentionne(c, 12)).toBe(true);
    expect(mentionne(c, 1)).toBe(false);
  });
  it("repère le mot en cours après @ ou #", () => {
    expect(motEnCours("Bonjour @Hél")).toEqual({ signe: "@", requete: "Hél", debut: 8 });
    expect(motEnCours("#")).toEqual({ signe: "#", requete: "", debut: 0 });
    expect(motEnCours("courriel@ac")).toBeNull();
    expect(motEnCours("@a b c d e")).toBeNull();
  });
  it("tient la liste des épingles", () => {
    const msg = (id: number): MessageTchat => ({ id, conversation: 1, version: 1, auteur: "a@x.fr", quand: id, visibleLe: 0, contenu: "", supprime: false });
    const contenus = new Map([
      [5, { t: "epingle" as const, cible: 1 }],
      [6, { t: "epingle" as const, cible: 2 }],
      [7, { t: "epingle" as const, cible: 1, retire: true }],
      [8, { t: "epingle" as const, cible: 3 }],
    ]);
    expect(epingles([msg(1), msg(2), msg(3), msg(5), msg(6), msg(7), msg(8)], contenus)).toEqual([3, 2]);
  });
  it("compte les votes d'un sondage", () => {
    const msg = (id: number, auteur: string): MessageTchat => ({ id, conversation: 1, version: 1, auteur, quand: id, visibleLe: 0, contenu: "", supprime: false });
    const contenus = new Map([
      [2, { t: "vote" as const, cible: 1, choix: [0] }],
      [3, { t: "vote" as const, cible: 1, choix: [1] }],
      [4, { t: "vote" as const, cible: 1, choix: [1, 2] }],
    ]);
    const v = votesDe(1, [msg(2, "a@x.fr"), msg(3, "b@x.fr"), msg(4, "a@x.fr")], contenus);
    expect(v.get(0)).toBeUndefined();
    expect(v.get(1)).toEqual(["a@x.fr", "b@x.fr"]);
    expect(reponseEnTete(v, 3)).toBe(1);
    expect(reponseEnTete(new Map(), 3)).toBe(-1);
    expect(libelleOption({ libelle: "", jour: "2026-12-15", debut: "14:00", fin: "15:30" })).toBe("mardi 15 décembre, 14 h – 15 h 30");
  });
});
