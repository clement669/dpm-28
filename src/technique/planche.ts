/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §IMAGE-PLANCHE-PDF — Version 0.101.0 : la planche écrite en PDF (§IMAGE-PLANCHE), en Marianne.
 * Chaque image est réduite à ce qu'il faut pour sa case (200 points par pouce) : le PDF reste léger.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import marianneRegulier from "@gouvfr/dsfr/dist/fonts/Marianne-Regular.woff?url";
import marianneGras from "@gouvfr/dsfr/dist/fonts/Marianne-Bold.woff?url";
import { ajuster, cases, LEGENDE, MARGE, Orientation, ParPage, TITRE } from "../lib/planche";
import type { SurAvance } from "./numerisation";

export interface OptionsPlanche {
  parPage: ParPage;
  orientation: Orientation;
  titre: string;
  legendes: string[] | null;
}

export async function planchePdf(images: File[], o: OptionsPlanche, surAvance: SurAvance = () => {}): Promise<Uint8Array> {
  const { toileDe, redimensionner } = await import("./retouche");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const charger = async (url: string) => doc.embedFont(await (await fetch(url)).arrayBuffer(), { subset: true });
  const [regulier, gras] = await Promise.all([charger(marianneRegulier), charger(marianneGras)]);
  if (o.titre.trim()) doc.setTitle(o.titre.trim());
  doc.setProducer("Pilotage DPM (pdf-lib)");
  const titre = o.titre.trim();
  const g = cases(o.parPage, o.orientation, Boolean(titre), Boolean(o.legendes));
  const pages = Math.ceil(images.length / o.parPage);
  /** Un texte raccourci (…) pour tenir dans la largeur. */
  const tenir = (t: string, taille: number, largeur: number, police = regulier) => {
    if (police.widthOfTextAtSize(t, taille) <= largeur) return t;
    let s = t;
    while (s.length > 1 && police.widthOfTextAtSize(s + "…", taille) > largeur) s = s.slice(0, -1);
    return s.trimEnd() + "…";
  };
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([g.page.l, g.page.h]);
    if (titre) page.drawText(tenir(titre, 15, g.page.l - 2 * MARGE, gras), { x: MARGE, y: g.page.h - MARGE - TITRE + 12, size: 15, font: gras, color: rgb(0, 0, 0x91 / 255) });
    for (let k = 0; k < o.parPage; k++) {
      const i = p * o.parPage + k;
      if (i >= images.length) break;
      surAvance(`Image ${i + 1} sur ${images.length}`, i / images.length);
      const c = g.cases[k];
      let toile = await toileDe(images[i]);
      // Pas plus de points qu'il n'en faut (200 par pouce dans la case).
      const max = Math.max(c.l, g.image) * (200 / 72);
      const f = Math.min(1, max / Math.max(toile.width, toile.height));
      if (f < 1) toile = redimensionner(toile, Math.round(toile.width * f), Math.round(toile.height * f));
      const png = /png$/i.test(images[i].type) || /\.png$/i.test(images[i].name);
      const blob = await new Promise<Blob>((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à lire"))), png ? "image/png" : "image/jpeg", 0.88));
      const octets = new Uint8Array(await blob.arrayBuffer());
      const image = png ? await doc.embedPng(octets) : await doc.embedJpg(octets);
      const r = ajuster(c, g.image, toile.width, toile.height);
      page.drawImage(image, { x: r.x, y: r.y, width: r.l, height: r.h });
      // Un filet très fin autour : une capture blanche ne se perd pas dans la page.
      page.drawRectangle({ x: r.x, y: r.y, width: r.l, height: r.h, borderColor: rgb(0.87, 0.87, 0.87), borderWidth: 0.5 });
      const legende = o.legendes?.[i]?.trim();
      if (legende) {
        const t = tenir(legende, 9, c.l);
        page.drawText(t, { x: c.x + (c.l - regulier.widthOfTextAtSize(t, 9)) / 2, y: r.legende, size: 9, font: regulier, color: rgb(0.23, 0.23, 0.23) });
      }
      await new Promise((ok) => window.setTimeout(ok, 0));
    }
    if (pages > 1) {
      const n = `${p + 1} / ${pages}`;
      page.drawText(n, { x: g.page.l / 2 - regulier.widthOfTextAtSize(n, 8) / 2, y: MARGE / 2, size: 8, font: regulier, color: rgb(0.45, 0.45, 0.45) });
    }
  }
  return doc.save({ useObjectStreams: true });
}
