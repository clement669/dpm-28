/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MISE-A-JOUR-BANDEAU — Le bandeau discret « Une nouvelle version est disponible ».
 *
 * Vérifié à l'ouverture, tous les quarts d'heure, et quand l'application revient au premier plan
 * (l'application installée sur iPhone a la mémoire longue).
 */
import { useEffect, useState } from "react";
import { estPlusRecente, lireVersionEnLigne, rechargerWidget, VersionEnLigne } from "../lib/miseAJour";

const INTERVALLE_MS = 15 * 60 * 1000;

/**
 * Bandeau discret quand une nouvelle version est en ligne. Vérifié à l'ouverture, tous les quarts
 * d'heure, et quand l'application revient au premier plan (cas de l'app installée sur iOS).
 */
export function BandeauMiseAJour() {
  const [nouvelle, setNouvelle] = useState<VersionEnLigne | null>(null);

  useEffect(() => {
    const verifier = () =>
      void lireVersionEnLigne().then((v) => {
        if (estPlusRecente(v, __COMMIT__)) setNouvelle(v);
      });
    verifier();
    const minuteur = window.setInterval(verifier, INTERVALLE_MS);
    const auRetour = () => document.visibilityState === "visible" && verifier();
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      window.clearInterval(minuteur);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, []);

  if (!nouvelle) return null;
  return (
    <div className="bandeau-maj" role="status">
      <span className="fr-icon-refresh-line" aria-hidden="true" />
      <span>Une nouvelle version de l'outil est disponible ({nouvelle.version}).</span>
      <button type="button" className="fr-btn fr-btn--sm" onClick={() => void rechargerWidget()}>
        Mettre à jour
      </button>
    </div>
  );
}
