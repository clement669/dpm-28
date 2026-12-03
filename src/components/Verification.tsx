/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DIAGNOSTIC-CARTE — Une carte de vérification du Diagnostic : titre, statut coloré, explication, action.
 */
import { ReactNode } from "react";

export type Statut = "attente" | "bloque" | "ok" | "attention" | "erreur";

export interface EtatVerification {
  statut: Statut;
  message: string;
}

const ICONES: Record<Statut, string> = {
  attente: "fr-icon-time-line",
  bloque: "fr-icon-subtract-line",
  ok: "fr-icon-checkbox-circle-fill",
  attention: "fr-icon-error-warning-fill",
  erreur: "fr-icon-close-circle-fill",
};

const LIBELLES: Record<Statut, string> = {
  attente: "En cours",
  bloque: "Non vérifié",
  ok: "Réussi",
  attention: "À regarder",
  erreur: "Échec",
};

/** Une carte de vérification : titre, statut coloré, explication et éventuelle action. */
export function Verification({ titre, etat, children }: { titre: string; etat: EtatVerification; children?: ReactNode }) {
  return (
    <article className={`verif verif--${etat.statut}`}>
      <div className="verif__tete">
        <span className={`verif__icone ${ICONES[etat.statut]}`} aria-hidden="true" />
        <h3 className="verif__titre">{titre}</h3>
        <span className="verif__statut">{LIBELLES[etat.statut]}</span>
      </div>
      <p className="verif__message">{etat.message}</p>
      {children}
    </article>
  );
}
