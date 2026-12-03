/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT10 — Tests du lot 10 : avatar, thème, accent, tuiles, raccourcis, météo.
 */
import { describe, expect, it } from "vitest";
import { Dossier } from "../donnees/modele";
import { Agent } from "./agents";
import { notificationsModification } from "./notifications";
import { ecrireParametres, lireParametres } from "./parametres";
import {
  adresseValide, avatarParDefaut, deplacer, domaine, EMOJIS, ICONES, lireAvatar, lireRaccourcis, MAX_RACCOURCIS, ordonnerTuiles, placer, TEINTES, themeEffectif,
  variablesAccent,
} from "./personnalisation";

const agent = (id: number): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role: "Agent", bureaux: ["2D"], actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false,
});
const dossier = (id: number, p: Partial<Dossier> = {}): Dossier => ({
  id, titre: `D${id}`, description: "", type: "Ponctuel", bureauPilote: "2D", responsable: 2, contributeurs: [3],
  echeance: null, avancement: "En cours", archive: false, creePar: "", creeLe: null, etiquettes: [], meteo: "", ...p,
});

describe("avatar", () => {
  it("est tiré au sort une fois pour toutes, sans bleu France", () => {
    const a = avatarParDefaut("Sophie.Martin@ac-orleans-tours.fr ");
    expect(avatarParDefaut("sophie.martin@ac-orleans-tours.fr")).toEqual(a);
    expect(TEINTES).not.toContain("blue-france");
    const tirages = Array.from({ length: 300 }, (_, i) => avatarParDefaut(`agent${i}@ac-orleans-tours.fr`));
    expect(new Set(tirages.map((t) => t.type))).toEqual(new Set(["initiales", "emoji", "icone"]));
    for (const t of tirages) {
      expect(TEINTES).toContain(t.teinte);
      if (t.type === "emoji") expect(EMOJIS).toContain(t.valeur);
      if (t.type === "icone") expect(ICONES).toContain(t.valeur);
    }
  });

  it("refuse les valeurs inattendues (photo d'un autre format, emoji hors liste, couleur inconnue)", () => {
    expect(lireAvatar({ type: "emoji", teinte: "green-menthe", valeur: "🦊" })).toEqual({ type: "emoji", teinte: "green-menthe", valeur: "🦊" });
    expect(lireAvatar({ type: "emoji", teinte: "green-menthe", valeur: "<b>" })).toBeNull();
    expect(lireAvatar({ type: "icone", teinte: "green-menthe", valeur: "fr-icon-star-line x" })).toBeNull();
    expect(lireAvatar({ type: "initiales", teinte: "rouge" })).toBeNull();
    expect(lireAvatar({ type: "photo", teinte: "pink-tuile", valeur: "data:image/jpeg;base64,AAAA" })?.type).toBe("photo");
    expect(lireAvatar({ type: "photo", teinte: "pink-tuile", valeur: "https://exemple.fr/moi.jpg" })).toBeNull();
    expect(lireAvatar({ type: "photo", teinte: "pink-tuile", valeur: "data:image/svg+xml;base64,AAAA" })).toBeNull();
    expect(lireAvatar({ type: "photo", teinte: "pink-tuile", valeur: `data:image/jpeg;base64,${"A".repeat(70_000)}` })).toBeNull();
    expect(lireAvatar("n'importe quoi")).toBeNull();
  });
});

describe("thème et accent", () => {
  it("suit l'appareil en mode « système »", () => {
    expect(themeEffectif("clair", true)).toBe("light");
    expect(themeEffectif("sombre", false)).toBe("dark");
    expect(themeEffectif("systeme", true)).toBe("dark");
    expect(themeEffectif("systeme", false)).toBe("light");
  });
  it("ne touche que des variables décoratives", () => {
    expect(Object.keys(variablesAccent("green-menthe"))).toEqual(["--accent-fond", "--accent-texte", "--accent-plein"]);
  });
  it("garde des réglages par défaut sûrs et relit ce qui a été enregistré", () => {
    const p = lireParametres("");
    expect([p.theme, p.accent, p.avatar, p.raccourcis, p.tuiles]).toEqual(["clair", "blue-ecume", null, [], { ordre: [], masquees: [] }]);
    const q = lireParametres(ecrireParametres({ ...p, theme: "systeme", accent: "pink-tuile", tuiles: { ordre: ["b", "a"], masquees: ["c"] } }));
    expect([q.theme, q.accent, q.tuiles]).toEqual(["systeme", "pink-tuile", { ordre: ["b", "a"], masquees: ["c"] }]);
    expect(lireParametres(JSON.stringify({ theme: "violet", accent: "blue-france" }))).toMatchObject({ theme: "clair", accent: "blue-ecume" });
  });
});

