/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALENDRIER-EVENEMENT — Le détail et la saisie d'un événement du calendrier (visio, courriel, agenda compris).
 */
import { FormEvent, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Evenement } from "../donnees/modele";
import { dateSaisieVersGrist, versListeGrist } from "../donnees/valeurs";
import { Agent, estAdministrateur, nomAgent, normaliserEmail } from "../lib/agents";
import { enumeration, texteJour, versIso } from "../lib/conges";
import { dossierClos } from "../lib/dossiers";
import { peutVoirDetail } from "../lib/droits";
import { calendrierIcs, evenementVersIcs, nomFichier } from "../lib/ics";
import { BUREAUX_PILOTES } from "../lib/referentiels";
import { telecharger } from "../technique/xlsx";
import { courrielEvenement } from "../lib/courriel";
import { ADRESSE_VISIO, fournisseurVisio, normaliserLienVisio } from "../lib/visio";
import { Avatar } from "./Avatar";
import { FenetreCourriel } from "./Courriel";
import { Fenetre } from "./Fenetre";
import { MessageErreur } from "./Erreur";
import { ZoneCorrigee } from "./Correcteur";
import { SaisieDate } from "./SaisieDate";

const NOMS_BUREAUX: Record<string, string> = { Division: "Toute la division", "1D": "Bureau 1D", "2D": "Bureau 2D" };

/** « jeudi 10 décembre, 9 h 30 – 11 h » */
export function quandEvenement(e: Pick<Evenement, "jour" | "jourFin" | "heureDebut" | "heureFin">): string {
  const h = (t: string) => t.replace(/^0/, "").replace(":00", " h").replace(":", " h ");
  const jours = e.jourFin && e.jourFin > e.jour ? `du ${texteJour(e.jour)} au ${texteJour(e.jourFin)}` : texteJour(e.jour);
  if (!e.heureDebut) return jours;
  return `${jours}, ${h(e.heureDebut)}${e.heureFin ? ` – ${h(e.heureFin)}` : ""}`;
}

export function peutModifierEvenement(e: Evenement, moi: Agent): boolean {
  return normaliserEmail(e.creePar) === normaliserEmail(moi.email) || estAdministrateur(moi);
}

export function telechargerEvenement(e: Evenement) {
  telecharger(new TextEncoder().encode(calendrierIcs([evenementVersIcs(e)], e.titre)), `${nomFichier(e.titre)}.ics`, "text/calendar");
}

