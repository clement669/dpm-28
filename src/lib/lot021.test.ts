/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * Version 0.21.0 : mise en forme avancée, images, en-tête de courrier, export Word complet.
 * Données fictives uniquement.
 */
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { EditorState } from "@tiptap/pm/state";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { writeFileSync } from "node:fs";
import { schemaProcedure, reglagesDe } from "./editeurProcedure";
import { Collaboration, greffonCollaboration, rejouer } from "./collaboration";
import { docxDepuisDocument, piecesDuDocument } from "./exportWord";
import { dateEnLettres, joindreNumeros, ligneDirecte, lignesSuivi, lirePapier, nomCourrier } from "./papierEnTete";
import type { Agent } from "./agents";
import type { LigneJournal } from "./procedures";

const agent = (id: number, prenom: string, nom: string, bureaux: string[], poste = ""): Agent => ({
  id, email: `${prenom.toLowerCase()}.${nom.toLowerCase()}@exemple.fr`, prenom, nom, role: "Agent", bureaux, actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste, horsOrganigramme: false,
});

describe("papier à en-tête", () => {
  const papier = lirePapier(JSON.stringify({
    adresse: "1 rue de l'Exemple\n28000 Chartres",
    indicatif: "02 00 00",
    bureaux: { "1D": { libelle: "Bureau des moyens du 1er degré", telephone: "02 00 00 00 10", mels: "ce.un@exemple.fr\nce.deux@exemple.fr" } },
  }));
  it("date en lettres, avec « 1er »", () => {
    expect(dateEnLettres("2026-11-04")).toBe("4 novembre 2026");
    expect(dateEnLettres("2027-03-01")).toBe("1er mars 2027");
  });
  it("noms et lignes directes comme dans nos courriers", () => {
    expect(nomCourrier({ prenom: "Léa", nom: "Martin" })).toBe("Léa MARTIN");
    expect(ligneDirecte("02 00 00", "1191")).toBe("02 00 00 11 91");
    expect(ligneDirecte("", "1191")).toBe("");
    expect(joindreNumeros(["02 00 00 11 91", "02 00 00 11 93"])).toBe("02 00 00 11 91/93");
    expect(joindreNumeros(["02 00 00 11 91", "02 99 00 11 93"])).toBe("02 00 00 11 91 / 02 99 00 11 93");
  });
  it("le bloc « suivi par » : bureau, agents, téléphone, adresses fonctionnelles, adresse", () => {
    const agents = [agent(1, "Léa", "Martin", ["1D"], "1191"), agent(2, "Paul", "Durand", ["1D"], "1193")];
    expect(lignesSuivi(papier, agents, [agents[0].email, agents[1].email])).toEqual([
      "Bureau des moyens du 1er degré",
      "Affaire suivie par :",
      "Léa MARTIN",
      "Paul DURAND",
      "Tél : 02 00 00 11 91/93",
      "Mél : ce.un@exemple.fr",
      "  ce.deux@exemple.fr",
      "",
      "1 rue de l'Exemple",
      "28000 Chartres",
    ]);
    // Sans poste connu : le téléphone du bureau.
    const sansPoste = [agent(3, "Ana", "Roy", ["1D"])];
    // 0.72.0 : sans poste connu, le standard (« 11 00 ») ; sans agent, le téléphone du bureau.
    expect(lignesSuivi(papier, sansPoste, [sansPoste[0].email])).toContain("Tél : 02 00 00 11 00");
    // Sans indicatif réglé : celui de la DSDEN.
    expect(lignesSuivi(lirePapier("{}"), [agents[0]], [agents[0].email])).toContain("Tél : 02 36 15 11 91");
  });
});

