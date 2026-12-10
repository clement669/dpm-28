/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DIAGNOSTIC-PAGE — Le Diagnostic technique : toutes les vérifications utiles en cas de souci, ou au service informatique.
 *
 * Chaque vérification est une carte (verte, orange ou rouge) avec une explication en clair. Quand une
 * nouvelle dépendance extérieure apparaît (une source de données, un service), ajoutez sa carte ici :
 * c'est souvent la première page qu'on m'envoie en capture quand quelque chose ne va pas.
 */
import { useEffect, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { lancerParticules } from "../components/Particules";
import { EtatVerification, Verification } from "../components/Verification";
import { useMagasin } from "../donnees/magasin";
import { libelleRole, nomAgent } from "../lib/agents";
import { verifierIcones, verifierPolice, verifierRessources } from "../lib/navigateur";
import { texte } from "../lib/colonnes";
import { adresseApplication } from "../lib/application";
import { lireJournal, type Redemarrage } from "../lib/reprise";
import { estPlusRecente, lireVersionEnLigne, rechargerPage, rechargerWidget, VersionEnLigne } from "../lib/miseAJour";
import { lectureCibleeDisponible, transport } from "../donnees/transport";
import { useReseau } from "../components/IndicateurReseau";
import { actualiserCalendrierScolaire, EtatCalendrier } from "../technique/calendrierScolaire";
import { actualiserAnnuaire } from "../technique/annuaire";
import { actualiserCommunes } from "../technique/geo";
import { actualiserAcademie } from "../technique/academie";
import { connuJusquA } from "../lib/calendrierScolaire";
import { texteJour, depuisIso } from "../lib/conges";
import { majVerifier, versionLogiciel } from "../poste/pont";

const ATTENTE: EtatVerification = { statut: "attente", message: "Vérification en cours…" };

/** Page technique (menu Paramètres) : utile en cas de souci, ou pour le service informatique. */
export function Diagnostic() {
  const m = useMagasin();
  const [police, setPolice] = useState(ATTENTE);
  const [icones, setIcones] = useState(ATTENTE);
  const [ressources, setRessources] = useState(ATTENTE);
  const [enLigne, setEnLigne] = useState<VersionEnLigne | null | undefined>(undefined);
  const [adresse, setAdresse] = useState<string | null>(null);
  const [recharge, setRecharge] = useState("");
  const [fichiers, setFichiers] = useState(ATTENTE);
  const [calendrier, setCalendrier] = useState(ATTENTE);
  const [annuaire, setAnnuaire] = useState(ATTENTE);
  const [carte, setCarte] = useState(ATTENTE);
  const [academie, setAcademie] = useState(ATTENTE);
  const [sauvegarde, setSauvegarde] = useState(ATTENTE);
  const [direct, setDirect] = useState(ATTENTE);
  const [windows, setWindows] = useState<{ version: string; nouvelle: string | null } | null | undefined>(undefined);
  const reseau = useReseau();

  useEffect(() => {
    verifierPolice().then(setPolice);
    verifierIcones().then(setIcones);
    setRessources(verifierRessources());
    // §DIAGNOSTIC-POSTE — Dans le logiciel pour Windows, le cœur de l'outil voyage dans le logiciel : pas de
    // version en ligne à comparer, mais la version du logiciel et la mise à jour qu'il trouve (§POSTE-MAJ).
    if (__POSTE__) {
      setEnLigne(null);
      Promise.all([versionLogiciel(), majVerifier().catch(() => null)])
        .then(([version, maj]) => setWindows({ version, nouvelle: maj?.version ?? null }))
        .catch(() => setWindows(null));
    } else lireVersionEnLigne().then(setEnLigne);
    transport
      .testerFichiers()
      .then((n) => setFichiers({ statut: "ok", message: `L'outil peut lire et joindre des fichiers (${n} pièce${n > 1 ? "s" : ""} jointe${n > 1 ? "s" : ""} dans le document).` }))
      .catch((e: unknown) =>
        setFichiers({ statut: "attention", message: `Les pièces jointes ne sont pas accessibles depuis l'outil (${e instanceof Error ? e.message : String(e)}). Les liens fonctionnent ; les fichiers peuvent être ajoutés directement dans Grist, table « PiecesJointes ».` }),
      );
    // 0.20.2 : l'édition à plusieurs relit le journal d'une procédure par l'API SQL de Grist (§DONNEES-SQL).
    transport
      .lireDepuis("EtapesProcedures", "Procedure", 0, 0)
      .then(() =>
        setDirect(
          lectureCibleeDisponible()
            ? { statut: "ok", message: "Un document ou une procédure ouverts ne relisent que les modifications nouvelles (API SQL de Grist) : l'édition à plusieurs reste fluide, quelle que soit la taille de la bibliothèque." }
            : { statut: "attention", message: "L'API SQL de Grist ne répond pas au widget : l'édition à plusieurs fonctionne, mais relit tout le journal des procédures à chaque modification. Sans gêne tant que la bibliothèque reste modeste ; signalez-le si l'écriture à plusieurs devient lente." },
        ),
      )
      .catch((e: unknown) => setDirect({ statut: "attention", message: `Le journal des procédures n'a pas pu être lu (${e instanceof Error ? e.message : String(e)}). Si la table EtapesProcedures manque, mettez le document à jour.` }));
    actualiserCalendrierScolaire(true).then((c) => setCalendrier(etatDuCalendrier(c)));
    actualiserAnnuaire(true).then((a) =>
      setAnnuaire(
        a.erreurs.length === 0
          ? { statut: "ok", message: `Sources officielles joignables : ${a.fiches.filter((f) => f.categorie !== "mairie").length} établissements (annuaire de l'éducation), ${a.fiches.filter((f) => f.categorie === "mairie").length} mairies (Service-Public), ${a.maires.length} maires (Répertoire national des élus).` }
          : { statut: "attention", message: `Sans réponse : ${a.erreurs.join(", ")}. L'annuaire affiche les dernières données gardées sur ce poste${a.luLe ? ` (lues le ${new Date(a.luLe).toLocaleDateString("fr-FR")})` : ""}.` },
      ),
    );
    actualiserCommunes(true).then((c) =>
      setCarte(
        c.erreur === null && c.communes.length
          ? { statut: "ok", message: `Contours des ${c.communes.length} communes joignables (geo.api.gouv.fr). Le fond de plan de l'IGN s'affiche dans l'outil Carte.` }
          : { statut: "attention", message: `Les contours des communes ne répondent pas (${c.erreur ?? "aucune commune reçue"}). ${c.communes.length ? "La carte utilise la dernière copie gardée sur ce poste." : "La carte s'affiche sans les communes ni les zones ; l'annuaire fonctionne."}` },
      ),
    );
    // §DIAGNOSTIC-ACADEMIE — 0.45.0 : les données de la DRANE sur data.gouv.fr (§ACADEMIE-SOURCES).
    actualiserAcademie(true).then((a) =>
      setAcademie(
        a.erreur === null
          ? { statut: "ok", message: `Données de la DRANE joignables (data.gouv.fr) : ${a.circonscriptions.length} contours de circonscriptions, ${a.ter.length} communes en territoire éducatif rural.` }
          : { statut: "attention", message: `data.gouv.fr ne répond pas (${a.erreur}). ${a.circonscriptions.length ? "La carte utilise la dernière copie gardée sur ce poste." : "La carte déduit les circonscriptions des seules écoles, sans couche TER."}` },
      ),
    );
    transport
      .adresseDocument()
      .then(() =>
        setSauvegarde(__POSTE__ ? {
          statut: "ok",
          message: "Le document se télécharge depuis l'espace technicien : le logiciel l'enregistre dans votre dossier Téléchargements.",
        } : {
          statut: "bloque",
          message: "Le document se télécharge depuis l'espace technicien, dans un nouvel onglet, avec votre session Grist : l'outil ne peut pas le vérifier lui-même. En cas de souci, menu du document Grist, « Télécharger ».",
        }),
      )
      .catch((e: unknown) =>
        setSauvegarde({ statut: "attention", message: `L'adresse du document est inconnue (${e instanceof Error ? e.message : String(e)}). La sauvegarde reste possible depuis Grist : menu du document, « Télécharger ».` }),
      );
    transport
      .lireTable("Configuration")
      .then((l) => setAdresse(adresseApplication(texte(l.find((x) => texte(x.Cle) === "AdresseApplication")?.Valeur))))
      .catch(() => setAdresse(null));
  }, []);

  const coeur = `Cœur : ${__VERSION__} (${__COMMIT__}), construit le ${new Date(__DATE_CONSTRUCTION__).toLocaleString("fr-FR")}.`;
  const versionEtat: EtatVerification = __POSTE__
    ? windows === undefined
      ? ATTENTE
      : windows === null
        ? { statut: "attention", message: `${coeur} Windows : version inconnue (le logiciel ne répond pas).` }
        : windows.nouvelle
          ? { statut: "attention", message: `${coeur} Windows : ${windows.version}. La version ${windows.nouvelle} est disponible : Paramètres › Poste › Mise à jour.` }
          : { statut: "ok", message: `${coeur} Windows : ${windows.version}, la dernière publiée.` }
    : enLigne === undefined
      ? ATTENTE
      : estPlusRecente(enLigne, __COMMIT__)
        ? { statut: "attention", message: `Version chargée : ${__VERSION__} (${__COMMIT__}). Une version plus récente est en ligne : ${enLigne!.version} (${enLigne!.commit}). Rechargez.` }
        : { statut: "ok", message: `Version ${__VERSION__} (${__COMMIT__}), construite le ${new Date(__DATE_CONSTRUCTION__).toLocaleString("fr-FR")}.${enLigne ? " C'est la dernière version en ligne." : ""}` };

  const reduitAnimations = typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  return (
    <>
      <h1 className="titre-page">Diagnostic technique <BoutonAide cible="problemes" /></h1>
      <p className="texte-intro">Ces vérifications aident à repérer un problème d'installation. En cas de carte orange ou rouge, faites une capture d'écran de cette page.</p>
      <section className="bloc fr-mt-0 fr-mb-3w">
        <h2 className="bloc__titre"><span className="fr-icon-refresh-line" aria-hidden="true" /> Recharger</h2>
        {__POSTE__ ? (
          <p className="fr-text--sm">
            Si l'affichage semble figé ou incomplet, rechargez l'outil : il relit tout le document Grist. Les nouvelles versions du logiciel
            arrivent, elles, par le bandeau « Mettre à jour » (ou Paramètres › Poste).
          </p>
        ) : (
          <p className="fr-text--sm">
            Si l'outil semble ne pas se mettre à jour (notamment l'application installée sur iPhone, qui reste en mémoire quand on la ferme),
            rechargez-le ici.
          </p>
        )}
        <div className="boutons-recharge">
          <button type="button" className="fr-btn fr-btn--icon-left fr-icon-refresh-line" onClick={() => (__POSTE__ ? window.location.reload() : void rechargerWidget())}>
            {__POSTE__ ? "Recharger l'outil" : "Recharger l'outil (dernière version)"}
          </button>
          {!__POSTE__ && <button
            type="button"
            className="fr-btn fr-btn--secondary"
            onClick={() => {
              const message = () =>
                setRecharge(
                  adresse
                    ? "Le navigateur refuse de recharger la page depuis l'outil. Fermez complètement l'application (sur iPhone : balayez-la vers le haut dans le sélecteur d'apps), puis rouvrez-la."
                    : "L'adresse de l'application n'est pas encore enregistrée (Paramètres → Installer l'application). En attendant, fermez complètement l'application puis rouvrez-la.",
                );
              // Si la page n'a pas changé au bout de 2 s, le navigateur a refusé sans le dire.
              if (rechargerPage(adresse)) window.setTimeout(message, 2000);
              else message();
            }}
          >
            Recharger toute la page Grist
          </button>}
        </div>
        {recharge && <p className="fr-error-text">{recharge}</p>}
      </section>

      {!__POSTE__ && <Redemarrages />}

      <section className="bloc fr-mb-3w">
        <h2 className="bloc__titre"><span className="fr-icon-sparkling-2-line" aria-hidden="true" /> Animations</h2>
        <p className="fr-text--sm">
          À chaque niveau d'expérience, une gerbe de particules entoure votre avatar. Ce bouton la lance pour vérifier qu'elle s'affiche bien sur ce poste
          {reduitAnimations ? " ; ce poste demande moins d'animations : un simple halo la remplace" : ""}. Il ne rapporte aucun point.
        </p>
        <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-star-line" onClick={() => lancerParticules(document.querySelector(".rond--avatar"))}>
          Tester les particules
        </button>
      </section>

      <div className="grille-verifs">
        <Verification titre={__POSTE__ ? "Versions" : "Version"} etat={versionEtat} />
        <Verification
          titre="Liaison avec Grist"
          etat={{ statut: "ok", message: __POSTE__ ? "Le logiciel communique avec le document par l'API de Grist, avec la clé gardée dans le coffre de Windows." : "Le widget communique avec le document, en accès complet." }}
        />
        <Verification titre="Identification" etat={{ statut: "ok", message: `${m.session.nom || "?"} <${m.session.email}>, session n° ${m.session.ligne}.` }} />
        <Verification
          titre="Fiche agent"
          etat={m.moi ? { statut: "ok", message: `${nomAgent(m.moi)} · ${libelleRole(m.moi)} · ${m.moi.bureaux.join(", ") || "aucun bureau"}.` } : { statut: "attention", message: "Aucune fiche à votre adresse dans la table « Agents »." }}
        />
        <Verification
          titre="Mise à jour en direct"
          etat={
            __POSTE__
              ? { statut: "ok", message: "Le logiciel interroge la table « Signal » toutes les 4 secondes : les modifications des collègues apparaissent presque aussitôt." }
              : m.enDirect
              ? { statut: "ok", message: "Le widget est rattaché à la table « Signal » : les modifications des collègues apparaissent aussitôt." }
              : { statut: "attention", message: "Le widget n'est pas rattaché à la table « Signal » : l'affichage se met à jour toutes les 30 secondes seulement. Dans Grist, choisissez « Signal » comme données du widget (panneau de droite)." }
          }
        />
        <Verification titre="Pièces jointes" etat={fichiers} />
        <Verification titre="Rédaction à plusieurs" etat={direct} />
        <Verification titre="Sauvegarde du document" etat={sauvegarde} />
        <Verification titre="Calendrier scolaire officiel" etat={calendrier} />
        <Verification titre="Annuaire" etat={annuaire} />
        <Verification titre="Carte des communes" etat={carte} />
        <Verification titre="Données de l'académie" etat={academie} />
        <Verification
          titre="Coupures de réseau"
          etat={
            reseau.phase === "hors ligne"
              ? { statut: "attention", message: `Hors ligne : ${reseau.attente} modification(s) gardée(s) sur ce poste, envoyée(s) au retour du réseau.` }
              : reseau.attente
                ? { statut: "attention", message: `${reseau.attente} modification(s) en cours d'envoi.` }
                : { statut: "ok", message: "En ligne. Si le réseau coupe, vos modifications sont gardées sur ce poste puis envoyées automatiquement, sans doublon." }
          }
        />
        <Verification titre="Police Marianne" etat={police} />
        <Verification titre="Icônes du DSFR" etat={icones} />
        <Verification titre="Aucune ressource extérieure" etat={ressources} />
        <Verification
          titre="Données chargées"
          etat={{ statut: "ok", message: `${m.agents.length} agent(s), ${m.dossiers.length} dossier(s), ${m.taches.length} tâche(s). Dernière lecture à ${new Date(m.derniereLecture).toLocaleTimeString("fr-FR")}.` }}
        />
      </div>
    </>
  );
}

