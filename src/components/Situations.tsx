/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SITUATIONS-PASTILLES — Les situations d'une tâche ou d'un dossier, en pastilles cumulables.
 */
import { FormEvent, ReactNode, useCallback, useMemo, useState } from "react";
import { NouvelleSituation, useMagasin } from "../donnees/magasin";
import { Dossier, Situation } from "../donnees/modele";
import { useDifferes } from "../hooks/useDifferes";
import { nomAgent, trouverAgent } from "../lib/agents";
import { horodatage } from "../lib/dates";
import { ciblePropose, DEFS_SITUATIONS, defSituation, depuis, interlocuteursConnus, libelleSituation, peutLever, situationsActives } from "../lib/situations";
import { MessageErreur } from "./Erreur";
import { Fenetre } from "./Fenetre";
import { CercleAnnulation } from "./SelecteurAvancement";

const ACTIVE = "active";
const LEVEE = "levee";

interface Props {
  dossier: Dossier;
  /** 0 : situations du dossier lui-même. */
  tache?: number;
  titreObjet: string;
  modifiable: boolean;
  /** Masque le bouton d'ajout (tâche terminée…). */
  sansAjout?: boolean;
  compact?: boolean;
}

/**
 * Situations d'une tâche ou d'un dossier, sous forme de pastilles cumulables. Ajouter ou lever une
 * situation suit la règle des 3 secondes : un cercle se vide, un clic dessus annule sans trace.
 */
export function ListeSituations({ dossier: d, tache = 0, titreObjet, modifiable, sansAjout, compact }: Props) {
  const m = useMagasin();
  const [ouverte, setOuverte] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const actives = situationsActives(m.situations, d.id, tache);

  const valider = useCallback(
    (cle: string, a: { cible: string; depuis: number }) => {
      const [genre, id] = cle.split(":");
      const echec = (e: unknown) => setErreur(e ?? "Erreur inconnue");
      if (genre === "ajout") void m.ajouterSituation(JSON.parse(a.cible) as NouvelleSituation, a.depuis).catch(echec);
      if (genre === "fin") {
        const s = m.situations.find((x) => x.id === Number(id));
        if (s) void m.leverSituation(s, a.depuis).catch(echec);
      }
    },
    [m],
  );
  const { attentes, demanderChangement, annuler } = useDifferes(valider);
  const ajouts = Object.entries(attentes).filter(([cle]) => cle.startsWith(`ajout:${d.id}:${tache}:`));

  const ajouter = (n: NouvelleSituation) => {
    setOuverte(false);
    demanderChangement(`ajout:${d.id}:${tache}:${Date.now()}`, "", JSON.stringify(n));
  };

  if (!actives.length && !ajouts.length && (!modifiable || sansAjout)) return null;

  return (
    <div className={`situations ${compact ? "situations--compact" : ""}`}>
      {actives.map((s) => {
        const cle = `fin:${s.id}`;
        const attente = attentes[cle];
        return (
          <PastilleSituation
            key={s.id}
            situation={s}
            enLevee={Boolean(attente)}
            onLever={peutLever(s, m.moi, modifiable) ? () => demanderChangement(cle, ACTIVE, LEVEE) : undefined}
          >
            {attente && <CercleAnnulation attente={attente} onAnnuler={() => annuler(cle)} libelle="Annuler : garder cette situation" />}
          </PastilleSituation>
        );
      })}
      {ajouts.map(([cle, attente]) => {
        const n = JSON.parse(attente.cible) as NouvelleSituation;
        const provisoire: Situation = { id: 0, dossier: n.dossier, tache: n.tache, type: n.type, debut: Math.floor(attente.depuis / 1000), fin: null, aupresAgent: n.aupresAgent, aupresExterne: n.aupresExterne, demande: n.demande, creePar: m.session.email, cloturePar: "" };
        return (
          <PastilleSituation key={cle} situation={provisoire} provisoire>
            <CercleAnnulation attente={attente} onAnnuler={() => annuler(cle)} libelle={`Annuler l'ajout de « ${n.type} »`} />
          </PastilleSituation>
        );
      })}
      {modifiable && !sansAjout && (
        <button
          type="button"
          className={`situations__ajout ${compact ? "situations__ajout--compact" : ""}`}
          title="Ajouter une situation (à envoyer, en attente de signature…)"
          aria-label={`Ajouter une situation à « ${titreObjet} »`}
          onClick={() => setOuverte(true)}
        >
          <span className="fr-icon-add-line fr-icon--sm" aria-hidden="true" />
          {!compact && (actives.length || ajouts.length ? "Situation" : "Ajouter une situation")}
        </button>
      )}
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      {ouverte && <FenetreSituation dossier={d} tache={tache} titreObjet={titreObjet} onAjouter={ajouter} onFermer={() => setOuverte(false)} />}
    </div>
  );
}

