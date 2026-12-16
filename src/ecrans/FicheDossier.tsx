/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-FICHE — La fiche d'un dossier : avancement, météo, situations, personnes, tâches, jalons, documents,
 * discussion, éditions et journal.
 *
 * C'est la page la plus riche de l'outil. Toute modification y passe par le magasin, avec sa trace
 * au journal et ses notifications (§DONNEES-MODIFIER). Les droits décident de ce qui est modifiable
 * (§DROITS-VOIR-DETAIL) : un dossier vu en résumé ne propose que « Proposer mon aide ».
 */
import { FormEvent, useCallback, useEffect, useState } from "react";
import { BadgeAvancement, BadgeBureau, BadgeEcheance, BarreProgression } from "../components/Badges";
import { ChampDate } from "../components/ChampDate";
import { ChampEtiquettes } from "../components/ChampEtiquettes";
import { ChampTexte } from "../components/ChampTexte";
import { BoutonDiscussion, FilDiscussion } from "../components/FilDiscussion";
import { celebrer } from "../components/Celebration";
import { MessageErreur } from "../components/Erreur";
import { Fenetre } from "../components/Fenetre";
import { BoutonAide } from "../components/Aide";
import { PanneauLateral } from "../components/PanneauLateral";
import { ListeSituations } from "../components/Situations";
import { SelecteurAvancement } from "../components/SelecteurAvancement";
import { SelecteurMeteo } from "../components/Meteo";
import { Documents } from "../components/Documents";
import { BlocCampagnes } from "../components/Campagnes";
import { BlocEditions } from "../components/Editions";
import { BoutonsRepere } from "../components/Reperes";
import { DossiersVoisins, EcrireAuxCites } from "../components/DossiersVoisins";
import { BoutonContexteLocal, ContexteDossier, ContexteLocal } from "../components/Contexte";
import { repereDossier } from "../lib/reperes";
import { FenetreCourriel } from "../components/Courriel";
import { courrielDossier } from "../lib/courriel";
import { useMagasin } from "../donnees/magasin";
import { Dossier, EntreeHistorique, Jalon, Tache } from "../donnees/modele";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { useDifferes } from "../hooks/useDifferes";
import { Agent, nomAgent, trouverAgent } from "../lib/agents";
import { aujourdhui, dateCourte, echeanceRelative, horodatage, joursEntre } from "../lib/dates";
import { cleFil, messagesDuFil, nonLus, peutVoirFil } from "../lib/discussions";
import { dossierClos, encadrement, progression, tachesDuDossier } from "../lib/dossiers";
import { agentsAffectables, bureauxPilotesPossibles, peutAffecter, peutModifier, peutVoirDetail } from "../lib/droits";
import { versListeGrist } from "../donnees/valeurs";
import { destinatairesAide } from "../lib/notifications";
import { estClos, TYPES_DOSSIER } from "../lib/referentiels";
import { ZoneCorrigee } from "../components/Correcteur";
import { BadgeEtat, useRegistre } from "../components/Registre";
import { SaisieDate } from "../components/SaisieDate";

const CHAMPS_LISIBLES: Record<string, string> = {
  Titre: "a renommé",
  Avancement: "a changé l'avancement",
  Echeance: "a changé l'échéance",
  Description: "a modifié la description",
  BureauPilote: "a changé le bureau pilote",
  Type: "a changé le type",
  Responsable: "a changé le responsable",
  Contributeurs: "a changé les personnes en appui",
  Etiquettes: "a changé les étiquettes",
  Meteo: "a changé la météo",
  Date: "a changé la date",
  Note: "a modifié la note",
};

/** Valeurs Grist d'un dossier ou d'une tâche, pour comparer avant/après. */
function valeursDossier(d: Dossier): Record<string, unknown> {
  return {
    Titre: d.titre, Description: d.description, Type: d.type, BureauPilote: d.bureauPilote, Echeance: d.echeance,
    Avancement: d.avancement, Responsable: d.responsable, Contributeurs: versListeGrist(d.contributeurs), Meteo: d.meteo,
  };
}
function valeursTache(t: Tache): Record<string, unknown> {
  return { Titre: t.titre, Echeance: t.echeance, Avancement: t.avancement, Responsable: t.responsable };
}

