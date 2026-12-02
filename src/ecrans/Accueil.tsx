import { AFairePourMoi } from "../components/AFairePourMoi";
import { EnTeteAccueil } from "../components/EnTeteAccueil";
import { BoutonAide } from "../components/Aide";
import { BadgeEcheance } from "../components/Badges";
import { useMagasin } from "../donnees/magasin";
import { estAdministrateur, estChefDivision } from "../lib/agents";
import { aujourdhui, statutEcheance } from "../lib/dates";
import { dossierClos, maSemaine, mesDossiers } from "../lib/dossiers";
import { personnesEncadrees } from "../lib/droits";
import { fichePersonne, dossiersDuBureau } from "../lib/pilotage";
import { aller } from "../navigation";

interface Tuile {
  titre: string;
  description: string;
  icone: string;
  teinte: string;
  bientot?: boolean;
  action?: () => void;
  compteur?: string;
}

export function Accueil() {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const miens = mesDossiers(m.dossiers, m.taches, moi.id);
  const ouverts = miens.filter((x) => !dossierClos(x.dossier));
  const enRetard = ouverts.filter((x) => statutEcheance(x.echeance, false, jour) === "retard").length;
  const semaine = maSemaine(m.dossiers, m.taches, moi.id, jour, m.jalons);
  const echeancesSemaine = semaine.filter((e) => e.type !== "jalon").length;

  const resume = [
    `${ouverts.length} dossier${ouverts.length > 1 ? "s" : ""} en cours`,
    enRetard ? `${enRetard} en retard` : "",
    echeancesSemaine ? `${echeancesSemaine} échéance${echeancesSemaine > 1 ? "s" : ""} cette semaine` : "",
  ].filter(Boolean);

  // Le chef de division voit les deux bureaux ; les autres, leurs bureaux de rattachement.
  const bureaux = estChefDivision(moi) ? ["1D", "2D"] : moi.bureaux.filter((b) => b === "1D" || b === "2D");
  const encadres = personnesEncadrees(moi, m.agents);
  const alertes = encadres.filter((p) => fichePersonne(p, moi, m.dossiers, m.taches, jour).enRetard > 0).length;
  const tuiles: Tuile[] = [
    {
      titre: "Mes dossiers",
      description: "Ce que vous pilotez ou sur quoi vous aidez",
      icone: "fr-icon-folder-2-line",
      teinte: "blue-ecume",
      action: () => aller({ page: "mes-dossiers" }),
      compteur: String(ouverts.length),
    },
    ...(encadres.length
      ? [
          {
            titre: "Pilotage",
            description: alertes ? `${alertes} personne${alertes > 1 ? "s ont" : " a"} des dossiers en retard` : "La charge et les alertes de votre équipe",
            icone: "fr-icon-team-line",
            teinte: "pink-tuile",
            action: () => aller({ page: "pilotage" }),
            compteur: String(encadres.length),
          } as Tuile,
        ]
      : []),
    ...bureaux.map<Tuile>((b) => ({
      titre: `Bureau ${b}`,
      description: `Les dossiers du ${b === "1D" ? "premier" : "second"} degré`,
      icone: b === "1D" ? "fr-icon-school-line" : "fr-icon-building-line",
      teinte: b === "1D" ? "green-menthe" : "purple-glycine",
      action: () => aller({ page: "bureau", bureau: b }),
      compteur: String(dossiersDuBureau(b, m.dossiers, m.taches).filter((x) => !dossierClos(x.dossier)).length),
    })),
    { titre: "État de la division", description: "Vue d'ensemble des dossiers ouverts", icone: "fr-icon-bar-chart-box-line", teinte: "orange-terre-battue", action: () => aller({ page: "division" }) },
    { titre: "Indicateurs", description: "Échéances tenues, temps d'attente, charge", icone: "fr-icon-line-chart-line", teinte: "blue-cumulus", action: () => aller({ page: "indicateurs" }) },
    { titre: "Outils", description: "Publipostage, extraction de texte…", icone: "fr-icon-tools-line", teinte: "yellow-tournesol", bientot: true },
    ...(estAdministrateur(m.moiReel) && !m.enTantQue
      ? [{ titre: "Espace technicien", description: "Retours, erreurs, usage, archives", icone: "fr-icon-terminal-box-line", teinte: "beige-gris-galet", action: () => aller({ page: "technicien" }) } as Tuile]
      : []),
  ];

  return (
    <>
      <EnTeteAccueil resume={ouverts.length ? `${resume.join(" · ")}.` : "Aucun dossier en cours pour l'instant : tout commence par « Mes dossiers »."} />

      <div className="tuiles" data-visite="tuiles">
        {tuiles.map((t) => (
          <button
            key={t.titre}
            type="button"
            className={`tuile ${t.bientot ? "tuile--bientot" : ""}`}
            style={{ ["--teinte-fond" as string]: `var(--background-contrast-${t.teinte})`, ["--teinte-texte" as string]: `var(--text-label-${t.teinte})` }}
            onClick={t.action}
            disabled={t.bientot}
          >
            <span className={`tuile__icone ${t.icone}`} aria-hidden="true" />
            <span className="tuile__titre">{t.titre}</span>
            <span className="tuile__description">{t.description}</span>
            {t.compteur && <span className="tuile__compteur">{t.compteur}</span>}
            {t.bientot && <span className="tuile__bientot">Bientôt</span>}
          </button>
        ))}
      </div>

      <AFairePourMoi />

      <section className="bloc" data-visite="semaine">
        <h2 className="bloc__titre">
          <span className="fr-icon-calendar-2-line" aria-hidden="true" /> Ma semaine <BoutonAide cible="accueil#semaine" />
        </h2>
        {semaine.length === 0 ? (
          <p className="etat-vide">Aucune échéance dans les 7 prochains jours. Profitez-en pour avancer sereinement.</p>
        ) : (
          <ul className="liste-semaine">
            {semaine.map((e) => (
              <li key={`${e.type}${e.id}`}>
                <a className="liste-semaine__lien" href={`#/dossiers/${e.dossier}`}>
                  <BadgeEcheance echeance={e.echeance} clos={false} jour={jour} />
                  {e.type === "jalon" && <span className="fr-icon-flag-fill fr-icon--sm liste-semaine__jalon" aria-label="Jalon" />}
                  <span className="liste-semaine__titre">{e.titre}</span>
                  {e.type !== "dossier" && <span className="texte-discret">· {e.titreDossier}</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
