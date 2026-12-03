/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-INDICATEUR-RESEAU — Le petit indicateur « Hors ligne — 3 modifications en attente », en bas à gauche.
 */
import { useEffect, useRef, useState } from "react";
import { transport } from "../donnees/transport";
import { EtatReseau } from "../donnees/transportResilient";

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Suivi de l'état du réseau (hook) : hors ligne, modifications en attente, envoi. */
export function useReseau(): EtatReseau {
  const [etat, setEtat] = useState<EtatReseau>(() => transport.etatActuel());
  useEffect(() => transport.ecouter(setEtat), []);
  return etat;
}

/**
 * Indicateur discret, en bas à gauche : rien quand tout va bien ; « Hors ligne — 3 modifications
 * en attente » pendant une coupure ; « Tout est enregistré » au retour, quelques secondes.
 */
export function IndicateurReseau() {
  const e = useReseau();
  const [retour, setRetour] = useState(false);
  const avant = useRef(e);
  useEffect(() => {
    const p = avant.current;
    avant.current = e;
    if ((p.attente > 0 || p.phase !== "en ligne") && e.phase === "en ligne" && e.attente === 0) {
      setRetour(true);
      const t = window.setTimeout(() => setRetour(false), 4000);
      return () => window.clearTimeout(t);
    }
  }, [e]);

  if (e.rejets.length) {
    return (
      <div className="indicateur-reseau indicateur-reseau--rejet" role="alert">
        <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" />
        <span>
          {pluriel(e.rejets.length, "modification")} faite{e.rejets.length > 1 ? "s" : ""} hors ligne n'{e.rejets.length > 1 ? "ont" : "a"} pas pu être enregistrée{e.rejets.length > 1 ? "s" : ""} (l'élément a sans doute été modifié ou supprimé entre-temps) : {e.rejets.join(" ; ")}.
        </span>
        <button type="button" className="bouton-icone fr-icon-close-line" aria-label="J'ai compris" title="J'ai compris" onClick={() => transport.oublierRejets()} />
      </div>
    );
  }
  if (e.phase === "hors ligne") {
    return (
      <div className="indicateur-reseau indicateur-reseau--hors-ligne" role="status">
        <span className="fr-icon-cloud-off-line fr-icon--sm" aria-hidden="true" />
        <span>
          <strong>Hors ligne</strong> — {e.attente ? `${pluriel(e.attente, "modification")} en attente, gardée${e.attente > 1 ? "s" : ""} sur ce poste.` : "vous pouvez continuer : vos modifications seront gardées sur ce poste."}
        </span>
      </div>
    );
  }
  if (e.phase === "envoi" || e.attente > 0) {
    return (
      <div className="indicateur-reseau" role="status">
        <span className="fr-icon-refresh-line fr-icon--sm indicateur-reseau__tourne" aria-hidden="true" />
        <span>Réseau retrouvé : envoi de {pluriel(e.attente, "modification")}…</span>
      </div>
    );
  }
  if (retour) {
    return (
      <div className="indicateur-reseau indicateur-reseau--ok" role="status">
        <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" />
        <span>Tout est enregistré.</span>
      </div>
    );
  }
  return null;
}