describe("export Word 0.21.0", () => {
  // Un PNG d'un pixel, suffisant pour le fichier.
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const doc = {
    type: "doc",
    attrs: { police: "Marianne", taille: 12, interligne: 1.5, marges: { haut: 2.5, bas: 2, gauche: 3, droite: 2 } },
    content: [
      { type: "enTete", attrs: { date: "2026-11-04", ville: "", suivis: [], suiviTexte: "Bureau des moyens\nAffaire suivie par :", service: null } },
      { type: "paragraph", attrs: { textAlign: "center", interligne: 2 }, content: [{ type: "text", text: "Centré", marks: [{ type: "textStyle", attrs: { fontFamily: "Arial", fontSize: "14pt", color: "#000091" } }] }] },
      { type: "image", attrs: { image: 1, piece: 7, largeurPx: 400, hauteurPx: 200, largeur: 8, recadrage: { x: 0.1, y: 0, l: 0.5, h: 1 }, position: "droite", alt: "Une carte" } },
      { type: "image", attrs: { image: 2, piece: 7, largeurPx: 400, hauteurPx: 200, largeur: 4, recadrage: null, position: "habillage-gauche", alt: "" } },
      { type: "paragraph", content: [{ type: "text", text: "Texte qui coule à côté." }] },
    ],
  };
  const octets = docxDepuisDocument(doc, "Courrier", {
    images: new Map([[7, { octets: png, type: "image/png" }], [9, { octets: png, type: "image/png" }]]),
    enTete: (a) => ({ service: "Division fictive\net des essais", suivi: a.suiviTexte!.split("\n"), date: `Chartres, le ${dateEnLettres(a.date)}`, blocMarque: { piece: 9, largeur: 9.5, largeurPx: 842, hauteurPx: 257 } }),
  });
  writeFileSync("/tmp/essai-021.docx", octets);
  const z = unzipSync(octets);
  const d = strFromU8(z["word/document.xml"]);
  it("réglages du document : police, taille, interligne, marges", () => {
    const s = strFromU8(z["word/styles.xml"]);
    expect(s).toContain('w:ascii="Marianne"');
    expect(s).toContain('<w:sz w:val="24"/>');
    expect(s).toContain('w:line="360"');
    expect(d).toContain('w:top="1417"');
    expect(d).toContain('w:left="1701"');
  });
  it("mise en forme d'un passage et d'un paragraphe", () => {
    expect(d).toContain('<w:jc w:val="center"/>');
    expect(d).toContain('w:line="480"');
    expect(d).toContain('w:ascii="Arial"');
    expect(d).toContain('<w:sz w:val="28"/>');
    expect(d).toContain('<w:color w:val="000091"/>');
  });
  it("images : en ligne recadrée, flottante habillée, fichiers rangés une fois", () => {
    expect(d).toContain('<a:srcRect l="10000" t="0" r="40000" b="0"/>');
    expect(d).toContain('descr="Une carte"');
    expect(d).toContain("<wp:wrapSquare");
    expect(d).toContain("<wp:align>left</wp:align>");
    expect(d.indexOf("<wp:anchor")).toBeLessThan(d.indexOf("Texte qui coule"));
    expect(Object.keys(z).filter((k) => k.startsWith("word/media/"))).toHaveLength(2);
    expect(strFromU8(z["[Content_Types].xml"])).toContain('Extension="png"');
  });
  it("en-tête : un tableau sans bordure, bloc-marque, service en Marianne, date ; pas de titre en double", () => {
    expect(d).toContain("<w:tbl>");
    expect(d).toContain('<w:top w:val="nil"/>');
    expect(d).toContain("Division fictive");
    expect(d).toContain("Chartres, le 4 novembre 2026");
    expect(d).toContain('descr="Bloc-marque"');
    expect(d).not.toContain('<w:pStyle w:val="Title"/>');
  });
  it("les pièces d'un document", () => {
    expect(piecesDuDocument(doc)).toEqual([7]);
  });
  it("réglages absents (écrits d'avant) : valeurs par défaut", () => {
    expect(reglagesDe(undefined)).toEqual({ police: "Arial", taille: 11, interligne: 1.15, marges: { haut: 2, bas: 2, gauche: 2, droite: 2 } });
    expect(reglagesDe({ police: "Comic", taille: 500 }).police).toBe("Arial");
  });
});

/* -------------------------------------------------------------------------------------------- */
/* À plusieurs : mise en forme, réglages du document et images, dans le désordre, convergent. */

