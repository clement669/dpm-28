/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ORGANIGRAMME-PAGE — L'organigramme de la division : qui fait quoi, et comment le joindre.
 *
 * Une carte par personne (avatar, fonction, bureaux, poste à appeler d'un clic) ; un clic sur la
 * carte ouvre sa fiche : ses dossiers en cours, ceux où elle prête main-forte, son courriel. Les
 * règles d'assemblage sont dans lib/organigramme.ts (§ORGANIGRAMME-REGLES).
 */
import { useStatuts } from "../hooks/useStatut";
import { statutLisible } from "../lib/statut";
import { useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { PanneauLateral } from "../components/PanneauLateral";
import { ouvrirMessagerie } from "../components/messagerie/Messagerie";
import { useMagasin } from "../donnees/magasin";
import { Agent, estEncadrant, libelleRole, lienPoste, nomAgent } from "../lib/agents";
import { absencesDuJour, ensembleConges } from "../lib/conges";
import { aujourdhui } from "../lib/dates";
import { motAbsence, organigramme } from "../lib/organigramme";
import { estClos } from "../lib/referentiels";
import { lienVers } from "../navigation";

export function Organigramme() {
  const m = useMagasin();
  const [ouverte, setOuverte] = useState<Agent | null>(null);
  const org = useMemo(() => organigramme(m.agents), [m.agents]);
  const absents = useMemo(() => {
    const j = aujourdhui();
    return new Set(absencesDuJour(j, m.agents, ensembleConges(m.conges), m.indisponibilites).map((x) => x.agent.id));
  }, [m.agents, m.conges, m.indisponibilites]);
  const enCours = (a: Agent) => m.dossiers.filter((d) => d.responsable === a.id && !estClos(d.avancement));

  const carte = (a: Agent, principal = false) => (
    <CarteOrganigramme key={`${a.id}`} agent={a} absent={absents.has(a.id)} nbDossiers={enCours(a).length} principal={principal} moi={a.id === m.moi?.id} onOuvrir={() => setOuverte(a)} />
  );

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page fr-mb-1w">Organigramme <BoutonAide cible="organigramme" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">La division et ses bureaux. Un clic sur le numéro de poste appelle par MiCollab ; un clic sur la carte ouvre la fiche de la personne.</p>
        </div>
      </div>

      <div className="organigramme">
        {org.division.length > 0 && <div className="organigramme__tete">{org.division.map((a) => carte(a, true))}</div>}
        {org.bureaux.length > 0 && (
          <div className={`organigramme__bureaux${org.division.length ? " organigramme__bureaux--relies" : ""}`} style={{ "--nb-bureaux": org.bureaux.length } as React.CSSProperties}>
            {org.bureaux.map((b) => (
              <section key={b.bureau} className="organigramme__bureau" aria-label={b.libelle}>
                <h2 className="organigramme__titre">{b.libelle}</h2>
                {b.responsables.length > 0 && <div className="organigramme__responsables">{b.responsables.map((a) => carte(a, true))}</div>}
                <div className="organigramme__membres">{b.membres.map((a) => carte(a))}</div>
                {!b.responsables.length && !b.membres.length && <p className="texte-discret fr-text--sm">Personne pour l'instant.</p>}
              </section>
            ))}
          </div>
        )}
        {!org.division.length && !org.bureaux.length && <p className="etat-vide">L'organigramme se remplira à mesure que les fiches de l'équipe seront complétées (rôle et bureaux, dans Gérer l'équipe).</p>}
      </div>

      {ouverte && (
        <PanneauLateral titre={nomAgent(ouverte)} sousTitre={libelleRole(ouverte)} onFermer={() => setOuverte(null)}>
          <FichePersonne agent={ouverte} absent={absents.has(ouverte.id)} />
        </PanneauLateral>
      )}
    </>
  );
}

function CarteOrganigramme({ agent: a, absent, nbDossiers, principal, moi, onOuvrir }: { agent: Agent; absent: boolean; nbDossiers: number; principal: boolean; moi: boolean; onOuvrir: () => void }) {
  return (
    <article className={`carte-organigramme${principal ? " carte-organigramme--principale" : ""}${absent ? " carte-organigramme--absente" : ""}`}>
      <button type="button" className="carte-organigramme__ouvrir" onClick={onOuvrir} aria-label={`Ouvrir la fiche de ${nomAgent(a)}`} />
      <Avatar nom={nomAgent(a)} email={a.email} taille="lg" statut />
      <p className="carte-organigramme__nom">{nomAgent(a)}{moi && <span className="texte-discret fr-text--xs"> (vous)</span>}</p>
      <p className="carte-organigramme__role">{libelleRole(a)}</p>
      <p className="carte-organigramme__details">
        {absent && <span className="badge-doux">{motAbsence(a)}</span>}
        {nbDossiers > 0 && <span className="texte-discret fr-text--xs">{nbDossiers} dossier{nbDossiers > 1 ? "s" : ""} en cours</span>}
      </p>
      {a.poste ? (
        <a className="carte-organigramme__poste" href={lienPoste(a.poste)} title={`Appeler ${nomAgent(a)} sur son poste`}>
          <span className="fr-icon-phone-line fr-icon--sm" aria-hidden="true" /> {a.poste}
        </a>
      ) : (
        <span className="carte-organigramme__poste carte-organigramme__poste--vide fr-text--xs">poste non renseigné</span>
      )}
    </article>
  );
}

function FichePersonne({ agent: a, absent }: { agent: Agent; absent: boolean }) {
  const m = useMagasin();
  // 0.88.0 : le statut affiché (§STATUT-AFFICHE) ; l'absence automatique, déjà dite plus bas, n'est pas répétée.
  const statutBrut = useStatuts()(a);
  const statut = statutBrut && !(statutBrut.auto && statutBrut.etat === "absence") ? statutBrut : null;
  const pilotes = m.dossiers.filter((d) => d.responsable === a.id && !estClos(d.avancement));
  const appui = m.dossiers.filter((d) => d.contributeurs.includes(a.id) && !estClos(d.avancement));
  return (
    <div className="fiche-personne">
      <div className="fiche-personne__tete">
        <Avatar nom={nomAgent(a)} email={a.email} taille="xl" statut />
        <div>
          <p className="fr-mb-0">{a.bureaux.map((b) => <span key={b} className="badge-doux fr-mr-1v">{b === "Division" ? "Division" : `Bureau ${b}`}</span>)}</p>
          {statut && (
            <p className="fr-text--sm fr-mt-1w fr-mb-0 statut-ligne">
              <span className={`pastille-statut pastille-statut--${statut.def.couleur}`} aria-hidden="true" /> {statutLisible(statut)}
            </p>
          )}
          {absent && <p className="fr-text--sm fr-mt-1w fr-mb-0"><span className="fr-icon-calendar-event-line fr-icon--sm" aria-hidden="true" /> {motAbsence(a).replace(/^./, (c) => c.toUpperCase())}</p>}
        </div>
      </div>
      <div className="fiche-personne__contacts">
        {a.poste && <a className="fr-btn fr-icon-phone-line fr-btn--icon-left" href={lienPoste(a.poste)}>Appeler le {a.poste}</a>}
        {/* 0.27.0 : la messagerie chiffrée, en un clic. */}
        {a.id !== m.moi?.id && !m.enTantQue && (
          <button type="button" className="fr-btn fr-btn--secondary fr-icon-question-answer-line fr-btn--icon-left" onClick={() => ouvrirMessagerie({ agent: a.id })}>Message</button>
        )}
        <a className="fr-btn fr-btn--secondary fr-icon-mail-line fr-btn--icon-left" href={`mailto:${a.email}`}>Écrire un courriel</a>
      </div>
      <h3 className="fr-h6 fr-mt-3w fr-mb-1w">Dossiers en cours</h3>
      {pilotes.length ? (
        <ul className="fiche-personne__dossiers">{pilotes.map((d) => <li key={d.id}><a className="fr-link fr-text--sm" href={lienVers({ page: "dossier", id: d.id })}>{d.titre}</a></li>)}</ul>
      ) : <p className="fr-text--sm texte-discret">Aucun dossier en cours.</p>}
      {appui.length > 0 && (
        <>
          <h3 className="fr-h6 fr-mt-2w fr-mb-1w">En appui sur</h3>
          <ul className="fiche-personne__dossiers">{appui.map((d) => <li key={d.id}><a className="fr-link fr-text--sm" href={lienVers({ page: "dossier", id: d.id })}>{d.titre}</a></li>)}</ul>
        </>
      )}
      {estEncadrant(m.moi) && a.id !== m.moi?.id && (
        <p className="fr-mt-2w"><a className="fr-link fr-icon-team-line fr-link--icon-left fr-text--sm" href={lienVers({ page: "pilotage-agent", id: a.id })}>Sa charge et ses alertes (pilotage)</a></p>
      )}
    </div>
  );
}
