/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.20.2 : la bibliothèque de procédures et l'édition à plusieurs en direct.
 */
import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { schemaProcedure } from "./editeurProcedure";
import { Collaboration, greffonCollaboration, rejouer } from "./collaboration";
import {
  destinatairesValidation, LigneJournal, PLAN_PROCEDURE, plierJournal, presencesActives, Procedure, rechercherProcedures, seancesDuJournal, statutProcedure, texteDuDocument,
} from "./procedures";
import type { Agent } from "./agents";

const schema = schemaProcedure();
const ligne = (id: number, base: number, n: number, client = "a", moment = id * 10, auteur = "a@x.fr"): LigneJournal => ({ id, procedure: 1, base, etapes: Array(n).fill({}), client, auteur, moment });

describe("plierJournal", () => {
  it("retient la première ligne arrivée sur une version, écarte les autres", () => {
    const p = plierJournal([ligne(3, 0, 2, "b"), ligne(1, 0, 1, "a"), ligne(2, 0, 4, "c"), ligne(4, 1, 1, "b")], 0);
    expect(p.retenues.map((r) => r.ligne.id)).toEqual([1, 4]);
    expect(p.ecartees.map((l) => l.id)).toEqual([2, 3]);
    expect(p.version).toBe(2);
    expect(p.dernierId).toBe(4);
  });
  it("reprend après une photo", () => {
    const p = plierJournal([ligne(5, 7, 1), ligne(6, 8, 2), ligne(7, 8, 1)], 7, 4);
    expect(p.version).toBe(10);
    expect(p.retenues.map((r) => r.debut)).toEqual([7, 8]);
  });
});

describe("séances, statut, recherche", () => {
  it("regroupe en séances : à plusieurs, sans silence de plus de dix minutes", () => {
    const p = plierJournal([ligne(1, 0, 1, "a", 100), ligne(2, 1, 1, "b", 150, "b@x.fr"), ligne(3, 2, 1, "b", 210, "b@x.fr"), ligne(4, 3, 1, "a", 2000)], 0);
    const s = seancesDuJournal(p.retenues);
    expect(s.map((x) => [x.auteurs, x.envois, x.versionAvant, x.versionApres])).toEqual([[["b@x.fr", "a@x.fr"], 3, 0, 3], [["a@x.fr"], 1, 3, 4]]);
  });
  const proc = (o: Partial<Procedure>): Procedure => ({ id: 1, nature: "Procédure", titre: "", resume: "", bureau: "Division", contenu: "", texte: "", version: 0, marque: 0, validations: [], creePar: "", creeLe: 0, modifieePar: "", modifieeLe: 0, archivee: false, ...o });
  it("statut : à valider, validée, modifiée depuis", () => {
    expect(statutProcedure(proc({}))).toBe("À valider");
    expect(statutProcedure(proc({ version: 4, validations: [{ le: 1, par: "x", version: 4 }] }))).toBe("Validée");
    expect(statutProcedure(proc({ version: 9, validations: [{ le: 1, par: "x", version: 4 }] }))).toBe("Modifiée depuis sa validation");
  });
  it("cherche sans accents, le titre d'abord, avec un extrait", () => {
    const ps = [
      proc({ id: 1, titre: "Commission des dérogations", texte: "Réunir la commission en mars." }),
      proc({ id: 2, titre: "Carte scolaire", texte: "Les dérogations accordées sont reportées dans le tableau." }),
      proc({ id: 3, titre: "Congés" }),
    ];
    const r = rechercherProcedures(ps, "derogation");
    expect(r.map((x) => x.procedure.id)).toEqual([1, 2]);
    expect(r[1].extrait).toContain("dérogations accordées");
  });
  it("texte brut d'un document", () => {
    expect(texteDuDocument(PLAN_PROCEDURE).split("\n")[0]).toBe("À quoi sert cette procédure");
  });
  it("demande de validation : chef du bureau et chef de division", () => {
    const a = (id: number, role: string, bureaux: string[]): Agent => ({ id, email: `${id}@x.fr`, prenom: "", nom: "", role, bureaux, actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false });
    const agents = [a(1, "Cheffe de bureau", ["1D"]), a(2, "Chef de bureau", ["2D"]), a(3, "Chef de division", ["Division"]), a(4, "Agent", ["1D"])];
    expect(destinatairesValidation("1D", agents, agents[3]).map((x) => x.id)).toEqual([1, 3]);
    expect(destinatairesValidation("Division", agents).map((x) => x.id)).toEqual([3]);
  });
  it("présences : une par personne, la plus récente, hors mon poste et hors délai", () => {
    const p = (id: number, email: string, client: string, moment: number) => ({ id, procedure: 1, email, client, ancre: 1, tete: 1, version: 0, moment });
    const r = presencesActives([p(1, "a@x.fr", "c1", 100), p(2, "a@x.fr", "c2", 130), p(3, "moi@x.fr", "moi", 130), p(4, "b@x.fr", "c3", 10)], 1, "moi", 140);
    expect(r.map((x) => x.id)).toEqual([2]);
  });
});

