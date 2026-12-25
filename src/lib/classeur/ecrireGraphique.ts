/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ECRIRE-GRAPHIQUE — Version 0.119.0 : un graphique de l'outil, écrit en graphique d'Excel. Il reste relié à
 * ses cases quand il montre les lignes telles quelles ; regroupé ou trié, il porte ses chiffres du moment, car un
 * graphique d'Excel ne sait ni additionner ni ranger.
 */
import { donneesGraphique, lignesDe, TEINTES } from "./graphique";
import type { Feuille, Graphique } from "./modele";
import { lettres } from "./refs";

export const NSD = "http://schemas.openxmlformats.org/drawingml/2006";
const x = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const EMU = 9525;

/** La place du graphique sur la feuille. */
export const xmlAncre = (g: Graphique, lien: string, id: number) =>
  `<xdr:oneCellAnchor xmlns:xdr="${NSD}/spreadsheetDrawing" xmlns:a="${NSD}/main"><xdr:from><xdr:col>${g.c}</xdr:col><xdr:colOff>${Math.round(g.dx * EMU)}</xdr:colOff><xdr:row>${g.l}</xdr:row><xdr:rowOff>${Math.round(g.dy * EMU)}</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(g.w * EMU)}" cy="${Math.round(g.h * EMU)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="Graphique ${id - 9000}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NSD}/chart"><c:chart xmlns:c="${NSD}/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${lien}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;

const plein = (c: string) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
const texte = (taille: number, gras = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${taille * 100}" b="${gras ? 1 : 0}">${plein("3A3A3A")}</a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>`;

export function xmlGraphique(f: Feuille, g: Graphique): string {
  const d = donneesGraphique(f, g);
  const { l1, l2, tete } = lignesDe(f, g);
  const feuille = `'${f.nom.replace(/'/g, "''")}'!`;
  const plage = (c: number, a = l1, b = l2) => x(`${feuille}$${lettres(c)}$${a + 1}${a === b ? "" : `:$${lettres(c)}$${b + 1}`}`);
  const n = d.etiquettes.length;
  const secteurs = g.genre === "secteurs";
  const points = (v: (string | number | null)[]) => `<c:ptCount val="${n}"/>${v.map((y, i) => (y === null || y === "" ? "" : `<c:pt idx="${i}"><c:v>${x(String(y))}</c:v></c:pt>`)).join("")}`;
  const cats = d.direct && g.cat >= 0 ? `<c:strRef><c:f>${plage(g.cat)}</c:f><c:strCache>${points(d.etiquettes)}</c:strCache></c:strRef>` : `<c:strLit>${points(d.etiquettes)}</c:strLit>`;
  const etiquettes = (pose: string) => `<c:dLbls>${texte(9)}${pose ? `<c:dLblPos val="${pose}"/>` : ""}<c:showLegendKey val="0"/><c:showVal val="${secteurs ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${secteurs ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`;
  const series = d.series.map((s, i) => {
    const c = TEINTES[s.teinte % TEINTES.length];
    const col = g.grouper === "nombre" ? -1 : g.series[i].c;
    const nom = d.direct && tete >= 0 && col >= 0 ? `<c:strRef><c:f>${plage(col, tete, tete)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${x(s.nom)}</c:v></c:pt></c:strCache></c:strRef>` : `<c:v>${x(s.nom)}</c:v>`;
    const fmt = `<c:formatCode>${x(s.fmt ?? "General")}</c:formatCode>`;
    const val = d.direct && col >= 0 ? `<c:numRef><c:f>${plage(col)}</c:f><c:numCache>${fmt}${points(s.v)}</c:numCache></c:numRef>` : `<c:numLit>${fmt}${points(s.v)}</c:numLit>`;
    const forme = g.genre === "courbe" ? `<c:spPr><a:ln w="28575" cap="rnd">${plein(c)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>` : secteurs ? "" : `<c:spPr>${plein(c)}</c:spPr><c:invertIfNegative val="0"/>`;
    const parts = secteurs ? s.v.map((_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${plein(TEINTES[k % TEINTES.length])}<a:ln w="19050">${plein("FFFFFF")}</a:ln></c:spPr></c:dPt>`).join("") : "";
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${nom}</c:tx>${forme}${parts}${secteurs || g.valeurs ? etiquettes(secteurs ? "outEnd" : g.genre === "courbe" ? "t" : g.empile ? "ctr" : "outEnd") : ""}<c:cat>${cats}</c:cat><c:val>${val}</c:val>${g.genre === "courbe" ? '<c:smooth val="0"/>' : ""}</c:ser>`;
  }).join("");
  const axes = '<c:axId val="111111111"/><c:axId val="222222222"/>';
  const couche = secteurs ? `<c:pieChart><c:varyColors val="1"/>${series}<c:firstSliceAng val="0"/></c:pieChart>`
    : g.genre === "courbe" ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/>${axes}</c:lineChart>`
    : `<c:barChart><c:barDir val="${g.genre === "barres" ? "bar" : "col"}"/><c:grouping val="${g.empile ? "stacked" : "clustered"}"/><c:varyColors val="0"/>${series}<c:gapWidth val="60"/>${g.empile ? '<c:overlap val="100"/>' : ""}${axes}</c:barChart>`;
  const couche2 = g.genre === "barres";
  const trait = (c: string) => `<c:spPr><a:ln w="9525">${plein(c)}</a:ln></c:spPr>`;
  const echelle = secteurs ? "" : `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${couche2 ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${couche2 ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${trait("929292")}${texte(9)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx><c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${couche2 ? "b" : "l"}"/><c:majorGridlines>${trait("DDDDDD")}</c:majorGridlines><c:numFmt formatCode="${x(d.series[0]?.fmt ?? "General")}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${texte(9)}<c:crossAx val="111111111"/><c:crosses val="${couche2 ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>`;
  const legende = secteurs || d.series.length > 1 ? `<c:legend><c:legendPos val="${secteurs ? "r" : "t"}"/><c:overlay val="0"/>${texte(9)}</c:legend>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${NSD}/chart" xmlns:a="${NSD}/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1">${plein("161616")}</a:defRPr></a:pPr><a:r><a:rPr lang="fr-FR" sz="1200" b="1">${plein("161616")}</a:rPr><a:t>${x(d.titre)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${couche}${echelle}</c:plotArea>${legende}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${plein("FFFFFF")}<a:ln w="9525">${plein("DDDDDD")}</a:ln></c:spPr></c:chartSpace>`;
}