/** Détail d'un événement : quand, où, qui ; « Ajouter à mon agenda ». */
export function DetailEvenement({ evenement: e, onFermer, onModifier }: { evenement: Evenement; onFermer: () => void; onModifier: () => void }) {
  const m = useMagasin();
  const [erreur, setErreur] = useState<unknown>(null);
  const [suppression, setSuppression] = useState(false);
  const [courriel, setCourriel] = useState(false);
  const participants = e.participants.map((id) => m.agents.find((a) => a.id === id)).filter((a) => a !== undefined);
  const dossier = m.dossiers.find((d) => d.id === e.dossier);
  const auteur = m.agents.find((a) => normaliserEmail(a.email) === normaliserEmail(e.creePar));
  const modifiable = Boolean(m.moi) && !m.enTantQue && peutModifierEvenement(e, m.moi!);

  const supprimer = async () => {
    try {
      await m.ecrireAvecSignal([["RemoveRecord", "Evenements", e.id]]);
      onFermer();
    } catch (x) {
      setErreur(x);
    }
  };

  // Le courriel remplace le détail le temps de sa rédaction (une seule fenêtre à la fois), puis on y revient.
  if (courriel) {
    const invites = participants.length ? participants : m.agents.filter((a) => a.actif && (e.bureau === "Division" || !e.bureau || a.bureaux.includes(e.bureau)));
    const proposes = invites.filter((a) => a.id !== m.moi?.id);
    return <FenetreCourriel courriel={courrielEvenement(e, quandEvenement(e), { moi: m.moi })} proposes={proposes} preselection={proposes.map((a) => a.id)} onFermer={() => setCourriel(false)} />;
  }

  return (
    <Fenetre titre={e.titre} onFermer={onFermer}>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <dl className="detail-evenement">
        <div>
          <dt><span className="fr-icon-time-line fr-icon--sm" aria-hidden="true" /> Quand</dt>
          <dd>{quandEvenement(e)}</dd>
        </div>
        {e.lieu && (
          <div>
            <dt><span className="fr-icon-map-pin-2-line fr-icon--sm" aria-hidden="true" /> Où</dt>
            <dd>{e.lieu}</dd>
          </div>
        )}
        {e.lienVisio && (
          <div>
            <dt><span className="fr-icon-video-chat-line fr-icon--sm" aria-hidden="true" /> Visio</dt>
            <dd className="detail-evenement__visio">
              <a className="fr-btn fr-btn--sm fr-icon-video-chat-line fr-btn--icon-left" href={e.lienVisio} target="_blank" rel="noopener noreferrer" title={`${e.lienVisio} (nouvelle fenêtre)`}>
                Rejoindre la visio
              </a>
              <span className="fr-text--xs texte-discret">{fournisseurVisio(e.lienVisio)}</span>
            </dd>
          </div>
        )}
        <div>
          <dt><span className="fr-icon-team-line fr-icon--sm" aria-hidden="true" /> Qui</dt>
          <dd>
            {participants.length ? (
              <span className="detail-evenement__personnes">
                {participants.map((a) => (
                  <span key={a.id} className="detail-evenement__personne"><Avatar nom={nomAgent(a)} email={a.email} taille="sm" /> {nomAgent(a)}</span>
                ))}
              </span>
            ) : (
              NOMS_BUREAUX[e.bureau] ?? "Toute la division"
            )}
          </dd>
        </div>
        {dossier && (
          <div>
            <dt><span className="fr-icon-folder-2-line fr-icon--sm" aria-hidden="true" /> Dossier</dt>
            <dd><a href={`#/dossiers/${dossier.id}`} onClick={onFermer}>{dossier.titre}</a></dd>
          </div>
        )}
      </dl>
      {e.description && <p className="detail-evenement__description">{e.description}</p>}
      {auteur && <p className="fr-text--xs texte-discret">Ajouté par {nomAgent(auteur)}.</p>}

      {suppression ? (
        <div className="confirmation-suppression">
          <p className="fr-mb-1w">Supprimer « {e.titre} » du calendrier ?</p>
          <ul className="fr-btns-group fr-btns-group--inline-sm">
            <li><button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setSuppression(false)}>Garder</button></li>
            <li><button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => void supprimer()}>Supprimer</button></li>
          </ul>
        </div>
      ) : (
        <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
          {modifiable && (
            <>
              <li><button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-icon-delete-bin-line fr-btn--icon-left" onClick={() => setSuppression(true)}>Supprimer</button></li>
              <li><button type="button" className="fr-btn fr-btn--secondary fr-icon-edit-line fr-btn--icon-left" onClick={onModifier}>Modifier</button></li>
            </>
          )}
          <li><button type="button" className="fr-btn fr-btn--secondary fr-icon-mail-line fr-btn--icon-left" onClick={() => setCourriel(true)}>Envoyer par courriel</button></li>
          <li><button type="button" className="fr-btn fr-icon-calendar-2-line fr-btn--icon-left" onClick={() => telechargerEvenement(e)}>Ajouter à mon agenda</button></li>
        </ul>
      )}

    </Fenetre>
  );
}

/** Création ou modification d'un événement. */
/** 0.28.3 : ce que la messagerie propose d'avance (« Planifier » depuis un sondage de dates). */
export interface EvenementPropose {
  titre?: string;
  jour?: string;
  debut?: string;
  fin?: string;
  participants?: number[];
  description?: string;
  /** 0.103.0 (§MAIL-CONTEXTE-RDV) : repris d'un courriel. */
  lieu?: string;
  visio?: string;
}