export function PastilleSituation({ situation: s, provisoire, enLevee, onLever, children }: { situation: Situation; provisoire?: boolean; enLevee?: boolean; onLever?: () => void; children?: ReactNode }) {
  const m = useMagasin();
  const def = defSituation(s.type);
  const auteur = nomAgent(trouverAgent(m.agents, s.creePar));
  const aupres = def.cible === "agent" ? nomAgent(m.agents.find((a) => a.id === s.aupresAgent)) : def.cible === "externe" ? s.aupresExterne : "";
  const infobulle = [libelleSituation(s, m.agents), s.demande && `« ${s.demande} »`, !provisoire && `Ajoutée ${auteur ? `par ${auteur} ` : ""}le ${horodatage(s.debut)}`].filter(Boolean).join("\n");
  return (
    <span className={`situation situation--${def.famille} ${provisoire ? "situation--provisoire" : ""} ${enLevee ? "situation--levee" : ""}`} title={infobulle}>
      <span className={`${def.icone} fr-icon--sm`} aria-hidden="true" />
      <span className="situation__texte">
        {def.court}
        {aupres && <span className="situation__aupres"> · {aupres}</span>}
      </span>
      {!provisoire && <span className="situation__depuis">{depuis(s.debut).replace("depuis ", "").replace(" jours", " j").replace(" jour", " j")}</span>}
      {onLever && !enLevee && (
        <button type="button" className="situation__lever" title={def.action ? `${def.action} (terminer cette situation)` : "Terminer cette situation"} aria-label={`Terminer : ${libelleSituation(s, m.agents)}`} onClick={onLever}>
          <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" />
        </button>
      )}
      {children}
    </span>
  );
}

function FenetreSituation({ dossier: d, tache, titreObjet, onAjouter, onFermer }: { dossier: Dossier; tache: number; titreObjet: string; onAjouter: (n: NouvelleSituation) => void; onFermer: () => void }) {
  const m = useMagasin();
  const [type, setType] = useState("");
  const [agent, setAgent] = useState(0);
  const [externe, setExterne] = useState("");
  const [demande, setDemande] = useState("");
  const def = type ? defSituation(type) : undefined;
  const connus = useMemo(() => interlocuteursConnus(m.situations), [m.situations]);
  const personnes = m.agents.filter((a) => a.actif && a.id !== m.moi?.id).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));

  const choisir = (t: string) => {
    setType(t);
    setAgent(ciblePropose(t, d, m.agents, m.moi)?.id ?? 0);
  };
  const complet = def && (def.cible !== "agent" || agent > 0) && (def.cible !== "externe" || externe.trim()) && (type !== "Demande à un collègue" || demande.trim());

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!complet) return;
    onAjouter({ dossier: d.id, tache, type, aupresAgent: def!.cible === "agent" ? agent : 0, aupresExterne: def!.cible === "externe" ? externe.trim() : "", demande: demande.trim() });
  }

  return (
    <Fenetre titre="Ajouter une situation" onFermer={onFermer}>
      <p className="fr-text--sm texte-discret fr-mb-2w">Pour « {titreObjet} ». Plusieurs situations peuvent être actives en même temps.</p>
      <form onSubmit={envoyer}>
        <div className="choix-situations" role="radiogroup" aria-label="Situation">
          {DEFS_SITUATIONS.map((s) => (
            <button key={s.type} type="button" role="radio" aria-checked={type === s.type} className={`choix-situation situation--${s.famille}`} onClick={() => choisir(s.type)}>
              <span className={`${s.icone}`} aria-hidden="true" />
              <span>
                <span className="choix-situation__titre">{s.type}</span>
                <span className="choix-situation__aide">{s.aide}</span>
              </span>
            </button>
          ))}
        </div>

        {def?.cible === "agent" && (
          <div className="fr-select-group fr-mt-2w">
            <label className="fr-label" htmlFor="s-agent">
              {type === "En attente de signature" ? "Signataire" : type === "En attente de validation" ? "Qui valide ?" : "Quel collègue ?"}
            </label>
            <select id="s-agent" className="fr-select" value={agent || ""} onChange={(e) => setAgent(Number(e.target.value))}>
              <option value="">Choisir…</option>
              {personnes.map((a) => (
                <option key={a.id} value={a.id}>{nomAgent(a)}</option>
              ))}
            </select>
          </div>
        )}
        {def?.cible === "externe" && (
          <div className="fr-input-group fr-mt-2w">
            <label className="fr-label" htmlFor="s-externe">
              Auprès de qui ?<span className="fr-hint-text">Mairie, rectorat, établissement, autre service…</span>
            </label>
            <input id="s-externe" className="fr-input" list="s-externes" value={externe} onChange={(e) => setExterne(e.target.value)} autoComplete="off" />
            <datalist id="s-externes">
              {connus.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        )}
        {def && (
          <div className="fr-input-group fr-mt-2w">
            <label className="fr-label" htmlFor="s-demande">
              {type === "Demande à un collègue" ? "Que lui demandez-vous ?" : "Précision (facultatif)"}
            </label>
            <input id="s-demande" className="fr-input" value={demande} onChange={(e) => setDemande(e.target.value)} placeholder={type === "Demande à un collègue" ? "Ex. : relire la note avant vendredi" : ""} />
          </div>
        )}
        {def?.cible === "agent" && agent > 0 && <p className="fr-text--sm texte-discret fr-mt-1w">La demande apparaîtra dans « À faire pour moi » de {nomAgent(m.agents.find((a) => a.id === agent))}, avec une notification.</p>}

        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={!complet}>Ajouter</button>
        </div>
      </form>
    </Fenetre>
  );
}
