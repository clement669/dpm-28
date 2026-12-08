/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONSTAT-FICHE — Version 0.30.0 : les effectifs d'une école, sur sa fiche de l'annuaire (§CONSTAT).
 *
 * Trois chiffres (élèves, classes, élèves par classe), les élèves par niveau en barres, le détail
 * maternelle, élémentaire et ULIS, le contexte (IPS, éducation prioritaire, milieu, TER, RPI), et les
 * liens entre écoles : l'élémentaire qu'alimente une maternelle, les maternelles qui alimentent une
 * élémentaire. Quand plusieurs rentrées sont importées, on passe de l'une à l'autre, et l'écart avec
 * la précédente s'affiche.
 *
 * 0.33.0 (§HISTORIQUE-FICHE) : l'évolution sur un an ou trois ans, le rang dans le département et
 * « Voir dans le temps » ; une école sans constat (privée, ou constat pas encore importé) montre
 * ses derniers chiffres publiés.
 */
import { useMemo, useState } from "react";
import { useSeries } from "../hooks/useSeries";
import { FenetreDansLeTemps, IndicateurEvolution } from "./HistoriqueEcole";
import { useMagasin } from "../donnees/magasin";
import { Fiche } from "../lib/annuaire";
import { alimenteePar, Constat, constatsDe, genreEcole, niveauxDe, territoireRural } from "../lib/constat";

/** Un nombre à la française ; les moyennes avec deux décimales au plus (« 21,75 », « 13,2 », « 20 »). */
const nf = (n: number | null, decimales = 0) => (n === null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: decimales }));
const ecart = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "=");

const MILIEU: Record<string, string> = { U: "urbain", R: "rural" };

