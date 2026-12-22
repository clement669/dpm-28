/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AMELIORER-FICHIER — Version 0.97.0 : un scan (PDF) ou une photo de document, amélioré d'après
 * des réglages (§AMELIORER) ou des réglages choisis seuls, page par page (§AMELIORER-AUTO). Un PDF
 * reste un PDF, aux mêmes dimensions de page ; une image reste une image du même genre.
 */
import { PDFDocument } from "pdf-lib";
import { coteA4, POIDS, Reglages, reglagesAuto, regler } from "../lib/amelioration";
import { genreFichier } from "../lib/boiteOutils";
import { nomDerive } from "../lib/pages";
import type { SurAvance } from "./numerisation";

/** Une copie améliorée d'une toile. */
export function ameliorerToile(source: HTMLCanvasElement, r: Reglages): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  regler(img.data, c.width, c.height, r);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Les réglages que l'outil choisirait pour cette toile (analysée en petit : c'est rapide). */
export function reglagesDe(source: HTMLCanvasElement): Reglages {
  const f = Math.min(1, 900 / Math.max(source.width, source.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(source.width * f));
  c.height = Math.max(1, Math.round(source.height * f));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return reglagesAuto(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

async function encoder(c: HTMLCanvasElement, png: boolean, qualite: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à produire"))), png ? "image/png" : "image/jpeg", qualite));
  return new Uint8Array(await blob.arrayBuffer());
}

export interface Ameliore {
  fichier: File;
  /** Les réglages appliqués à chaque page (choisis seuls, en automatique). */
  reglages: Reglages[];
}

/**
 * Le fichier amélioré. `reglages` absent : chaque page reçoit les siens (automatique), avec le
 * poids demandé. Les pages d'un PDF gardent leurs dimensions ; il n'a plus de texte (c'est une
 * image) : le résultat redevient cherchable de lui-même dans la boîte (§BOITE-TEXTE-AUTO).
 */
export async function ameliorerFichier(fichier: File, reglages: Reglages | null, poids: Reglages["poids"], surAvance: SurAvance = () => {}): Promise<Ameliore> {
  const p = POIDS[reglages?.poids ?? poids];
  const cote = coteA4(p.dpi);
  const appliques: Reglages[] = [];
  const page = (c: HTMLCanvasElement) => {
    const r = reglages ?? { ...reglagesDe(c), poids };
    appliques.push(r);
    return { toile: ameliorerToile(c, r), png: r.rendu === "noir-et-blanc" };
  };
  if (genreFichier(fichier) === "image") {
    surAvance("Amélioration de l'image");
    const { imageEnToile, reduire } = await import("./numerisation");
    const brute = await imageEnToile(fichier);
    const { toile, png } = page(reduire(brute, Math.min(1, cote / Math.max(brute.width, brute.height))));
    const garderPng = png || fichier.type === "image/png";
    const octets = await encoder(toile, garderPng, p.qualite);
    return { fichier: new File([octets as BlobPart], nomDerive(fichier.name, "amélioré", garderPng ? "png" : "jpg"), { type: garderPng ? "image/png" : "image/jpeg" }), reglages: appliques };
  }
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const source = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
  const tailles = source.getPages().map((pg) => {
    const { width, height } = pg.getSize();
    return pg.getRotation().angle % 180 ? [height, width] : [width, height];
  });
  const doc = await PDFDocument.create();
  const { pagesEnToiles } = await import("./pdfOutils");
  await pagesEnToiles(octets, cote, async (n, c, total) => {
    surAvance(`Amélioration : page ${n} sur ${total}`, (n - 1) / total);
    const { toile, png } = page(c);
    const image = png ? await doc.embedPng(await encoder(toile, true, 1)) : await doc.embedJpg(await encoder(toile, false, p.qualite));
    const [l, h] = tailles[n - 1] ?? [595.28, 841.89];
    doc.addPage([l, h]).drawImage(image, { x: 0, y: 0, width: l, height: h });
    await new Promise((ok) => window.setTimeout(ok, 0));
  });
  doc.setProducer("Pilotage DPM (pdf-lib)");
  const sortie = await doc.save({ useObjectStreams: true });
  return { fichier: new File([sortie as BlobPart], nomDerive(fichier.name, "amélioré"), { type: "application/pdf" }), reglages: appliques };
}