/** Lot 13 : où en est la lecture du calendrier scolaire (data.education.gouv.fr). */
function etatDuCalendrier(c: EtatCalendrier): EtatVerification {
  const fin = connuJusquA(c.vacances);
  const jusqua = fin ? ` Dates connues jusqu'au ${texteJour(depuisIso(fin))} ${fin.slice(0, 4)}.` : "";
  if (c.source === "officiel" && !c.erreur) {
    return { statut: "ok", message: `Dates officielles de la zone B (académie d'Orléans-Tours), lues sur data.education.gouv.fr le ${new Date(c.luLe!).toLocaleString("fr-FR")}.${jusqua}` };
  }
  if (c.source === "officiel") {
    return { statut: "attention", message: `Le site du ministère ne répond pas (${c.erreur}) : l'outil utilise la copie lue le ${new Date(c.luLe!).toLocaleDateString("fr-FR")}.${jusqua}` };
  }
  return { statut: "attention", message: `Le site du ministère ne répond pas${c.erreur ? ` (${c.erreur})` : ""} : l'outil utilise les dates intégrées.${jusqua}` };
}

/**
 * §DIAGNOSTIC-REDEMARRAGES — Version 0.29.11 : les redémarrages de l'outil sur ce poste (§REPRISE).
 * L'outil ne se recharge pas de lui-même ; cette liste dit quand Grist ou le navigateur l'ont fait,
 * et si l'outil a pu reprendre là où l'on en était.
 */
