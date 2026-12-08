/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ENVELOPPE — Version 0.35.3 : les classes du premier degré, l'enveloppe à prévoir.
 *
 * Le nombre de classes ordinaires (maternelle et élémentaire, sans les dispositifs ULIS ou UEMA)
 * donne l'ordre de grandeur des postes d'enseignant devant élèves : c'est l'enveloppe nécessaire.
 * Ce bloc la montre pour l'ensemble filtré (le département sans filtre) :
 *
 *  - à la rentrée choisie, comparée au début de la période ;
 *  - dans le temps (données publiées, rentrées complètes), puis la dernière rentrée connue et la
 *    projection, en pointillés ;
 *  - projetée : classes constantes, plus les mesures simulées école par école (les boutons − et +
 *    de l'onglet Projections et du détail d'une école), plus un ajustement global (classes non
 *    encore affectées, réserve). Tout se recalcule en direct, y compris les élèves par classe.
 *
 * « Suivre les seuils » propose une mesure pour chaque école au-delà d'un seuil (une ouverture au-delà
 * du seuil d'ouverture, une fermeture en deçà du seuil de fermeture), sans toucher aux mesures déjà
 * simulées.
 */
import { useMemo } from "react";
import { EcoleCS, totaux } from "../lib/carteScolaire";
import { pourcentage } from "../lib/historique";
import { LigneProj, Mesures, mesuresDesSeuils } from "../lib/projections";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number) => (n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n))}`);
/** « école » ou « école ou RPI » selon que des RPI sont comptés comme un tout. */
const l0 = (lignes: LigneProj[]) => (lignes.some((l) => l.rpi && l.mesure) ? "école ou RPI" : "école");
const pl = (n: number, mot: string) => `${nf(n)} ${mot}${Math.abs(n) > 1 ? "s" : ""}`;

export interface PointEnveloppe {
  an: number;
  classes: number;
  nature: "publiee" | "connue" | "projetee";
}

/** Les chiffres de l'enveloppe, calculés une fois (testés à part). */
export function calculerEnveloppe(ensemble: EcoleCS[], completes: number[], lignes: LigneProj[], cible: number, reserve: number) {
  const historique: PointEnveloppe[] = completes.map((an) => ({ an, classes: totaux(ensemble, an).divisions, nature: "publiee" as const }));
  // La dernière rentrée connue, école par école (le constat le plus récent, à défaut les données publiées).
  let connues = 0;
  let annee = 0;
  for (const l of lignes)
    for (const p of l.projections) {
      connues += p.annees.get(p.base)?.divisions ?? 0;
      annee = Math.max(annee, p.base);
    }
  const sansMesures = lignes.reduce((s, l) => s + (l.divisionsAvant ?? 0), 0);
  const mesures = lignes.reduce((s, l) => s + l.mesure, 0);
  const projetees = lignes.reduce((s, l) => s + (l.divisions ?? 0), 0) + reserve;
  const ordinaires = lignes.reduce((s, l) => s + l.ordinaires, 0);
  const ouvertures = lignes.reduce((s, l) => s + Math.max(0, l.mesure), 0);
  const fermetures = lignes.reduce((s, l) => s + Math.max(0, -l.mesure), 0);
  const points: PointEnveloppe[] = [...historique];
  if (annee && !historique.some((h) => h.an === annee)) points.push({ an: annee, classes: connues, nature: "connue" });
  for (let an = annee + 1; an <= cible; an++) points.push({ an, classes: projetees, nature: "projetee" });
  return {
    historique,
    points,
    connues,
    annee,
    sansMesures,
    mesures,
    ouvertures,
    fermetures,
    projetees,
    ed: projetees ? Math.round((ordinaires / projetees) * 100) / 100 : null,
    edSansMesures: sansMesures ? Math.round((ordinaires / sansMesures) * 100) / 100 : null,
  };
}

/** La courbe des classes : rentrées publiées en trait plein, la suite en pointillés. */
function CourbeClasses({ points }: { points: PointEnveloppe[] }) {
  if (points.length < 2) return null;
  const L = 1100;
  const H = 190;
  const m = { g: 56, d: 24, h: 30, b: 30 };
  const min = Math.min(...points.map((p) => p.classes));
  const max = Math.max(...points.map((p) => p.classes));
  // Une marge autour des valeurs, arrondie à un pas lisible.
  const pas = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((x) => (max - min) / x <= 4) ?? 1000;
  const bas = Math.floor(min / pas) * pas - (min % pas === 0 ? pas : 0);
  const haut = Math.max(Math.ceil(max / pas) * pas, bas + pas);
  const graduations: number[] = [];
  for (let v = bas; v <= haut; v += pas) graduations.push(v);
  const x0 = points[0].an;
  const x1 = points[points.length - 1].an;
  const x = (an: number) => m.g + ((an - x0) / Math.max(1, x1 - x0)) * (L - m.g - m.d);
  const y = (v: number) => H - m.b - ((v - bas) / (haut - bas)) * (H - m.h - m.b);
  const publies = points.filter((p) => p.nature === "publiee");
  const suite = points.filter((p, i) => p.nature !== "publiee" || (i === publies.length - 1 && points.length > publies.length));
  const chemin = (ps: PointEnveloppe[]) => ps.map((p, i) => `${i ? "L" : "M"}${x(p.an).toFixed(1)},${y(p.classes).toFixed(1)}`).join(" ");
  const etiquettes = points.filter((_, i) => points.length <= 12 || i % 2 === (points.length - 1) % 2);
  const libelle = (p: PointEnveloppe) => `${p.an} : ${nf(p.classes)} classes${p.nature === "projetee" ? " (projection, avec les mesures simulées)" : p.nature === "connue" ? " (dernière rentrée connue)" : ""}`;
  return (
    <svg className="env-courbe" viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Classes du premier degré : ${points.map(libelle).join(" ; ")}`}>
      {graduations.map((v) => (
        <g key={v}>
          <line x1={m.g} x2={L - m.d} y1={y(v)} y2={y(v)} className="env-courbe__grille" />
          <text x={m.g - 8} y={y(v) + 4} textAnchor="end" className="env-courbe__axe">{nf(v)}</text>
        </g>
      ))}
      {etiquettes.map((p) => (
        <text key={p.an} x={x(p.an)} y={H - 8} textAnchor="middle" className="env-courbe__axe">{p.an}</text>
      ))}
      <path d={chemin(publies)} className="env-courbe__trait" />
      {suite.length > 1 && <path d={chemin(suite)} className="env-courbe__trait env-courbe__trait--suite" />}
      {points.map((p) => (
        <circle key={p.an} cx={x(p.an)} cy={y(p.classes)} r={p.nature === "publiee" ? 4 : 5} className={`env-courbe__point env-courbe__point--${p.nature}`}>
          <title>{libelle(p)}</title>
        </circle>
      ))}
      {(() => {
        const d = points[points.length - 1];
        return d.nature === "projetee" ? (
          <text x={x(d.an) - 10} y={y(d.classes) - 12} textAnchor="end" className="env-courbe__valeur">{nf(d.classes)}</text>
        ) : null;
      })()}
    </svg>
  );
}

