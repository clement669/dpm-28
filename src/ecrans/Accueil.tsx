/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACCUEIL-PAGE — L'accueil : l'en-tête personnel, les tuiles, « À faire pour moi », « Ma semaine » et les raccourcis.
 *
 * Les tuiles sont définies ici, dans l'ordre d'origine ; chacun les range à sa guise (Personnaliser
 * l'accueil), et ce rangement est mémorisé dans ses réglages. Une nouvelle page de l'outil mérite en
 * général sa tuile : ajoutez-la à la liste, avec un identifiant stable, car c'est lui que retiennent
 * les réglages des uns et des autres.
 */
import { WidgetsAccueil } from "../components/WidgetsAccueil";
import { AFairePourMoi } from "../components/AFairePourMoi";
import { EnTeteAccueil } from "../components/EnTeteAccueil";
import { BoutonAide } from "../components/Aide";
import { BadgeEcheance } from "../components/Badges";
import { useMagasin } from "../donnees/magasin";
import { estAdministrateur, estChefDivision } from "../lib/agents";
import { rappelSauvegarde } from "../lib/sauvegarde";
import { aujourdhui, dateCourte, statutEcheance } from "../lib/dates";
import { quandEvenement } from "../components/FenetreEvenement";
import { dossierClos, maSemaine, mesDossiers } from "../lib/dossiers";
import { personnesEncadrees } from "../lib/droits";
import { fichePersonne, dossiersDuBureau } from "../lib/pilotage";
import { aller } from "../navigation";
import { MesRaccourcis } from "../components/Raccourcis";
import { deplacer, ordonnerTuiles, placer } from "../lib/personnalisation";
import { absencesDuJour, ensembleConges, enumeration, peutValider, texteAbsence } from "../lib/conges";
import { useState } from "react";

interface Tuile {
  /** Identifiant stable, pour mémoriser l'ordre et les tuiles masquées. */
  id: string;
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
  const [edition, setEdition] = useState(false);
  const absentsAujourdhui = [0, 6].includes(new Date(jour * 1000).getUTCDay()) ? [] : absencesDuJour(jour, m.agents, ensembleConges(m.conges), m.indisponibilites);
  const periodesOuvertes = m.periodes.filter((p) => p.statut !== "Validée" && p.fin >= jour);
  const valideur = peutValider(moi, m.agents);
  // Événements des 7 prochains jours qui me concernent (invité, ou toute ma division / mon bureau).
  const evenementsSemaine = m.evenements.filter(
    (e) =>
      e.jour >= jour &&
      e.jour < jour + 7 * 86400 &&
      (e.participants.length ? e.participants.includes(moi.id) : e.bureau === "Division" || !e.bureau || moi.bureaux.includes(e.bureau) || estChefDivision(moi)),
  );
  const tuiles: Tuile[] = [
    {
      id: "mes-dossiers",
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
            id: "pilotage",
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
      id: `bureau-${b}`,
      titre: `Bureau ${b}`,
      description: `Les dossiers du ${b === "1D" ? "premier" : "second"} degré`,
      icone: b === "1D" ? "fr-icon-school-line" : "fr-icon-building-line",
      teinte: b === "1D" ? "green-menthe" : "purple-glycine",
      action: () => aller({ page: "bureau", bureau: b }),
      compteur: String(dossiersDuBureau(b, m.dossiers, m.taches).filter((x) => !dossierClos(x.dossier)).length),
    })),
    {
      id: "calendrier",
      titre: "Calendrier",
      description: absentsAujourdhui.length ? `Aujourd'hui : ${enumeration(absentsAujourdhui.slice(0, 2).map(texteAbsence))}${absentsAujourdhui.length > 2 ? "…" : ""}` : "Réunions, absences et dates clés de la division",
      icone: "fr-icon-calendar-2-line",
      teinte: "green-archipel",
      action: () => aller({ page: "calendrier" }),
    },
    {
      id: "conges",
      titre: "Congés",
      description: periodesOuvertes.length
        ? `${periodesOuvertes.map((p) => p.titre).slice(0, 2).join(", ")} : ${valideur ? "à valider" : "tableau ouvert"}`
        : "Les tableaux de congés de l'équipe",
      icone: "fr-icon-sun-line",
      teinte: "yellow-moutarde",
      action: () => aller({ page: "conges" }),
      compteur: periodesOuvertes.length ? String(periodesOuvertes.length) : undefined,
    },
    // 0.20.3 : l'outil de rédaction, à plusieurs en direct, sur la deuxième rangée (accès direct).
    {
      id: "rediger",
      titre: "Rédiger",
      description: "Comptes rendus, notes : des documents écrits à plusieurs",
      icone: "fr-icon-article-line",
      teinte: "pink-macaron",
      action: () => aller({ page: "documents" }),
    },
    { id: "annuaire", titre: "Annuaire", description: "Écoles, collèges, lycées et mairies : appeler, écrire, retrouver", icone: "fr-icon-booklet-line", teinte: "blue-ecume", action: () => aller({ page: "annuaire" }) },
    { id: "carte", titre: "Carte", description: "Secteurs de collège, circonscriptions, adresses", icone: "fr-icon-road-map-line", teinte: "green-emeraude", action: () => aller({ page: "carte" }) },
    // 0.34.0 (lot 22) : la carte scolaire.
    { id: "carte-scolaire", titre: "Carte scolaire", description: "Effectifs des écoles depuis 2009, évolutions, classes, RPI", icone: "fr-icon-line-chart-line", teinte: "green-menthe", action: () => aller({ page: "carte-scolaire" }) },
    { id: "division", titre: "État de la division", description: "Vue d'ensemble des dossiers ouverts", icone: "fr-icon-bar-chart-box-line", teinte: "orange-terre-battue", action: () => aller({ page: "division" }) },
    { id: "indicateurs", titre: "Indicateurs", description: "Échéances tenues, temps d'attente, charge", icone: "fr-icon-line-chart-line", teinte: "blue-cumulus", action: () => aller({ page: "indicateurs" }) },
    // Lot 16 : l'ancienne tuile « Outils (bientôt) » devient « Courriers », à la même place chez chacun.
    // 0.22.0 : la boîte à outils (PDF, scans, tableaux, dates…), aussi en barre sur grand écran.
    { id: "boite", titre: "Boîte à outils", description: "PDF, scans, tableaux, dates : des outils pour vos fichiers", icone: "fr-icon-tools-line", teinte: "purple-glycine", action: () => aller({ page: "outils" }) },
    { id: "outils", titre: "Courriers", description: "Un courrier personnalisé pour chaque école, établissement ou mairie", icone: "fr-icon-mail-line", teinte: "yellow-tournesol", action: () => aller({ page: "courriers" }) },
    ...(estAdministrateur(m.moiReel) && !m.enTantQue
      ? [
          (() => {
            // Lot 13 : la tuile rappelle, sans alerte, une sauvegarde locale qui date.
            const rappel = rappelSauvegarde(m.configuration);
            return {
              id: "technicien",
              titre: "Espace technicien",
              description: rappel ?? "Retours, erreurs, usage, archives",
              icone: "fr-icon-terminal-box-line",
              teinte: "beige-gris-galet",
              action: () => aller(rappel ? { page: "technicien", onglet: "export" } : { page: "technicien" }),
            } as Tuile;
          })(),
        ]
      : []),
  ];

  return (
    <>
      {/* §WIDGETS-ACCUEIL : sur grand écran, les widgets à droite du bandeau et des tuiles. */}
      <div className="accueil-grille">
        <div className="accueil-grille__principal">
          <EnTeteAccueil resume={ouverts.length ? `${resume.join(" · ")}.` : "Aucun dossier en cours pour l'instant : tout commence par « Mes dossiers »."} />
          <TuilesAccueil tuiles={tuiles} edition={edition} onEdition={setEdition} />
        </div>
        <WidgetsAccueil edition={edition} onPersonnaliser={() => setEdition(true)} />
      </div>
      <MesRaccourcis edition={edition} />

      <AFairePourMoi />

      <section className="bloc" data-visite="semaine">
        <h2 className="bloc__titre">
          <span className="fr-icon-calendar-2-line" aria-hidden="true" /> Ma semaine <BoutonAide cible="accueil#semaine" />
        </h2>
        {semaine.length === 0 && evenementsSemaine.length === 0 ? (
          <p className="etat-vide">Aucune échéance dans les 7 prochains jours. Profitez-en pour avancer sereinement.</p>
        ) : (
          <ul className="liste-semaine">
            {[
              ...semaine.map((e) => ({
                date: e.echeance ?? 0,
                ordre: 1,
                rendu: (
                  <li key={`${e.type}${e.id}`}>
                    <a className="liste-semaine__lien" href={`#/dossiers/${e.dossier}`}>
                      <BadgeEcheance echeance={e.echeance} clos={false} jour={jour} />
                      {e.type === "jalon" && <span className="fr-icon-flag-fill fr-icon--sm liste-semaine__jalon" aria-label="Jalon" />}
                      <span className="liste-semaine__titre">{e.titre}</span>
                      {e.type !== "dossier" && <span className="texte-discret">· {e.titreDossier}</span>}
                    </a>
                  </li>
                ),
              })),
              ...evenementsSemaine.map((e) => ({
                date: e.jour,
                ordre: 0,
                rendu: (
                  <li key={`evt${e.id}`}>
                    <a className="liste-semaine__lien" href={`#/calendrier/evenement/${e.id}`}>
                      <span className="badge badge--evenement"><span className="fr-icon-calendar-event-line fr-icon--xs" aria-hidden="true" /> {e.jour === jour ? "Aujourd'hui" : dateCourte(e.jour, jour)}</span>
                      <span className="liste-semaine__titre">{e.titre}</span>
                      <span className="texte-discret">· {quandEvenement(e).replace(/^[^,]*,?\s*/, "") || "journée entière"}</span>
                    </a>
                    {e.lienVisio && e.jour === jour && (
                      <a className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-video-chat-line fr-btn--icon-left liste-semaine__visio" href={e.lienVisio} target="_blank" rel="noopener noreferrer" title="Rejoindre la visio (nouvelle fenêtre)">
                        Rejoindre
                      </a>
                    )}
                  </li>
                ),
              })),
            ]
              .sort((a, b) => a.date - b.date || a.ordre - b.ordre)
              .map((x) => x.rendu)}
          </ul>
        )}
      </section>
    </>
  );
}

