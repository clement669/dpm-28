/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURBE-PROJECTION — Version 0.35.4 : une courbe qui se prolonge dans l'avenir.
 *
 * Le passé en trait plein (rentrées publiées, points pleins ; constatées, points creux), la suite
 * en pointillés : les rentrées projetées. Autour des rentrées projetées, une bande claire
 * montre la fourchette quand elle est demandée. Un point se survole (ou se touche) pour lire sa
 * valeur. Sert aux élèves de l'ensemble et d'une école (onglet Projections) et aux classes du
 * premier degré (§ENVELOPPE).
 */
const nf = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export interface PointCourbe {
  an: number;
  valeur: number;
  nature: "publiee" | "connue" | "projetee";
  /** La fourchette d'une rentrée projetée. */
  bas?: number;
  haut?: number;
}

/** Des graduations lisibles qui couvrent [min, max]. */
function graduer(min: number, max: number): number[] {
  const etendue = Math.max(1, max - min);
  const brut = etendue / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  // Pas de demi-unités pour des effectifs : 1, 2, 5, 10…
  const pas = Math.max(1, [1, 2, 5, 10].map((x) => x * p).find((x) => x >= brut) ?? 10 * p);
  const bas = Math.floor(min / pas) * pas;
  const r: number[] = [];
  for (let v = bas; v < max + pas; v += pas) r.push(Math.round(v * 100) / 100);
  return r;
}

export function CourbeProjection({ points, unite, titre, hauteur = 190, largeur = 1100 }: { points: PointCourbe[]; unite: string; titre: string; hauteur?: number; largeur?: number }) {
  if (points.length < 2) return null;
  // La largeur du dessin, proche de sa largeur à l'écran, garde des textes lisibles.
  const L = largeur;
  const H = hauteur;
  const m = { g: 60, d: 28, h: 30, b: 30 };
  const valeurs = points.flatMap((p) => [p.valeur, p.bas ?? p.valeur, p.haut ?? p.valeur]);
  const graduations = graduer(Math.min(...valeurs), Math.max(...valeurs));
  const bas = graduations[0];
  const haut = graduations[graduations.length - 1];
  const x0 = points[0].an;
  const x1 = points[points.length - 1].an;
  const x = (an: number) => m.g + ((an - x0) / Math.max(1, x1 - x0)) * (L - m.g - m.d);
  const y = (v: number) => H - m.b - ((v - bas) / Math.max(1e-9, haut - bas)) * (H - m.h - m.b);
  const passe = points.filter((p) => p.nature !== "projetee");
  const iDernier = points.reduce((k, p, i) => (p.nature !== "projetee" ? i : k), 0);
  // La suite part du dernier point connu (pour que le trait ne se rompe pas).
  const suite = points.slice(iDernier);
  const chemin = (ps: PointCourbe[]) => ps.map((p, i) => `${i ? "L" : "M"}${x(p.an).toFixed(1)},${y(p.valeur).toFixed(1)}`).join(" ");
  const projetes = points.filter((p) => p.nature === "projetee" && p.bas !== undefined && p.haut !== undefined);
  const ancre = points[iDernier];
  const bande = projetes.length
    ? `M${x(ancre.an).toFixed(1)},${y(ancre.valeur).toFixed(1)} ${projetes.map((p) => `L${x(p.an).toFixed(1)},${y(p.haut!).toFixed(1)}`).join(" ")} ${[...projetes].reverse().map((p) => `L${x(p.an).toFixed(1)},${y(p.bas!).toFixed(1)}`).join(" ")} Z`
    : "";
  const pas = Math.ceil(points.length / 12);
  const etiquettes = points.filter((_, i) => i % pas === (points.length - 1) % pas);
  const libelle = (p: PointCourbe) =>
    `${p.an} : ${nf(p.valeur)} ${unite}${p.nature === "projetee" ? ` (projection${p.bas !== undefined ? `, de ${nf(p.bas)} à ${nf(p.haut!)}` : ""})` : p.nature === "connue" ? " (constat)" : ""}`;
  const dernier = points[points.length - 1];
  return (
    <figure className="courbe-pj">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`${titre} : ${points.map(libelle).join(" ; ")}`}>
        {graduations.map((v) => (
          <g key={v}>
            <line x1={m.g} x2={L - m.d} y1={y(v)} y2={y(v)} className="courbe-pj__grille" />
            <text x={m.g - 8} y={y(v) + 4} textAnchor="end" className="courbe-pj__axe">{nf(v)}</text>
          </g>
        ))}
        {etiquettes.map((p) => (
          <text key={p.an} x={x(p.an)} y={H - 8} textAnchor="middle" className="courbe-pj__axe">{p.an}</text>
        ))}
        {bande && <path d={bande} className="courbe-pj__bande" />}
        {passe.length > 1 && <path d={chemin(passe)} className="courbe-pj__trait" />}
        {suite.length > 1 && <path d={chemin(suite)} className="courbe-pj__trait courbe-pj__trait--suite" />}
        {points.map((p) => (
          <g key={p.an} className="courbe-pj__cible">
            <circle cx={x(p.an)} cy={y(p.valeur)} r={14} className="courbe-pj__zone" />
            <circle cx={x(p.an)} cy={y(p.valeur)} r={p.nature === "publiee" ? 4 : 5} className={`courbe-pj__point courbe-pj__point--${p.nature}`} />
            <title>{libelle(p)}</title>
          </g>
        ))}
        {dernier.nature === "projetee" && (
          <text x={x(dernier.an) - 10} y={y(dernier.haut ?? dernier.valeur) - 10} textAnchor="end" className="courbe-pj__valeur">
            {nf(dernier.valeur)}
          </text>
        )}
      </svg>
      <figcaption className="courbe-pj__legende">
        <span><span className="courbe-pj__pastille" aria-hidden="true" /> {points.some((p) => p.nature === "publiee") ? "Rentrées publiées" : "Rentrées connues"}</span>
        {points.some((p) => p.nature === "connue") && <span><span className="courbe-pj__pastille courbe-pj__pastille--connue" aria-hidden="true" /> Constat</span>}
        <span><span className="courbe-pj__tirets" aria-hidden="true" /> Projection</span>
        {projetes.length > 0 && <span><span className="courbe-pj__pastille courbe-pj__pastille--bande" aria-hidden="true" /> Fourchette</span>}
      </figcaption>
    </figure>
  );
}
