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
import { ReactNode, useRef, useState } from "react";
import { dateGristVersSaisie, dateSaisieVersGrist } from "../donnees/valeurs";
import { CalendrierDate, SaisieDate, useContexteJours } from "./SaisieDate";

/** Une date saisie au clavier passe par « 0002 », « 0020 »… : on n'enregistre qu'une date plausible. */
function plausible(saisie: string): boolean {
  if (!saisie) return true; // effacement
  const annee = Number(saisie.slice(0, 4));
  return annee >= 2000 && annee <= 2100;
}

/**
 * Champ date enregistré automatiquement dès qu'une date est comprise (0.90.0 : par le champ à la
 * française, §SAISIE-DATE-CHAMP, qui ne rend que des dates complètes).
 */
export function ChampDate({ valeur, onEnregistrer, libelle, desactive = false, id, affichage, agent }: {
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
  /** La personne concernée (le responsable d'une tâche) : ses absences apparaissent dans le calendrier. */
  agent?: number;
}) {
  const saisie = dateGristVersSaisie(valeur);
  const enregistrer = (s: string) => {
    if (s === saisie || !plausible(s)) return;
    onEnregistrer(dateSaisieVersGrist(s));
  };

  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const ctx = useContexteJours(agent);
  if (affichage !== undefined) {
    if (desactive) return <>{affichage}</>;
    return (
      <span className="champ-date-pastille">
        <button
          ref={bouton}
          type="button"
          className="champ-date-pastille__bouton"
          title="Changer la date"
          aria-label={`${libelle} : ${saisie ? "changer la date" : "fixer une date"}`}
          aria-haspopup="dialog"
          aria-expanded={!!ancre}
          onClick={() => setAncre(ancre ? null : bouton.current)}
        >
          {affichage ?? null}
          <span className={`fr-icon-calendar-line fr-icon--sm champ-date-pastille__icone${affichage ? " champ-date-pastille__icone--discrete" : ""}`} aria-hidden="true" />
          {!affichage && !saisie && <span className="champ-date-pastille__vide">Fixer une date</span>}
        </button>
        {ancre && (
          <CalendrierDate
            ancre={ancre}
            titre={libelle}
            valeur={saisie}
            ctx={ctx}
            onChoisir={(iso) => {
              enregistrer(iso);
              setAncre(null);
              requestAnimationFrame(() => bouton.current?.focus());
            }}
            onFermer={() => setAncre(null)}
          />
        )}
      </span>
    );
  }

  return <SaisieDate id={id} libelle={libelle} valeur={saisie} desactive={desactive} petit agent={agent} onChange={enregistrer} />;
}
