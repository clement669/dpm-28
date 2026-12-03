/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INSTALLER-QR — Le QR code de l'installation sur téléphone, dessiné en SVG, sans ressource extérieure.
 */
import qrcode from "qrcode-generator";
import { useMemo } from "react";

/** QR code dessiné en SVG (aucune ressource extérieure) : se scanne avec l'appareil photo du téléphone. */
export function CodeQR({ texte, taille = 168 }: { texte: string; taille?: number }) {
  const { n, chemin } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(texte);
    qr.make();
    const n = qr.getModuleCount();
    let chemin = "";
    for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.isDark(l, c)) chemin += `M${c} ${l}h1v1h-1z`;
    return { n, chemin };
  }, [texte]);
  return (
    <svg className="code-qr" width={taille} height={taille} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR code de l'adresse de l'application">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />
      <path d={chemin} fill="#000" shapeRendering="crispEdges" />
    </svg>
  );
}
