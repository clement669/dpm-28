/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §HISTORIQUE-FICHE — Version 0.33.0 : l'école dans le temps, sur sa fiche de l'annuaire.
 *
 * - Un indicateur d'évolution à côté des effectifs : en pourcentage et en élèves, sur un an ou sur
 *   trois ans (au choix, retenu sur le poste), avec le rang de l'école parmi les 10 plus fortes
 *   hausses ou baisses du département.
 * - « Voir dans le temps » : la courbe de l'école depuis 2009 (élèves, classes, élèves par classe,
 *   cette dernière avec la moyenne du département en pointillés), et le tableau rentrée par rentrée.
 */
import { PointerEvent, useMemo, useState } from "react";
import { Series } from "../hooks/useSeries";
import { Annee, evolution, LIBELLES_NIVEAUX, NIVEAUX_HISTORIQUE, pourcentage, Rang } from "../lib/historique";
import { Fenetre } from "./Fenetre";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const CLE_PERIODE = "dpm-evolution-periode";

/** 1 an ou 3 ans, retenu sur le poste. */
export function usePeriodeEvolution(): [1 | 3, (p: 1 | 3) => void] {
  const [p, setP] = useState<1 | 3>(() => {
    try {
      return localStorage.getItem(CLE_PERIODE) === "1" ? 1 : 3;
    } catch {
      return 3;
    }
  });
  return [
    p,
    (n) => {
      setP(n);
      try {
        localStorage.setItem(CLE_PERIODE, String(n));
      } catch {
        /* sans stockage, le choix vaut pour la session */
      }
    },
  ];
}

/** « 2e plus forte hausse du département sur 3 ans ». */
export function texteRang(r: Rang, ans: number): string {
  return `${r.rang === 1 ? "1re" : `${r.rang}e`} plus forte ${r.sens} du département sur ${ans === 1 ? "un an" : `${ans} ans`}`;
}

export function IndicateurEvolution({ uai, series: s, compact = false }: { uai: string; series: Series; compact?: boolean }) {
  const [periode, setPeriode] = usePeriodeEvolution();
  const serie = s.parEcole.get(uai) ?? [];
  const e = evolution(serie, periode);
  const r = (periode === 1 ? s.rangs1 : s.rangs3).get(uai);
  const sens = !e ? "" : e.taux > 0.0005 ? "hausse" : e.taux < -0.0005 ? "baisse" : "stable";
  return (
    <div className={`evolution${compact ? " evolution--compact" : ""}`}>
      <div className="evolution__periode" role="group" aria-label="Comparer avec">
        <button type="button" aria-pressed={periode === 1} onClick={() => setPeriode(1)}>1 an</button>
        <button type="button" aria-pressed={periode === 3} onClick={() => setPeriode(3)}>3 ans</button>
      </div>
      {e ? (
        <p className={`evolution__valeur evolution__valeur--${sens}`}>
          {sens !== "stable" && <span className={sens === "hausse" ? "fr-icon-arrow-up-line" : "fr-icon-arrow-down-line"} aria-hidden="true" />}
          <strong>{pourcentage(e.taux)}</strong>
          <span className="evolution__detail">
            {e.delta > 0 ? "+" : e.delta < 0 ? "−" : ""}
            {e.delta === 0 ? "même nombre d'élèves qu'en " : `${nf(Math.abs(e.delta))} élève${Math.abs(e.delta) > 1 ? "s" : ""} depuis `}
            {e.de.an}
          </span>
        </p>
      ) : (
        <p className="evolution__valeur evolution__valeur--vide">Pas de rentrée {serie.length ? serie[serie.length - 1].an - periode : ""} à comparer</p>
      )}
      {r && (
        <p className={`evolution__rang evolution__rang--${r.sens}`} title={`Parmi les ${r.sur} écoles d'au moins ${s.seuilRangs} élèves présentes aux deux rentrées`}>
          <span className="fr-icon-trophy-line fr-icon--xs" aria-hidden="true" /> {texteRang(r, periode)}
        </p>
      )}
    </div>
  );
}

type Mesure = "eleves" | "classes" | "ed";
const MESURES: { id: Mesure; libelle: string }[] = [
  { id: "eleves", libelle: "Élèves" },
  { id: "classes", libelle: "Classes" },
  { id: "ed", libelle: "Élèves par classe" },
];
const valeur = (a: Annee, m: Mesure) => (m === "eleves" ? a.eleves : m === "classes" ? a.classes : a.ed);