/* -------------------------------------------------------------------------------------------- */
/* Plusieurs postes simulés, des envois et des lectures dans le désordre : tous doivent converger. */

function hasard(graine: number) {
  let s = graine >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("édition à plusieurs", () => {
  for (const graine of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`converge (essai ${graine})`, async () => {
      const r = hasard(graine);
      const attendre = () => new Promise((ok) => setTimeout(ok, Math.floor(r() * 3)));
      const journal: LigneJournal[] = [];
      let prochain = 1;
      const initial = NoeudPM.fromJSON(schema, PLAN_PROCEDURE);
      const postes = ["a", "b", "c"].map((client) => {
        let etat = EditorState.create({ doc: initial, plugins: [greffonCollaboration(0, client)] });
        const moteur = new Collaboration({
          canal: {
            async lireJournal(apres) {
              await attendre();
              return journal.filter((l) => l.id > apres);
            },
            async ecrireEtapes(base, etapes, c) {
              await attendre();
              journal.push({ id: prochain++, procedure: 1, base, etapes: JSON.parse(JSON.stringify(etapes)), client: c, auteur: `${c}@x.fr`, moment: 0 });
            },
          },
          schema,
          client,
          doc: initial,
          version: 0,
          marque: 0,
          etat: () => etat,
          appliquer: (tr) => (etat = etat.apply(tr)),
        });
        return { client, moteur, lire: () => etat, ecrire: (f: (s: EditorState) => import("@tiptap/pm/state").Transaction | null) => {
          const tr = f(etat);
          if (tr) etat = etat.apply(tr);
        } };
      });
      const enCours: Promise<void>[] = [];
      for (let i = 0; i < 120; i++) {
        const p = postes[Math.floor(r() * postes.length)];
        p.ecrire((s) => {
          const taille = s.doc.content.size;
          for (let essai = 0; essai < 20; essai++) {
            const pos = 1 + Math.floor(r() * (taille - 1));
            const rp = s.doc.resolve(pos);
            if (!rp.parent.isTextblock) continue;
            const choix = r();
            if (choix < 0.6) return s.tr.insertText(`${p.client}${i} `, pos);
            if (choix < 0.85 && rp.parent.content.size > 0) {
              const fin = Math.min(rp.end(), pos + 1 + Math.floor(r() * 4));
              if (fin > pos) return s.tr.delete(pos, fin);
            }
            return s.tr.setSelection(TextSelection.create(s.doc, pos)).split(pos);
          }
          return null;
        });
        enCours.push(p.moteur.envoyer());
        if (r() < 0.3) enCours.push(postes[Math.floor(r() * postes.length)].moteur.recevoir());
        if (r() < 0.2) await attendre();
      }
      // Laisser tout le monde finir : envois, renvois des étapes écartées, lectures.
      for (let tour = 0; tour < 200 && postes.some((p) => p.moteur.enAttente()); tour++) {
        await Promise.all(enCours.splice(0));
        for (const p of postes) enCours.push(p.moteur.envoyer(), p.moteur.recevoir());
        await new Promise((ok) => setTimeout(ok, 5));
      }
      await Promise.all(enCours.splice(0));
      for (const p of postes) await p.moteur.recevoir();
      for (const p of postes) await p.moteur.recevoir();
      const docs = postes.map((p) => p.lire().doc);
      expect(postes.every((p) => !p.moteur.enAttente())).toBe(true);
      expect(docs[1].eq(docs[0])).toBe(true);
      expect(docs[2].eq(docs[0])).toBe(true);
      // Le journal rejoué depuis le texte de départ donne le même texte, et chaque frappe y est.
      const rejoue = rejouer(schema, initial, journal);
      expect(rejoue.doc.eq(docs[0])).toBe(true);
      expect(postes[0].moteur.photo().doc.eq(docs[0])).toBe(true);
      expect(journal.length).toBeGreaterThan(rejoue.pliage.retenues.length - 1);
      // Le cas difficile a bien eu lieu : des envois simultanés écartés, puis recalés et renvoyés.
      expect(rejoue.pliage.ecartees.length).toBeGreaterThan(0);
    });
  }

  it("rejoue jusqu'à une version donnée (la version validée)", () => {
    const initial = NoeudPM.fromJSON(schema, { type: "doc", content: [{ type: "paragraph" }] });
    let etat = EditorState.create({ doc: initial });
    const lignes: LigneJournal[] = [];
    let v = 0;
    for (const [i, mot] of ["Un ", "deux ", "trois"].entries()) {
      const tr = etat.tr.insertText(mot, etat.doc.content.size - 1);
      lignes.push({ id: i + 1, procedure: 1, base: v, etapes: tr.steps.map((s) => s.toJSON()), client: "a", auteur: "a@x.fr", moment: 0 });
      v += tr.steps.length;
      etat = etat.apply(tr);
    }
    expect(rejouer(schema, initial, lignes, 2).doc.textContent).toBe("Un deux ");
    expect(rejouer(schema, initial, lignes).doc.textContent).toBe("Un deux trois");
    // Une ligne abîmée est écartée, de la même façon partout.
    const abimee = [...lignes.slice(0, 1), { ...lignes[1], etapes: [{ stepType: "replace", from: 999, to: 1000 }] }];
    expect(rejouer(schema, initial, abimee).pliage.version).toBe(1);
  });
});

