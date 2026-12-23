/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-NOUVEAU — La création d'un dossier ; l'encadrement peut le confier d'emblée à quelqu'un.
 */
import { lireIci } from "../lib/ici";
import type { Repere } from "../lib/reperes";
import { useReperes } from "../hooks/useReperes";
import { FormEvent, useState } from "react";
import { ZoneCorrigee } from "./Correcteur";
import { useMagasin } from "../donnees/magasin";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { estEncadrant, nomAgent } from "../lib/agents";
import { agentsAffectables, bureauxPilotesPossibles } from "../lib/droits";
import { TYPES_DOSSIER } from "../lib/referentiels";
import { aller } from "../navigation";
import { Fenetre } from "./Fenetre";
import { AssistantEdition } from "./Editions";
import { Modele } from "../donnees/modele";
import { peutCreerDepuis } from "../lib/modeles";
import { SaisieDate } from "./SaisieDate";

interface Props {
  onFermer: () => void;
  /** Responsable proposé (création depuis la fiche d'un agent dans Pilotage). */
  responsableParDefaut?: number;
  /** Lot L : un établissement ou une commune à ranger d'emblée dans le contexte du dossier. */
  avec?: Repere;
  /** 0.103.0 : un titre déjà connu (l'objet d'un courriel, §MAIL-CONTEXTE). */
  titre?: string;
  /** 0.103.0 : le dossier créé ; sans ce rappel, on l'ouvre. */
  onCree?: (id: number) => void;
}

/**
 * §DOSSIERS-NOUVEAU-DEPUIS — Lot L : ce que l'on regardait en ouvrant « Nouveau dossier » (une fiche de
 * l'annuaire, une commune de la carte) est proposé pour le contexte du nouveau dossier, case cochée.
 */
function origine(): Repere | null {
  try {
    const r = lireIci();
    return r.type === "fiche" || r.type === "commune" ? r : null;
  } catch {
    return null;
  }
}

/** Création d'un dossier. L'encadrement peut le confier directement à un agent. */
export function NouveauDossier({ onFermer, responsableParDefaut, avec, titre, onCree }: Props) {
  const m = useMagasin();
  const reperes = useReperes();
  const [depuis] = useState(() => avec ?? (m.parametres.suggestions ? origine() : null));
  const [rangerDepuis, setRangerDepuis] = useState(true);
  const moi = m.moi!;
  const bureaux = bureauxPilotesPossibles(moi);
  const personne = m.agents.find((a) => a.id === responsableParDefaut);
  const bureauInitial = (personne && bureaux.find((b) => personne.bureaux.includes(b))) || bureaux[0];
  const [bureau, setBureau] = useState(bureauInitial);
  const [type, setType] = useState("Ponctuel");
  const affectables = agentsAffectables(moi, bureau, m.agents);
  const [responsable, setResponsable] = useState(responsableParDefaut ?? moi.id);
  const [echeance, setEcheance] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [description, setDescription] = useState("");
  const responsableValide = affectables.some((a) => a.id === responsable) ? responsable : moi.id;
  // Lot 12 : partir d'un modèle (dossiers annuels).
  const modeles = m.modeles.filter((x) => peutCreerDepuis(moi, x.bureauPilote)).sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  const [modele, setModele] = useState<Modele | null>(null);
  if (modele) return <AssistantEdition source={{ type: "modele", modele }} onFermer={onFermer} />;

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const titre = String(f.get("titre") ?? "").trim();
    if (!titre) return setErreur("Donnez un titre au dossier.");
    setOccupe(true);
    try {
      const id = await m.creer(
        "Dossiers",
        {
          Titre: titre,
          Description: String(f.get("description") ?? "").trim(),
          Type: type,
          BureauPilote: bureau,
          Responsable: responsableValide,
          Echeance: type === "Permanent" ? null : dateSaisieVersGrist(String(f.get("echeance") ?? "")),
          Avancement: "À faire",
          Archive: false,
        },
        titre,
      );
      if (depuis && rangerDepuis) await reperes.placer(depuis, { dossier: id }).catch(() => undefined);
      onFermer();
      if (onCree) onCree(id);
      else aller({ page: "dossier", id });
    } catch (err) {
      setErreur(`La création a échoué : ${err instanceof Error ? err.message : String(err)}`);
      setOccupe(false);
    }
  }

  return (
    <Fenetre titre={personne && personne.id !== moi.id ? `Nouveau dossier pour ${nomAgent(personne)}` : "Nouveau dossier"} onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        {depuis && (
          <div className="fr-checkbox-group fr-checkbox-group--sm nouveau-depuis">
            <input type="checkbox" id="nouveau-depuis" checked={rangerDepuis} onChange={(e) => setRangerDepuis(e.target.checked)} />
            <label className="fr-label" htmlFor="nouveau-depuis">
              <span><span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Ranger « {depuis.titre} » dans le contexte du dossier</span>
              <span className="fr-hint-text">{depuis.type === "fiche" ? "L'établissement" : "La commune"} que vous regardiez ; décochez si ce n'est pas le sujet.</span>
            </label>
          </div>
        )}
        {modeles.length > 0 && !responsableParDefaut && (
          <div className="depuis-modele">
            <p className="fr-text--sm fr-mb-1w"><span className="fr-icon-stack-line fr-icon--sm" aria-hidden="true" /> Un dossier qui revient chaque année ? Partez d'un modèle :</p>
            <ul className="fr-tags-group">
              {modeles.map((x) => (
                <li key={x.id}><button type="button" className="fr-tag" onClick={() => setModele(x)}>{x.titre}</button></li>
              ))}
            </ul>
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="titre">Titre</label>
          <input className="fr-input" id="titre" name="titre" required defaultValue={titre} placeholder={depuis ? `Ex. : Travaux · ${depuis.titre}` : "Ex. : Carte scolaire 2027"} />
        </div>
        <div className="formulaire__ligne">
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="bureau">
              Bureau pilote
              <span className="fr-hint-text">Il décide qui encadre le dossier</span>
            </label>
            <select className="fr-select" id="bureau" value={bureau} onChange={(e) => setBureau(e.target.value)}>
              {bureaux.map((b) => (
                <option key={b} value={b}>{b === "Division" ? "Division" : `Bureau ${b}`}</option>
              ))}
            </select>
          </div>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="type">
              Type
              <span className="fr-hint-text">Ponctuel, annuel ou permanent</span>
            </label>
            <select className="fr-select" id="type" value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES_DOSSIER.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        {estEncadrant(moi) && affectables.length > 1 && (
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="responsable">Responsable</label>
            <select className="fr-select" id="responsable" value={responsableValide} onChange={(e) => setResponsable(Number(e.target.value))}>
              {affectables.map((a) => (
                <option key={a.id} value={a.id}>{a.id === moi.id ? `${nomAgent(a)} (moi)` : nomAgent(a)}</option>
              ))}
            </select>
          </div>
        )}
        {type !== "Permanent" && (
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="echeance">
              Échéance <span className="fr-hint-text">Facultative</span>
            </label>
            <SaisieDate id="echeance" name="echeance" valeur={echeance} onChange={setEcheance} agent={responsable} />
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="description">
            Description <span className="fr-hint-text">Facultative : contexte, commanditaire, liens utiles…</span>
          </label>
          <ZoneCorrigee profil="document" className="fr-input" id="description" name="description" rows={3} valeur={description} onValeur={setDescription} />
        </div>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={occupe}>{occupe ? "Création…" : "Créer le dossier"}</button>
        </div>
      </form>
    </Fenetre>
  );
}