export function EffectifsEcole({ fiche: f, fiches }: { fiche: Fiche; fiches: Fiche[] }) {
  const m = useMagasin();
  const rentrees = useMemo(() => constatsDe(m.constats, f.uai), [m.constats, f.uai]);
  const [choix, setChoix] = useState(0);
  const s = useSeries();
  const [dansLeTemps, setDansLeTemps] = useState(false);
  const serie = s.parEcole.get(f.uai);
  const c = rentrees[Math.min(choix, rentrees.length - 1)];
  if (!f.uai || (!c && !serie?.length)) return null;
  const boutonTemps = (
    <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-line-chart-line effectifs-ecole__temps" onClick={() => setDansLeTemps(true)} disabled={!serie?.length}>
      Voir dans le temps
    </button>
  );
  const fenetreTemps = dansLeTemps && <FenetreDansLeTemps nom={f.nom} uai={f.uai} series={s} onFermer={() => setDansLeTemps(false)} />;
  if (!c) {
    // Sans constat : la dernière rentrée publiée.
    const d = serie![serie!.length - 1];
    return (
      <section className="fiche-annuaire__bloc effectifs-ecole" aria-labelledby="fa-effectifs">
        <div className="effectifs-ecole__tete">
          <h3 className="fiche-annuaire__titre" id="fa-effectifs">Effectifs</h3>
          {boutonTemps}
        </div>
        <p className="fr-text--xs texte-discret fr-mb-1w">Données publiées par le ministère, rentrée {d.an}</p>
        <div className="effectifs-ecole__chiffres">
          <div><span className="effectifs-ecole__nombre">{nf(d.eleves)}</span><span className="effectifs-ecole__libelle">élèves</span></div>
          <div><span className="effectifs-ecole__nombre">{nf(d.classes)}</span><span className="effectifs-ecole__libelle">classe{(d.classes ?? 0) > 1 ? "s" : ""}</span></div>
          <div><span className="effectifs-ecole__nombre">{nf(d.ed, 2)}</span><span className="effectifs-ecole__libelle">élèves par classe</span></div>
        </div>
        <IndicateurEvolution uai={f.uai} series={s} />
        {fenetreTemps}
      </section>
    );
  }
  const precedent = rentrees.find((x) => x.rentree < c.rentree);
  const niveaux = niveauxDe(c);
  const max = Math.max(1, ...niveaux.map((n) => n.effectif));
  const genre = genreEcole(c.type);
  const alimentees = alimenteePar(m.constats, f.uai, c.rentree);
  const ficheDe = (uai: string) => fiches.find((x) => x.uai === uai);
  const nomDe = (uai: string) => ficheDe(uai)?.nom ?? m.constats.find((x) => x.uai === uai && x.rentree === c.rentree)?.nom ?? uai;
  const lienEcole = (uai: string) => {
    const x = ficheDe(uai);
    return x ? <a href={`#/annuaire/${encodeURIComponent(x.cle)}`}>{x.nom}</a> : <span>{nomDe(uai)} ({uai})</span>;
  };
  const delta = (cle: keyof Constat) => (precedent && typeof c[cle] === "number" && typeof precedent[cle] === "number" ? (c[cle] as number) - (precedent[cle] as number) : null);
  const dTotal = delta("effTotal");

  const contexte: [string, React.ReactNode][] = [];
  if (c.ips !== null) contexte.push(["IPS", <>{nf(c.ips, 1)} <span className="texte-discret">(indice de position sociale)</span></>]);
  if (c.educationPrioritaire) contexte.push(["Éducation prioritaire", c.educationPrioritaire]);
  if (c.milieu || c.ruralEloigne) contexte.push(["Milieu", [MILIEU[c.milieu.toUpperCase()] ?? c.milieu, c.ruralEloigne ? "école rurale éloignée" : ""].filter(Boolean).join(", ")]);
  if (c.ter) contexte.push(["Territoire éducatif rural", territoireRural(c.ter)]);
  if (c.rpi || c.rpiDetail) contexte.push(["RPI", <>{c.rpi}{c.rpi && c.rpiDetail ? " · " : ""}{c.rpiDetail}</>]);
  if (c.circo) contexte.push(["Circonscription (constat)", c.circo]);

  const ligneCycle = (libelle: string, eff: number | null, cl: number | null, moy: number | null, extra?: string) =>
    eff ? (
      <li>
        <strong>{libelle}</strong> : {nf(eff)} élève{eff > 1 ? "s" : ""}{cl ? `, ${nf(cl)} classe${cl > 1 ? "s" : ""}` : ""}{moy !== null ? `, ${nf(moy, 2)} par classe` : ""}{extra ? ` ${extra}` : ""}
      </li>
    ) : null;

  return (
    <section className="fiche-annuaire__bloc effectifs-ecole" aria-labelledby="fa-effectifs">
      <div className="effectifs-ecole__tete">
        <h3 className="fiche-annuaire__titre" id="fa-effectifs">Effectifs</h3>
        {boutonTemps}
      </div>
      {rentrees.length > 1 && (
        <ul className="fr-tags-group effectifs-ecole__rentrees" aria-label="Rentrée">
          {rentrees.map((r, i) => (
            <li key={r.rentree}>
              <button type="button" className="fr-tag fr-tag--sm" aria-pressed={r === c} onClick={() => setChoix(i)}>{r.rentree}</button>
            </li>
          ))}
        </ul>
      )}
      <p className="fr-text--xs texte-discret fr-mb-1w">Constat de la rentrée {c.rentree}{c.type ? ` · ${c.type}` : ""}</p>

      <div className="effectifs-ecole__chiffres">
        <div>
          <span className="effectifs-ecole__nombre">{nf(c.effTotal)}</span>
          <span className="effectifs-ecole__libelle">élèves</span>
          {dTotal !== null && <span className="effectifs-ecole__ecart">{ecart(dTotal)} <span className="effectifs-ecole__depuis">depuis {precedent!.rentree}</span></span>}
        </div>
        <div>
          <span className="effectifs-ecole__nombre">{nf(c.clTotal)}</span>
          <span className="effectifs-ecole__libelle">classe{(c.clTotal ?? 0) > 1 ? "s" : ""}</span>
        </div>
        <div>
          <span className="effectifs-ecole__nombre">{nf(c.moyEcole, 2)}</span>
          <span className="effectifs-ecole__libelle">élèves par classe</span>
        </div>
      </div>

      {serie && serie.length > 1 && <IndicateurEvolution uai={f.uai} series={s} />}

      {niveaux.length > 0 && (
        <table className="effectifs-ecole__niveaux">
          <caption className="fr-sr-only">Élèves par niveau, rentrée {c.rentree}</caption>
          <thead className="fr-sr-only">
            <tr><th scope="col">Niveau</th><th scope="col">Élèves</th>{precedent && <th scope="col">Écart avec {precedent.rentree}</th>}</tr>
          </thead>
          <tbody>
            {niveaux.map((n) => {
              const d = delta(n.cle);
              return (
                <tr key={n.cle}>
                  <th scope="row">{n.libelle}</th>
                  <td>
                    <span className="effectifs-ecole__barre" style={{ width: `${(n.effectif / max) * 100}%` }} aria-hidden="true" />
                    <span className="effectifs-ecole__valeur">{nf(n.effectif)}</span>
                  </td>
                  {precedent && <td className="effectifs-ecole__delta">{d !== null && d !== 0 ? ecart(d) : ""}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <ul className="fr-text--sm effectifs-ecole__cycles">
        {ligneCycle("Maternelle", c.effMat, c.clMat, c.moyMat, c.moyMatHorsTPS !== null && c.moyMatHorsTPS !== c.moyMat ? `(${nf(c.moyMatHorsTPS, 2)} hors TPS)` : undefined)}
        {ligneCycle("Élémentaire", c.effElem, c.clElem, c.moyElem)}
        {c.uema ? <li><strong>UEMA</strong> : {nf(c.uema)} élève{c.uema > 1 ? "s" : ""}</li> : null}
        {c.effULIS ? <li><strong>ULIS</strong> : {nf(c.effULIS)} élève{c.effULIS > 1 ? "s" : ""}</li> : null}
        {(c.dispoTPS || c.dispoUEMA || c.rgtULIS) ? (
          <li className="texte-discret">
            {/* « Dispo » : nombre de dispositifs ; « Rgt ULIS » : nombre de regroupements ULIS (précisions de Clément, 8 décembre 2026). */}
            Dispositifs : {[
              c.dispoTPS ? `${nf(c.dispoTPS)} dispositif${c.dispoTPS > 1 ? "s" : ""} TPS` : "",
              c.dispoUEMA ? `${nf(c.dispoUEMA)} dispositif${c.dispoUEMA > 1 ? "s" : ""} UEMA` : "",
              c.rgtULIS ? `${nf(c.rgtULIS)} regroupement${c.rgtULIS > 1 ? "s" : ""} ULIS` : "",
            ].filter(Boolean).join(", ")}
          </li>
        ) : null}
      </ul>

      {(c.alimente || alimentees.length > 0) && (
        <div className="effectifs-ecole__liens">
          {c.alimente && (
            <p className="fr-text--sm fr-mb-1w">
              <span className="fr-icon-arrow-right-line fr-icon--sm" aria-hidden="true" /> <span className="texte-discret">Ses élèves vont ensuite à</span> {lienEcole(c.alimente)}
            </p>
          )}
          {alimentees.length > 0 && (
            <p className="fr-text--sm fr-mb-1w">
              <span className="fr-icon-arrow-left-line fr-icon--sm" aria-hidden="true" /> <span className="texte-discret">{genre === "primaire" ? "Accueille aussi les élèves de" : "Ses élèves viennent de"}</span>{" "}
              {alimentees.map((x, i) => <span key={x.uai}>{i > 0 && (i === alimentees.length - 1 ? " et " : ", ")}{lienEcole(x.uai)}{x.gs ? <span className="texte-discret"> ({nf(x.gs)} GS)</span> : null}</span>)}
            </p>
          )}
        </div>
      )}

      {contexte.length > 0 && (
        <dl className="effectifs-ecole__contexte fr-text--sm">
          {contexte.map(([t, v]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <p className="fr-text--xs texte-discret fr-mb-0">
        Source : constat de rentrée {c.rentree}{c.source ? ` (${c.source})` : ""}{c.importeLe ? `, importé le ${new Date(c.importeLe * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}.
      </p>
      {fenetreTemps}
    </section>
  );
}
