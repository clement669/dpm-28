import { Avatar } from "../components/Avatar";
import { BoutonAide } from "../components/Aide";
import { BadgeBureau, BadgeEcheance } from "../components/Badges";
import { classeBureau } from "../components/CarteDossier";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { aujourdhui, joursEntre } from "../lib/dates";
import { dossierClos, prochaineEcheance } from "../lib/dossiers";
import { chiffresParBureau } from "../lib/pilotage";
import { BUREAUX_PILOTES } from "../lib/referentiels";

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
              {c.bureau === "Division" ? NOMS[c.bureau] : <a href={`#/bureaux/${c.bureau}`}>{NOMS[c.bureau]}</a>}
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
                    <BadgeEcheance echeance={e} clos={false} jour={jour} />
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
        )}
      </section>
    </>
  );
}
