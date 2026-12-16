/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INDICATEURS-PAGE — La page des indicateurs : périmètre, période, et les graphiques.
 *
 * La palette des familles d'attente a été vérifiée pour les daltonismes, et les libellés restent
 * toujours visibles : la couleur n'est jamais seule à porter l'information.
 */
import { CSSProperties, useEffect, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { useMagasin } from "../donnees/magasin";
import { EntreeHistorique } from "../donnees/modele";
import { nomAgent } from "../lib/agents";
import { aujourdhui } from "../lib/dates";
import { personnesEncadrees } from "../lib/droits";
import {
  bornes, charge, chiffresCles, coupsDeMain, texteCoupsDeMain, dansPerimetre, datesDeCloture, delaiParEtiquette, dormants, dossiersNominatifs, dureesMoyennes, echeancesTenues, enJours,
  interlocuteurs, libelleAnneeScolaire, Ligne, Perimetre, Periode, saisonnalite, SEUIL_DORMANT_JOURS, tempsParFamille,
} from "../lib/indicateurs";

/** Couleurs des familles d'attente (palette vérifiée pour le daltonisme ; libellés toujours visibles). */
const FAMILLES = [
  { cle: "travail", libelle: "Travail (à envoyer)", couleur: "#465f9d" },
  { cle: "interne", libelle: "Attente interne (validation, signature, collègue)", couleur: "#c3992a" },
  { cle: "externe", libelle: "Attente externe (réponse)", couleur: "#a558a0" },
] as const;

const PERIMETRES: { valeur: Perimetre; libelle: string }[] = [
  { valeur: "tous", libelle: "Toute la division" },
  { valeur: "1D", libelle: "Bureau 1D" },
  { valeur: "2D", libelle: "Bureau 2D" },
  { valeur: "Division", libelle: "Pilotés par la division" },
];

export function Indicateurs() {
  const m = useMagasin();
  const jour = aujourdhui();
  const maintenant = Math.floor(Date.now() / 1000);
  const [perimetre, setPerimetre] = useState<Perimetre>("tous");
  const [periode, setPeriode] = useState<Periode>("annee");
  const [historique, setHistorique] = useState<EntreeHistorique[] | null>(null);

  useEffect(() => {
    m.lireHistorique().then(setHistorique).catch(() => setHistorique([]));
  }, [m.derniereLecture]); // eslint-disable-line react-hooks/exhaustive-deps

  const periodes: { valeur: Periode; libelle: string }[] = [
    { valeur: "annee", libelle: `Année scolaire ${libelleAnneeScolaire(jour)}` },
    { valeur: "12mois", libelle: "12 derniers mois" },
    { valeur: "tout", libelle: "Depuis le début" },
  ];

  const calc = useMemo(() => {
    const h = historique ?? [];
    const b = bornes(periode, maintenant, jour);
    const dossiers = m.dossiers.filter((d) => dansPerimetre(d, perimetre));
    const ids = new Set(dossiers.map((d) => d.id));
    const taches = m.taches.filter((t) => ids.has(t.dossier));
    const situations = m.situations.filter((s) => ids.has(s.dossier));
    const closLe = datesDeCloture(h);
    const nominatifs = new Set(dossiersNominatifs(m.moi, dossiers).map((d) => d.id));
    return {
      cles: chiffresCles(dossiers, jour, closLe, b),
      tenues: echeancesTenues(dossiers, taches, closLe, b, jour),
      temps: tempsParFamille(situations, b),
      interlocuteurs: interlocuteurs(situations, b),
      durees: dureesMoyennes(situations, b),
      etiquettes: delaiParEtiquette(dossiers, m.etiquettes, closLe, b),
      saisons: saisonnalite(dossiers, taches, m.jalons, jour),
      dormants: dormants(dossiers.filter((d) => nominatifs.has(d.id)), h, m.messages, taches, maintenant),
      dossiers,
      taches,
      situations,
    };
  }, [historique, periode, perimetre, m.dossiers, m.taches, m.situations, m.etiquettes, m.jalons, m.messages, m.moi, jour, maintenant]);

  const encadres = personnesEncadrees(m.moi, m.agents);
  const personnes = encadres.length ? encadres : m.moi ? [m.moi] : [];
  const charges = personnes.map((p) => ({ ...charge(p, m.dossiers, m.taches, m.situations, jour), aide: coupsDeMain(p, m.dossiers, m.taches, m.situations, m.notifications, maintenant) }));
  const totalTemps = calc.temps.travail + calc.temps.interne + calc.temps.externe;
  const pct = calc.tenues.total ? Math.round((100 * calc.tenues.tenues) / calc.tenues.total) : null;

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">Indicateurs</a></li>
        </ol>
      </nav>
      <h1 className="titre-page fr-mb-1w">Indicateurs <BoutonAide cible="indicateurs" /></h1>
      <p className="texte-intro texte-discret">
        Calculés en direct à partir des dossiers, des tâches, des situations et du journal. Les indicateurs par personne ne sont visibles que de la personne concernée et de sa hiérarchie.
      </p>

      <div className="filtres-indicateurs">
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="i-perimetre">Périmètre</label>
          <select id="i-perimetre" className="fr-select" value={perimetre} onChange={(e) => setPerimetre(e.target.value as Perimetre)}>
            {PERIMETRES.map((p) => <option key={p.valeur} value={p.valeur}>{p.libelle}</option>)}
          </select>
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="i-periode">Période</label>
          <select id="i-periode" className="fr-select" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)}>
            {periodes.map((p) => <option key={p.valeur} value={p.valeur}>{p.libelle}</option>)}
          </select>
        </div>
      </div>

      <div className="tuiles-chiffres">
        <Chiffre valeur={String(calc.cles.ouverts)} libelle="Dossiers ouverts" />
        <Chiffre valeur={String(calc.cles.enRetard)} libelle="En retard" alerte={calc.cles.enRetard > 0} />
        <Chiffre valeur={String(calc.cles.proches)} libelle="Échéance dans 7 jours" />
        <Chiffre
          valeur={pct === null ? "—" : `${pct} %`}
          libelle="Échéances tenues"
          detail={
            historique === null
              ? "Calcul…"
              : calc.tenues.total
                ? `${calc.tenues.tenues} tenue${calc.tenues.tenues > 1 ? "s" : ""} sur ${calc.tenues.total}${calc.tenues.ouvertes ? ` · ${calc.tenues.ouvertes} encore ouverte${calc.tenues.ouvertes > 1 ? "s" : ""} après l'échéance` : " · terminées à temps"}`
                : "Aucune échéance passée sur la période"
          }
        />
      </div>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-time-line" aria-hidden="true" /> Où passe le temps ?</h2>
        <p className="fr-text--sm texte-discret">
          Jours cumulés des situations sur la période (deux situations simultanées comptent chacune). Un retard dû à une attente extérieure n'est pas imputable à l'agent.
        </p>
        {totalTemps === 0 ? (
          <p className="etat-vide">Aucune situation sur la période. Elles s'ajoutent sur les dossiers et les tâches (« à envoyer », « en attente de signature »…).</p>
        ) : (
          <>
            <div className="barre-empilee" role="img" aria-label={FAMILLES.map((f) => `${f.libelle} : ${enJours(calc.temps[f.cle])}`).join(", ")}>
              {FAMILLES.filter((f) => calc.temps[f.cle] > 0).map((f) => (
                <span
                  key={f.cle}
                  className="barre-empilee__segment"
                  style={{ flexGrow: calc.temps[f.cle], background: f.couleur } as CSSProperties}
                  title={`${f.libelle} : ${enJours(calc.temps[f.cle])} (${Math.round((100 * calc.temps[f.cle]) / totalTemps)} %)`}
                />
              ))}
            </div>
            <ul className="legende">
              {FAMILLES.map((f) => (
                <li key={f.cle}>
                  <span className="legende__pastille" style={{ background: f.couleur }} aria-hidden="true" />
                  {f.libelle} <strong>{enJours(calc.temps[f.cle])}</strong>
                  <span className="texte-discret"> · {Math.round((100 * calc.temps[f.cle]) / totalTemps)} %</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="deux-colonnes fr-mt-3w">
          <div>
            <h3 className="sous-titre-indicateur">Interlocuteurs qui font le plus attendre</h3>
            <Barres lignes={calc.interlocuteurs} couleur="#a558a0" vide="Aucune attente extérieure sur la période." />
          </div>
          <div>
            <h3 className="sous-titre-indicateur">Durée moyenne des situations terminées</h3>
            <Barres lignes={calc.durees} couleur="#465f9d" vide="Aucune situation terminée sur la période." />
          </div>
        </div>
      </section>

      <div className="deux-colonnes">
        <section className="bloc">
          <h2 className="bloc__titre"><span className="fr-icon-flag-line" aria-hidden="true" /> Délai moyen par étiquette</h2>
          <p className="fr-text--sm texte-discret">De la création à la clôture, pour les dossiers terminés sur la période (étiquettes d'équipe et officielles).</p>
          <Barres lignes={calc.etiquettes} couleur="#465f9d" vide={historique === null ? "Calcul…" : "Aucun dossier étiqueté terminé sur la période."} />
        </section>
        <section className="bloc">
          <h2 className="bloc__titre"><span className="fr-icon-calendar-2-line" aria-hidden="true" /> Saisonnalité {libelleAnneeScolaire(jour)}</h2>
          <p className="fr-text--sm texte-discret">Échéances et jalons par mois de l'année scolaire.</p>
          <Colonnes mois={calc.saisons} />
        </section>
      </div>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-moon-line" aria-hidden="true" /> Dossiers sans mouvement depuis {SEUIL_DORMANT_JOURS / 7} semaines</h2>
        <p className="fr-text--sm texte-discret">Ni modification ni message. Seuls vos dossiers et ceux que vous encadrez apparaissent (les dossiers permanents sont exclus).</p>
        {historique === null ? (
          <p className="texte-discret">Calcul…</p>
        ) : calc.dormants.length === 0 ? (
          <p className="etat-vide">Aucun dossier endormi. Tout bouge !</p>
        ) : (
          <ul className="liste-semaine">
            {calc.dormants.map(({ dossier: d, jours }) => (
              <li key={d.id}>
                <a className="liste-semaine__lien" href={`#/dossiers/${d.id}`}>
                  <span className="badge badge--neutre">{jours} j</span>
                  <span className="liste-semaine__titre">{d.titre}</span>
                  <span className="texte-discret">· {nomAgent(m.agents.find((a) => a.id === d.responsable)) || "sans responsable"}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-team-line" aria-hidden="true" /> {encadres.length ? "Charge de l'équipe" : "Ma charge"}</h2>
        <p className="fr-text--sm texte-discret">
          {encadres.length ? "Visible de vous et de chaque personne pour sa propre ligne." : "Visible de vous et de votre hiérarchie seulement."} Dossiers ouverts, toutes périodes. « Coups de main » : l'aide apportée aux dossiers des autres (appui, tâches, demandes traitées et aides proposées ces 90 derniers jours).
        </p>
        <div className="fr-table fr-table--no-caption fr-mb-0">
          <div className="fr-table__wrapper"><div className="fr-table__container"><div className="fr-table__content">
            <table>
              <caption>Charge par personne</caption>
              <thead>
                <tr><th scope="col">Personne</th><th scope="col">Responsable</th><th scope="col">En appui</th><th scope="col">Tâches ouvertes</th><th scope="col">En retard</th><th scope="col">En attente</th><th scope="col">Coups de main</th></tr>
              </thead>
              <tbody>
                {charges.map((c) => (
                  <tr key={c.agent.id}>
                    <th scope="row"><a href={c.agent.id === m.moi?.id ? "#/mes-dossiers" : `#/pilotage/${c.agent.id}`}>{nomAgent(c.agent)}</a></th>
                    <td>{c.responsable}</td>
                    <td>{c.appui}</td>
                    <td>{c.taches}</td>
                    <td className={c.retards ? "texte-alerte" : ""}>{c.retards}</td>
                    <td>{c.attentes}</td>
                    <td title={texteCoupsDeMain(c.aide) || "Aucun pour l'instant"}>{c.aide.total ? <span className="coups-de-main">🤝 {c.aide.total}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></div></div>
        </div>
      </section>
    </>
  );
}

function Chiffre({ valeur, libelle, detail, alerte }: { valeur: string; libelle: string; detail?: string; alerte?: boolean }) {
  return (
    <div className={`chiffre ${alerte ? "chiffre--alerte" : ""}`}>
      <span className="chiffre__valeur">{valeur}</span>
      <span className="chiffre__libelle">{libelle}</span>
      {detail && <span className="chiffre__detail">{detail}</span>}
    </div>
  );
}

/** Barres horizontales d'une seule série : le libellé et la valeur restent toujours écrits. */
function Barres({ lignes, couleur, vide }: { lignes: Ligne[]; couleur: string; vide: string }) {
  if (!lignes.length) return <p className="etat-vide">{vide}</p>;
  const max = Math.max(...lignes.map((l) => l.valeur));
  return (
    <ul className="barres">
      {lignes.map((l) => (
        <li key={l.libelle} className="barres__ligne" title={`${l.libelle} : ${enJours(l.valeur)}${l.detail ? ` (${l.detail})` : ""}`}>
          <span className="barres__libelle">{l.libelle}</span>
          <span className="barres__piste">
            <span className="barres__barre" style={{ width: `${Math.max(2, (100 * l.valeur) / max)}%`, background: couleur }} />
          </span>
          <span className="barres__valeur">
            {enJours(l.valeur)}
            {l.detail && <span className="texte-discret"> · {l.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Colonnes par mois : valeur écrite pour le mois en cours et le plus chargé ; les autres au survol. */
function Colonnes({ mois }: { mois: { mois: string; valeur: number; courant: boolean }[] }) {
  const max = Math.max(1, ...mois.map((x) => x.valeur));
  const iMax = mois.findIndex((x) => x.valeur === max);
  return (
    <div className="colonnes" role="img" aria-label={mois.map((x) => `${x.mois} : ${x.valeur}`).join(", ")}>
      {mois.map((x, i) => (
        <div key={x.mois} className={`colonnes__mois ${x.courant ? "colonnes__mois--courant" : ""}`} title={`${x.mois} : ${x.valeur} échéance${x.valeur > 1 ? "s" : ""} ou jalon${x.valeur > 1 ? "s" : ""}`}>
          <span className="colonnes__valeur">{x.courant || (i === iMax && x.valeur > 0) ? x.valeur : ""}</span>
          <span className="colonnes__piste">
            <span className="colonnes__barre" style={{ height: `${(100 * x.valeur) / max}%` }} />
          </span>
          <span className="colonnes__libelle">{x.mois}</span>
        </div>
      ))}
    </div>
  );
}
