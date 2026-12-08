/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROJECTIONS-ONGLET — Version 0.35.0 : l'onglet « Projections » de la carte scolaire.
 *
 * Les écoles filtrées, projetées jusqu'à la rentrée choisie (§PROJECTIONS) : la dernière rentrée
 * connue, la projection (avec, au choix, sa fourchette ou sa correction du biais passé), l'écart et
 * les élèves par classe à classes constantes. Un clic sur une école ouvre le détail : niveau par
 * niveau, les taux appliqués et leur origine, d'où viennent les futurs CP (camembert), et la
 * simulation d'une classe de plus ou de moins. Le bouton « Méthode et paramètres » ouvre le tiroir
 * qui explique tout le calcul, avec les taux du département et le contrôle a posteriori.
 */
import { useMemo, useState } from "react";
import { Series } from "../hooks/useSeries";
import { EcoleCS } from "../lib/carteScolaire";
import { Constat } from "../lib/constat";
import { LIBELLES_NIVEAUX, NIVEAUX_HISTORIQUE, pourcentage } from "../lib/historique";
import {
  biaisMoyen, CLES_TAUX, contexte, controler, Controle, corriger, edDe, elevesDe, EFFECTIF_MIN_TAUX, LIBELLES_TAUX, marge, originesCP, projeter, ProjectionEcole,
  TAUX_MAX, TAUX_MIN, tauxDepartement, TENDANCE_MAX,
} from "../lib/projections";
import { Fenetre } from "./Fenetre";
import { PanneauLateral } from "./PanneauLateral";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number | null, d = 0) => (n === null ? "—" : n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n), d)}`);
const taux = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface OptionsProjection {
  horizon: number;
  fourchette: boolean;
  corriger: boolean;
}

/** Les projections et le contrôle a posteriori, calculés une fois pour la page. */
export function useProjections(s: Series, constats: Constat[], horizon: number) {
  return useMemo(() => {
    const ctx = contexte(s.parEcole, constats);
    const bases = [...ctx.etats.values()].map((m) => Math.max(...m.keys()));
    const derniere = bases.length ? Math.max(...bases) : 0;
    const cible = derniere + horizon;
    return {
      ctx,
      cible,
      derniere,
      projections: derniere ? projeter(ctx, cible) : new Map<string, ProjectionEcole>(),
      departement: tauxDepartement(ctx),
      controles: derniere ? controler(s.parEcole, constats, derniere, 3) : [],
    };
  }, [s, constats, horizon]);
}

type Projections = ReturnType<typeof useProjections>;

interface LigneProj {
  ecole: EcoleCS;
  p: ProjectionEcole;
  depart: number;
  projete: number;
  marge: number;
  ed: number | null;
}

export function OngletProjections({ ecoles, pr, options, onOptions, onMethode }: { ecoles: EcoleCS[]; pr: Projections; options: OptionsProjection; onOptions: (o: Partial<OptionsProjection>) => void; onMethode: () => void }) {
  const [detail, setDetail] = useState<LigneProj | null>(null);
  const [nombre, setNombre] = useState(50);
  const biais = biaisMoyen(pr.controles);
  const lignes = useMemo(() => {
    const r: LigneProj[] = [];
    for (const e of ecoles) {
      const p = pr.projections.get(e.uai);
      const fin = p?.annees.get(pr.cible);
      const debut = p?.annees.get(p.base);
      if (!p || !fin || !debut) continue;
      const brut = elevesDe(fin);
      const projete = options.corriger ? corriger(brut, biais) : brut;
      r.push({ ecole: e, p, depart: elevesDe(debut), projete, marge: marge(pr.controles, e.uai, projete) * (pr.cible - p.base), ed: edDe(fin) });
    }
    return r.sort((a, b) => a.projete - a.depart - (b.projete - b.depart));
  }, [ecoles, pr, options.corriger, biais]);
  const total = lignes.reduce((s, l) => s + l.projete, 0);
  const totalDepart = lignes.reduce((s, l) => s + l.depart, 0);
  const margeTotale = Math.round(total * (pr.controles.length ? pr.controles.reduce((s, c) => s + Math.abs(c.biais), 0) / pr.controles.length : 0.02) * options.horizon);
  const estimees = lignes.filter((l) => l.p.annees.get(l.p.base)?.estime).length;

  return (
    <section aria-label="Projections">
      <div className="pj-barre">
        <div className="cs-barre__periode" role="group" aria-label="Projeter jusqu'à">
          <span className="cs-barre__libelle">Projeter jusqu'à</span>
          {[1, 2, 3].map((h) => (
            <button key={h} type="button" aria-pressed={options.horizon === h} onClick={() => onOptions({ horizon: h })}>
              {pr.derniere + h}
            </button>
          ))}
        </div>
        <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
          <input type="checkbox" className="fr-toggle__input" id="pj-fourchette" checked={options.fourchette} onChange={(e) => onOptions({ fourchette: e.target.checked })} />
          <label className="fr-toggle__label" htmlFor="pj-fourchette">Fourchette</label>
        </div>
        <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
          <input type="checkbox" className="fr-toggle__input" id="pj-corriger" checked={options.corriger} onChange={(e) => onOptions({ corriger: e.target.checked })} disabled={!pr.controles.length} />
          <label className="fr-toggle__label" htmlFor="pj-corriger">Corriger du biais passé</label>
        </div>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-information-line" onClick={onMethode}>Méthode et paramètres</button>
      </div>

      <div className="cs-chiffres pj-chiffres">
        <div className="cs-chiffre pj-chiffre">
          <span className="cs-chiffre__titre">Élèves projetés en {pr.cible}</span>
          <span className="cs-chiffre__valeur">
            {nf(total)}
            {options.fourchette && <span className="pj-marge"> ± {nf(margeTotale)}</span>}
          </span>
          <span className={`cs-chiffre__ecart${total - totalDepart > 0 ? " cs-chiffre__ecart--hausse" : total - totalDepart < 0 ? " cs-chiffre__ecart--baisse" : ""}`}>
            <strong>{totalDepart ? pourcentage((total - totalDepart) / totalDepart) : ""}</strong> {signe(total - totalDepart)} par rapport à la dernière rentrée connue
          </span>
        </div>
        <div className="cs-chiffre">
          <span className="cs-chiffre__titre">Fiabilité passée</span>
          <span className="cs-chiffre__valeur">{pr.controles.length ? `${nf(pr.controles[0].erreurRelative * 100, 1)} %` : "—"}</span>
          <span className="cs-chiffre__ecart">
            {pr.controles.length ? <>erreur moyenne par école en {pr.controles[0].an} ; biais {signe(Math.round(biais * 1000) / 10, 1)} %</> : "pas encore de rentrée à comparer"}
          </span>
        </div>
        <div className="cs-chiffre">
          <span className="cs-chiffre__titre">Écoles projetées</span>
          <span className="cs-chiffre__valeur">{nf(lignes.length)}</span>
          <span className="cs-chiffre__ecart">{estimees ? `dont ${estimees} à maternelle estimée (sans constat)` : "toutes à partir d'un détail par niveau"}</span>
        </div>
      </div>

      {lignes.length === 0 ? (
        <p className="etat-vide">Aucune école à projeter pour ces filtres.</p>
      ) : (
        <div className="fr-table fr-table--sm fr-table--no-caption cs-tableau">
          <div className="fr-table__wrapper">
            <div className="fr-table__container">
              <div className="fr-table__content">
                <table>
                  <caption>Projection des écoles jusqu'à la rentrée {pr.cible}</caption>
                  <thead>
                    <tr>
                      <th scope="col">École</th>
                      <th scope="col">Dernière rentrée</th>
                      <th scope="col">Projection {pr.cible}</th>
                      <th scope="col">Écart</th>
                      <th scope="col" title="Classes ordinaires, sans les dispositifs ULIS et UEMA, à leur nombre de la dernière rentrée">Classes</th>
                      <th scope="col" title="Élèves par classe, à classes constantes, sans les élèves d'ULIS et d'UEMA">E/D projeté</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.slice(0, nombre).map((l) => {
                      const d = l.projete - l.depart;
                      return (
                        <tr key={l.ecole.uai}>
                          <th scope="row">
                            <button type="button" className="cs-tableau__ecole" onClick={() => setDetail(l)} title="Voir le détail de la projection">{l.ecole.nom}</button>
                            <span className="cs-tableau__commune">
                              {l.ecole.commune}
                              {l.p.annees.get(l.p.base)?.estime ? " · maternelle estimée" : ""}
                            </span>
                          </th>
                          <td className="cs-nombre">
                            {nf(l.depart)} <span className="texte-discret">({l.p.base})</span>
                          </td>
                          <td className="cs-nombre">
                            <strong>{nf(l.projete)}</strong>
                            {options.fourchette && <span className="pj-marge"> ± {nf(l.marge)}</span>}
                          </td>
                          <td className={`cs-nombre${d > 0 ? " cs-hausse" : d < 0 ? " cs-baisse" : ""}`}>{signe(d)}</td>
                          <td className="cs-nombre">{nf(l.p.annees.get(pr.cible)?.divisions)}</td>
                          <td className="cs-nombre">{nf(l.ed, 1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      {lignes.length > nombre && (
        <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + 50)}>
          Afficher les {Math.min(50, lignes.length - nombre)} suivantes ({lignes.length - nombre} restantes)
        </button>
      )}
      <p className="fr-text--xs texte-discret fr-mt-2w">
        Une projection est un calcul, pas une prévision : elle prolonge les passages d'un niveau à l'autre observés ces trois dernières années. Les écoles qui baissent le plus viennent en premier.
      </p>
      {detail && <DetailProjection ligne={detail} pr={pr} ecoles={ecoles} options={options} onFermer={() => setDetail(null)} />}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Le détail d'une école

const COULEURS = ["var(--background-action-high-blue-france)", "var(--background-flat-green-emeraude)", "var(--background-flat-orange-terre-battue)", "var(--background-flat-purple-glycine)", "var(--background-flat-yellow-moutarde)", "var(--background-flat-pink-tuile)"];

/** Un camembert (anneau) en SVG : les parts, dans l'ordre. */
export function Camembert({ parts, titre }: { parts: { libelle: string; valeur: number }[]; titre: string }) {
  const total = parts.reduce((s, p) => s + p.valeur, 0);
  if (!total) return null;
  let angle = -Math.PI / 2;
  const R = 52;
  const r = 30;
  const arcs = parts.map((p, i) => {
    const a = (p.valeur / total) * Math.PI * 2;
    const [a0, a1] = [angle, angle + a];
    angle = a1;
    const grand = a > Math.PI ? 1 : 0;
    const pt = (rr: number, t: number) => `${(60 + rr * Math.cos(t)).toFixed(2)},${(60 + rr * Math.sin(t)).toFixed(2)}`;
    const d = parts.length === 1 ? `M60,8 A52,52 0 1 1 59.99,8 L59.99,30 A30,30 0 1 0 60,30 Z` : `M${pt(R, a0)} A${R},${R} 0 ${grand} 1 ${pt(R, a1)} L${pt(r, a1)} A${r},${r} 0 ${grand} 0 ${pt(r, a0)} Z`;
    return <path key={i} d={d} fill={COULEURS[i % COULEURS.length]} stroke="var(--background-default-grey)" strokeWidth={2} />;
  });
  return (
    <figure className="camembert">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${titre} : ${parts.map((p) => `${p.libelle} ${Math.round((p.valeur / total) * 100)} %`).join(", ")}`}>
        {arcs}
        <text x="60" y="58" textAnchor="middle" className="camembert__total">{nf(total)}</text>
        <text x="60" y="72" textAnchor="middle" className="camembert__unite">GS</text>
      </svg>
      <figcaption>
        <ul className="camembert__legende">
          {parts.map((p, i) => (
            <li key={p.libelle}>
              <span className="camembert__pastille" style={{ background: COULEURS[i % COULEURS.length] }} aria-hidden="true" />
              {p.libelle} <strong>{nf(p.valeur)}</strong> <span className="texte-discret">({Math.round((p.valeur / total) * 100)} %)</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

function DetailProjection({ ligne: l, pr, ecoles, options, onFermer }: { ligne: LigneProj; pr: Projections; ecoles: EcoleCS[]; options: OptionsProjection; onFermer: () => void }) {
  const [ecart, setEcart] = useState(0);
  const ans = [...l.p.annees.keys()].sort((a, b) => a - b);
  const niveaux = NIVEAUX_HISTORIQUE.filter((n) => ans.some((a) => (l.p.annees.get(a)!.niveaux[n] ?? 0) > 0));
  const origines = originesCP(pr.ctx, pr.projections, l.ecole.uai, pr.cible);
  const nom = (uai: string) => ecoles.find((e) => e.uai === uai)?.nom ?? uai;
  const fin = l.p.annees.get(pr.cible)!;
  const divisions = (fin.divisions ?? 0) + ecart;
  const dispositifs = (fin.classes ?? 0) - (fin.divisions ?? 0);
  const edSimule = edDe(fin, divisions > 0 ? divisions : null);
  const t = l.p.tendance;
  return (
    <Fenetre titre={`${l.ecole.nom} : projection jusqu'à ${pr.cible}`} onFermer={onFermer} large>
      <p className="fr-text--sm texte-discret">
        Départ : rentrée {l.p.base} ({l.p.annees.get(l.p.base)!.estime ? "maternelle estimée, faute de constat" : "connue niveau par niveau"}).
        {options.corriger ? " Les totaux du tableau de la page sont corrigés du biais passé ; ce détail montre le calcul brut." : ""}
      </p>
      <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
        <div className="fr-table__wrapper">
          <div className="fr-table__container">
            <div className="fr-table__content">
              <table>
                <caption>Élèves par niveau, de {l.p.base} à {pr.cible}</caption>
                <thead>
                  <tr>
                    <th scope="col">Rentrée</th>
                    {niveaux.map((n) => <th key={n} scope="col">{LIBELLES_NIVEAUX[n]}</th>)}
                    <th scope="col">ULIS</th>
                    <th scope="col">Total</th>
                    <th scope="col" title="Classes ordinaires, plus les dispositifs ULIS ou UEMA">Classes</th>
                    <th scope="col">E/D</th>
                  </tr>
                </thead>
                <tbody>
                  {ans.map((a) => {
                    const e = l.p.annees.get(a)!;
                    return (
                      <tr key={a} className={e.projete ? "pj-projete" : ""}>
                        <th scope="row">{a}{e.projete ? " (projetée)" : ""}</th>
                        {niveaux.map((n) => <td key={n} className="cs-nombre">{nf(e.niveaux[n])}</td>)}
                        <td className="cs-nombre">{nf(e.ulis + e.uema)}</td>
                        <td className="cs-nombre"><strong>{nf(elevesDe(e))}</strong></td>
                        <td className="cs-nombre">{nf(e.divisions)}{e.classes !== null && e.divisions !== null && e.classes > e.divisions ? <span className="texte-discret"> + {e.classes - e.divisions}</span> : null}</td>
                        <td className="cs-nombre">{nf(edDe(e), 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="pj-detail">
        <section className="pj-detail__bloc">
          <h3 className="fr-h6 fr-mb-1w">Simuler une classe de plus ou de moins</h3>
          <div className="pj-simulation">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-subtract-line" aria-label="Une classe de moins" disabled={divisions <= 1} onClick={() => setEcart(ecart - 1)} />
            <span className="pj-simulation__valeur">
              <strong>{nf(divisions)}</strong> classe{divisions > 1 ? "s" : ""}
              {ecart !== 0 && <span className="texte-discret"> ({signe(ecart)})</span>}
            </span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line" aria-label="Une classe de plus" onClick={() => setEcart(ecart + 1)} />
          </div>
          {dispositifs > 0 && <p className="fr-text--xs texte-discret fr-mb-1w">Classes ordinaires, sans {dispositifs > 1 ? `les ${dispositifs} dispositifs` : "le dispositif"} ULIS ou UEMA.</p>}
          <p className="fr-mb-0">
            En {pr.cible} : <strong>{nf(edSimule, 1)}</strong> élèves par classe
            {ecart !== 0 && <span className="texte-discret"> (au lieu de {nf(edDe(fin), 1)})</span>}.
          </p>
        </section>
        {origines.length > 0 && (
          <section className="pj-detail__bloc">
            <h3 className="fr-h6 fr-mb-1w">D'où viennent les CP de {pr.cible}</h3>
            <Camembert titre="Grandes sections qui arrivent au CP" parts={origines.map((o) => ({ libelle: o.uai === l.ecole.uai ? "Ses propres GS" : nom(o.uai), valeur: o.gs }))} />
            <p className="fr-text--xs texte-discret fr-mb-0">Grandes sections de {pr.cible - 1} (connues ou projetées), multipliées par le taux GS → CP de l'école ({taux(l.p.taux["gs>cp"].valeur)}).</p>
          </section>
        )}
      </div>

      <details className="pj-tiroir" open>
        <summary>Les taux appliqués à cette école</summary>
        <table className="pj-taux">
          <thead>
            <tr>
              <th scope="col">Passage</th>
              <th scope="col">Taux</th>
              <th scope="col">D'où il vient</th>
            </tr>
          </thead>
          <tbody>
            {CLES_TAUX.filter((c) => niveaux.includes(c.split(">")[1] as never) || niveaux.includes(c.split(">")[0] as never)).map((c) => {
              const x = l.p.taux[c];
              return (
                <tr key={c}>
                  <th scope="row">{LIBELLES_TAUX[c]}</th>
                  <td className="cs-nombre">{taux(x.valeur)}</td>
                  <td className="fr-text--sm">
                    {x.source === "école"
                      ? `de l'école : ${nf(x.arrivee)} élèves arrivés pour ${nf(x.depart)} au départ (rentrées ${x.rentrees.join(", ")})`
                      : x.source === "département"
                        ? `du département (l'école n'a pas ${EFFECTIF_MIN_TAUX} élèves au départ sur ses trois derniers passages)`
                        : "par défaut : 1 (pas assez de données)"}
                  </td>
                </tr>
              );
            })}
            <tr>
              <th scope="row">TPS et PS</th>
              <td className="cs-nombre">{signe(Math.round(t.valeur * 1000) / 10, 1)} %/an</td>
              <td className="fr-text--sm">{t.base === "aucune" ? "pas de tendance connue : effectif reconduit" : `tendance de ${t.base === "maternelle" ? "sa maternelle" : "ses élèves"} de ${t.de} à ${t.a}`}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------
// Le tiroir « Méthode et paramètres »

export function MethodeProjections({ pr, onFermer }: { pr: Projections; onFermer: () => void }) {
  const biais = biaisMoyen(pr.controles);
  return (
    <PanneauLateral titre="Méthode et paramètres" sousTitre="Comment la projection est calculée" onFermer={onFermer} large>
      <div className="pj-methode">
        <h3 className="fr-h6">Le calcul</h3>
        <ol className="fr-text--sm">
          <li><strong>Glissement des cohortes</strong> : les élèves d'un niveau passent au suivant, multipliés par le <strong>taux de passage</strong> de l'école, calculé sur ses trois derniers passages additionnés (élèves arrivés au niveau suivant ÷ élèves au départ).</li>
          <li>Un taux qui repose sur moins de {EFFECTIF_MIN_TAUX} élèves n'est pas fiable : on prend celui du <strong>département</strong> (ci-dessous), et à défaut 1. Un taux est tenu entre {taux(TAUX_MIN)} et {taux(TAUX_MAX)}.</li>
          <li><strong>GS → CP</strong> : le CP d'une école vient de ses propres grandes sections et de celles des <strong>maternelles qui l'alimentent</strong> (colonne « ALIMENTE » du dernier constat).</li>
          <li><strong>TPS et PS</strong> prolongent la tendance annuelle de la maternelle de l'école (à défaut, de tous ses élèves) sur ses trois dernières rentrées, tenue entre −{TENDANCE_MAX * 100} % et +{TENDANCE_MAX * 100} % par an.</li>
          <li><strong>ULIS, UEMA et classes</strong> restent à leur niveau de la dernière rentrée.</li>
          <li>Une école sans constat (privée, par exemple) n'a pas sa maternelle détaillée dans les données publiées : son total est réparti également entre PS, MS et GS (« maternelle estimée »). Une élémentaire dont on ne sait pas qui l'alimente garde la moyenne de ses trois derniers CP, prolongée par sa tendance.</li>
        </ol>

        <h3 className="fr-h6">Les taux du département</h3>
        <table className="pj-taux">
          <thead>
            <tr>
              <th scope="col">Passage</th>
              <th scope="col">Taux</th>
              <th scope="col">Élèves (départ → arrivée)</th>
            </tr>
          </thead>
          <tbody>
            {CLES_TAUX.map((c) => {
              const x = pr.departement[c];
              return (
                <tr key={c}>
                  <th scope="row">{LIBELLES_TAUX[c]}</th>
                  <td className="cs-nombre">{taux(x.valeur)}</td>
                  <td className="fr-text--sm">{x.source === "défaut" ? "pas encore assez de rentrées détaillées (constats) : 1 par défaut" : `${nf(x.depart)} → ${nf(x.arrivee)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="fr-text--xs texte-discret">PS → MS, MS → GS et GS → CP demandent le détail de la maternelle : ils se calculent dès que deux constats successifs ont été importés.</p>

        <h3 className="fr-h6">Le contrôle a posteriori</h3>
        <p className="fr-text--sm">Chaque rentrée déjà connue est projetée à partir de la précédente, avec les seules données de l'époque, puis comparée au réel.</p>
        {pr.controles.length ? (
          <table className="pj-taux">
            <thead>
              <tr>
                <th scope="col">Rentrée</th>
                <th scope="col">Projeté</th>
                <th scope="col">Réel</th>
                <th scope="col">Biais</th>
                <th scope="col">Erreur moyenne par école</th>
              </tr>
            </thead>
            <tbody>
              {pr.controles.map((c: Controle) => (
                <tr key={c.an}>
                  <th scope="row">{c.an}</th>
                  <td className="cs-nombre">{nf(c.projete)}</td>
                  <td className="cs-nombre">{nf(c.reel)}</td>
                  <td className="cs-nombre">{signe(Math.round(c.biais * 1000) / 10, 1)} %</td>
                  <td className="cs-nombre">{nf(c.erreurMoyenne, 1)} élèves ({nf(c.erreurRelative * 100, 1)} %)</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="fr-text--sm texte-discret">Pas encore de rentrée à comparer.</p>
        )}
        <ul className="fr-text--sm">
          <li><strong>Fourchette</strong> : chaque projection s'entoure de l'erreur moyenne passée de l'école (à défaut, de l'erreur moyenne du département), multipliée par le nombre de rentrées projetées. Pour le total, c'est le biais moyen passé, en valeur absolue.</li>
          <li><strong>Corriger du biais passé</strong> : la projection est divisée par (1 + biais moyen) ; avec un biais de {signe(Math.round(biais * 1000) / 10, 1)} %, une projection de 100 élèves devient {nf(corriger(100, biais))}.</li>
        </ul>
      </div>
    </PanneauLateral>
  );
}
