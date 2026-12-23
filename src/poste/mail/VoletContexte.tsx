/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-VOLET — Version 0.103.0 : le volet « Contexte ». À côté du message, ce que l'outil en comprend : qui
 * écrit (un collègue, une école et ses effectifs, une mairie), le dossier dont on parle, le rendez-vous
 * proposé et ce qu'il y a déjà ce jour-là, la réponse qu'une campagne attendait. Chaque carte propose un geste ;
 * rien ne se fait sans clic. Volet replié, l'essentiel tient en quelques pastilles au-dessus du message.
 */
import { ReactNode, useMemo, useState } from "react";
import { Fenetre } from "../../components/Fenetre";
import { FenetreEvenement } from "../../components/FenetreEvenement";
import { VersTache } from "../../components/messagerie/VersTache";
import { useMagasin } from "../../donnees/magasin";
import type { Dossier } from "../../donnees/modele";
import { dateSaisieVersGrist } from "../../donnees/valeurs";
import { formaterTelephone, normaliser } from "../../lib/annuaire";
import { nomAgent } from "../../lib/agents";
import { ReponseCampagne, valeursReception } from "../../lib/campagnes";
import { constatsDe } from "../../lib/constat";
import { aujourdhui, echeanceRelative } from "../../lib/dates";
import { peutModifier } from "../../lib/droits";
import { nomDe, objetNu, Resume } from "../../lib/mail";
import { balisesDe, DossierReconnu, INVITATION, RendezVous, uneHeureApres } from "../../lib/mailContexte";
import { estClos } from "../../lib/referentiels";
import { lienVers } from "../../navigation";
import { AvatarMail } from "./AvatarMail";
import { Contexte, relierBalise, relierConversation, useLiensAppris } from "./liens";
import { dire } from "./magasin";

