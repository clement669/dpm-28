/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §IMPRESSION-PIECE — Version 0.46.0 : imprimer une pièce jointe (PDF ou image) sans la télécharger.
 *
 * Les pages du PDF sont dessinées (pdf.js, déjà là pour la numérisation), posées dans un cadre
 * invisible à l'écran, puis l'aperçu avant impression s'ouvre : celui du navigateur, ou, dans le
 * logiciel pour Windows, celui d'Edge, qui mène aussi à la boîte d'impression de Windows. Pendant
 * l'impression, la page de l'outil s'efface au profit de ce cadre (§STYLE-IMPRESSION-PIECE).
 */
const ID = "impression-piece";
const PAGES_MAX = 80;
const DPI = 150;

function nettoyer() {
  const c = document.getElementById(ID);
  c?.querySelectorAll("img").forEach((i) => URL.revokeObjectURL(i.src));
  c?.remove();
  document.documentElement.classList.remove("impression-piece");
}

const enImage = (c: HTMLCanvasElement) =>
  new Promise<string>((ok, ko) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : ko(new Error("page impossible à préparer"))), "image/jpeg", 0.92));

/** Prépare puis ouvre l'aperçu ; « surAvance » dit où l'on en est (« page 3 sur 12 »). */
export async function imprimerPiece(blob: Blob, nom: string, surAvance: (message: string) => void = () => {}): Promise<void> {
  nettoyer();
  const images: string[] = [];
  if (blob.type === "application/pdf" || /\.pdf$/i.test(nom)) {
    const { ouvrirPdf, dessinerPage } = await import("./numerisation");
    const doc = await ouvrirPdf(new Uint8Array(await blob.arrayBuffer()));
    try {
      const n = Math.min(doc.numPages, PAGES_MAX);
      for (let i = 1; i <= n; i++) {
        surAvance(`Préparation de l'impression : page ${i} sur ${n}`);
        images.push(await enImage(await dessinerPage(await doc.getPage(i), DPI)));
      }
    } finally {
      void doc.fermer();
    }
  } else {
    images.push(URL.createObjectURL(blob));
  }
  const cadre = document.createElement("div");
  cadre.id = ID;
  cadre.setAttribute("aria-hidden", "true");
  for (const src of images) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    cadre.append(img);
  }
  document.body.append(cadre);
  await Promise.all([...cadre.querySelectorAll("img")].map((i) => i.decode().catch(() => undefined)));
  document.documentElement.classList.add("impression-piece");
  window.addEventListener("afterprint", nettoyer, { once: true });
  window.print();
}
