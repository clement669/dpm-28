/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-MAJ — Les mises à jour du logiciel, côté interface (§POSTE-PILOTAGE-MAJ pour le programme).
 *
 * Trois endroits : un bandeau discret en bas de l'outil quand une nouvelle version existe (vérifiée une
 * fois, peu après le démarrage), un bouton rond dans l'en-tête pour vérifier à la demande (le bandeau
 * donne alors la réponse, même « à jour »), et une section des réglages du poste.
 * L'installation ne part jamais seule : c'est l'agent qui clique sur « Mettre à jour ».
 */
import { useCallback, useEffect, useState } from "react";
import { ecouter, majInstaller, majVerifier, versionLogiciel } from "./pont";

/** 0.9.1 : la version en cours d'installation, retenue pour le dire au redémarrage (§POSTE-MAJ-FAITE). */
const CLE_INSTALLEE = "dpm-poste-maj-installee";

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
  const installer = useCallback(async (version: string, notes = "") => {
    setEtat({ phase: "installation", version });
    try {
      localStorage.setItem(CLE_INSTALLEE, JSON.stringify({ version, notes }));
    } catch {
      /* tant pis : pas de note au redémarrage */
    }
    try {
      await majInstaller();
    } catch (e) {
      setEtat({ phase: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  return { etat, verifier, installer };
}

const mo = (octets: number) => (octets / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/**
 * §POSTE-ECRAN-MAJ — 0.9.1 : l'écran d'installation d'une mise à jour, aux couleurs de l'outil, à la
 * place de la fenêtre grise de l'installeur Windows (qui tourne désormais sans fenêtre). Trois temps :
 * téléchargement (barre et mégaoctets), vérification de la signature, installation et redémarrage.
 */
function EcranInstallation({ version }: { version: string }) {
  const [recu, setRecu] = useState<[number, number | null] | null>(null);
  const [installe, setInstalle] = useState(false);
  useEffect(() => {
    const fins = [ecouter<[number, number | null]>("maj-progression", setRecu), ecouter<null>("maj-installation", () => setInstalle(true))];
    return () => void Promise.all(fins).then((f) => f.forEach((x) => x()));
  }, []);
  const part = recu && recu[1] ? Math.min(100, Math.round((recu[0] / recu[1]) * 100)) : null;
  const etape = installe ? "Installation… Pilotage DPM va redémarrer de lui-même." : part === 100 ? "Vérification de la signature…" : recu ? `Téléchargement : ${mo(recu[0])}${recu[1] ? ` sur ${mo(recu[1])}` : ""} Mo` : "Préparation du téléchargement…";
  return (
    <div className="maj-ecran" role="dialog" aria-modal="true" aria-labelledby="maj-ecran-titre">
      <div className="maj-ecran__carte">
        <span className="maj-ecran__icone fr-icon-refresh-line" aria-hidden="true" />
        <h2 id="maj-ecran-titre" className="fr-h5 fr-mb-1w">Mise à jour de Pilotage DPM</h2>
        <p className="texte-discret fr-mb-3w">Version {version}</p>
        <div
          className={`maj-ecran__barre ${part === null || installe ? "maj-ecran__barre--continue" : ""}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={installe ? 100 : (part ?? undefined)}
          aria-label="Avancement de la mise à jour"
        >
          <span style={{ width: `${installe ? 100 : (part ?? 0)}%` }} />
        </div>
        <p className="maj-ecran__etape fr-mt-2w fr-mb-0" aria-live="polite">{etape}</p>
        <p className="fr-text--xs texte-discret fr-mt-3w fr-mb-0">Vos données sont dans Grist : rien n'est perdu pendant la mise à jour.</p>
      </div>
    </div>
  );
}

/** §POSTE-MAJ-FAITE — 0.9.1 : au redémarrage, « Pilotage DPM est à jour », avec les nouveautés. */
function useMajFaite(version: string) {
  const [faite, setFaite] = useState<{ version: string; notes: string } | null>(null);
  useEffect(() => {
    if (!version) return;
    try {
      const v = JSON.parse(localStorage.getItem(CLE_INSTALLEE) ?? "null") as { version: string; notes: string } | null;
      localStorage.removeItem(CLE_INSTALLEE);
      if (v?.version === version) setFaite(v);
    } catch {
      /* rien à dire */
    }
  }, [version]);
  return [faite, () => setFaite(null)] as const;
}

/** Le délai avant la vérification au démarrage : l'outil se charge d'abord. */
const DELAI_DEMARRAGE_MS = 20000;

/** Le bouton de l'en-tête prévient le bandeau par cet événement (§POSTE-BOUTON-MAJ). */
const DEMANDE = "dpm-poste-maj-demandee";

/**
 * §POSTE-BOUTON-MAJ — Le bouton rond de l'en-tête : « Rechercher une mise à jour ». La réponse arrive
 * dans le bandeau du bas : « à jour », « disponible » (avec « Mettre à jour ») ou l'erreur.
 */
export function BoutonMiseAJour() {
  return (
    <button
      type="button"
      className="rond fr-icon-refresh-line"
      title="Rechercher une mise à jour du logiciel"
      aria-label="Rechercher une mise à jour du logiciel"
      onClick={() => window.dispatchEvent(new Event(DEMANDE))}
    />
  );
}

/** Le délai pendant lequel « C'est la dernière version » reste affiché après une recherche demandée. */
const DUREE_A_JOUR_MS = 6000;

/**
 * Le bandeau « Nouvelle version », en bas de l'outil. Après la vérification du démarrage, il ne dit rien
 * si tout est à jour ou injoignable ; après une recherche demandée (bouton de l'en-tête), il répond toujours.
 */
export function BandeauMiseAJour() {
  const { etat, verifier, installer } = useMiseAJour();
  const [ferme, setFerme] = useState(false);
  const [demande, setDemande] = useState(false);
  const [version, setVersion] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => void verifier(), DELAI_DEMARRAGE_MS);
    const surDemande = () => {
      setFerme(false);
      setDemande(true);
      void verifier();
    };
    window.addEventListener(DEMANDE, surDemande);
    versionLogiciel().then(setVersion, () => setVersion(""));
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(DEMANDE, surDemande);
    };
  }, [verifier]);
  useEffect(() => {
    if (!demande || etat.phase !== "a-jour") return;
    const t = window.setTimeout(() => setDemande(false), DUREE_A_JOUR_MS);
    return () => window.clearTimeout(t);
  }, [demande, etat]);
  const [faite, oublierFaite] = useMajFaite(version);
  if (etat.phase === "installation") return <EcranInstallation version={etat.version} />;
  if (faite && etat.phase !== "disponible") {
    return (
      <div className="poste-bandeau fr-alert fr-alert--sm fr-alert--success" role="status">
        <p>
          <strong>Pilotage DPM est à jour : version {faite.version}.</strong>
          {faite.notes && <span className="maj-notes"> {faite.notes}</span>}
        </p>
        <button type="button" className="fr-btn--close fr-btn" title="Fermer" onClick={oublierFaite}>Fermer</button>
      </div>
    );
  }
  const visible =
    etat.phase === "disponible" ||
    (etat.phase === "erreur" && (demande || etat.message.startsWith("La mise à jour"))) ||
    (demande && (etat.phase === "recherche" || etat.phase === "a-jour"));
  if (ferme || !visible) return null;
  return (
    <div className={`poste-bandeau fr-alert fr-alert--sm ${etat.phase === "erreur" ? "fr-alert--error" : etat.phase === "a-jour" ? "fr-alert--success" : "fr-alert--info"}`} role="status">
      {etat.phase === "recherche" && <p>Recherche d'une nouvelle version…</p>}
      {etat.phase === "a-jour" && <p>Pilotage DPM pour Windows est à jour{version ? ` (version ${version})` : ""}.</p>}
      {etat.phase === "disponible" && (
        <>
          <p>La version {etat.version} de Pilotage DPM pour Windows est disponible.</p>
          <button type="button" className="fr-btn fr-btn--sm" onClick={() => void installer(etat.version, etat.notes)}>Mettre à jour</button>
        </>
      )}
      {etat.phase === "erreur" && <p>{etat.message}</p>}
      {etat.phase !== "recherche" && (
        <button type="button" className="fr-btn--close fr-btn" title={etat.phase === "disponible" ? "Plus tard" : "Fermer"} onClick={() => setFerme(true)}>{etat.phase === "disponible" ? "Plus tard" : "Fermer"}</button>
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
      {etat.phase === "installation" && <EcranInstallation version={etat.version} />}
      {etat.phase === "erreur" && <p className="fr-error-text fr-mt-0">{etat.message}</p>}
      <div className="poste-actions fr-mt-1w">
        {etat.phase === "disponible" ? (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-download-line" onClick={() => void installer(etat.version, etat.notes)}>Mettre à jour</button>
        ) : (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={etat.phase === "recherche" || etat.phase === "installation"} onClick={() => void verifier()}>
            Rechercher une mise à jour
          </button>
        )}
      </div>
    </section>
  );
}