function hasard(graine: number) {
  let s = graine >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("édition à plusieurs, avec le nouveau schéma", () => {
  const schema = schemaProcedure();
  for (const graine of [11, 12, 13, 14]) {
    it(`converge (essai ${graine})`, async () => {
      const r = hasard(graine);
      const attendre = () => new Promise((ok) => setTimeout(ok, Math.floor(r() * 3)));
      const journal: LigneJournal[] = [];
      let prochain = 1;
      const initial = NoeudPM.fromJSON(schema, {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Premier paragraphe du courrier." }] },
          { type: "paragraph", content: [{ type: "text", text: "Deuxième paragraphe, à mettre en forme." }] },
          { type: "paragraph", content: [{ type: "text", text: "Troisième." }] },
        ],
      });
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
          schema, client, doc: initial, version: 0, marque: 0,
          etat: () => etat,
          appliquer: (tr) => (etat = etat.apply(tr)),
        });
        return { client, moteur, lire: () => etat, faire: (f: (s: EditorState) => import("@tiptap/pm/state").Transaction | null) => { const tr = f(etat); if (tr) etat = etat.apply(tr); } };
      });
      const enCours: Promise<void>[] = [];
      for (let i = 0; i < 80; i++) {
        const p = postes[Math.floor(r() * postes.length)];
        p.faire((s) => {
          const c = r();
          const taille = s.doc.content.size;
          const pos = 1 + Math.floor(r() * (taille - 2));
          const rp = s.doc.resolve(pos);
          if (c < 0.25 && rp.parent.isTextblock) return s.tr.insertText(`${p.client}${i} `, pos);
          if (c < 0.4) return s.tr.setDocAttribute("marges", { haut: 1 + (i % 3), bas: 2, gauche: 2, droite: 2 });
          if (c < 0.5) return s.tr.setDocAttribute("police", i % 2 ? "Marianne" : "Arial");
          if (c < 0.7 && rp.parent.isTextblock) {
            const fin = Math.min(rp.end(), pos + 4);
            return fin > pos ? s.tr.addMark(pos, fin, schema.marks.textStyle.create({ color: "#000091", fontSize: "14pt" })) : null;
          }
          if (c < 0.8) {
            const bloc = s.doc.resolve(pos).before(1);
            const n = s.doc.nodeAt(bloc);
            return n && n.type.name === "paragraph" ? s.tr.setNodeAttribute(bloc, "textAlign", ["center", "right", "justify"][i % 3]) : null;
          }
          if (c < 0.9) {
            const bloc = s.doc.resolve(pos).before(1);
            return s.tr.insert(bloc, schema.nodes.image.create({ piece: i, largeur: 5, position: "centre" }));
          }
          // Une image existante change de taille.
          let ici = -1;
          s.doc.forEach((n, o) => { if (ici < 0 && n.type.name === "image") ici = o; });
          return ici >= 0 ? s.tr.setNodeAttribute(ici, "largeur", 3 + (i % 5)) : null;
        });
        enCours.push(p.moteur.envoyer());
        if (r() < 0.3) enCours.push(postes[Math.floor(r() * postes.length)].moteur.recevoir());
        if (r() < 0.2) await attendre();
      }
      for (let tour = 0; tour < 200 && postes.some((p) => p.moteur.enAttente()); tour++) {
        await Promise.all(enCours.splice(0));
        for (const p of postes) enCours.push(p.moteur.envoyer(), p.moteur.recevoir());
        await new Promise((ok) => setTimeout(ok, 5));
      }
      await Promise.all(enCours.splice(0));
      for (const p of postes) await p.moteur.recevoir();
      for (const p of postes) await p.moteur.recevoir();
      const docs = postes.map((p) => p.lire().doc);
      expect(docs[1].eq(docs[0])).toBe(true);
      expect(docs[2].eq(docs[0])).toBe(true);
      expect(rejouer(schema, initial, journal).doc.eq(docs[0])).toBe(true);
      expect(docs[0].attrs.marges).not.toBeNull();
    });
  }
});

describe("0.21.1 : la mention à droite du bloc-marque", () => {
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const doc = { type: "doc", content: [{ type: "enTete", attrs: { date: "2026-11-04", ville: "", suivis: [], suiviTexte: "Bureau fictif", service: null } }] };
  const d = (mention: string) =>
    strFromU8(unzipSync(docxDepuisDocument(doc, "x", {
      images: new Map([[9, { octets: png, type: "image/png" }]]),
      enTete: () => ({ service: "Division fictive", suivi: ["Bureau fictif"], date: "Chartres, le 4 novembre 2026", blocMarque: { piece: 9, largeur: 4, largeurPx: 400, hauteurPx: 250 }, mention }),
    }))["word/document.xml"]);
  it("avec une mention : trois colonnes, un filet, le « suivi par » sur deux colonnes", () => {
    const x = d("Direction fictive\nde l'essai");
    expect((x.match(/<w:gridCol /g) ?? []).length).toBe(3);
    expect(x).toMatch(/<w:left w:val="single" w:sz="\d+"/);
    expect(x).toContain('<w:gridSpan w:val="2"/>');
    expect(x).toContain("de l’essai");
  });
  it("sans mention : deux colonnes, comme avant", () => {
    expect((d("").match(/<w:gridCol /g) ?? []).length).toBe(2);
  });
  it("le papier à en-tête lit la mention", () => {
    expect(lirePapier(JSON.stringify({ mentionBloc: "A\nB" })).mentionBloc).toBe("A\nB");
    expect(lirePapier("{}").mentionBloc).toBe("");
  });
});
