/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FORMULAIRE-PDF-ECRIRE — Version 0.96.0 : un PDF ordinaire devient un formulaire à remplir
 * (AcroForm), lisible par Acrobat Reader, le lecteur de Firefox, d'Edge ou de Chrome. La page
 * n'est pas redessinée : le texte, la netteté et le poids du fichier restent ceux d'origine ; on
 * pose seulement des champs par-dessus. Les champs qu'avait déjà le PDF sont gardés.
 *
 * Le repérage (quels champs, où, quel nom) est dans src/lib/formulairePdf.ts (§FORMULAIRE-REPERER).
 */
import { degrees, PDFBool, PDFDocument, PDFHexString, PDFName, PDFPage, PDFString, PDFTextField, rgb, StandardFonts } from "pdf-lib";
import { ChampFormulaire, MotFormulaire, nomUnique, reperer, traitsHorizontaux } from "../lib/formulairePdf";
import type { SurAvance } from "./numerisation";

/** Les noms des champs qu'a déjà le PDF (un PDF illisible n'en a aucun). */
export async function champsExistants(octets: Uint8Array): Promise<string[]> {
  try {
    const doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
    return doc.getForm().getFields().map((f) => f.getName());
  } catch {
    return [];
  }
}

/**
 * §FORMULAIRE-PDF-REPERER — Les champs proposés pour tout le PDF : les mots de chaque page (lus
 * dans le PDF, ou reconnus sur un scan) et ses traits horizontaux passent à `reperer`.
 */
export async function repererChamps(octets: Uint8Array, surAvance: SurAvance = () => {}): Promise<ChampFormulaire[]> {
  const { motsDePage } = await import("./numerisation");
  const champs: ChampFormulaire[] = [];
  let total = 1;
  for (let n = 1; n <= total; n++) {
    surAvance(`Repérage des champs : page ${n}${total > 1 ? ` sur ${total}` : ""}`, (n - 1) / total);
    const lu = await motsDePage(octets, n, (m) => surAvance(m, (n - 1) / total));
    total = lu.pages;
    const { width: L, height: H } = lu.toile;
    const mots: MotFormulaire[] = lu.mots.map((m) => ({ texte: m.texte, x0: m.x0 / L, x1: m.x1 / L, y0: m.y0 / H, y1: m.y1 / H }));
    champs.push(...reperer(n, mots, traitsDeToile(lu.toile)));
  }
  surAvance("Repérage terminé", 1);
  return champs;
}

/** Les traits horizontaux d'une page, cherchés sur une image réduite à 1 200 points de large. */
function traitsDeToile(source: HTMLCanvasElement) {
  const f = Math.min(1, 1200 / source.width);
  const l = Math.max(1, Math.round(source.width * f));
  const h = Math.max(1, Math.round(source.height * f));
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, l, h);
  const rgba = ctx.getImageData(0, 0, l, h).data;
  const gris = new Uint8Array(l * h);
  for (let i = 0; i < gris.length; i++) gris[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
  return traitsHorizontaux(gris, l, h);
}

/**
 * Le rectangle d'un champ dans les coordonnées du PDF (points, origine en bas à gauche de la page
 * non tournée), depuis ses fractions de la page telle qu'on la voit (§BOITE-PDF-MASQUER).
 */
export function rectangleDansPage(page: { getCropBox(): { x: number; y: number; width: number; height: number }; getRotation(): { angle: number } }, c: { x: number; y: number; l: number; h: number }) {
  const b = page.getCropBox();
  const angle = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const point = (u: number, v: number): [number, number] => {
    if (angle === 90) return [b.x + v * b.width, b.y + u * b.height];
    if (angle === 180) return [b.x + (1 - u) * b.width, b.y + v * b.height];
    if (angle === 270) return [b.x + (1 - v) * b.width, b.y + (1 - u) * b.height];
    return [b.x + u * b.width, b.y + (1 - v) * b.height];
  };
  const [ax, ay] = point(c.x, c.y);
  const [bx, by] = point(c.x + c.l, c.y + c.h);
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay), angle };
}

/**
 * Ce que pdf-lib attend pour un champ sur une page tournée : le cadre du champ dans son propre
 * sens (largeur et hauteur telles qu'on les lit), ancré là où pdf-lib le fait pivoter. Il le
 * tourne ensuite (rotateRectangle) pour retomber sur le rectangle voulu.
 */
