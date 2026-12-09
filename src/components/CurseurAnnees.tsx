/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ZOOM-ANNEES — Version 0.42.0 : zoomer sur les années d'une courbe, directement sur son axe.
 *
 * Sous l'axe des rentrées, un trait porte deux poignées rondes : la première et la dernière rentrée
 * affichées. On les fait glisser (souris, doigt) ou on les règle au clavier (flèches, Origine, Fin) ;
 * la courbe se resserre sur l'intervalle, et son échelle verticale s'ajuste aux seules valeurs
 * visibles. Tant que l'intervalle n'est pas complet, la rentrée juste au-delà de chaque bout est
 * écrite en clair, un peu à l'écart (sans sa valeur) : un clic dessus, ou une poignée tirée vers
 * elle, élargit d'une rentrée.
 *
 * Le choix est commun aux courbes d'un même usage (celles des projections, celles du plein écran) et
 * gardé sur le poste. Une borne laissée au bout des données reste « au bout » : la courbe suit
 * quand une rentrée s'ajoute ou que l'horizon de la projection change.
 */
import { useRef, useSyncExternalStore } from "react";

export interface Zoom {
  /** Première et dernière rentrées choisies ; null : le bout des données. */
  debut: number | null;
  fin: number | null;
}

const CLE = "dpm-zoom-annees";
const abonnes = new Set<() => void>();
let zooms: Record<string, Zoom> = (() => {
  try {
    return (JSON.parse(localStorage.getItem(CLE) ?? "{}") as Record<string, Zoom>) ?? {};
  } catch {
    return {};
  }
})();
const VIDE: Zoom = { debut: null, fin: null };

export function changerZoom(usage: string, z: Zoom) {
  zooms = { ...zooms, [usage]: z };
  try {
    localStorage.setItem(CLE, JSON.stringify(zooms));
  } catch {
    /* stockage indisponible : le choix vaut pour la session */
  }
  abonnes.forEach((f) => f());
}

/** Le zoom d'un usage (« projections », « courbes »…), commun à toutes ses courbes. */
export function useZoom(usage: string): [Zoom, (z: Zoom) => void] {
  const z = useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => zooms[usage] ?? VIDE,
    () => VIDE,
  );
  return [z, (n) => changerZoom(usage, n)];
}

export interface Fenetre {
  debut: number;
  fin: number;
  /** La rentrée disponible juste avant le début, et juste après la fin (null au bout des données). */
  avant: number | null;
  apres: number | null;
  complete: boolean;
}

/**
 * §ZOOM-FENETRE — L'intervalle affiché, d'après les rentrées disponibles (triées) et le choix : une
 * borne hors des données revient au bout ; trois rentrées au moins restent visibles.
 */
export function fenetreAnnees(ans: number[], z: Zoom): Fenetre {
  const min = ans[0];
  const max = ans[ans.length - 1];
  let debut = z.debut === null ? min : Math.max(min, Math.min(max, z.debut));
  let fin = z.fin === null ? max : Math.max(min, Math.min(max, z.fin));
  // Trois rentrées au moins (ou toutes, s'il y en a moins).
  const ecart = Math.min(2, ans.length - 1);
  if (ans.filter((a) => a >= debut && a <= fin).length < ecart + 1) {
    const i = Math.max(0, Math.min(ans.length - 1 - ecart, ans.findIndex((a) => a >= debut)));
    debut = ans[i];
    fin = ans[i + ecart];
  }
  const avant = [...ans].reverse().find((a) => a < debut) ?? null;
  const apres = ans.find((a) => a > fin) ?? null;
  return { debut, fin, avant, apres, complete: avant === null && apres === null };
}

/** Le choix à garder pour un intervalle : une borne au bout des données devient « au bout » (null). */
export const versZoom = (ans: number[], debut: number, fin: number): Zoom => ({ debut: debut <= ans[0] ? null : debut, fin: fin >= ans[ans.length - 1] ? null : fin });

/**
 * Le curseur, à placer dans le SVG de la courbe. `x` donne l'abscisse d'une rentrée visible ;
 * `gauche` et `droite` sont les bords du tracé, `y` la hauteur du trait.
 */
