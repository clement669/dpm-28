import { FormEvent, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { estEncadrant, nomAgent } from "../lib/agents";
import { agentsAffectables, bureauxPilotesPossibles } from "../lib/droits";
import { TYPES_DOSSIER } from "../lib/referentiels";
import { aller } from "../navigation";
import { Fenetre } from "./Fenetre";

interface Props {
  onFermer: () => void;
  /** Responsable proposé (création depuis la fiche d'un agent dans Pilotage). */
  responsableParDefaut?: number;
}

/** Création d'un dossier. L'encadrement peut le confier directement à un agent. */
export function NouveauDossier({ onFermer, responsableParDefaut }: Props) {
  const m = useMagasin();
  const moi = m.moi!;
  const bureaux = bureauxPilotesPossibles(moi);
  const personne = m.agents.find((a) => a.id === responsableParDefaut);
  const bureauInitial = (personne && bureaux.find((b) => personne.bureaux.includes(b))) || bureaux[0];
  const [bureau, setBureau] = useState(bureauInitial);
  const [type, setType] = useState("Ponctuel");
  const affectables = agentsAffectables(moi, bureau, m.agents);
  const [responsable, setResponsable] = useState(responsableParDefaut ?? moi.id);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const responsableValide = affectables.some((a) => a.id === responsable) ? responsable : moi.id;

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
      onFermer();
      aller({ page: "dossier", id });
    } catch (err) {
      setErreur(`La création a échoué : ${err instanceof Error ? err.message : String(err)}`);
      setOccupe(false);
    }
  }

  return (
    <Fenetre titre={personne && personne.id !== moi.id ? `Nouveau dossier pour ${nomAgent(personne)}` : "Nouveau dossier"} onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="titre">Titre</label>
          <input className="fr-input" id="titre" name="titre" required placeholder="Ex. : Carte scolaire 2027" />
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
            <input className="fr-input" type="date" id="echeance" name="echeance" />
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="description">
            Description <span className="fr-hint-text">Facultative : contexte, commanditaire, liens utiles…</span>
          </label>
          <textarea className="fr-input" id="description" name="description" rows={3} />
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
