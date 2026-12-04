/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAISIE-TEXTE — Un texte modifiable sur place : un clic, on écrit, Entrée enregistre, Échap annule.
 *
 * §SAISIE-CONFLIT — Depuis la version 0.18.1, le champ surveille les modifications venues d'ailleurs
 * pendant qu'on écrit (Grist les pousse en direct). Si la valeur change sous nos doigts, on ne
 * l'écrase plus en silence, comme le voulait la règle « le dernier qui enregistre gagne » : les deux
 * versions s'affichent, et l'on choisit. Le cas est rare, mais c'est précisément quand il arrive
 * qu'il faut qu'il soit clair.
 */
import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { Profil } from "../lib/redaction";
import { ZoneCorrigee } from "./Correcteur";

interface Props {
  valeur: string;
  onEnregistrer: (v: string) => void;
  libelle: string;
  multiligne?: boolean;
  placeholder?: string;
  className?: string;
  desactive?: boolean;
  obligatoire?: boolean;
  /** Lot 18 : le correcteur, avec son profil (« message », « document »…) ; absent : pas de correction (noms propres). */
  correction?: Profil;
}

/**
 * Texte modifiable sur place : un clic pour modifier, Entrée (ou clic ailleurs) pour enregistrer,
 * Échap pour annuler. Aucun bouton « Enregistrer » à chercher.
 */
export function ChampTexte({ valeur, onEnregistrer, libelle, multiligne = false, placeholder, className = "", desactive = false, obligatoire = false, correction }: Props) {
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState(valeur);
  const champ = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // La valeur telle qu'elle était quand on a commencé à écrire.
  const [depart, setDepart] = useState(valeur);
  const conflit = edition && valeur.trim() !== depart.trim() && brouillon.trim() !== valeur.trim() ? valeur : null;

  useEffect(() => {
    if (!edition) setBrouillon(valeur);
  }, [valeur, edition]);
  useEffect(() => {
    if (edition) {
      setDepart(valeur);
      champ.current?.focus();
    }
  }, [edition]); // eslint-disable-line react-hooks/exhaustive-deps

  const valider = () => {
    // Un conflit se tranche par les boutons, jamais par un simple clic ailleurs.
    if (conflit !== null) return;
    setEdition(false);
    const propre = brouillon.trim();
    if (obligatoire && !propre) return setBrouillon(valeur);
    if (propre !== valeur.trim()) onEnregistrer(propre);
  };
  const touche = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setBrouillon(valeur);
      setEdition(false);
    } else if (e.key === "Enter" && (!multiligne || e.ctrlKey)) {
      e.preventDefault();
      valider();
    }
  };

  if (desactive) return <span className={className}>{valeur || <span className="texte-discret">{placeholder}</span>}</span>;

  if (!edition) {
    return (
      <button type="button" className={`champ-texte ${className}`} onClick={() => setEdition(true)} title={`Modifier : ${libelle}`}>
        {valeur ? <span className={multiligne ? "champ-texte__multi" : ""}>{valeur}</span> : <span className="texte-discret">{placeholder}</span>}
        <span className="champ-texte__crayon fr-icon-edit-line fr-icon--sm" aria-hidden="true" />
      </button>
    );
  }
  const saisie = (
    <ZoneCorrigee
      champRef={champ}
      multiligne={multiligne}
      profil={correction ?? null}
      className="fr-input"
      aria-label={libelle}
      valeur={brouillon}
      rows={multiligne ? 4 : undefined}
      onValeur={setBrouillon}
      onBlur={valider}
      onKeyDown={touche}
      placeholder={placeholder}
    />
  );
  if (conflit === null) return saisie;
  const garder = (v: string) => {
    setEdition(false);
    setDepart(valeur);
    if (v.trim() !== valeur.trim()) onEnregistrer(v.trim());
    else setBrouillon(valeur);
  };
  return (
    <span className="conflit-saisie">
      {saisie}
      <span className="conflit-saisie__carte" role="alert">
        <span className="conflit-saisie__titre"><span className="fr-icon-git-merge-line fr-icon--sm" aria-hidden="true" /> Ce champ vient d'être modifié ailleurs pendant que vous écriviez.</span>
        <span className="conflit-saisie__versions">
          <span><span className="conflit-saisie__qui">L'autre version</span> {conflit || <em>vide</em>}</span>
          <span><span className="conflit-saisie__qui">La vôtre</span> {brouillon || <em>vide</em>}</span>
        </span>
        <span className="conflit-saisie__boutons">
          <button type="button" className="fr-btn fr-btn--sm" onMouseDown={(e) => e.preventDefault()} onClick={() => garder(brouillon)}>Garder la mienne</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onMouseDown={(e) => e.preventDefault()} onClick={() => garder(conflit)}>Prendre l'autre</button>
        </span>
      </span>
    </span>
  );
}
