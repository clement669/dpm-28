/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONVERSIONS-FICHIER — Version 0.99.0 : faire la conversion choisie (§CONVERSIONS). Dans le
 * navigateur ce qui s'y fait bien ; par Word ou Excel, dans le logiciel pour Windows, le reste.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, rgb } from "pdf-lib";
import marianneRegulier from "@gouvfr/dsfr/dist/fonts/Marianne-Regular.woff?url";
import marianneGras from "@gouvfr/dsfr/dist/fonts/Marianne-Bold.woff?url";
import marianneItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Regular_Italic.woff?url";
import marianneGrasItalique from "@gouvfr/dsfr/dist/fonts/Marianne-Bold_Italic.woff?url";
import { Conversion, genreConversion, lireTexte, markdownEnNoeud, nomConverti, texteDocx, texteWindows, titreDe } from "../lib/conversions";
import type { Noeud } from "../lib/exportWord";
import type { SurAvance } from "./numerisation";

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  png: "image/png",
  jpg: "image/jpeg",
  txt: "text/plain",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};
const fichier = (octets: Uint8Array, nom: string) => new File([octets as BlobPart], nom, { type: TYPES[(/\.([^.]+)$/.exec(nom)?.[1] ?? "").toLowerCase()] ?? "" });

/** La conversion faite ; `note` : ce qu'il faut savoir du résultat. */
export interface Converti {
  fichier: File;
  note?: string;
  /** 0.110.0 : ce qui n'a pas pu suivre, point par point. */
  reserves?: string[];
}

export async function convertir(fichiers: File[], c: Conversion, surAvance: SurAvance = () => {}): Promise<Converti> {
  const premier = fichiers[0];
  const genre = genreConversion(premier);
  if (c.par !== "navigateur") {
    const { convertirBureautique, dansLeLogiciel } = await import("../poste/pont");
    if (!dansLeLogiciel()) throw new Error("Cette conversion se fait par Word ou Excel, dans le logiciel Pilotage DPM pour Windows.");
    surAvance(c.par === "excel" ? "Excel met le classeur en page…" : "Word convertit le document…");
    const octets = await convertirBureautique(premier, c.vers as "pdf" | "docx" | "odt");
    return { fichier: fichier(octets, nomConverti(premier.name, c.vers)) };
  }
  if (genre === "image") {
    const { assembler } = await import("./pdfOutils");
    const octets = await assembler(fichiers, surAvance);
    const nom = fichiers.length > 1 ? `${premier.name.replace(/\.[^.]+$/, "")} et ${fichiers.length - 1} autre${fichiers.length > 2 ? "s" : ""}.pdf` : nomConverti(premier.name, "pdf");
    return { fichier: fichier(octets, nom) };
  }
  if (genre === "pdf" && (c.vers === "png" || c.vers === "jpg")) return pdfEnImages(premier, c.vers, surAvance);
  if (genre === "word" && c.vers === "txt") {
    const t = texteWindows(texteDocx(new Uint8Array(await premier.arrayBuffer())));
    return { fichier: fichier(t.octets, nomConverti(premier.name, "txt")), note: t.ansi ? undefined : "Le texte contient des signes que l'ANSI n'a pas : il est enregistré en UTF-8." };
  }
  if (genre === "classeur" && (c.vers === "ods" || c.vers === "xlsx")) {
    surAvance("Lecture du classeur");
    const { lireXlsx } = await import("../lib/classeur/lireXlsx");
    const origine = new Uint8Array(await premier.arrayBuffer());
    const { classeur, constat } = lireXlsx(origine);
    const titre = premier.name.replace(/\.[^.]+$/, "");
    if (c.vers === "xlsx") {
      const { ecrireXlsx } = await import("../lib/classeur/ecrireXlsx");
      return { fichier: fichier(ecrireXlsx(classeur, { origine, titre }), nomConverti(premier.name, "xlsx")), reserves: constat.perdu };
    }
    const { ecrireOds } = await import("../lib/classeur/ecrireOds");
    const dessins = constat.approche.length ? ["Les images, les formes et les graphiques ne passent pas au format OpenDocument."] : [];
    return { fichier: fichier(ecrireOds(classeur, { titre }), nomConverti(premier.name, "ods")), reserves: [...constat.perdu, ...dessins] };
  }
  if (genre === "texte") {
    const doc = markdownEnNoeud(lireTexte(new Uint8Array(await premier.arrayBuffer())), !/\.txt$/i.test(premier.name));
    const titre = titreDe(doc, premier.name);
    if (c.vers === "docx") {
      const { docxDepuisDocument } = await import("../lib/exportWord");
      return { fichier: fichier(docxDepuisDocument(doc, titre), nomConverti(premier.name, "docx")) };
    }
    surAvance("Mise en page");
    return { fichier: fichier(await documentEnPdf(doc, titre), nomConverti(premier.name, "pdf")) };
  }
  throw new Error("Cette conversion n'est pas prévue.");
}