export const quandRdv = (r: RendezVous) => {
  const j = new Date(`${r.jour}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const h = (x: string) => x.replace(":", "\u00a0h\u00a0").replace(/\u00a000$/, "").replace(/^0/, "");
  return `${j[0].toUpperCase()}${j.slice(1)}${r.debut ? `, ${h(r.debut)}${r.fin ? ` à ${h(r.fin)}` : ""}` : ""}`;
};
const quandCourt = (r: RendezVous) => `${new Date(`${r.jour}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}${r.debut ? ` · ${r.debut.replace(":", " h ").replace(/ 00$/, "").replace(/^0/, "")}` : ""}`;

/** Les pastilles au-dessus du message, volet replié. */
export function PastillesContexte({ c, onOuvrir }: { c: Contexte; onOuvrir: () => void }) {
  const l: { icone: string; texte: string }[] = [
    ...c.dossiers.slice(0, 1).map((d) => ({ icone: "fr-icon-folder-2-line", texte: d.dossier.titre })),
    ...(c.expediteur.type === "fiche" ? [{ icone: "fr-icon-building-line", texte: c.expediteur.fiche.nom }] : []),
    ...c.rendezVous.slice(0, 1).map((r) => ({ icone: "fr-icon-calendar-2-line", texte: quandCourt(r) })),
    ...(c.attendues.length ? [{ icone: "fr-icon-checkbox-circle-line", texte: "Réponse attendue" }] : []),
  ];
  return (
    <button type="button" className="mail-pastilles" onClick={onOuvrir} title="Ouvrir le volet « Contexte »">
      {l.length ? (
        l.map((x) => (
          <span key={x.texte} className="mail-pastille"><span className={`${x.icone} fr-icon--sm`} aria-hidden="true" /> {x.texte}</span>
        ))
      ) : (
        <span className="mail-pastille mail-pastille--neutre"><span className="fr-icon-folder-2-line fr-icon--sm" aria-hidden="true" /> Relier à un dossier</span>
      )}
    </button>
  );
}

export function Carte({ titre, icone, children, vive = false }: { titre: string; icone: string; children: ReactNode; vive?: boolean }) {
  return (
    <section className={`mail-carte${vive ? " mail-carte--vive" : ""}`}>
      <h3><span className={`${icone} fr-icon--sm`} aria-hidden="true" /> {titre}</h3>
      {children}
    </section>
  );
}

interface Props {
  c: Contexte;
  resume: Resume;
  /** Joindre le courriel entier à un dossier (§COURRIEL-DEPOSE). */
  onJoindre: (d: Dossier) => void;
  onFermer: () => void;
}

export function VoletContexte({ c, resume, onJoindre, onFermer }: Props) {
  const m = useMagasin();
  const lecture = Boolean(m.enTantQue);
  const [choix, setChoix] = useState<"" | "relier">("");
  const [tache, setTache] = useState(false);
  const [rdv, setRdv] = useState<RendezVous | null>(null);
  return (
    <aside className="mail-volet" aria-label="Contexte du message">
      <header className="mail-volet__tete">
        <h2>Contexte</h2>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-right-s-line" title="Replier le volet (c)" onClick={onFermer}>Replier le volet</button>
      </header>
      {c.attendues.slice(0, 2).map(({ campagne, reconnaissance }) => (
        <CarteAttendue key={reconnaissance.reponse.id} titre={campagne.titre} dossier={campagne.dossier} reponse={reconnaissance.reponse} raison={reconnaissance.raison} lecture={lecture} />
      ))}
      {c.rendezVous.map((r) => <CarteRendezVous key={r.jour + r.debut} r={r} onPlanifier={() => setRdv(r)} lecture={lecture} />)}
      <CarteDossiers l={c.dossiers} resume={resume} onJoindre={onJoindre} onRelier={() => setChoix("relier")} lecture={lecture} />
      <CarteExpediteur c={c} resume={resume} />
      {!lecture && (
        <button type="button" className="mail-volet__geste" onClick={() => setTache(true)}>
          <span className="fr-icon-todo-line fr-icon--sm" aria-hidden="true" /> En faire une tâche
        </button>
      )}
      {choix === "relier" && (
        <ChoixDossier titre="Relier à un dossier" onFermer={() => setChoix("")} onChoisir={(d) => { relierConversation(resume.objet, d.id); setChoix(""); dire(`Conversation reliée à « ${d.titre} »`); }} />
      )}
      {tache && (
        <Fenetre titre="En faire une tâche" onFermer={() => setTache(false)}>
          <VersTache texte={objetNu(resume.objet)} membres={m.agents.map((a) => a.id)} dossierPropose={c.dossiers[0]?.dossier.id} onFini={() => setTache(false)} />
        </Fenetre>
      )}
      {rdv && (
        <FenetreEvenement
          dossierPropose={c.dossiers[0]?.sur ? c.dossiers[0].dossier.id : undefined}
          propose={{ titre: rdv.titre, jour: rdv.jour, ...(rdv.debut ? { debut: rdv.debut, fin: rdv.fin || uneHeureApres(rdv.debut) } : {}), lieu: rdv.lieu, visio: rdv.visio, participants: m.moi ? [m.moi.id] : [], description: `D'après le courriel de ${nomDe(resume.de)} : « ${resume.objet} »` }}
          onEnregistre={() => dire("Rendez-vous inscrit au calendrier")}
          onFermer={() => setRdv(null)}
        />
      )}
    </aside>
  );
}

function CarteAttendue({ titre, dossier, reponse, raison, lecture }: { titre: string; dossier: number; reponse: ReponseCampagne; raison: string; lecture: boolean }) {
  const m = useMagasin();
  const [occupe, setOccupe] = useState(false);
  const recue = async () => {
    setOccupe(true);
    try {
      await m.ecrireAvecSignal([["UpdateRecord", "ReponsesCampagnes", reponse.id, valeursReception(true, "courriel", Math.floor(Date.now() / 1000))]]);
      dire(`${reponse.nom} : réponse reçue`);
    } catch (e) {
      dire(`La réponse n'a pas pu être notée : ${e instanceof Error ? e.message : String(e)}`, { erreur: true });
      setOccupe(false);
    }
  };
  return (
    <Carte titre="Une réponse que vous attendiez" icone="fr-icon-checkbox-circle-line" vive>
      <p><a href={`#/dossiers/${dossier}`}>{titre}</a></p>
      <p className="mail-carte__raison">{reponse.nom}, reconnu par {raison}</p>
      {!lecture && <button type="button" className="fr-btn fr-btn--sm" disabled={occupe} onClick={() => void recue()}>Marquer comme reçue</button>}
    </Carte>
  );
}

function CarteRendezVous({ r, onPlanifier, lecture }: { r: RendezVous; onPlanifier: () => void; lecture: boolean }) {
  const m = useMagasin();
  const moi = m.moi;
  const jour = dateSaisieVersGrist(r.jour);
  const ceJour = useMemo(
    () => m.evenements.filter((e) => jour !== null && e.jour <= jour && (e.jourFin ?? e.jour) >= jour && (!e.participants.length || (moi && e.participants.includes(moi.id)))).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut)),
    [m.evenements, jour, moi],
  );
  // Déjà inscrit : même jour et même heure, ou un titre commun.
  const deja = ceJour.find((e) => (r.debut && e.heureDebut === r.debut) || normaliser(e.titre) === normaliser(r.titre));
  const autres = ceJour.filter((e) => e !== deja);
  return (
    <Carte titre={deja ? "Déjà au calendrier" : "Un rendez-vous ?"} icone="fr-icon-calendar-2-line" vive={!deja}>
      <p><strong>{quandRdv(r)}</strong></p>
      {(r.lieu || r.visio) && <p>{r.lieu || "En visioconférence"}</p>}
      {!deja && <p className="mail-carte__raison">{r.extrait === INVITATION ? "D'après l'invitation jointe" : `« ${r.extrait} »`}</p>}
      {deja && <p><a href={lienVers({ page: "calendrier", evenement: deja.id })}>{deja.titre}</a></p>}
      {autres.length > 0 && (
        <ul className="mail-carte__jour" aria-label="Le même jour">
          {autres.slice(0, 3).map((e) => <li key={e.id}><span>{e.heureDebut ? e.heureDebut.replace(":", " h ").replace(/ 00$/, "") : "Journée"}</span> {e.titre}</li>)}
        </ul>
      )}
      {!deja && !lecture && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={onPlanifier}>Inscrire au calendrier</button>}
    </Carte>
  );
}

function CarteDossiers({ l, resume, onJoindre, onRelier, lecture }: { l: DossierReconnu[]; resume: Resume; onJoindre: (d: Dossier) => void; onRelier: () => void; lecture: boolean }) {
  const m = useMagasin();
  const liens = useLiensAppris();
  const jour = aujourdhui();
  if (!l.length)
    return (
      <Carte titre="Dossier" icone="fr-icon-folder-2-line">
        <p className="texte-discret">Aucun dossier reconnu dans l'objet.</p>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={onRelier}>Relier à un dossier</button>
      </Carte>
    );
  const balises = balisesDe(resume.objet);
  return (
    <Carte titre={l.length > 1 ? "Dossiers" : "Dossier"} icone="fr-icon-folder-2-line">
      {l.map(({ dossier: d, raison }, i) => {
        const restantes = m.taches.filter((t) => t.dossier === d.id && t.avancement !== "Terminé" && t.avancement !== "Abandonné").length;
        const balise = balises.find((b) => liens.balises[normaliser(b)] !== d.id);
        const appris = balises.find((b) => liens.balises[normaliser(b)] === d.id);
        return (
          <div key={d.id} className="mail-dossier">
            <a className="mail-dossier__titre" href={`#/dossiers/${d.id}`}>{d.titre}</a>
            <p className="mail-carte__raison">{raison}</p>
            <p className="mail-dossier__etat">
              {[d.avancement, d.echeance !== null ? echeanceRelative(d.echeance, jour) : "", restantes ? `${restantes} tâche${restantes > 1 ? "s" : ""} en cours` : ""].filter(Boolean).join(" · ")}
            </p>
            {!lecture && (
              <div className="mail-carte__gestes">
                <button type="button" className={`fr-btn fr-btn--sm ${i ? "fr-btn--tertiary" : "fr-btn--secondary"}`} onClick={() => onJoindre(d)}>Joindre au dossier</button>
                {balise && <button type="button" className="fr-link fr-text--xs" onClick={() => { relierBalise(balise, d.id); dire(`[${balise}] mènera désormais à « ${d.titre} »`, { annuler: () => { relierBalise(balise, null); } }); }}>Toujours relier [{balise}]</button>}
                {appris && <button type="button" className="fr-link fr-text--xs" onClick={() => relierBalise(appris, null)}>Ne plus relier [{appris}]</button>}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="fr-link fr-text--xs mail-dossier__autre" onClick={onRelier}>Un autre dossier</button>
    </Carte>
  );
}

function CarteExpediteur({ c, resume }: { c: Contexte; resume: Resume }) {
  const m = useMagasin();
  const e = c.expediteur;
  const constat = e.type === "fiche" && e.fiche.uai ? constatsDe(m.constats, e.fiche.uai)[0] : undefined;
  if (e.type === "agent")
    return (
      <Carte titre="Collègue" icone="fr-icon-team-line">
        <div className="mail-qui">
          <AvatarMail personne={resume.de} />
          <p><strong>{nomAgent(e.agent)}</strong><br /><span className="texte-discret">{e.agent.bureaux.join(", ")}</span></p>
        </div>
      </Carte>
    );
  if (e.type === "fiche") {
    const f = e.fiche;
    return (
      <Carte titre={f.categorie === "mairie" ? "Mairie" : "Établissement"} icone="fr-icon-building-line">
        <p><a href={lienVers({ page: "annuaire", cle: f.cle })}><strong>{f.nom}</strong></a></p>
        <p className="texte-discret">{[f.commune, f.uai].filter(Boolean).join(" · ")}</p>
        {constat && constat.effTotal !== null && (
          <p className="mail-qui__effectif"><strong>{constat.effTotal.toLocaleString("fr-FR")}</strong> élèves <span className="texte-discret">au constat {constat.rentree}</span></p>
        )}
        {f.responsable?.nom && <p>{[f.responsable.civilite, f.responsable.nom].filter(Boolean).join(" ")}</p>}
        {f.telephone && <p className="mail-qui__tel">{formaterTelephone(f.telephone)}</p>}
      </Carte>
    );
  }
  return (
    <Carte titre={e.exterieur ? "Expéditeur extérieur" : "Expéditeur"} icone="fr-icon-account-circle-line">
      <p className="mail-qui__adresse">{resume.de?.adresse ?? "Adresse absente"}</p>
      {e.exterieur && <p className="mail-carte__raison">Ni l'académie, ni un ministère, ni l'annuaire : prudence avec les liens et les pièces jointes.</p>}
    </Carte>
  );
}

/** §MAIL-CHOIX-DOSSIER — Choisir un dossier en quelques lettres ; les miens d'abord. */
export function ChoixDossier({ titre, proposes = [], onChoisir, onFermer }: { titre: string; proposes?: number[]; onChoisir: (d: Dossier) => void; onFermer: () => void }) {
  const m = useMagasin();
  const [texte, setTexte] = useState("");
  const liste = useMemo(() => {
    const mots = normaliser(texte).split(" ").filter(Boolean);
    const moi = m.moi?.id ?? 0;
    const rang = (d: Dossier) => (proposes.includes(d.id) ? 0 : d.responsable === moi || d.contributeurs.includes(moi) ? 1 : 2);
    return m.dossiers
      .filter((d) => !d.archive && !estClos(d.avancement) && d.id > 0 && peutModifier(m.moi, d, m.taches) && mots.every((x) => normaliser(d.titre).includes(x)))
      .sort((a, b) => rang(a) - rang(b) || a.titre.localeCompare(b.titre, "fr"))
      .slice(0, 40);
  }, [texte, m.dossiers, m.taches, m.moi]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Fenetre titre={titre} onFermer={onFermer}>
      <label className="fr-label" htmlFor="mail-choix-dossier">Chercher un dossier</label>
      <input id="mail-choix-dossier" className="fr-input fr-mt-1w" autoFocus value={texte} onChange={(e) => setTexte(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && liste[0]) { e.preventDefault(); onChoisir(liste[0]); } }} />
      <ul className="mail-choix">
        {liste.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => onChoisir(d)}>
              <span className="fr-icon-folder-2-line fr-icon--sm" aria-hidden="true" />
              <span>{d.titre}</span>
              <small>{proposes.includes(d.id) ? "reconnu" : d.bureauPilote}</small>
            </button>
          </li>
        ))}
        {!liste.length && <li className="texte-discret">Aucun dossier en cours ne porte ce nom.</li>}
      </ul>
    </Fenetre>
  );
}