const CAUSES: Record<string, string> = {
  navigate: "cadre du widget recréé par Grist (reconnexion, document rechargé) ou page Grist rouverte",
  reload: "page rechargée",
  back_forward: "retour en arrière dans le navigateur",
  veille: "onglet mis en veille par le navigateur, puis réveillé",
  inconnue: "cause inconnue",
};

function Redemarrages() {
  const journal: Redemarrage[] = lireJournal();
  const aujourdhui = new Date().toDateString();
  const duJour = journal.filter((r) => new Date(r.quand).toDateString() === aujourdhui).length;
  const ecart = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 3600_000)} h`);
  return (
    <section className="bloc fr-mb-3w">
      <h2 className="bloc__titre"><span className="fr-icon-restart-line" aria-hidden="true" /> Redémarrages</h2>
      <p className="fr-text--sm">
        L'outil ne se recharge jamais de lui-même. Grist recrée parfois son cadre (après une coupure de réseau ou une mise en veille, ou
        quand le serveur recharge le document), et le navigateur recharge un onglet qu'il avait mis en veille. Dans ces cas, l'outil
        rouvre la page où vous étiez, au même endroit, avec le texte du champ en cours, s'il tournait encore moins de 30 secondes plus tôt
        (ou s'il s'est arrêté pendant que vous étiez sur un autre onglet).
      </p>
      {journal.length === 0 ? (
        <p className="fr-text--sm fr-mb-0">Aucun redémarrage noté sur ce poste.</p>
      ) : (
        <>
          <p className="fr-text--sm">{duJour ? `${duJour} redémarrage${duJour > 1 ? "s" : ""} aujourd'hui.` : "Aucun redémarrage aujourd'hui."} Les plus récents :</p>
          <ul className="fr-text--sm fr-mb-0">
            {journal.slice(0, 8).map((r) => (
              <li key={r.quand}>
                {new Date(r.quand).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {r.repris ? "repris là où vous en étiez" : "reparti de l'accueil"} ·
                arrêté {ecart(r.ecart)} plus tôt · {CAUSES[r.cause] ?? r.cause}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