/** Chaque page d'un PDF en image (150 points par pouce) ; plusieurs pages, dans un .zip. */
async function pdfEnImages(f: File, vers: "png" | "jpg", surAvance: SurAvance): Promise<Converti> {
  const { pagesEnToiles, archive } = await import("./pdfOutils");
  const images: { nom: string; octets: Uint8Array }[] = [];
  const base = f.name.replace(/\.[^.]+$/, "");
  // Le grand côté d'une A4 à 150 points par pouce.
  await pagesEnToiles(new Uint8Array(await f.arrayBuffer()), 1754, async (n, toile, total) => {
    surAvance(`Page ${n} sur ${total}`, (n - 1) / total);
    const blob = await new Promise<Blob>((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), vers === "png" ? "image/png" : "image/jpeg", 0.88));
    const chiffres = String(total).length;
    images.push({ nom: total > 1 ? `${base} - page ${String(n).padStart(chiffres, "0")}.${vers}` : `${base}.${vers}`, octets: new Uint8Array(await blob.arrayBuffer()) });
  });
  if (images.length === 1) return { fichier: fichier(images[0].octets, images[0].nom) };
  return { fichier: fichier(archive(images), `${base} (images).zip`), note: `${images.length} images, une par page.` };
}

// ---------------------------------------------------------------- §CONVERSIONS-PDF-TEXTE

const MM = 72 / 25.4;
const PAGE = { l: 210 * MM, h: 297 * MM, marge: 25 * MM };
const BLEU = rgb(0, 0, 0x91 / 255);

interface Morceau {
  texte: string;
  police: PDFFont;
}

/**
 * Un document simple (titres, paragraphes, listes, citations) mis en page en PDF, en Marianne, la
 * police de l'État : A4, marges de 2,5 cm, titres en bleu France, numéros de page en bas.
 */