/**
 * Tuiles de l'accueil. En mode « Personnaliser », on les déplace (glisser-déposer ou flèches,
 * au clavier aussi) et on masque celles qui ne servent pas. Mémorisé pour chaque personne.
 */
function TuilesAccueil({ tuiles, edition, onEdition }: { tuiles: Tuile[]; edition: boolean; onEdition: (v: boolean) => void }) {
  const m = useMagasin();
  const p = m.parametres;
  // Pendant la personnalisation, l'affichage suit les clics sans attendre l'enregistrement.
  const [local, setLocal] = useState<typeof p.tuiles | null>(null);
  const [glisse, setGlisse] = useState<string | null>(null);
  const reglage = (edition && local) || p.tuiles;
  const { visibles, masquees } = ordonnerTuiles(tuiles, reglage);
  const enregistrer = (r: typeof p.tuiles) => {
    setLocal(r);
    void m.enregistrerParametres({ ...p, tuiles: r });
  };
  const ordre = (ids: string[]) => enregistrer({ ordre: [...ids, ...masquees.map((t) => t.id)], masquees: reglage.masquees });
  const ids = visibles.map((t) => t.id);
  const terminer = () => {
    onEdition(false);
    setLocal(null);
  };
  const personnalise = p.tuiles.ordre.length > 0 || p.tuiles.masquees.length > 0;

  return (
    <>
      {edition && (
        <div className="personnaliser fr-mb-2w" role="status">
          <p className="fr-mb-0">
            <strong>Personnalisation de l'accueil.</strong> Glissez les tuiles, ou utilisez les flèches, pour les ranger dans l'ordre qui vous convient. Masquez celles qui ne vous servent pas : elles restent accessibles par le menu.
          </p>
        </div>
      )}
      <div className={`tuiles ${edition ? "tuiles--edition" : ""}`} data-visite="tuiles">
        {visibles.map((t, i) =>
          edition ? (
            <div
              key={t.id}
              className={`tuile tuile--edition ${glisse === t.id ? "tuile--glissee" : ""}`}
              style={{ ["--teinte-fond" as string]: `var(--background-contrast-${t.teinte})`, ["--teinte-texte" as string]: `var(--text-label-${t.teinte})` }}
              draggable
              onDragStart={(e) => {
                setGlisse(t.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", t.id);
              }}
              onDragEnd={() => setGlisse(null)}
              onDragOver={(e) => glisse && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (glisse) ordre(placer(ids, glisse, t.id));
                setGlisse(null);
              }}
            >
              <span className="tuile__poignee fr-icon-drag-move-2-line" aria-hidden="true" />
              <span className={`tuile__icone ${t.icone}`} aria-hidden="true" />
              <span className="tuile__titre">{t.titre}</span>
              <span className="tuile__description">{t.description}</span>
              <span className="tuile__actions">
                <button type="button" className="bouton-icone fr-icon-arrow-left-s-line" aria-label={`Avancer la tuile « ${t.titre} »`} title="Avancer" disabled={i === 0} onClick={() => ordre(deplacer(ids, t.id, -1))} />
                <button type="button" className="bouton-icone fr-icon-arrow-right-s-line" aria-label={`Reculer la tuile « ${t.titre} »`} title="Reculer" disabled={i === visibles.length - 1} onClick={() => ordre(deplacer(ids, t.id, 1))} />
                <button
                  type="button"
                  className="bouton-icone fr-icon-eye-off-line"
                  aria-label={`Masquer la tuile « ${t.titre} »`}
                  title="Masquer"
                  disabled={visibles.length === 1}
                  onClick={() => enregistrer({ ordre: reglage.ordre.length ? reglage.ordre : tuiles.map((x) => x.id), masquees: [...reglage.masquees, t.id] })}
                />
              </span>
            </div>
          ) : (
            <button
              key={t.id}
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
          ),
        )}
      </div>
      {edition && masquees.length > 0 && (
        <div className="tuiles-masquees">
          <span className="texte-discret fr-text--sm">Tuiles masquées :</span>
          {masquees.map((t) => (
            <button key={t.id} type="button" className="fr-tag fr-tag--sm fr-icon-eye-line fr-tag--icon-left" onClick={() => enregistrer({ ...reglage, masquees: reglage.masquees.filter((x) => x !== t.id) })}>
              Afficher « {t.titre} »
            </button>
          ))}
        </div>
      )}
      <div className="tuiles-outils">
        {edition ? (
          <>
            {personnalise && (
              <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-refresh-line fr-btn--icon-left" onClick={() => enregistrer({ ordre: [], masquees: [] })}>
                Rétablir les tuiles d'origine
              </button>
            )}
            <button type="button" className="fr-btn fr-btn--sm fr-icon-check-line fr-btn--icon-left" onClick={terminer}>
              Terminer
            </button>
          </>
        ) : (
          !m.enTantQue && (
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-layout-grid-line fr-btn--icon-left" onClick={() => onEdition(true)}>
              Personnaliser l'accueil{masquees.length ? ` (${masquees.length} tuile${masquees.length > 1 ? "s" : ""} masquée${masquees.length > 1 ? "s" : ""})` : ""}
            </button>
          )
        )}
      </div>
    </>
  );
}