/** Une échelle « ronde » : des graduations de 1, 2, 5 × 10ⁿ. */
function graduations(min: number, max: number, combien = 4): number[] {
  const etendue = Math.max(1e-9, max - min);
  const brut = etendue / combien;
  const p = Math.pow(10, Math.floor(Math.log10(brut)));
  const pas = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? 10 * p;
  const debut = Math.floor(min / pas) * pas;
  const g: number[] = [];
  // Jusqu'à couvrir le maximum : la dernière graduation est au-dessus de toutes les valeurs.
  for (let v = debut; !g.length || g[g.length - 1] < max - pas * 0.001; v += pas) g.push(Math.round(v * 1000) / 1000);
  return g;
}

/** §HISTORIQUE-COURBE — La courbe d'une école (une mesure à la fois ; le passage de l'une à l'autre est animé). */
export function CourbeEcole({ serie, edDepartement, largeur = 640 }: { serie: Annee[]; edDepartement: Map<number, number>; largeur?: number }) {
  const [mesure, setMesure] = useState<Mesure>("eleves");
  const [survol, setSurvol] = useState<number | null>(null);
  // 0.34.0 : plus large sur une page entière, pour garder des textes à leur taille.
  const L = largeur;
  const H = 240;
  const G = { g: 44, d: 16, h: 16, b: 28 };
  const points = serie.filter((a) => valeur(a, mesure) !== null);
  const dep = mesure === "ed" ? serie.map((a) => ({ an: a.an, v: edDepartement.get(a.an) })).filter((x): x is { an: number; v: number } => x.v !== undefined) : [];
  const valeurs = [...points.map((a) => valeur(a, mesure)!), ...dep.map((x) => x.v)];
  if (!serie.length) return null;
  const anMin = serie[0].an;
  const anMax = Math.max(anMin + 1, serie[serie.length - 1].an);
  const vMin0 = mesure === "ed" ? Math.min(...valeurs) : 0;
  const ticks = graduations(Math.max(0, Math.floor(vMin0 * 0.95)), Math.max(1, ...valeurs) * 1.05);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const x = (an: number) => G.g + ((an - anMin) / (anMax - anMin)) * (L - G.g - G.d);
  const y = (v: number) => H - G.b - ((v - yMin) / Math.max(1e-9, yMax - yMin)) * (H - G.h - G.b);
  const trace = (pts: { an: number; v: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.an).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const ligne = trace(points.map((a) => ({ an: a.an, v: valeur(a, mesure)! })));
  const pas = anMax - anMin > 10 ? 2 : 1;
  const annees = Array.from({ length: anMax - anMin + 1 }, (_, i) => anMin + i).filter((a) => (a - anMin) % pas === 0 || a === anMax);
  const choisi = survol !== null ? points.find((a) => a.an === survol) : undefined;
  const suivre = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const an = Math.round(anMin + ((e.clientX - r.left) / r.width) * (anMax - anMin));
    setSurvol(points.some((a) => a.an === an) ? an : null);
  };
  const format = (v: number) => nf(v, mesure === "ed" ? 1 : 0);

  return (
    <figure className="courbe-ecole">
      <div className="courbe-ecole__choix" role="group" aria-label="Mesure affichée">
        {MESURES.map((m) => (
          <button key={m.id} type="button" className="fr-tag fr-tag--sm" aria-pressed={mesure === m.id} onClick={() => setMesure(m.id)}>{m.libelle}</button>
        ))}
      </div>
      <svg viewBox={`0 0 ${L} ${H}`} className="courbe-ecole__svg" role="img" aria-label={`${MESURES.find((m) => m.id === mesure)!.libelle} de ${anMin} à ${anMax} : le tableau ci-dessous donne les valeurs`}>
        {ticks.map((t) => (
          <g key={t} className="courbe-ecole__grille">
            <line x1={G.g} x2={L - G.d} y1={y(t)} y2={y(t)} />
            <text x={G.g - 6} y={y(t)} dy="0.32em" textAnchor="end">{format(t)}</text>
          </g>
        ))}
        {annees.map((a) => (
          <text key={a} className="courbe-ecole__an" x={x(a)} y={H - 8} textAnchor="middle">{a}</text>
        ))}
        {dep.length > 1 && <path className="courbe-ecole__departement" d={trace(dep)} />}
        <path className="courbe-ecole__ligne" d={ligne} />
        {points.map((a) => (
          <circle key={a.an} className={`courbe-ecole__point courbe-ecole__point--${a.source}`} cx={x(a.an)} cy={y(valeur(a, mesure)!)} r={a.source === "constat" ? 4.5 : 3} />
        ))}
        {choisi && (
          <g className="courbe-ecole__survol">
            <line x1={x(choisi.an)} x2={x(choisi.an)} y1={G.h} y2={H - G.b} />
            <circle cx={x(choisi.an)} cy={y(valeur(choisi, mesure)!)} r={6} />
          </g>
        )}
        <rect x={G.g} y={G.h} width={L - G.g - G.d} height={H - G.h - G.b} fill="transparent" onPointerMove={suivre} onPointerLeave={() => setSurvol(null)} />
      </svg>
      {choisi ? (
        <figcaption className="courbe-ecole__bulle" aria-live="polite">
          <strong>Rentrée {choisi.an}</strong> : {format(valeur(choisi, mesure)!)} {mesure === "eleves" ? "élèves" : mesure === "classes" ? "classes" : "élèves par classe"}
          {mesure === "ed" && edDepartement.get(choisi.an) !== undefined && <> (département : {nf(edDepartement.get(choisi.an), 1)})</>}
          <span className="texte-discret"> · {choisi.source === "constat" ? "constat importé" : "données publiées"}</span>
        </figcaption>
      ) : (
        <figcaption className="courbe-ecole__legende">
          <span><span className="courbe-ecole__pastille" aria-hidden="true" /> Données publiées</span>
          <span><span className="courbe-ecole__pastille courbe-ecole__pastille--constat" aria-hidden="true" /> Constat importé</span>
          {mesure === "ed" && <span><span className="courbe-ecole__tiret" aria-hidden="true" /> Moyenne du département</span>}
        </figcaption>
      )}
    </figure>
  );
}

