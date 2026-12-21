// Pilotage DPM — Clément Gagnot. Licence GNU AGPL v3 ou ultérieure.
// §BANC-FORMULAIRE — 0.96.0 : fabrique le PDF fictif du banc d'essai pour « Créer un formulaire PDF »
// (banc-essai/formulaires/demande-fictive.pdf). Rien de réel : école, commune et noms sont inventés.
// Lancer : node outils/banc/formulaire-fictif.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const doc = await PDFDocument.create();
doc.registerFontkit(fontkit);
const texte = await doc.embedFont(readFileSync("src/polices/LiberationSans-Regular.ttf"), { subset: true });
const gras = await doc.embedFont(readFileSync("src/polices/LiberationSans-Bold.ttf"), { subset: true });
// La case ☐ n'est pas dans Liberation : DejaVu Sans (libre) la fournit.
const cases = await doc.embedFont(readFileSync("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), { subset: true });
doc.setTitle("Demande de sortie scolaire (fictive)");
const p = doc.addPage([595.28, 841.89]);
let y = 780;
const ecrire = (t, x, taille = 11, police = texte) => p.drawText(t, { x, y, size: taille, font: police, color: rgb(0.1, 0.1, 0.1) });
ecrire("Direction des services départementaux de l'éducation nationale (fictive)", 56, 9);
y -= 40;
ecrire("DEMANDE D'AUTORISATION DE SORTIE SCOLAIRE", 56, 14, gras);
y -= 40;
ecrire("Nom de l'école : ______________________________________________", 56);
y -= 28;
ecrire("Commune : ____________________________   N° UAI : _______________", 56);
y -= 28;
ecrire("Date de la sortie : _______________   Effectif : ________", 56);
y -= 28;
ecrire("Destination :", 56);
y -= 34;
ecrire("Type de sortie :", 56);
p.drawText("☐", { x: 160, y, size: 11, font: cases });
ecrire("Avec nuitée", 175);
p.drawText("☐", { x: 260, y, size: 11, font: cases });
ecrire("Sans nuitée", 275);
y -= 34;
ecrire("Observations :", 56);
y -= 22;
ecrire("______________________________________________________________________", 56);
y -= 22;
ecrire("______________________________________________________________________", 56);
y -= 40;
ecrire("Fait à _____________________, le _______________", 56);
y -= 28;
ecrire("Signature du directeur ou de la directrice :", 56);
writeFileSync("banc-essai/formulaires/demande-fictive.pdf", await doc.save());
console.log("banc-essai/formulaires/demande-fictive.pdf");
