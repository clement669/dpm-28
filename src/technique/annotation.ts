/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §IMAGE-ANNOTER-DESSIN — Version 0.101.0 : l'image annotée (§IMAGE-ANNOTER), aplatie en un seul
 * fichier. Le flou est une pixellisation forte, recopiée dans les pixels : la zone ne se « défloute » pas.
 */
import { encreSur, Forme, pointe, rect, tailles } from "../lib/annotation";

/** La même image, en gros pavés (une zone floutée y prend ses pixels). */
export function pixellisee(source: CanvasImageSource, l: number, h: number): HTMLCanvasElement {
  const p = tailles(l, h, 1).pixel;
  const petite = document.createElement("canvas");
  petite.width = Math.max(1, Math.round(l / p));
  petite.height = Math.max(1, Math.round(h / p));
  petite.getContext("2d")!.drawImage(source, 0, 0, petite.width, petite.height);
  const grande = document.createElement("canvas");
  grande.width = l;
  grande.height = h;
  const g = grande.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(petite, 0, 0, l, h);
  return grande;
}

export const POLICE = "Marianne, Arial, sans-serif";

/** Les formes dessinées sur la toile, comme à l'écran. */
export function dessinerFormes(c: CanvasRenderingContext2D, formes: Forme[], l: number, h: number, pavés: HTMLCanvasElement) {
  for (const f of formes) {
    const t = tailles(l, h, f.epaisseur);
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    if (f.trace === "flou") {
      const r = rect(f);
      c.drawImage(pavés, r.x, r.y, r.l, r.h, r.x, r.y, r.l, r.h);
    } else if (f.trace === "cadre") {
      const r = rect(f);
      c.strokeStyle = f.couleur;
      c.lineWidth = t.trait;
      c.beginPath();
      c.roundRect(r.x, r.y, r.l, r.h, t.trait * 1.5);
      c.stroke();
    } else if (f.trace === "fleche") {
      const p = pointe(f, t.trait);
      c.strokeStyle = c.fillStyle = f.couleur;
      c.lineWidth = t.trait;
      c.beginPath();
      c.moveTo(f.x1, f.y1);
      c.lineTo(...p.fin);
      c.stroke();
      c.beginPath();
      p.coins.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.lineWidth = t.trait / 2;
      c.fill();
      c.stroke();
    } else if (f.trace === "numero") {
      c.fillStyle = f.couleur;
      c.strokeStyle = "#ffffff";
      c.lineWidth = Math.max(1.5, t.trait / 2);
      c.beginPath();
      c.arc(f.x1, f.y1, t.rayon, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = encreSur(f.couleur);
      c.font = `700 ${Math.round(t.rayon * 1.15)}px ${POLICE}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(f.numero ?? 1), f.x1, f.y1 + t.rayon * 0.06);
    } else if (f.trace === "texte" && f.texte) {
      c.font = `700 ${t.police}px ${POLICE}`;
      c.textBaseline = "alphabetic";
      // Un liseré clair (foncé sous un texte blanc) : le texte se lit sur n'importe quel fond.
      c.strokeStyle = f.couleur.toLowerCase() === "#ffffff" ? "#161616" : "#ffffff";
      c.lineWidth = Math.max(2, t.police / 5);
      c.strokeText(f.texte, f.x1, f.y1);
      c.fillStyle = f.couleur;
      c.fillText(f.texte, f.x1, f.y1);
    }
    c.restore();
  }
}

/** L'image annotée, en PNG ou en JPEG. */
export async function imageAnnotee(image: HTMLImageElement, formes: Forme[], type: "image/png" | "image/jpeg"): Promise<Uint8Array> {
  const l = image.naturalWidth;
  const h = image.naturalHeight;
  const toile = document.createElement("canvas");
  toile.width = l;
  toile.height = h;
  const c = toile.getContext("2d")!;
  if (type === "image/jpeg") {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, l, h);
  }
  c.drawImage(image, 0, 0);
  await document.fonts?.load(`700 20px Marianne`).catch(() => undefined);
  dessinerFormes(c, formes, l, h, pixellisee(image, l, h));
  const blob = await new Promise<Blob>((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error("L'image n'a pas pu être enregistrée."))), type, 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}