describe("tuiles", () => {
  const tuiles = ["a", "b", "c", "d"].map((id) => ({ id }));
  it("suivent l'ordre choisi ; les nouvelles tuiles se rangent à la fin, dans l'ordre d'origine", () => {
    const r = ordonnerTuiles([...tuiles, { id: "e" }], { ordre: ["c", "a"], masquees: ["b"] });
    expect(r.visibles.map((t) => t.id)).toEqual(["c", "a", "d", "e"]);
    expect(r.masquees.map((t) => t.id)).toEqual(["b"]);
  });
  it("ignorent une tuile disparue (droits changés)", () => {
    expect(ordonnerTuiles(tuiles, { ordre: ["x", "d", "a"], masquees: ["y"] }).visibles.map((t) => t.id)).toEqual(["d", "a", "b", "c"]);
  });
  it("se déplacent d'un cran ou par glisser-déposer", () => {
    expect(deplacer(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(deplacer(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(deplacer(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
    expect(placer(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(placer(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(placer(["a", "b"], "a", "a")).toEqual(["a", "b"]);
  });
});

describe("raccourcis", () => {
  it("n'acceptent que des pages de l'outil ou des sites web", () => {
    expect(adresseValide("#/dossiers/12")).toBe("#/dossiers/12");
    expect(adresseValide("docs.numerique.gouv.fr")).toBe("https://docs.numerique.gouv.fr/");
    expect(adresseValide("https://grist.numerique.gouv.fr/o/docs/")).toBe("https://grist.numerique.gouv.fr/o/docs/");
    expect(adresseValide("javascript:alert(1)")).toBeNull();
    expect(adresseValide("data:text/html,coucou")).toBeNull();
    expect(adresseValide("#/<script>")).toBeNull();
    expect(adresseValide("bonjour")).toBeNull();
  });
  it("sont relus avec prudence et limités", () => {
    const brut = [{ titre: "Ok", adresse: "#/aide" }, { titre: "Piège", adresse: "javascript:alert(1)" }, { titre: 3 }, ...Array.from({ length: 20 }, (_, i) => ({ titre: `S${i}`, adresse: `#/dossiers/${i}` }))];
    const r = lireRaccourcis(brut);
    expect(r.length).toBe(MAX_RACCOURCIS);
    expect(r[0]).toEqual({ titre: "Ok", adresse: "#/aide" });
    expect(r.some((x) => x.adresse.startsWith("javascript"))).toBe(false);
  });
  it("affichent un nom de site lisible", () => {
    expect(domaine("https://www.education.gouv.fr/x")).toBe("education.gouv.fr");
    expect(domaine("#/aide")).toBe("Pilotage DPM");
  });
});

describe("météo", () => {
  it("prévient les personnes du dossier, en bon français", () => {
    const data = { agents: [agent(1), agent(2), agent(3)], dossiers: [dossier(1)], taches: [], jalons: [] };
    const [n] = notificationsModification("Dossiers", 1, { Meteo: "" }, { Meteo: "Orageux" }, agent(1), data);
    expect(n.destinataires).toEqual([2, 3]);
    expect(n.texte).toBe("P1 N1 a changé la météo du dossier « D1 » : 🌧️ ça se complique.");
    const [m] = notificationsModification("Dossiers", 1, { Avancement: "En cours" }, { Avancement: "Terminé" }, agent(1), data);
    expect(m.texte).toBe("P1 N1 a changé l'avancement du dossier « D1 » : Terminé.");
    const [e] = notificationsModification("Dossiers", 1, { Meteo: "Nuageux" }, { Meteo: "" }, agent(1), data);
    expect(e.texte).toBe("P1 N1 a changé la météo du dossier « D1 » (effacée).");
  });
});
