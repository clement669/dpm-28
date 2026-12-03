/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT8 — Tests du lot 8 : la documentation intégrée (articles, ancres, captures, liens).
 *
 * C'est ici qu'on vérifie qu'aucun bouton d'aide ne pointe vers une ancre disparue : si l'un de ces
 * tests échoue après une retouche d'article, c'est presque toujours une ancre renommée.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ARTICLES, extrait, lireCible, rechercher } from "../aide";
import { BLAGUES_INITIALES, actionsBlaguesInitiales, LOT_BLAGUES } from "./blagues";
import { analyser, enLigne } from "./markdown";

const racine = join(__dirname, "..", "..");

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(dossier, e.name)) : [join(dossier, e.name)]));
}

describe("documentation", () => {
  it("analyse le Markdown sans interpréter de HTML", () => {
    const b = analyser("# Titre\n\nUn **gras** et <b>pas de HTML</b>.\n\n- un\n- deux\n\n> 💡 astuce\n\n## Section {#ici}\n![Légende](captures/x.png)");
    expect(b.map((x) => x.type)).toEqual(["titre", "paragraphe", "liste", "encadre", "titre", "image"]);
    expect(b[4]).toMatchObject({ ancre: "ici" });
    expect(enLigne("Voir [l'aide](aide:fiche#taches) et `Entrée`")).toEqual([
      { type: "texte", texte: "Voir " },
      { type: "lien", texte: "l'aide", cible: "aide:fiche#taches" },
      { type: "texte", texte: " et " },
      { type: "code", texte: "Entrée" },
    ]);
  });

  it("n'a aucun lien interne cassé", () => {
    for (const a of ARTICLES) {
      for (const b of a.blocs) {
        const textes = b.type === "liste" ? b.elements : b.type === "paragraphe" || b.type === "encadre" ? [b.texte] : [];
        for (const t of textes) {
          for (const x of enLigne(t)) {
            if (x.type !== "lien" || !x.cible.startsWith("aide:")) continue;
            const { article, ancre } = lireCible(x.cible.slice(5));
            expect(article, `${a.id} → ${x.cible}`).toBeDefined();
            if (ancre) expect(article!.blocs.some((y) => y.type === "titre" && y.ancre === ancre), `${a.id} → ${x.cible}`).toBe(true);
          }
        }
      }
    }
  });

  it("a toutes ses captures d'écran", () => {
    for (const a of ARTICLES) for (const b of a.blocs) if (b.type === "image") expect(existsSync(join(racine, "public", "aide", b.src)), b.src).toBe(true);
  });

  it("n'a aucun bouton d'aide qui pointe dans le vide", () => {
    const sources = fichiers(join(racine, "src")).filter((f) => f.endsWith(".tsx"));
    let n = 0;
    for (const f of sources) {
      for (const m of readFileSync(f, "utf8").matchAll(/<BoutonAide cible="([^"]+)"/g)) {
        n++;
        const { article, ancre } = lireCible(m[1]);
        expect(article, `${f} : ${m[1]}`).toBeDefined();
        if (ancre) expect(article!.blocs.some((y) => y.type === "titre" && y.ancre === ancre), `${f} : ${m[1]}`).toBe(true);
        expect(extrait(m[1]).length, m[1]).toBeGreaterThan(10);
      }
    }
    expect(n).toBeGreaterThan(15);
  });

  it("trouve les articles sans tenir compte des accents", () => {
    expect(rechercher("echeances tenues")[0].article.id).toBe("indicateurs");
    expect(rechercher("signature").some((r) => r.article.id === "situations")).toBe(true);
    expect(rechercher("x")).toEqual([]);
  });
});

describe("contenus livrés après coup", () => {
  it("n'ajoute que les blagues des lots plus récents", () => {
    expect(actionsBlaguesInitiales(1).map((a) => (a[3] as { Debut: string }).Debut)).toEqual(BLAGUES_INITIALES.filter((b) => b.lot === 2).map((b) => b.debut));
    expect(actionsBlaguesInitiales(LOT_BLAGUES)).toEqual([]);
    expect(actionsBlaguesInitiales()).toHaveLength(BLAGUES_INITIALES.length);
  });
});