export function CurseurAnnees({ ans, fenetre, x, gauche, droite, y, onChange, classe = "zoom" }: {
  ans: number[];
  fenetre: Fenetre;
  x: (an: number) => number;
  gauche: number;
  droite: number;
  y: number;
  onChange: (debut: number, fin: number) => void;
  classe?: string;
}) {
  const glisse = useRef<{ borne: "debut" | "fin"; x0: number; pas: number; depart: number } | null>(null);
  const { debut, fin } = fenetre;
  const visibles = ans.filter((a) => a >= debut && a <= fin);
  // La largeur d'une rentrée à l'écran (en unités du dessin), pour suivre la poignée.
  const pas = visibles.length > 1 ? (x(fin) - x(debut)) / Math.max(1, visibles.length - 1) : droite - gauche;
  const rang = (a: number) => ans.indexOf(a);
  const regler = (borne: "debut" | "fin", an: number) => {
    if (borne === "debut") onChange(Math.min(an, ans[Math.max(0, rang(fin) - 2)] ?? an), fin);
    else onChange(debut, Math.max(an, ans[Math.min(ans.length - 1, rang(debut) + 2)] ?? an));
  };
  const deplacer = (borne: "debut" | "fin", delta: number) => {
    const i = rang(borne === "debut" ? debut : fin) + delta;
    regler(borne, ans[Math.max(0, Math.min(ans.length - 1, i))]);
  };
  const poignee = (borne: "debut" | "fin") => {
    const an = borne === "debut" ? debut : fin;
    return (
      <circle
        cx={x(an)}
        cy={y}
        r={7}
        className={`${classe}__poignee`}
        role="slider"
        tabIndex={0}
        aria-label={borne === "debut" ? "Première rentrée affichée" : "Dernière rentrée affichée"}
        aria-valuemin={ans[0]}
        aria-valuemax={ans[ans.length - 1]}
        aria-valuenow={an}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          // La conversion des pixels de l'écran en unités du dessin, fixée au début du geste.
          const svg = (e.currentTarget as SVGCircleElement).ownerSVGElement!;
          const echelle = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width || 1;
          glisse.current = { borne, x0: e.clientX, pas: pas / echelle, depart: rang(an) };
        }}
        onPointerMove={(e) => {
          const g = glisse.current;
          if (!g || g.borne !== borne) return;
          const i = g.depart + Math.round((e.clientX - g.x0) / Math.max(4, g.pas));
          const cible = ans[Math.max(0, Math.min(ans.length - 1, i))];
          if (cible !== an) regler(borne, cible);
        }}
        onPointerUp={() => (glisse.current = null)}
        onPointerCancel={() => (glisse.current = null)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[e.key];
          if (d) deplacer(borne, d);
          else if (e.key === "Home") regler(borne, borne === "debut" ? ans[0] : ans[Math.min(ans.length - 1, rang(debut) + 2)]);
          else if (e.key === "End") regler(borne, borne === "fin" ? ans[ans.length - 1] : ans[Math.max(0, rang(fin) - 2)]);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <title>{borne === "debut" ? `Depuis ${an} : glissez pour changer` : `Jusqu'à ${an} : glissez pour changer`}</title>
      </circle>
    );
  };
  return (
    <g className={classe}>
      <line x1={gauche} x2={droite} y1={y} y2={y} className={`${classe}__rail`} />
      <line x1={x(debut)} x2={x(fin)} y1={y} y2={y} className={`${classe}__plage`} />
      {fenetre.avant !== null && (
        <text x={gauche - 10} y={y + 4} textAnchor="end" className={`${classe}__dehors`} role="button" tabIndex={-1} onClick={() => regler("debut", fenetre.avant!)}>
          ‹ {fenetre.avant}
          <title>Afficher aussi {fenetre.avant}</title>
        </text>
      )}
      {fenetre.apres !== null && (
        <text x={droite + 10} y={y + 4} textAnchor="start" className={`${classe}__dehors`} role="button" tabIndex={-1} onClick={() => regler("fin", fenetre.apres!)}>
          {fenetre.apres} ›
          <title>Afficher aussi {fenetre.apres}</title>
        </text>
      )}
      {poignee("debut")}
      {poignee("fin")}
    </g>
  );
}