/** §HISTORIQUE-FENETRE — « Voir dans le temps » : la courbe et le tableau rentrée par rentrée. */
export function FenetreDansLeTemps({ nom, uai, series: s, onFermer }: { nom: string; uai: string; series: Series; onFermer: () => void }) {
  const serie = useMemo(() => s.parEcole.get(uai) ?? [], [s, uai]);
  const niveaux = NIVEAUX_HISTORIQUE.filter((n) => serie.some((a) => (a.niveaux[n] ?? 0) > 0));
  const e3 = evolution(serie, 3);
  const e1 = evolution(serie, 1);
  return (
    <Fenetre titre={`${nom} dans le temps`} onFermer={onFermer} large>
      {!serie.length ? (
        <p className="etat-vide">{s.enCours ? "Lecture des données publiées…" : "Aucune donnée d'effectifs pour cette école."}</p>
      ) : (
        <>
          <p className="fr-text--sm texte-discret fr-mb-1w">
            De la rentrée {serie[0].an} à la rentrée {serie[serie.length - 1].an}
            {e1 ? ` · sur un an : ${pourcentage(e1.taux)}` : ""}
            {e3 ? ` · sur trois ans : ${pourcentage(e3.taux)}` : ""}.
          </p>
          <CourbeEcole serie={serie} edDepartement={s.edDepartement} />
          <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
            <div className="fr-table__wrapper">
              <div className="fr-table__container">
                <div className="fr-table__content">
                  <table>
                    <caption>Effectifs de {nom}, rentrée par rentrée</caption>
                    <thead>
                      <tr>
                        <th scope="col">Rentrée</th>
                        <th scope="col">Élèves</th>
                        <th scope="col">Classes</th>
                        <th scope="col" title="Élèves par classe, sans ULIS (convention de la DEPP)">E/D</th>
                        <th scope="col">Maternelle</th>
                        {niveaux.map((n) => <th key={n} scope="col">{LIBELLES_NIVEAUX[n]}</th>)}
                        <th scope="col">ULIS</th>
                        <th scope="col">Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...serie].reverse().map((a, i, t) => {
                        const avant = t[i + 1];
                        const d = avant ? a.eleves - avant.eleves : null;
                        return (
                          <tr key={a.an}>
                            <th scope="row">{a.an}</th>
                            <td>
                              {nf(a.eleves)}
                              {d ? <span className={`dans-le-temps__ecart dans-le-temps__ecart--${d > 0 ? "hausse" : "baisse"}`}> {d > 0 ? "+" : "−"}{Math.abs(d)}</span> : null}
                            </td>
                            <td>{nf(a.classes)}</td>
                            <td>{nf(a.ed, 1)}</td>
                            <td>{nf(a.maternelle)}</td>
                            {niveaux.map((n) => <td key={n}>{nf(a.niveaux[n])}</td>)}
                            <td>{nf(a.ulis)}</td>
                            <td className="texte-discret">{a.source === "constat" ? "Constat" : "Publié"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
          <p className="fr-text--xs texte-discret fr-mb-0">
            Sources : ministère de l'Éducation nationale, DEPP, « Effectifs d'élèves par niveau et nombre de classes par école » (data.education.gouv.fr, licence ouverte), relevé à la mi-septembre ; constats de rentrée importés, qui font foi pour leur rentrée.
            E/D : élèves par classe, sans les élèves d'ULIS ni d'UEEA ou d'UEMA. Les données publiées ne détaillent pas la maternelle par niveau.
          </p>
        </>
      )}
    </Fenetre>
  );
}