/* -------------------------------------------------------------------------------------------- */
/* 0.20.3 : l'export Word. */
import { strFromU8, unzipSync } from "fflate";
import { docxDepuisDocument, nomFichierWord } from "./exportWord";
import { MODELES_DOCUMENT } from "./procedures";
import { writeFileSync } from "node:fs";

describe("export Word", () => {
  it("de vrais titres, de vraies listes, des liens", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Étapes" }] },
        { type: "orderedList", attrs: { start: 1 }, content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Vérifier " }, { type: "text", text: "le dossier", marks: [{ type: "bold" }] }] },
            { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "pièces <signées> & datées" }] }] }] }] },
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Voir la note", marks: [{ type: "link", attrs: { href: "https://www.education.gouv.fr/" } }] }] }] },
        ] },
        { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Délai : deux mois." }] }] },
        { type: "horizontalRule" },
        { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Repart à 1" }] }] }] },
      ],
    };
    const octets = docxDepuisDocument(doc, "Instruire une dérogation");
    writeFileSync("/tmp/essai-export.docx", octets);
    const z = unzipSync(octets);
    const d = strFromU8(z["word/document.xml"]);
    expect(d).toContain('<w:pStyle w:val="Title"/>');
    expect(d).toContain('<w:pStyle w:val="Heading1"/>');
    expect(d).toContain('<w:ilvl w:val="1"/><w:numId w:val="1"/>');
    expect(d).toContain('<w:numId w:val="2"/>');
    expect(d).toContain('<w:numId w:val="3"/>');
    expect(d).toContain("pièces &lt;signées&gt; &amp; datées");
    expect(d).toContain('<w:hyperlink r:id="rIdLien1">');
    expect(d).toContain('<w:pStyle w:val="ARetenir"/>');
    expect(strFromU8(z["word/_rels/document.xml.rels"])).toContain('Target="https://www.education.gouv.fr/" TargetMode="External"');
    expect(strFromU8(z["word/numbering.xml"])).toContain('<w:num w:numId="3">');
    expect(nomFichierWord('Compte rendu : CDEN "mars"')).toBe("Compte rendu CDEN mars.docx");
  });
  it("chaque modèle de document s'exporte", () => {
    for (const m of MODELES_DOCUMENT) expect(unzipSync(docxDepuisDocument(m.doc, m.titre))["word/document.xml"].length).toBeGreaterThan(500);
  });
});