/** Liste de choix d'une personne ; la personne actuelle reste proposée même hors périmètre. */
function ChoixPersonne({ id, valeur, agents, actuel, libelle, onChoisir }: { id?: string; valeur: number; agents: Agent[]; actuel?: Agent; libelle: string; onChoisir: (id: number) => void }) {
  const options = actuel && !agents.some((a) => a.id === actuel.id) ? [actuel, ...agents] : agents;
  return (
    <select id={id} className="fr-select fr-select--sm" aria-label={id ? undefined : libelle} value={valeur || ""} onChange={(e) => onChoisir(Number(e.target.value))}>
      {!valeur && <option value="">Choisir…</option>}
      {options.map((a) => (
        <option key={a.id} value={a.id}>{nomAgent(a)}</option>
      ))}
    </select>
  );
}

export function FicheDossier({ id }: { id: number }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const d = m.dossiers.find((x) => x.id === id);
  const [erreur, setErreur] = useState<unknown>(null);
  /** Discussion ouverte dans le panneau latéral (tâche ou jalon). */
  const [fil, setFil] = useState<{ cle: string; titre: string; tache?: Tache } | null>(null);
  /** Lot 13 : fenêtre « Envoyer par courriel ». */
  const [courriel, setCourriel] = useState(false);

  const signaler = (e: unknown) => setErreur(e ?? "Erreur inconnue");

  // Règle des 3 secondes pour les changements d'avancement (dossier et tâches).
  const valider = useCallback(
    (cle: string, a: { initiale: string; cible: string; depuis: number }) => {
      const [table, ligne] = cle.split(":");
      m.modifier(table, Number(ligne), { Avancement: a.initiale }, { Avancement: a.cible }, a.depuis, id)
        .then(() => {
          // Clôture d'un dossier : on célèbre !
          if (table === "Dossiers" && a.cible === "Terminé") celebrer(m.parametres.tutoiement ? "Dossier terminé : bravo à toi et à toute l'équipe !" : "Dossier terminé : bravo à vous et à toute l'équipe !");
        })
        .catch(signaler);
    },
    [m, id],
  );
  const { attentes, demanderChangement, annuler } = useDifferes(valider);

  if (!d) {
    return (
      <div className="etat-vide etat-vide--grand">
        <span className="fr-icon-folder-2-line" aria-hidden="true" />
        <p>Ce dossier n'existe pas ou n'existe plus.</p>
        <a className="fr-link" href="#/mes-dossiers">Retour à mes dossiers</a>
      </div>
    );
  }

  const taches = tachesDuDossier(d.id, m.taches);
  const voit = peutVoirDetail(m.moi, d, m.taches);
  const modifiable = peutModifier(m.moi, d, m.taches);
  const responsable = m.agents.find((a) => a.id === d.responsable);
  const encadrants = encadrement(d, m.agents).filter((a) => a.id !== d.responsable);
  const clos = dossierClos(d);
  const cleDossier = `Dossiers:${d.id}:Avancement`;
  const affecte = peutAffecter(m.moi, d);
  const affectables = agentsAffectables(m.moi, d.bureauPilote, m.agents);
  // Appui : toute personne active de la division peut aider, quel que soit son bureau.
  const candidatsAppui = m.agents.filter((a) => a.actif && a.id !== d.responsable && !d.contributeurs.includes(a.id));

  const modifierDossier = (apres: Record<string, unknown>) => m.modifier("Dossiers", d.id, valeursDossier(d), apres).catch(signaler);
  const modifierTache = (t: Tache, apres: Record<string, unknown>) => m.modifier("Taches", t.id, valeursTache(t), apres, undefined, d.id).catch(signaler);
  const filDossier = cleFil("Dossiers", d.id);
  const voitDiscussion = peutVoirFil(m.moi, d, m.agents);
  const compter = (cle: string) => ({ nonLus: nonLus(cle, m.session.email, m.messages, m.lectures), total: messagesDuFil(cle, m.messages).length });

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" href="#/mes-dossiers">Mes dossiers</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">{d.titre}</a></li>
        </ol>
      </nav>

      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}

      <section className={`fiche fiche--${d.bureauPilote === "1D" ? "1d" : d.bureauPilote === "2D" ? "2d" : "division"}`}>
        <div className="fiche__tete">
          <div className="fiche__ligne-titre">
            <h1 className="fiche__titre">
              <ChampTexte valeur={d.titre} libelle="Titre du dossier" correction="message" obligatoire desactive={!modifiable} onEnregistrer={(v) => modifierDossier({ Titre: v })} />
            </h1>
            {voit && (
              <button type="button" className="bouton-rond fr-icon-mail-line" aria-label="Envoyer un point sur ce dossier par courriel" title="Envoyer par courriel" onClick={() => setCourriel(true)} />
            )}
            <BoutonsRepere repere={repereDossier(d)} />
          </div>
          <div className="carte-dossier__badges">
            <BadgeBureau bureau={d.bureauPilote} />
            {d.type !== "Ponctuel" && <span className="badge badge--neutre">{d.type}</span>}
            <BadgeEcheance echeance={d.echeance} clos={clos} jour={jour} />
          </div>
          <ChampEtiquettes dossier={d} detail={voit} modifiable={modifiable} />
        </div>

        {!voit ? (
          <>
            <p className="fr-mt-2w">
              Vous voyez ce dossier en résumé : <BadgeAvancement avancement={d.avancement} />. Son responsable est {nomAgent(responsable) || "non renseigné"}.
            </p>
            {!clos && <ProposerAide dossier={d} />}
          </>
        ) : (
          <>
            <SelecteurAvancement
              libelle="Avancement du dossier"
              valeur={d.avancement}
              attente={attentes[cleDossier]}
              desactive={!modifiable}
              onChoisir={(v) => demanderChangement(cleDossier, d.avancement, v)}
              onAnnuler={() => annuler(cleDossier)}
            />
            {!clos && <SelecteurMeteo valeur={d.meteo} modifiable={modifiable} onChoisir={(v) => void modifierDossier({ Meteo: v })} />}
            <div className="fiche__situations">
              <ListeSituations dossier={d} titreObjet={d.titre} modifiable={modifiable} sansAjout={clos} />
              {modifiable && <BoutonAide cible="situations" libelle="Situations et demandes" />}
            </div>

            <dl className="fiche__infos">
              <div>
                <dt>{affecte ? <label htmlFor="d-responsable">Responsable</label> : "Responsable"}</dt>
                <dd>
                  {affecte ? (
                    <ChoixPersonne id="d-responsable" libelle="Responsable" valeur={d.responsable} agents={affectables} actuel={responsable} onChoisir={(id) => void modifierDossier({ Responsable: id })} />
                  ) : (
                    nomAgent(responsable) || "—"
                  )}
                </dd>
              </div>
              <div>
                <dt>En appui</dt>
                <dd>
                  <span className="puces">
                    {d.contributeurs.map((cid) => {
                      const c = m.agents.find((a) => a.id === cid);
                      return (
                        <span key={cid} className="puce">
                          {nomAgent(c) || `n° ${cid}`}
                          {affecte && (
                            <button type="button" className="puce__retirer" title={`Retirer ${nomAgent(c)}`} aria-label={`Retirer ${nomAgent(c)}`} onClick={() => void modifierDossier({ Contributeurs: versListeGrist(d.contributeurs.filter((x) => x !== cid)) })}>
                              ×
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {d.contributeurs.length === 0 && !affecte && "—"}
                    {affecte && candidatsAppui.length > 0 && (
                      <select className="fr-select fr-select--sm puces__ajout" aria-label="Ajouter une personne en appui" value="" onChange={(e) => e.target.value && void modifierDossier({ Contributeurs: versListeGrist([...d.contributeurs, Number(e.target.value)]) })}>
                        <option value="">+ Ajouter…</option>
                        {candidatsAppui.map((a) => (
                          <option key={a.id} value={a.id}>{nomAgent(a)}</option>
                        ))}
                      </select>
                    )}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Encadrement</dt>
                <dd>{encadrants.map(nomAgent).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt><label htmlFor="d-bureau">Bureau pilote</label></dt>
                <dd>
                  <select id="d-bureau" className="fr-select fr-select--sm" value={d.bureauPilote} disabled={!modifiable} onChange={(e) => void modifierDossier({ BureauPilote: e.target.value })}>
                    {Array.from(new Set([d.bureauPilote, ...bureauxPilotesPossibles(m.moi)])).filter(Boolean).map((b) => (
                      <option key={b} value={b}>{b === "Division" ? "Division" : `Bureau ${b}`}</option>
                    ))}
                  </select>
                </dd>
              </div>
              <div>
                <dt><label htmlFor="d-type">Type</label></dt>
                <dd>
                  <select id="d-type" className="fr-select fr-select--sm" value={d.type} disabled={!modifiable} onChange={(e) => void modifierDossier({ Type: e.target.value })}>
                    {TYPES_DOSSIER.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </dd>
              </div>
              <div>
                <dt><label htmlFor="d-echeance">Échéance</label></dt>
                <dd>
                  <ChampDate id="d-echeance" libelle="Échéance du dossier" valeur={d.echeance} agent={d.responsable} desactive={!modifiable} onEnregistrer={(v) => void modifierDossier({ Echeance: v })} />
                </dd>
              </div>
              <div>
                <dt>Créé</dt>
                <dd>
                  {d.creeLe ? horodatage(d.creeLe) : "—"}
                  {d.creePar && <span className="texte-discret"> par {nomAgent(trouverAgent(m.agents, d.creePar)) || d.creePar}</span>}
                </dd>
              </div>
            </dl>

            <div className="fiche__description">
              <h2 className="fiche__sous-titre">Description</h2>
              <ChampTexte valeur={d.description} libelle="Description du dossier" multiligne correction="document" placeholder="Ajouter une description (contexte, commanditaire, liens utiles…)" desactive={!modifiable} onEnregistrer={(v) => modifierDossier({ Description: v })} />
            </div>
            <BlocEditions dossier={d} modifiable={modifiable} />
          </>
        )}
      </section>
      {courriel && (() => {
        const personnes = [d.responsable, ...d.contributeurs, ...encadrants.map((a) => a.id)];
        const proposes = [...new Set(personnes)].map((id) => m.agents.find((a) => a.id === id)).filter((a): a is Agent => Boolean(a && a.actif && a.id !== m.moi?.id));
        return (
          <FenetreCourriel
            courriel={courrielDossier(d, { agents: m.agents, taches: m.taches, jalons: m.jalons, moi: m.moi, jour })}
            proposes={proposes}
            preselection={[d.responsable, ...d.contributeurs]}
            onFermer={() => setCourriel(false)}
          />
        );
      })()}

      {voit && <ContexteDossier dossier={d} modifiable={modifiable} />}
      {voit && <EcrireAuxCites dossier={d} />}
      {voit && <DossiersVoisins dossier={d} />}
      {voit && <Documents dossier={d} modifiable={modifiable} />}
      {voit && <BlocCampagnes dossier={d} modifiable={modifiable} />}
      {voit && <CourriersDuDossier dossier={d.id} />}

      {voit && (
        <section className="bloc">
          <div className="bloc__entete">
            <h2 className="bloc__titre">
              <span className="fr-icon-list-ordered" aria-hidden="true" /> Tâches <BoutonAide cible="fiche#taches" />
            </h2>
            <BarreProgression {...progression(d.id, m.taches)} />
          </div>
          {taches.length === 0 && <p className="etat-vide">Aucune tâche pour l'instant. Découpez le dossier en étapes concrètes ci-dessous.</p>}
          <ul className="taches">
            {taches.map((t) => {
              const cle = `Taches:${t.id}:Avancement`;
              const affichee = attentes[cle]?.cible ?? t.avancement;
              return (
                <li key={t.id} className={`tache ${estClos(affichee) ? "tache--close" : ""}`}>
                  <SelecteurAvancement
                    compact
                    libelle={`Avancement de « ${t.titre} »`}
                    valeur={t.avancement}
                    attente={attentes[cle]}
                    desactive={!modifiable}
                    onChoisir={(v) => demanderChangement(cle, t.avancement, v)}
                    onAnnuler={() => annuler(cle)}
                  />
                  <div className="tache__corps">
                    <ChampTexte className="tache__titre" valeur={t.titre} libelle="Titre de la tâche" correction="message" obligatoire desactive={!modifiable} onEnregistrer={(v) => modifierTache(t, { Titre: v })} />
                    <span className="tache__infos">
                      {affichee} ·{" "}
                      {affecte ? (
                        <ChoixPersonne libelle={`Responsable de « ${t.titre} »`} valeur={t.responsable} agents={affectables} actuel={m.agents.find((a) => a.id === t.responsable)} onChoisir={(id) => void modifierTache(t, { Responsable: id })} />
                      ) : (
                        nomAgent(m.agents.find((a) => a.id === t.responsable)) || "sans responsable"
                      )}
                    </span>
                    <ListeSituations compact dossier={d} tache={t.id} titreObjet={t.titre} modifiable={modifiable} sansAjout={estClos(affichee)} />
                    <ContexteLocal dossier={d.id} tache={t.id} modifiable={modifiable} />
                  </div>
                  <div className="tache__echeance">
                    {modifiable && <BoutonContexteLocal dossier={d.id} tache={t.id} titre={t.titre} />}
                    {peutVoirFil(m.moi, d, m.agents, t) && (
                      <BoutonDiscussion libelle={`Discussion de la tâche « ${t.titre} »`} {...compter(cleFil("Taches", t.id))} onClick={() => setFil({ cle: cleFil("Taches", t.id), titre: t.titre, tache: t })} />
                    )}
                    <ChampDate
                      libelle={`Échéance de « ${t.titre} »`}
                      valeur={t.echeance}
                      agent={t.responsable}
                      desactive={!modifiable}
                      affichage={<BadgeEcheance echeance={t.echeance} clos={estClos(affichee)} jour={jour} court />}
                      onEnregistrer={(v) => void modifierTache(t, { Echeance: v })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {modifiable && <NouvelleTache dossier={d} ordre={Math.max(0, ...taches.map((t) => t.ordre)) + 1} onErreur={signaler} />}
        </section>
      )}

      {voit && (
        <Jalons
          dossier={d}
          modifiable={modifiable}
          onErreur={signaler}
          voitDiscussion={voitDiscussion}
          compter={compter}
          onDiscussion={(j) => setFil({ cle: cleFil("Jalons", j.id), titre: j.titre })}
        />
      )}

      {voitDiscussion && (
        <section className="bloc">
          <h2 className="bloc__titre">
            <span className="fr-icon-chat-3-line" aria-hidden="true" /> Discussion du dossier <BoutonAide cible="discussions" />
          </h2>
          <FilDiscussion fil={filDossier} dossier={d} compact />
        </section>
      )}

      {voit && <Journal dossier={d} taches={taches} />}

      {fil && (
        <PanneauLateral titre={fil.titre} sousTitre={`Discussion · ${d.titre}`} onFermer={() => setFil(null)}>
          <FilDiscussion fil={fil.cle} dossier={d} tache={fil.tache} />
        </PanneauLateral>
      )}
    </>
  );
}

function NouvelleTache({ dossier, ordre, onErreur }: { dossier: Dossier; ordre: number; onErreur: (e: unknown) => void }) {
  const m = useMagasin();
  const [titre, setTitre] = useState("");
  const [echeance, setEcheance] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    const propre = titre.trim();
    if (!propre) return;
    setOccupe(true);
    try {
      await m.creer("Taches", { Dossier: dossier.id, Titre: propre, Responsable: m.moi!.id, Echeance: dateSaisieVersGrist(echeance), Avancement: "À faire", Ordre: ordre }, propre, dossier.id);
      setTitre("");
      setEcheance("");
    } catch (err) {
      onErreur(err);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="nouvelle-tache" onSubmit={(e) => void ajouter(e)}>
      <span className="fr-icon-add-line" aria-hidden="true" />
      <input className="fr-input" aria-label="Nouvelle tâche" placeholder="Nouvelle tâche… (Entrée pour ajouter)" value={titre} onChange={(e) => setTitre(e.target.value)} disabled={occupe} />
      <SaisieDate libelle="Échéance de la nouvelle tâche" valeur={echeance} onChange={setEcheance} desactive={occupe} />
      <button className="fr-btn fr-btn--secondary" type="submit" disabled={occupe || !titre.trim()}>Ajouter</button>
    </form>
  );
}

function Journal({ dossier, taches }: { dossier: Dossier; taches: Tache[] }) {
  const m = useMagasin();
  const [ouvert, setOuvert] = useState(false);
  const [entrees, setEntrees] = useState<EntreeHistorique[] | null>(null);
  const jour = aujourdhui();

  useEffect(() => {
    if (!ouvert) return;
    const ids = new Set(taches.map((t) => t.id));
    m.lireHistorique()
      .then((h) =>
        setEntrees(
          h
            .filter((e) => e.dossier === dossier.id || (e.table === "Dossiers" && e.ligne === dossier.id) || (e.table === "Taches" && ids.has(e.ligne)))
            .sort((a, b) => (b.quand ?? 0) - (a.quand ?? 0) || b.id - a.id),
        ),
      )
      .catch(() => setEntrees([]));
    // Relu à chaque mise à jour des données (m.derniereLecture).
  }, [ouvert, m.derniereLecture, dossier.id, taches.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const titreTache = (ligne: number) => taches.find((t) => t.id === ligne)?.titre ?? "tâche supprimée";
  const titreJalon = (ligne: number) => m.jalons.find((j) => j.id === ligne)?.titre ?? "jalon supprimé";
  const valeur = (champ: string, v: string) => ((champ === "Echeance" || champ === "Date") && v ? dateCourte(dateSaisieVersGrist(v)!, jour) : v || "—");

  return (
    <section className="bloc">
      <button type="button" className="journal__bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
        <span className="fr-icon-chat-history-line" aria-hidden="true" /> Journal des modifications
        <span className={`fr-icon-arrow-${ouvert ? "up" : "down"}-s-line`} aria-hidden="true" />
      </button>
      {ouvert && (
        <ol className="journal">
          {entrees === null && <li className="texte-discret">Chargement…</li>}
          {entrees?.length === 0 && <li className="texte-discret">Aucune modification enregistrée.</li>}
          {entrees?.map((e) => (
            <li key={e.id}>
              <span className="journal__quand">{e.quand ? horodatage(e.quand) : ""}</span>
              <span>
                <strong>{nomAgent(trouverAgent(m.agents, e.par)) || e.par || "?"}</strong>{" "}
                {e.champ === "création" ? (
                  e.table === "Taches" ? <>a ajouté la tâche « {e.apres} »</> : e.table === "Jalons" ? <>a ajouté le jalon « {e.apres} »</> : e.table === "Liens" ? <>a ajouté le lien « {e.apres} »</> : e.table === "PiecesJointes" ? <>a joint le fichier « {e.apres} »</> : <>a créé le dossier</>
                ) : e.champ === "origine" ? (
                  <>a créé le dossier à partir de {e.apres}</>
                ) : e.champ === "modèle" ? (
                  <>a enregistré le dossier comme modèle « {e.apres} »</>
                ) : e.champ === "suppression" && (e.table === "Liens" || e.table === "PiecesJointes") ? (
                  <>a retiré {e.table === "Liens" ? "le lien" : "le fichier"} « {e.avant} »</>
                ) : e.champ === "situation" ? (
                  e.apres ? <>a ajouté la situation : {e.apres}</> : <>a terminé la situation : {e.avant}</>
                ) : e.champ === "suppression" ? (
                  <>a supprimé le {e.table === "Jalons" ? "jalon" : "élément"} « {e.avant} »</>
                ) : (
                  <>
                    {CHAMPS_LISIBLES[e.champ] ?? `a modifié « ${e.champ} »`}
                    {e.table === "Taches" && <> de la tâche « {titreTache(e.ligne)} »</>}
                    {e.table === "Jalons" && <> du jalon « {titreJalon(e.ligne)} »</>}
                    {e.champ !== "Description" && <> : {valeur(e.champ, e.avant)} → {valeur(e.champ, e.apres)}</>}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Jalons : dates clés du dossier, sans travail associé (commission, comité, date de remontée…). */
function Jalons({
  dossier: d, modifiable, onErreur, voitDiscussion, compter, onDiscussion,
}: {
  dossier: Dossier;
  modifiable: boolean;
  onErreur: (e: unknown) => void;
  voitDiscussion: boolean;
  compter: (cle: string) => { nonLus: number; total: number };
  onDiscussion: (j: Jalon) => void;
}) {
  const m = useMagasin();
  const jour = aujourdhui();
  const [titre, setTitre] = useState("");
  const [date, setDate] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [aSupprimer, setASupprimer] = useState<number | null>(null);
  const jalons = m.jalons.filter((j) => j.dossier === d.id).sort((a, b) => (a.date ?? Infinity) - (b.date ?? Infinity) || a.id - b.id);
  const valeursJalon = (j: Jalon) => ({ Titre: j.titre, Date: j.date, Note: j.note });
  const modifier = (j: Jalon, apres: Record<string, unknown>) => m.modifier("Jalons", j.id, valeursJalon(j), apres, undefined, d.id).catch(onErreur);

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    const propre = titre.trim();
    if (!propre) return;
    setOccupe(true);
    try {
      await m.creer("Jalons", { Dossier: d.id, Titre: propre, Date: dateSaisieVersGrist(date), Note: "" }, propre, d.id);
      setTitre("");
      setDate("");
    } catch (err) {
      onErreur(err);
    } finally {
      setOccupe(false);
    }
  }

  if (jalons.length === 0 && !modifiable) return null;

  return (
    <section className="bloc">
      <h2 className="bloc__titre">
        <span className="fr-icon-flag-line" aria-hidden="true" /> Jalons <BoutonAide cible="fiche#jalons" />
      </h2>
      {jalons.length === 0 && <p className="etat-vide">Aucun jalon. Ajoutez les dates clés du dossier : commission, comité, date de remontée…</p>}
      <ul className="jalons">
        {jalons.map((j) => {
          const passe = j.date !== null && joursEntre(jour, j.date) < 0;
          return (
            <li key={j.id} className={`jalon ${passe ? "jalon--passe" : ""}`}>
              <span className="jalon__date">
                <span className="fr-icon-flag-fill fr-icon--sm" aria-hidden="true" />
                {j.date !== null ? (
                  <span>
                    <strong>{dateCourte(j.date, jour)}</strong>
                    <span className="texte-discret fr-text--xs"> · {echeanceRelative(j.date, jour)}</span>
                  </span>
                ) : (
                  <span className="texte-discret">Date à fixer</span>
                )}
              </span>
              <div className="tache__corps">
                <ChampTexte className="tache__titre" valeur={j.titre} libelle="Titre du jalon" correction="message" obligatoire desactive={!modifiable} onEnregistrer={(v) => void modifier(j, { Titre: v })} />
                <ChampTexte className="tache__infos" valeur={j.note} libelle="Note du jalon" correction="message" placeholder={modifiable ? "Ajouter une note" : ""} desactive={!modifiable} onEnregistrer={(v) => void modifier(j, { Note: v })} />
                <ContexteLocal dossier={d.id} jalon={j.id} modifiable={modifiable} />
              </div>
              <div className="tache__echeance">
                {modifiable && <BoutonContexteLocal dossier={d.id} jalon={j.id} titre={j.titre} />}
                {voitDiscussion && <BoutonDiscussion libelle={`Discussion du jalon « ${j.titre} »`} {...compter(cleFil("Jalons", j.id))} onClick={() => onDiscussion(j)} />}
                {/* La date se lit déjà à gauche, en grand : ici, seulement l'icône qui la change. */}
                <ChampDate libelle={`Date du jalon « ${j.titre} »`} valeur={j.date} desactive={!modifiable} affichage={null} onEnregistrer={(v) => void modifier(j, { Date: v })} />
                {modifiable &&
                  (aSupprimer === j.id ? (
                    <span className="confirmation">
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setASupprimer(null)}>Garder</button>
                      <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => { setASupprimer(null); void m.supprimer("Jalons", j.id, j.titre, d.id).catch(onErreur); }}>
                        Supprimer
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-bin-line" title="Supprimer ce jalon" aria-label={`Supprimer le jalon « ${j.titre} »`} onClick={() => setASupprimer(j.id)} />
                  ))}
              </div>
            </li>
          );
        })}
      </ul>
      {modifiable && (
        <form className="nouvelle-tache" onSubmit={(e) => void ajouter(e)}>
          <span className="fr-icon-flag-line" aria-hidden="true" />
          <input className="fr-input" aria-label="Nouveau jalon" placeholder="Nouveau jalon… (ex. : CTSD)" value={titre} onChange={(e) => setTitre(e.target.value)} disabled={occupe} />
          <SaisieDate libelle="Date du nouveau jalon" valeur={date} onChange={setDate} desactive={occupe} />
          <button className="fr-btn fr-btn--secondary" type="submit" disabled={occupe || !titre.trim()}>Ajouter</button>
        </form>
      )}
    </section>
  );
}

/** « Proposer mon aide » : pour un dossier vu en résumé ; prévient le responsable et l'encadrement. */
function ProposerAide({ dossier: d }: { dossier: Dossier }) {
  const m = useMagasin();
  const [ouverte, setOuverte] = useState(false);
  const [message, setMessage] = useState("");
  const [envoye, setEnvoye] = useState("");
  const [occupe, setOccupe] = useState(false);
  const destinataires = destinatairesAide(d, m.agents).filter((a) => a.id !== m.moi?.id);
  if (!destinataires.length) return null;
  const noms = destinataires.map(nomAgent).join(", ");

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setOccupe(true);
    try {
      const propre = message.trim();
      await m.notifier([
        {
          destinataires: destinataires.map((a) => a.id),
          type: "aide",
          titre: "Proposition d'aide",
          texte: `${nomAgent(m.moi)} propose son aide sur « ${d.titre} »${propre ? ` : ${propre}` : "."}`,
          dossier: d.id,
        },
      ]);
      setOuverte(false);
      setMessage("");
      setEnvoye(`Merci ! Votre proposition a été envoyée à ${noms}.`);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="fr-mt-2w">
      {envoye ? (
        <p className="fr-text--sm texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {envoye}</p>
      ) : (
        <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-shake-hands-line" onClick={() => setOuverte(true)}>
          Proposer mon aide
        </button>
      )}
      {ouverte && (
        <Fenetre titre="Proposer mon aide" onFermer={() => setOuverte(false)}>
          <form onSubmit={(e) => void envoyer(e)}>
            <p className="fr-text--sm">Votre proposition sera envoyée à {noms}. Ils pourront vous ajouter en appui sur le dossier.</p>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="aide-message">Message (facultatif)<span className="fr-hint-text">Ce que vous pourriez faire, vos disponibilités…</span></label>
              <ZoneCorrigee profil="message" id="aide-message" className="fr-input" rows={3} valeur={message} onValeur={setMessage} />
            </div>
            <div className="fenetre__actions">
              <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setOuverte(false)}>Annuler</button>
              <button type="submit" className="fr-btn" disabled={occupe}>Envoyer</button>
            </div>
          </form>
        </Fenetre>
      )}
    </div>
  );
}

/**
 * §FICHE-COURRIERS — Version 0.20.0 : les courriers du dossier au registre du courrier départ,
 * avec leur état. Le bloc n'apparaît que si le dossier en compte.
 */
function CourriersDuDossier({ dossier }: { dossier: number }) {
  const m = useMagasin();
  const { numero } = useRegistre();
  const liste = m.registre.filter((e) => e.dossier === dossier).sort((a, b) => b.id - a.id);
  if (!liste.length) return null;
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-draft-line" aria-hidden="true" /> Courriers départ <BoutonAide cible="registre" /></h2>
      <ul className="courriers-dossier">
        {liste.map((e) => (
          <li key={e.id}>
            <a className="registre-numero" href={`#/registre/${e.id}`}>{numero(e)}</a>
            <span className="courriers-dossier__objet">{e.objet}</span>
            <BadgeEtat etat={e.etat} />
          </li>
        ))}
      </ul>
    </section>
  );
}
