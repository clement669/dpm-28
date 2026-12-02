import { useEffect, useRef, useState } from "react";
import { dateGristVersSaisie, dateSaisieVersGrist } from "../donnees/valeurs";

/** Une date saisie au clavier passe par « 0002 », « 0020 »… : on n'enregistre qu'une date plausible. */
function plausible(saisie: string): boolean {
  if (!saisie) return true; // effacement
  const annee = Number(saisie.slice(0, 4));
  return annee >= 2000 && annee <= 2100;
}

/**
 * Champ date enregistré automatiquement : à la sortie du champ, ou une seconde après la dernière
 * modification si la date est plausible (choix dans le calendrier).
 */
export function ChampDate({ valeur, onEnregistrer, libelle, desactive = false, id }: { valeur: number | null; onEnregistrer: (v: number | null) => void; libelle: string; desactive?: boolean; id?: string }) {
  const [saisie, setSaisie] = useState(dateGristVersSaisie(valeur));
  const minuteur = useRef<number | undefined>(undefined);
  const enregistree = useRef(dateGristVersSaisie(valeur));

  useEffect(() => {
    const d = dateGristVersSaisie(valeur);
    enregistree.current = d;
    setSaisie(d);
  }, [valeur]);
  useEffect(() => () => window.clearTimeout(minuteur.current), []);

  const enregistrer = (s: string) => {
    window.clearTimeout(minuteur.current);
    if (s === enregistree.current || !plausible(s)) return;
    enregistree.current = s;
    onEnregistrer(dateSaisieVersGrist(s));
  };

  return (
    <input
      id={id}
      type="date"
      className="fr-input fr-input--sm"
      aria-label={id ? undefined : libelle}
      disabled={desactive}
      value={saisie}
      onChange={(e) => {
        const s = e.target.value;
        setSaisie(s);
        window.clearTimeout(minuteur.current);
        if (plausible(s)) minuteur.current = window.setTimeout(() => enregistrer(s), 1000);
      }}
      onBlur={() => enregistrer(saisie)}
    />
  );
}
