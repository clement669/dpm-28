/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PILOTAGE-ETAT-DIVISION — L'état de la division, ouvert à tous : chiffres par bureau et dossiers en retard, en résumé.
 */
import { Avatar } from "../components/Avatar";
import { BoutonAide } from "../components/Aide";
import { BadgeBureau, BadgeEcheance } from "../components/Badges";
import { classeBureau } from "../components/CarteDossier";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { aujourdhui, joursEntre } from "../lib/dates";
import { dossierClos, origineEcheance, prochaineEcheance } from "../lib/dossiers";
import { chiffresParBureau } from "../lib/pilotage";
import { BUREAUX_PILOTES } from "../lib/referentiels";
import { PastilleMeteo } from "../components/Meteo";
import { METEOS } from "../lib/personnalisation";

const NOMS: Record<string, string> = { "1D": "Bureau 1D", "2D": "Bureau 2D", Division: "Division" };

/** Vue d'ensemble, ouverte à tous : chiffres par bureau et dossiers en retard (en résumé). */
export function EtatDivision() {
  const m = useMagasin();
  const jour = aujourdhui();
  const chiffres = chiffresParBureau(BUREAUX_PILOTES, m.dossiers, m.taches, jour);
  const enRetard = m.dossiers
    .filter((d) => !dossierClos(d))
    .map((d) => ({ d, e: prochaineEcheance(d, m.taches) }))
    .filter((x) => x.e !== null && joursEntre(jour, x.e) < 0)
    .sort((a, b) => a.e! - b.e!);
  const ouverts = m.dossiers.filter((d) => !dossierClos(d));
  const orageux = ouverts.filter((d) => d.meteo === "Orageux");
  const avecMeteo = ouverts.filter((d) => d.meteo).length;

  return (
    <>
      <h1 className="titre-page fr-mb-1w">État de la division <BoutonAide cible="indicateurs#etat" /></h1>
      <p className="texte-intro texte-discret">
        Vue d'ensemble des dossiers ouverts. <a className="fr-link fr-icon-line-chart-line fr-link--icon-left" href="#/indicateurs">Voir les indicateurs détaillés</a>
      </p>

      <div className="grille-bureaux">
        {chiffres.map((c) => (
          <section key={c.bureau} className={`chiffres chiffres--${classeBureau(c.bureau)}`}>
            <h2 className="chiffres__titre">
              <a href={`#/bureaux/${c.bureau}`}>{NOMS[c.bureau]}</a>
            </h2>
            <dl className="chiffres__liste">
              <div><dt>En cours</dt><dd>{c.ouverts}</dd></div>
              <div className={c.enRetard ? "chiffres--alerte" : ""}><dt>En retard</dt><dd>{c.enRetard}</dd></div>
              <div><dt>Cette semaine</dt><dd>{c.cetteSemaine}</dd></div>
              <div><dt>Terminés</dt><dd>{c.termines}</dd></div>
            </dl>
          </section>
        ))}
      </div>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-alarm-warning-line" aria-hidden="true" /> Dossiers en retard</h2>
        {enRetard.length === 0 ? (
          <p className="etat-vide">Aucun dossier en retard. Bravo à toute l'équipe !</p>
        ) : (
          <ul className="liste-semaine">
            {enRetard.map(({ d, e }) => {
              const r = m.agents.find((a) => a.id === d.responsable);
              return (
                <li key={d.id}>
                  <a className="liste-semaine__lien" href={`#/dossiers/${d.id}`}>
                    <BadgeEcheance echeance={e} clos={false} jour={jour} tache={origineEcheance(d, m.taches, e)?.titre} />
                    <span className="liste-semaine__titre">{d.titre}</span>
                    <PastilleMeteo meteo={d.meteo} />
                    <BadgeBureau bureau={d.bureauPilote} />
                    {r && (
                      <span className="carte-dossier__responsable">
                        <Avatar nom={nomAgent(r)} email={r.email} taille="sm" /> {nomAgent(r)}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {avecMeteo > 0 && (
        <section className="bloc">
          <h2 className="bloc__titre"><span className="fr-icon-sun-line" aria-hidden="true" /> Météo des dossiers <BoutonAide cible="fiche#meteo" /></h2>
          <p className="meteo-division">
            {METEOS.map((x) => {
              const n = ouverts.filter((d) => d.meteo === x.valeur).length;
              return (
                <span key={x.valeur} className="meteo-division__compte">
                  <span aria-hidden="true">{x.emoji}</span> <strong>{n}</strong> {x.valeur.toLowerCase()}{n > 1 && !x.valeur.endsWith("x") ? "s" : ""}
                </span>
              );
            })}
          </p>
          {orageux.length > 0 && (
            <>
              <p className="fr-text--sm texte-discret fr-mb-1w">Ces dossiers traversent un orage : un coup de main y serait sans doute bienvenu.</p>
              <ul className="liste-semaine">
                {orageux.map((d) => {
                  const r = m.agents.find((a) => a.id === d.responsable);
                  return (
                    <li key={d.id}>
                      <a className="liste-semaine__lien" href={`#/dossiers/${d.id}`}>
                        <PastilleMeteo meteo={d.meteo} />
                        <span className="liste-semaine__titre">{d.titre}</span>
                        <BadgeBureau bureau={d.bureauPilote} />
                        {r && (
                          <span className="carte-dossier__responsable">
                            <Avatar nom={nomAgent(r)} email={r.email} taille="sm" /> {nomAgent(r)}
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}