export function EnveloppeClasses({ ensemble, completes, ref, de, libellePeriode, lignes, cible, mesures, reserve, filtre, onReserve, onMesures, onVoirMesures }: {
  ensemble: EcoleCS[];
  completes: number[];
  ref: number;
  de: number;
  libellePeriode: string;
  lignes: LigneProj[];
  cible: number;
  mesures: Mesures;
  reserve: number;
  /** Vrai si des filtres réduisent l'ensemble (le titre le dit). */
  filtre: boolean;
  onReserve: (n: number) => void;
  /** Les nouvelles mesures (et, si donné, le nouvel ajustement global), en une seule fois. */
  onMesures: (m: Mesures, reserve?: number) => void;
  onVoirMesures: () => void;
}) {
  const env = useMemo(() => calculerEnveloppe(ensemble, completes, lignes, cible, reserve), [ensemble, completes, lignes, cible, reserve]);
  const tRef = useMemo(() => totaux(ensemble, ref), [ensemble, ref]);
  const tDe = useMemo(() => totaux(ensemble, de), [ensemble, de]);
  const suggestions = useMemo(() => mesuresDesSeuils(lignes), [lignes]);
  const plus = Object.values(suggestions).filter((v) => v > 0).length;
  const moins = Object.values(suggestions).filter((v) => v < 0).length;
  const ecartConnu = env.projetees - env.connues;
  const nbMesures = lignes.filter((l) => l.mesure).length;
  return (
    <section className="bloc env" aria-labelledby="env-titre">
      <div className="env__entete">
        <h2 className="fr-h6 fr-mb-0" id="env-titre">
          <span className="fr-icon-team-line fr-icon--sm" aria-hidden="true" /> Classes du premier degré{filtre ? " (écoles filtrées)" : ""}
        </h2>
        <p className="fr-text--xs texte-discret fr-mb-0">Maternelle et élémentaire, sans les dispositifs ULIS ou UEMA : l'ordre de grandeur des postes d'enseignant devant élèves (ETP), donc de l'enveloppe nécessaire.</p>
      </div>
      <div className="env__chiffres">
        <div className="env__chiffre">
          <span className="env__titre">Rentrée {ref}</span>
          <span className="env__valeur">{nf(tRef.divisions)}</span>
          <span className="env__detail">
            <strong className={tRef.divisions - tDe.divisions > 0 ? "cs-hausse" : tRef.divisions - tDe.divisions < 0 ? "cs-baisse" : ""}>{signe(tRef.divisions - tDe.divisions)}</strong> {libellePeriode}
            {tDe.divisions ? ` (${pourcentage((tRef.divisions - tDe.divisions) / tDe.divisions)})` : ""}
            {tRef.classes > tRef.divisions ? <> · et {pl(tRef.classes - tRef.divisions, "regroupement")} ULIS</> : null}
          </span>
        </div>
        {env.annee > ref && (
          <div className="env__chiffre">
            <span className="env__titre">Dernière rentrée connue ({env.annee})</span>
            <span className="env__valeur">{nf(env.connues)}</span>
            <span className="env__detail">écoles projetées, d'après le constat le plus récent</span>
          </div>
        )}
        <div className="env__chiffre env__chiffre--projete">
          <span className="env__titre">Projection {cible}</span>
          <span className="env__valeur" aria-live="polite">{nf(env.projetees)}</span>
          <span className="env__detail">
            <strong className={ecartConnu > 0 ? "cs-hausse" : ecartConnu < 0 ? "cs-baisse" : ""}>{signe(ecartConnu)}</strong> par rapport à la dernière rentrée connue · {nf(env.ed, 1)} élèves par classe
            {env.mesures || reserve ? <span className="texte-discret"> (sans mesure : {nf(env.edSansMesures, 1)})</span> : null}
          </span>
        </div>
      </div>
      <CourbeClasses points={env.points} />
      <div className="env__mesures">
        <div className="env__resume">
          <strong>Mesures simulées</strong>{" "}
          {nbMesures ? (
            <>
 : {[env.ouvertures ? pl(env.ouvertures, "ouverture") : "", env.fermetures ? pl(env.fermetures, "fermeture") : ""].filter(Boolean).join(" et ")} dans {pl(nbMesures, l0(lignes))}, soit {signe(env.ouvertures - env.fermetures)} classe{Math.abs(env.ouvertures - env.fermetures) > 1 ? "s" : ""}.
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-ml-1w" onClick={onVoirMesures}>Voir les mesures</button>
            </>
          ) : (
            <span className="texte-discret">: aucune pour l'instant. Utilisez les boutons − et + de l'onglet Projections, ou le détail d'une école.</span>
          )}
        </div>
        <div className="env__reserve">
          <label className="fr-label" htmlFor="env-reserve">
            Ajustement global <span className="texte-discret">(classes non affectées)</span>
          </label>
          <div className="env__curseur">
            <input type="range" id="env-reserve" min={-30} max={30} step={1} value={reserve} onChange={(e) => onReserve(Number(e.target.value))} aria-valuetext={`${signe(reserve)} classe${Math.abs(reserve) > 1 ? "s" : ""}`} />
            <output htmlFor="env-reserve" className="env__curseur-valeur">{signe(reserve)}</output>
          </div>
        </div>
        <div className="env__actions">
          {plus + moins > 0 && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-equalizer-line" title="Une ouverture pour chaque école au-delà du seuil d'ouverture, une fermeture pour chaque école en deçà du seuil de fermeture (sans toucher aux mesures déjà simulées)" onClick={() => onMesures({ ...mesures, ...suggestions })}>
              Suivre les seuils ({plus ? `+${plus}` : ""}{plus && moins ? " " : ""}{moins ? `−${moins}` : ""})
            </button>
          )}
          {(nbMesures > 0 || reserve !== 0) && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-arrow-go-back-line" onClick={() => onMesures({}, 0)}>
              Tout annuler
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