export function cadreTourne(r: { x: number; y: number; width: number; height: number; angle: number }) {
  if (r.angle === 90) return { x: r.x + r.width, y: r.y, width: r.height, height: r.width };
  if (r.angle === 180) return { x: r.x + r.width, y: r.y + r.height, width: r.width, height: r.height };
  if (r.angle === 270) return { x: r.x, y: r.y + r.height, width: r.height, height: r.width };
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

/** Une action JavaScript de champ (format, frappe), comprise d'Acrobat Reader et ignorée sans dommage ailleurs. */
function action(doc: PDFDocument, js: string) {
  return doc.context.obj({ Type: "Action", S: "JavaScript", JS: PDFString.of(js) });
}

/**
 * Écrit les champs dans le PDF. Chaque champ reçoit un nom unique (le PDF n'accepte qu'un champ
 * par nom) et une info-bulle : son nom, pour qui remplit au clavier ou avec un lecteur d'écran.
 */
export async function ecrireFormulaire(octets: Uint8Array, champs: ChampFormulaire[], options: { regrouper?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  const form = doc.getForm();
  const police = await doc.embedFont(StandardFonts.Helvetica);
  const pris = form.getFields().map((f) => f.getName());
  // Un bleu très pâle (bleu France 975) : on voit où écrire, à l'écran comme à l'impression.
  const fond = rgb(0xf5 / 255, 0xf5 / 255, 0xfe / 255);
  const filet = rgb(0x3a / 255, 0x3a / 255, 0x3a / 255);
  const pages = doc.getPages();
  // Rédiger (§ECRITS-PDF-FORMULAIRE) : un même nom revient plusieurs fois dans le document ; c'est un
  // seul champ, posé à chaque endroit, qu'on remplit une fois.
  const deja = new Map<string, PDFTextField>();
  for (const c of champs) {
    const page: PDFPage | undefined = pages[c.page - 1];
    if (!page) continue;
    const r = rectangleDansPage(page, c);
    const meme = options.regrouper && c.type !== "case" && c.type !== "liste" ? deja.get(c.nom.trim().toLowerCase()) : undefined;
    if (meme) {
      meme.addToPage(page, { ...cadreTourne(r), rotate: degrees(r.angle), font: police, backgroundColor: rgb(0xf5 / 255, 0xf5 / 255, 0xfe / 255), borderWidth: 0 });
      continue;
    }
    const nom = nomUnique(c.nom, pris);
    pris.push(nom);
    const place = { ...cadreTourne(r), rotate: degrees(r.angle), font: police, backgroundColor: fond, borderWidth: 0 };
    const hauteur = r.angle === 90 || r.angle === 270 ? r.width : r.height;
    const taille = Math.max(6, Math.min(11, hauteur * 0.62));
    let dict;
    if (c.type === "case") {
      const k = form.createCheckBox(nom);
      // Une case imprimée a déjà son cadre ; une case tracée à la main reçoit le sien.
      k.addToPage(page, { ...place, backgroundColor: c.imprime ? undefined : rgb(1, 1, 1), borderWidth: c.imprime ? 0 : 1, borderColor: filet });
      dict = k.acroField.dict;
    } else if (c.type === "liste") {
      const d = form.createDropdown(nom);
      d.addOptions(c.options?.length ? c.options : [""]);
      d.addToPage(page, place);
      d.setFontSize(taille);
      dict = d.acroField.dict;
    } else {
      const t = form.createTextField(nom);
      deja.set(c.nom.trim().toLowerCase(), t);
      if (c.type === "multiligne") t.enableMultiline();
      t.addToPage(page, place);
      // La taille se règle une fois le champ posé (pdf-lib l'écrit dans son apparence par défaut).
      t.setFontSize(c.type === "multiligne" ? Math.min(10, taille) : taille);
      dict = t.acroField.dict;
      if (c.type === "date") {
        dict.set(PDFName.of("AA"), doc.context.obj({ K: action(doc, 'AFDate_KeystrokeEx("dd/mm/yyyy");'), F: action(doc, 'AFDate_FormatEx("dd/mm/yyyy");') }));
      } else if (c.type === "nombre") {
        dict.set(PDFName.of("AA"), doc.context.obj({ K: action(doc, "if (!event.willCommit && !/^[0-9 ,.+-]*$/.test(event.change)) event.rc = false;") }));
      }
    }
    dict.set(PDFName.of("TU"), PDFHexString.fromText(nom));
  }
  form.updateFieldAppearances(police);
  // Les lecteurs refont l'apparence des champs remplis (accents, retour à la ligne).
  form.acroForm.dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
  doc.setProducer("Pilotage DPM (pdf-lib)");
  return doc.save({ useObjectStreams: true });
}