export async function documentEnPdf(doc: Noeud, titre: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const charger = async (url: string) => pdf.embedFont(await (await fetch(url)).arrayBuffer(), { subset: true });
  const [regulier, gras, italique, grasItalique] = await Promise.all([marianneRegulier, marianneGras, marianneItalique, marianneGrasItalique].map(charger));
  pdf.setTitle(titre);
  pdf.setProducer("Pilotage DPM (pdf-lib)");
  let page = pdf.addPage([PAGE.l, PAGE.h]);
  let y = PAGE.h - PAGE.marge;
  const largeurUtile = PAGE.l - 2 * PAGE.marge;
  const nouvellePage = () => {
    page = pdf.addPage([PAGE.l, PAGE.h]);
    y = PAGE.h - PAGE.marge;
  };
  const policeDe = (n: Noeud, base: PDFFont) => {
    const m = new Set((n.marks ?? []).map((x) => x.type));
    const g = m.has("bold") || base === gras;
    const i = m.has("italic");
    return g && i ? grasItalique : g ? gras : i ? italique : regulier;
  };
  /** Un paragraphe : ses mots, posés ligne à ligne. */
  const ecrire = (contenu: Noeud[] | undefined, o: { taille: number; base?: PDFFont; retrait?: number; couleur?: ReturnType<typeof rgb>; avant?: number; apres?: number; marque?: string }) => {
    const base = o.base ?? regulier;
    const interligne = o.taille * 1.4;
    const x0 = PAGE.marge + (o.retrait ?? 0);
    const largeur = largeurUtile - (o.retrait ?? 0);
    const mots: Morceau[] = [];
    for (const n of contenu ?? []) {
      const police = policeDe(n, base);
      for (const partie of (n.text ?? "").split(/(\s+)/)) if (partie) mots.push({ texte: /^\s+$/.test(partie) ? " " : partie, police });
    }
    const lignes: Morceau[][] = [[]];
    let occupe = 0;
    for (const m of mots) {
      const l = m.police.widthOfTextAtSize(m.texte, o.taille);
      if (m.texte === " ") {
        if (lignes[lignes.length - 1].length) {
          lignes[lignes.length - 1].push(m);
          occupe += l;
        }
        continue;
      }
      if (occupe + l > largeur && lignes[lignes.length - 1].length) {
        const ligne = lignes[lignes.length - 1];
        while (ligne.length && ligne[ligne.length - 1].texte === " ") ligne.pop();
        lignes.push([]);
        occupe = 0;
      }
      lignes[lignes.length - 1].push(m);
      occupe += l;
    }
    y -= o.avant ?? 0;
    lignes.forEach((ligne, i) => {
      if (y - interligne < PAGE.marge) nouvellePage();
      y -= interligne;
      if (i === 0 && o.marque) page.drawText(o.marque, { x: x0 - 14, y, size: o.taille, font: regulier, color: o.couleur });
      let x = x0;
      for (const m of ligne) {
        page.drawText(m.texte, { x, y, size: o.taille, font: m.police, color: o.couleur ?? rgb(0.09, 0.09, 0.09) });
        x += m.police.widthOfTextAtSize(m.texte, o.taille);
      }
    });
    y -= o.apres ?? 0;
  };
  const TAILLES = [0, 17, 14, 12];
  const blocs = (liste: Noeud[] | undefined, retrait = 0) => {
    for (const n of liste ?? []) {
      if (n.type === "heading") {
        const niveau = Math.min(3, Number(n.attrs?.level) || 1);
        // Un titre ne reste pas seul en bas de page.
        if (y - TAILLES[niveau] * 4 < PAGE.marge) nouvellePage();
        ecrire(n.content, { taille: TAILLES[niveau], base: gras, couleur: niveau === 1 ? BLEU : undefined, retrait, avant: niveau === 1 ? 8 : 10, apres: 4 });
      } else if (n.type === "paragraph") ecrire(n.content, { taille: 11, retrait, apres: 7 });
      else if (n.type === "bulletList" || n.type === "orderedList") {
        (n.content ?? []).forEach((item, i) => {
          const [premier, ...suite] = item.content ?? [];
          ecrire(premier?.content, { taille: 11, retrait: retrait + 18, apres: 3, marque: n.type === "bulletList" ? "•" : `${i + 1}.` });
          blocs(suite, retrait + 18);
        });
        y -= 4;
      } else if (n.type === "blockquote") {
        const haut = y;
        blocs(n.content, retrait + 14);
        page.drawLine({ start: { x: PAGE.marge + retrait + 4, y: Math.min(haut, PAGE.h - PAGE.marge) - 3 }, end: { x: PAGE.marge + retrait + 4, y: y + 6 }, thickness: 2, color: BLEU });
      } else if (n.type === "horizontalRule") {
        y -= 8;
        page.drawLine({ start: { x: PAGE.marge, y }, end: { x: PAGE.l - PAGE.marge, y }, thickness: 0.6, color: rgb(0.8, 0.8, 0.8) });
        y -= 10;
      }
    }
  };
  blocs(doc.content);
  const pages = pdf.getPages();
  if (pages.length > 1)
    pages.forEach((p, i) => {
      const t = `${i + 1} / ${pages.length}`;
      p.drawText(t, { x: PAGE.l / 2 - regulier.widthOfTextAtSize(t, 9) / 2, y: 12 * MM, size: 9, font: regulier, color: rgb(0.4, 0.4, 0.4) });
    });
  return pdf.save({ useObjectStreams: true });
}
