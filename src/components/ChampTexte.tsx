/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAISIE-TEXTE — Un texte modifiable sur place : un clic, on écrit, Entrée enregistre, Échap annule.
 */
import { KeyboardEvent, useEffect, useRef, useState } from "react";

interface Props {
  valeur: string;
  onEnregistrer: (v: string) => void;
  libelle: string;
  multiligne?: boolean;
  placeholder?: string;
  className?: string;
  desactive?: boolean;
  obligatoire?: boolean;
}

/**
 * Texte modifiable sur place : un clic pour modifier, Entrée (ou clic ailleurs) pour enregistrer,
 * Échap pour annuler. Aucun bouton « Enregistrer » à chercher.
 */
export function ChampTexte({ valeur, onEnregistrer, libelle, multiligne = false, placeholder, className = "", desactive = false, obligatoire = false }: Props) {
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState(valeur);
  const champ = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!edition) setBrouillon(valeur);
  }, [valeur, edition]);
  useEffect(() => {
    if (edition) champ.current?.focus();
  }, [edition]);

  const valider = () => {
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
  return multiligne ? (
    <textarea ref={champ} className="fr-input" aria-label={libelle} value={brouillon} rows={4} onChange={(e) => setBrouillon(e.target.value)} onBlur={valider} onKeyDown={touche} placeholder={placeholder} />
  ) : (
    <input ref={champ} className="fr-input" aria-label={libelle} value={brouillon} onChange={(e) => setBrouillon(e.target.value)} onBlur={valider} onKeyDown={touche} placeholder={placeholder} />
  );
}