export function FenetreEvenement({
  evenement: e,
  jourPropose,
  dossierPropose,
  propose,
  onEnregistre,
  onFermer,
}: {
  evenement?: Evenement;
  jourPropose?: number;
  dossierPropose?: number;
  propose?: EvenementPropose;
  onEnregistre?: (id: number, resume: { titre: string; quand: string }) => void;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const moi = m.moi!;
  const [titre, setTitre] = useState(e?.titre ?? propose?.titre ?? "");
  const [jour, setJour] = useState(e ? versIso(e.jour) : jourPropose ? versIso(jourPropose) : propose?.jour ?? "");
  const [plusieurs, setPlusieurs] = useState(Boolean(e?.jourFin && e.jourFin > e.jour));
  const [jourFin, setJourFin] = useState(e?.jourFin ? versIso(e.jourFin) : "");
  const [entiere, setEntiere] = useState(e ? !e.heureDebut : false);
  const [debut, setDebut] = useState(e?.heureDebut ?? propose?.debut ?? "09:30");
  const [fin, setFin] = useState(e?.heureFin ?? propose?.fin ?? "10:30");
  const [lieu, setLieu] = useState(e?.lieu ?? propose?.lieu ?? "");
  const [visio, setVisio] = useState(e?.lienVisio ?? propose?.visio ?? "");
  const [bureau, setBureau] = useState(e?.bureau || "Division");
  const [participants, setParticipants] = useState<number[]>(e?.participants ?? propose?.participants ?? []);
  const [dossier, setDossier] = useState(e?.dossier ?? dossierPropose ?? 0);
  const [description, setDescription] = useState(e?.description ?? propose?.description ?? "");
  const [erreur, setErreur] = useState<unknown>(null);
  /** Saisie à corriger (message précis, sans alerte technique). */
  const [probleme, setProbleme] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const actifs = m.agents.filter((a) => a.actif).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));
  const dossiers = m.dossiers.filter((d) => !dossierClos(d) && peutVoirDetail(moi, d, m.taches)).sort((a, b) => a.titre.localeCompare(b.titre, "fr"));

  const valider = async (ev: FormEvent) => {
    ev.preventDefault();
    setProbleme("");
    const j = dateSaisieVersGrist(jour);
    const jf = plusieurs ? dateSaisieVersGrist(jourFin) : null;
    if (!titre.trim()) return setProbleme("Donnez un titre à l'événement.");
    if (j === null) return setProbleme("Indiquez le jour.");
    if (plusieurs && (jf === null || jf < j)) return setProbleme("Le dernier jour doit être après le premier.");
    if (!entiere && fin && fin <= debut && !plusieurs) return setProbleme("L'heure de fin doit être après l'heure de début.");
    const lienVisio = normaliserLienVisio(visio);
    if (lienVisio === null) return setProbleme("Le lien de visio ne ressemble pas à une adresse web : copiez-le depuis l'invitation (il commence par https://).");
    const valeurs = {
      Titre: titre.trim(),
      Jour: j,
      JourFin: plusieurs ? jf : null,
      HeureDebut: entiere ? "" : debut,
      HeureFin: entiere ? "" : fin,
      Lieu: lieu.trim(),
      LienVisio: lienVisio,
      Bureau: bureau,
      Participants: versListeGrist(participants),
      Dossier: dossier || null,
      Description: description.trim(),
    };
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const r = await m.ecrireAvecSignal([e ? ["UpdateRecord", "Evenements", e.id, valeurs] : ["AddRecord", "Evenements", null, { ...valeurs, CreeLe: quand }]]);
      const id = e?.id ?? Number(r[0]);
      // Invités : les personnes cochées, sinon le bureau concerné (ou toute la division).
      const invites = participants.length ? participants : actifs.filter((a) => bureau === "Division" || a.bureaux.includes(bureau)).map((a) => a.id);
      const nouveaux = e ? invites.filter((x) => !e.participants.includes(x)) : invites;
      const anciens = e ? invites.filter((x) => e.participants.includes(x) || !e.participants.length) : [];
      const q = quandEvenement({ jour: j, jourFin: plusieurs ? jf : null, heureDebut: valeurs.HeureDebut, heureFin: valeurs.HeureFin }) + (lienVisio && !valeurs.Lieu ? ", en visio" : "");
      await m.notifier([
        ...(nouveaux.length ? [{ destinataires: nouveaux, type: "evenement" as const, titre: "Calendrier de la division", texte: `${nomAgent(moi)} vous invite : « ${valeurs.Titre} », ${q}${valeurs.Lieu ? ` (${valeurs.Lieu})` : ""}.`, dossier: 0, lien: `#/calendrier/evenement/${id}` }] : []),
        ...(anciens.length ? [{ destinataires: anciens, type: "evenement" as const, titre: "Calendrier de la division", texte: `${nomAgent(moi)} a modifié « ${valeurs.Titre} » : ${q}${valeurs.Lieu ? ` (${valeurs.Lieu})` : ""}.`, dossier: 0, lien: `#/calendrier/evenement/${id}` }] : []),
      ]);
      onEnregistre?.(id, { titre: valeurs.Titre, quand: q });
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  };

  const basculer = (id: number) => setParticipants(participants.includes(id) ? participants.filter((x) => x !== id) : [...participants, id]);

  return (
    <Fenetre titre={e ? "Modifier l'événement" : "Nouvel événement"} onFermer={onFermer}>
      <form onSubmit={(x) => void valider(x)} noValidate>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="evt-titre">Titre<span className="fr-hint-text">Par exemple : « Réunion de division », « CTSD », « Formation Grist ».</span></label>
          <input id="evt-titre" className="fr-input" value={titre} maxLength={100} onChange={(x) => setTitre(x.target.value)} />
        </div>
        <div className="champs-ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="evt-jour">{plusieurs ? "Premier jour" : "Jour"}</label>
            <SaisieDate id="evt-jour" valeur={jour} onChange={setJour} />
          </div>
          {plusieurs && (
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="evt-jour-fin">Dernier jour</label>
              <SaisieDate id="evt-jour-fin" valeur={jourFin} min={jour || undefined} onChange={setJourFin} />
            </div>
          )}
        </div>
        <div className="cases-ligne">
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="evt-plusieurs" checked={plusieurs} onChange={(x) => setPlusieurs(x.target.checked)} />
            <label className="fr-label" htmlFor="evt-plusieurs">Sur plusieurs jours</label>
          </div>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="evt-entiere" checked={entiere} onChange={(x) => setEntiere(x.target.checked)} />
            <label className="fr-label" htmlFor="evt-entiere">Journée entière</label>
          </div>
        </div>
        {!entiere && (
          <div className="champs-ligne">
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="evt-debut">Début</label>
              <input id="evt-debut" className="fr-input" type="time" step={300} value={debut} onChange={(x) => setDebut(x.target.value)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="evt-fin">Fin <span className="fr-hint-text">facultative</span></label>
              <input id="evt-fin" className="fr-input" type="time" step={300} value={fin} onChange={(x) => setFin(x.target.value)} />
            </div>
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="evt-lieu">Lieu <span className="fr-hint-text">facultatif</span></label>
          <input id="evt-lieu" className="fr-input" value={lieu} maxLength={100} placeholder="Salle de réunion, bureau du DASEN…" onChange={(x) => setLieu(x.target.value)} />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="evt-visio">
            Lien de visioconférence <span className="fr-hint-text">Facultatif. Collez le lien de la réunion (Visio, Teams…) : un bouton « Rejoindre » apparaîtra.</span>
          </label>
          <input id="evt-visio" className="fr-input" type="url" inputMode="url" value={visio} placeholder="https://visio.numerique.gouv.fr/…" onChange={(x) => setVisio(x.target.value)} />
          {!visio && (
            <p className="fr-text--xs fr-mt-1v fr-mb-0">
              <a className="fr-link fr-link--sm" href={ADRESSE_VISIO} target="_blank" rel="noopener noreferrer" title="Visio, La Suite numérique (nouvelle fenêtre)">Créer une salle sur Visio</a>, puis collez son lien ici.
            </p>
          )}
        </div>
        <fieldset className="fr-fieldset">
          <legend className="fr-fieldset__legend fr-text--regular">Pour qui ?</legend>
          <div className="fr-fieldset__element">
            <div className="fr-select-group">
              <label className="fr-label fr-sr-only" htmlFor="evt-bureau">Bureau concerné</label>
              <select id="evt-bureau" className="fr-select" value={bureau} onChange={(x) => setBureau(x.target.value)}>
                {BUREAUX_PILOTES.map((b) => <option key={b} value={b}>{NOMS_BUREAUX[b]}</option>)}
              </select>
            </div>
          </div>
          <div className="fr-fieldset__element">
            <p className="fr-text--sm fr-mb-1w">Ou seulement certaines personnes :</p>
            <div className="choix-personnes">
              {actifs.map((a) => (
                <button key={a.id} type="button" className="choix-personnes__personne" aria-pressed={participants.includes(a.id)} onClick={() => basculer(a.id)}>
                  <Avatar nom={nomAgent(a)} email={a.email} taille="sm" /> {nomAgent(a)}
                </button>
              ))}
            </div>
            <p className="fr-hint-text fr-mt-1w">
              {participants.length
                ? `Invités : ${enumeration(participants.map((id) => nomAgent(m.agents.find((a) => a.id === id))))}. Ils seront prévenus.`
                : `Personne n'est coché : ${bureau === "Division" ? "toute la division" : `le bureau ${bureau}`} sera prévenu.`}
            </p>
          </div>
        </fieldset>
        {dossiers.length > 0 && (
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="evt-dossier">Dossier lié <span className="fr-hint-text">facultatif</span></label>
            <select id="evt-dossier" className="fr-select" value={dossier} onChange={(x) => setDossier(Number(x.target.value))}>
              <option value={0}>Aucun</option>
              {dossiers.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
            </select>
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="evt-description">Précisions <span className="fr-hint-text">facultatives (ordre du jour, documents à prévoir…)</span></label>
          <ZoneCorrigee profil="message" id="evt-description" className="fr-input" rows={3} valeur={description} onValeur={setDescription} />
        </div>
        {probleme && <p className="fr-error-text" role="alert">{probleme}</p>}
        {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
        <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn" disabled={envoi}>{e ? "Enregistrer" : "Ajouter au calendrier"}</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}
