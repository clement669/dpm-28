/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-MAJ — Les mises à jour du logiciel, côté interface (§POSTE-PILOTAGE-MAJ pour le programme).
 *
 * Deux endroits : un bandeau discret en bas de l'outil quand une nouvelle version existe (vérifiée une
 * fois, peu après le démarrage), et une section des réglages du poste pour vérifier à la demande.
 * L'installation ne part jamais seule : c'est l'agent qui clique sur « Mettre à jour ».
 */
import { useCallback, useEffect, useState } from "react";
import { majInstaller, majVerifier, versionLogiciel } from "./pont";

type Etat =
  | { phase: "repos" }
  | { phase: "recherche" }
  | { phase: "a-jour" }
  | { phase: "disponible"; version: string; notes: string }
  | { phase: "installation"; version: string }
  | { phase: "erreur"; message: string };

function useMiseAJour() {
  const [etat, setEtat] = useState<Etat>({ phase: "repos" });
  const verifier = useCallback(async () => {
    setEtat({ phase: "recherche" });
    try {
      const n = await majVerifier();
      setEtat(n ? { phase: "disponible", ...n } : { phase: "a-jour" });
    } catch (e) {
      setEtat({ phase: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  const installer = useCallback(async (version: string) => {
    setEtat({ phase: "installation", version });
    try {
      await majInstaller();
    } catch (e) {
      setEtat({ phase: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  return { etat, verifier, installer };
}

/** Le délai avant la vérification au démarrage : l'outil se charge d'abord. */
const DELAI_DEMARRAGE_MS = 20000;

/** Le bandeau « Nouvelle version », en bas de l'outil. Ne dit rien si tout est à jour ou injoignable. */
export function BandeauMiseAJour() {
  const { etat, verifier, installer } = useMiseAJour();
  const [ferme, setFerme] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => void verifier(), DELAI_DEMARRAGE_MS);
    return () => window.clearTimeout(t);
  }, [verifier]);
  if (ferme || (etat.phase !== "disponible" && etat.phase !== "installation" && !(etat.phase === "erreur" && etat.message.startsWith("La mise à jour")))) return null;
  return (
    <div className={`poste-bandeau fr-alert fr-alert--sm ${etat.phase === "erreur" ? "fr-alert--error" : "fr-alert--info"}`} role="status">
      {etat.phase === "disponible" && (
        <>
          <p>La version {etat.version} de Pilotage DPM pour Windows est disponible.</p>
          <button type="button" className="fr-btn fr-btn--sm" onClick={() => void installer(etat.version)}>Mettre à jour</button>
        </>
      )}
      {etat.phase === "installation" && <p>Installation de la version {etat.version}… Le logiciel va redémarrer.</p>}
      {etat.phase === "erreur" && <p>{etat.message}</p>}
      {etat.phase !== "installation" && (
        <button type="button" className="fr-btn--close fr-btn" title="Plus tard" onClick={() => setFerme(true)}>Plus tard</button>
      )}
    </div>
  );
}

/** La section « Mises à jour » des réglages du poste. */
export function SectionMiseAJour() {
  const { etat, verifier, installer } = useMiseAJour();
  const [version, setVersion] = useState("");
  useEffect(() => {
    versionLogiciel().then(setVersion, () => setVersion(""));
  }, []);
  return (
    <section className="bloc" aria-live="polite">
      <h2 className="bloc__titre"><span className="fr-icon-refresh-line" aria-hidden="true" /> Mises à jour</h2>
      <p className="fr-mb-1w">
        Logiciel {version ? `version ${version}` : ""} · interface {__VERSION__}.
      </p>
      {etat.phase === "recherche" && <p className="texte-discret">Recherche d'une nouvelle version…</p>}
      {etat.phase === "a-jour" && <p className="fr-valid-text fr-mt-0">C'est la dernière version.</p>}
      {etat.phase === "disponible" && <p>La version <strong>{etat.version}</strong> est disponible.{etat.notes ? ` ${etat.notes}` : ""}</p>}
      {etat.phase === "installation" && <p>Installation de la version {etat.version}… Le logiciel va redémarrer.</p>}
      {etat.phase === "erreur" && <p className="fr-error-text fr-mt-0">{etat.message}</p>}
      <div className="poste-actions fr-mt-1w">
        {etat.phase === "disponible" ? (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-download-line" onClick={() => void installer(etat.version)}>Mettre à jour</button>
        ) : (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={etat.phase === "recherche" || etat.phase === "installation"} onClick={() => void verifier()}>
            Rechercher une mise à jour
          </button>
        )}
      </div>
    </section>
  );
}
