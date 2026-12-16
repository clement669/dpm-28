/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAISIE-DATE — Un champ de date qui n'enregistre qu'une date plausible.
 *
 * Une date tapée au clavier passe par « 0002 », « 0020 »… avant d'arriver à « 2026 » : on attend
 * qu'elle ait l'air vraisemblable pour l'enregistrer, sans quoi le journal se remplirait de dates
 * de l'Antiquité.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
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
export function ChampDate({ valeur, onEnregistrer, libelle, desactive = false, id, affichage }: {
  valeur: number | null;
  onEnregistrer: (v: number | null) => void;
  libelle: string;
  desactive?: boolean;
  id?: string;
  /**
   * §SAISIE-DATE-PASTILLE — 0.87.0 : au lieu du champ, ce qui montre déjà la date (une pastille
   * d'échéance, ou rien pour une simple icône). Un clic ouvre le calendrier ; la date n'est plus écrite
   * deux fois sur la ligne. Sans `affichage`, le champ classique.
   */
  affichage?: ReactNode;
}) {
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

  const champ = useRef<HTMLInputElement>(null);
  if (affichage !== undefined) {
    const ouvrir = () => {
      const c = champ.current;
      if (!c) return;
      // showPicker existe dans Chromium (donc WebView2) et Safari récents ; à défaut, le focus suffit.
      try { c.showPicker(); } catch { c.focus(); }
    };
    if (desactive) return <>{affichage}</>;
    return (
      <span className="champ-date-pastille">
        <button type="button" className="champ-date-pastille__bouton" title="Changer la date" aria-label={`${libelle} : ${saisie ? "changer la date" : "fixer une date"}`} onClick={ouvrir}>
          {affichage ?? null}
          <span className={`fr-icon-calendar-line fr-icon--sm champ-date-pastille__icone${affichage ? " champ-date-pastille__icone--discrete" : ""}`} aria-hidden="true" />
          {!affichage && !saisie && <span className="champ-date-pastille__vide">Fixer une date</span>}
        </button>
        <input
          ref={champ}
          type="date"
          className="champ-date-pastille__champ"
          tabIndex={-1}
          aria-hidden="true"
          value={saisie}
          onChange={(e) => {
            // Le calendrier ne donne que des dates complètes : on enregistre tout de suite.
            setSaisie(e.target.value);
            enregistrer(e.target.value);
          }}
        />
      </span>
    );
  }

  return (
    <input
      ref={champ}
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
