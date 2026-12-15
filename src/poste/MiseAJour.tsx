/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-MAJ — Les mises à jour du logiciel, côté interface (§POSTE-PILOTAGE-MAJ pour le programme).
 *
 * Trois endroits : un toast en bas à droite quand une nouvelle version existe (recherche au démarrage,
 * puis toutes les 4 heures ; §POSTE-TOAST-MAJ), un bouton rond dans l'en-tête pour chercher à la
 * demande (le toast répond alors toujours, même « à jour »), et une section des réglages du poste.
 * L'installation ne part jamais seule : c'est l'agent qui clique sur « Mettre à jour ».
 */
import { CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import journal from "../../CHANGELOG.md?raw";
import { Ligne } from "../components/Markdown";
import { comparerVersions, lireJournal, pointsLisibles, VersionPubliee } from "../lib/feuilleDeRoute";
import { ecouter, majInstaller, majVerifier, reglerMenuMaj, versionLogiciel } from "./pont";
import { nomOutil } from "../lib/marque";

/** 0.9.1 : la version en cours d'installation, retenue pour le dire au redémarrage (§POSTE-MAJ-FAITE). */
const CLE_INSTALLEE = "dpm-poste-maj-installee";

type Etat =
  | { phase: "repos" }
  | { phase: "recherche" }
  | { phase: "a-jour" }
  | { phase: "disponible"; version: string; notes: string }
  | { phase: "installation"; version: string }
  | { phase: "erreur"; message: string };

/* ------------------------------------------------------------------------------------------------
 * §POSTE-MAJ-ETAT — 0.55.0 : un seul état partagé (toast, bouton de l'en-tête, réglages), pour que
 * la recherche automatique, celle du bouton et celle des réglages se répondent.
 * --------------------------------------------------------------------------------------------- */

interface Instantane {
  etat: Etat;
  /** La dernière recherche a été demandée (bouton, réglages) : la réponse s'affiche toujours. */
  demande: boolean;
  /** Change à chaque recherche : le toast se rouvre. */
  tour: number;
}

let instantane: Instantane = { etat: { phase: "repos" }, demande: false, tour: 0 };
const abonnes = new Set<() => void>();
const publier = (x: Partial<Instantane>) => {
  instantane = { ...instantane, ...x };
  abonnes.forEach((f) => f());
};
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};

export async function verifierMaj(demande = false) {
  const { phase } = instantane.etat;
  if (phase === "installation") return;
  if (phase === "recherche") {
    if (demande) publier({ demande: true, tour: instantane.tour + 1 });
    return;
  }
  publier({ etat: { phase: "recherche" }, demande, tour: instantane.tour + 1 });
  try {
    const n = await majVerifier();
    publier({ etat: n ? { phase: "disponible", ...n } : { phase: "a-jour" } });
  } catch (e) {
    publier({ etat: { phase: "erreur", message: e instanceof Error ? e.message : String(e) } });
  }
}

export async function installerMaj(version: string, notes = "") {
  publier({ etat: { phase: "installation", version } });
  try {
    localStorage.setItem(CLE_INSTALLEE, JSON.stringify({ version, notes, avant: __VERSION__ }));
  } catch {
    /* tant pis : pas de note au redémarrage */
  }
  try {
    await majInstaller();
  } catch (e) {
    publier({ etat: { phase: "erreur", message: e instanceof Error ? e.message : String(e) } });
  }
}

const useMaj = () => useSyncExternalStore(abonner, () => instantane);

function useMiseAJour() {
  const { etat } = useMaj();
  return { etat, verifier: useCallback(() => verifierMaj(true), []), installer: installerMaj };
}

/**
 * §POSTE-MAJ-NOUVEAUTES — Les nouveautés à montrer : les versions du journal (CHANGELOG) plus récentes
 * que l'interface de ce poste. La publication glisse le haut du journal dans les notes de la version
 * (latest.json) ; une ancienne note sans journal ne donne rien.
 */
export function nouveautes(notes: string, depuis: string, jusqua?: string): VersionPubliee[] {
  return lireJournal(notes)
    .filter((v) => comparerVersions(v.numero, depuis) > 0 && (!jusqua || comparerVersions(v.numero, jusqua) <= 0))
    .map((v) => ({ ...v, points: pointsLisibles(v, false) }))
    .filter((v) => v.points.length);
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
  const [faite, setFaite] = useState<{ version: string; notes: string; avant?: string } | null>(null);
  useEffect(() => {
    if (!version) return;
    try {
      const v = JSON.parse(localStorage.getItem(CLE_INSTALLEE) ?? "null") as { version: string; notes: string; avant?: string } | null;
      localStorage.removeItem(CLE_INSTALLEE);
      if (v?.version === version) setFaite(v);
    } catch {
      /* rien à dire */
    }
  }, [version]);
  return [faite, () => setFaite(null)] as const;
}

/** La recherche au démarrage attend que l'outil soit chargé, puis revient toutes les 4 heures. */
const DELAI_DEMARRAGE_MS = 8000;
const INTERVALLE_MS = 4 * 3600 * 1000;

/** Combien de temps chaque toast reste affiché (la souris ou le clavier dessus le retiennent). */
const DUREES: Record<string, number> = { "a-jour": 4000, erreur: 8000, disponible: 12000, faite: 9000 };

const titres = (v: VersionPubliee[]) => {
  const t = v.map((x) => x.titre).slice(0, 2).join(" ; ") + (v.length > 2 ? "…" : "");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Le geste réduit : Windows › Accessibilité › Effets d'animation désactivés. */
const sansAnimation = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * §POSTE-BOUTON-MAJ — Le bouton rond de l'en-tête : « Rechercher une mise à jour ». La réponse arrive
 * dans le toast, même « à jour ». 0.55.0 : un point bleu dit qu'une nouvelle version attend.
 */
export function BoutonMiseAJour() {
  const { etat } = useMaj();
  const attend = etat.phase === "disponible";
  const titre = attend ? `Nouvelle version ${etat.version} disponible` : "Rechercher une mise à jour du logiciel";
  return (
    <button
      type="button"
      className={`rond fr-icon-refresh-line${etat.phase === "recherche" ? " rond--tourne" : ""}${attend ? " rond--signal" : ""}`}
      title={titre}
      aria-label={titre}
      onClick={() => void verifierMaj(true)}
    />
  );
}

type Toast =
  | { genre: "recherche" | "a-jour" | "erreur" | "disponible"; etat: Etat }
  | { genre: "faite"; version: string; nouvelles: VersionPubliee[] };

/**
 * §POSTE-TOAST-MAJ — 0.55.0 : le toast des mises à jour, en haut à droite (0.55.2). Il entre en glissant, se
 * retire de lui-même (un filet montre le temps qui reste, la souris le suspend), et « Voir les
 * nouveautés » le déploie en fenêtre (§POSTE-NOUVEAUTES). La recherche automatique ne parle que s'il y
 * a du nouveau ; celle du bouton répond toujours.
 */
export function BandeauMiseAJour() {
  const { etat, demande, tour } = useMaj();
  const [version, setVersion] = useState("");
  const [ferme, setFerme] = useState(-1);
  const [sortie, setSortie] = useState(false);
  const [ouvert, setOuvert] = useState<DOMRect | null>(null);
  const [retenu, setRetenu] = useState(false);
  const ecartee = useRef("");
  const boite = useRef<HTMLDivElement>(null);
  // 0.55.2 : en haut à droite, juste sous l'en-tête (et son bouton de mise à jour), loin de la bulle du tchat.
  const [haut, setHaut] = useState<number | null>(null);
  useLayoutEffect(() => {
    const b = document.querySelector(".barre")?.getBoundingClientRect().bottom;
    setHaut(b ? Math.round(b) + 8 : null);
  }, [tour]);

  useEffect(() => {
    const t = window.setTimeout(() => void verifierMaj(false), DELAI_DEMARRAGE_MS);
    const i = window.setInterval(() => void verifierMaj(false), INTERVALLE_MS);
    versionLogiciel().then(setVersion, () => setVersion(""));
    // Le menu de l'icône près de l'horloge : « Rechercher… », « Mettre à jour vers… » (§POSTE-MENU-MAJ).
    const fin = ecouter<string>("poste-menu-maj", (quoi) => {
      const e = instantane.etat;
      if (quoi === "installer" && e.phase === "disponible") void installerMaj(e.version, e.notes);
      else void verifierMaj(true);
    });
    return () => {
      window.clearTimeout(t);
      window.clearInterval(i);
      void fin.then((f) => f());
    };
  }, []);
  const attente = etat.phase === "disponible" ? etat.version : null;
  useEffect(() => {
    reglerMenuMaj(attente).catch(() => undefined);
  }, [attente]);
  useEffect(() => {
    setSortie(false);
    setFerme(-1);
  }, [tour]);

  const [faite, oublierFaite] = useMajFaite(version);
  // Une version installée depuis un logiciel d'avant la 0.10.10 n'a pas noté d'où elle partait : les 3 dernières.
  const nouvellesFaites = faite ? nouveautes(journal, faite.avant ?? "0", __VERSION__).slice(0, faite.avant ? 12 : 3) : [];

  let toast: Toast | null = null;
  if (etat.phase === "disponible" && (demande || ecartee.current !== etat.version)) toast = { genre: "disponible", etat };
  else if (faite) toast = { genre: "faite", version: faite.version, nouvelles: nouvellesFaites };
  else if (demande && (etat.phase === "recherche" || etat.phase === "a-jour" || etat.phase === "erreur")) toast = { genre: etat.phase, etat };
  else if (etat.phase === "erreur" && etat.message.startsWith("La mise à jour")) toast = { genre: "erreur", etat };

  const fermer = useCallback(() => {
    if (sortie) return;
    const fin = () => {
      setSortie(false);
      setFerme(tour);
      if (etat.phase === "disponible") ecartee.current = etat.version;
      oublierFaite();
    };
    if (sansAnimation()) return fin();
    setSortie(true);
    window.setTimeout(fin, 220);
  }, [sortie, tour, etat, oublierFaite]);

  // Le temps qui reste, suspendu tant que la souris ou le clavier est sur le toast.
  const duree = toast && !ouvert ? DUREES[toast.genre] : undefined;
  const reste = useRef(0);
  useEffect(() => {
    reste.current = duree ?? 0;
  }, [duree, tour]);
  useEffect(() => {
    if (!duree || retenu || ferme === tour) return;
    const depart = Date.now();
    const t = window.setTimeout(fermer, reste.current);
    return () => {
      window.clearTimeout(t);
      reste.current = Math.max(800, reste.current - (Date.now() - depart));
    };
  }, [duree, retenu, ferme, tour, fermer]);

  if (etat.phase === "installation") return <EcranInstallation version={etat.version} />;
  if (!toast || ferme === tour) return null;

  const notesDispo = toast.genre === "disponible" && toast.etat.phase === "disponible" ? nouveautes(toast.etat.notes, __VERSION__) : [];
  const nouvelles = toast.genre === "faite" ? toast.nouvelles : notesDispo;
  const ton = toast.genre === "erreur" ? "erreur" : toast.genre === "a-jour" || toast.genre === "faite" ? "succes" : "info";
  const icone = toast.genre === "erreur" ? "fr-icon-error-warning-line" : toast.genre === "a-jour" ? "fr-icon-check-line" : toast.genre === "faite" ? "fr-icon-sparkling-2-line" : toast.genre === "disponible" ? "fr-icon-download-line" : "fr-icon-refresh-line";
  const installer = () => toast?.genre === "disponible" && toast.etat.phase === "disponible" && void installerMaj(toast.etat.version, toast.etat.notes);

  return (
    <>
      <div
        ref={boite}
        className={`maj-toast maj-toast--${ton}${sortie ? " maj-toast--sortie" : ""}${ouvert ? " maj-toast--deploye" : ""}`}
        role="status"
        aria-live="polite"
        style={haut !== null ? { top: haut } : undefined}
        onMouseEnter={() => setRetenu(true)}
        onMouseLeave={() => setRetenu(false)}
        onFocus={() => setRetenu(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setRetenu(false)}
      >
        <span className={`maj-toast__icone ${icone}${toast.genre === "recherche" ? " maj-toast__icone--tourne" : ""}`} aria-hidden="true" />
        <div className="maj-toast__corps">
          {toast.genre === "recherche" && <p className="maj-toast__titre">Recherche d'une nouvelle version…</p>}
          {toast.genre === "a-jour" && (
            <>
              <p className="maj-toast__titre">{nomOutil()} est à jour</p>
              {version && <p className="maj-toast__texte">Version {version}, la dernière publiée.</p>}
            </>
          )}
          {toast.genre === "erreur" && toast.etat.phase === "erreur" && (
            <>
              <p className="maj-toast__titre">La recherche n'a pas abouti</p>
              <p className="maj-toast__texte">{toast.etat.message}</p>
            </>
          )}
          {toast.genre === "disponible" && toast.etat.phase === "disponible" && (
            <>
              <p className="maj-toast__titre">Nouvelle version {toast.etat.version}</p>
              <p className="maj-toast__texte">{notesDispo.length ? titres(notesDispo) : "Prête à être installée, en une minute environ."}</p>
            </>
          )}
          {toast.genre === "faite" && (
            <>
              <p className="maj-toast__titre">Mise à jour faite : version {toast.version}</p>
              <p className="maj-toast__texte">{nouvelles.length ? titres(nouvelles) : `${nomOutil()} a redémarré dans sa nouvelle version.`}</p>
            </>
          )}
          {(toast.genre === "disponible" || nouvelles.length > 0) && (
            <div className="maj-toast__actions">
              {toast.genre === "disponible" && <button type="button" className="maj-toast__bouton maj-toast__bouton--plein" onClick={installer}>Mettre à jour</button>}
              {nouvelles.length > 0 && (
                <button type="button" className="maj-toast__bouton" onClick={() => setOuvert(boite.current?.getBoundingClientRect() ?? null)}>
                  Voir les nouveautés
                </button>
              )}
            </div>
          )}
        </div>
        {toast.genre !== "recherche" && (
          <button type="button" className="maj-toast__fermer fr-icon-close-line" title={toast.genre === "disponible" ? "Plus tard" : "Fermer"} aria-label={toast.genre === "disponible" ? "Plus tard" : "Fermer"} onClick={fermer} />
        )}
        {duree && <span key={tour} className={`maj-toast__temps${retenu ? " maj-toast__temps--retenu" : ""}`} style={{ "--duree": `${duree}ms` } as CSSProperties} aria-hidden="true" />}
      </div>
      {ouvert && (
        <FenetreNouveautes
          origine={ouvert}
          titre={toast.genre === "faite" ? `Version ${toast.version} installée` : toast.etat.phase === "disponible" ? `Version ${toast.etat.version}` : ""}
          versions={nouvelles}
          onInstaller={toast.genre === "disponible" ? installer : undefined}
          onFermer={() => {
            setOuvert(null);
            fermer();
          }}
        />
      )}
    </>
  );
}

/**
 * §POSTE-NOUVEAUTES — 0.55.0 : le toast déployé en fenêtre. La carte part de la place et de la taille
 * du toast et s'agrandit jusqu'au centre (une seule transformation, fluide) ; son contenu apparaît
 * ensuite. Sans animation si Windows le demande.
 */
function FenetreNouveautes({ origine, titre, versions, onInstaller, onFermer }: { origine: DOMRect; titre: string; versions: VersionPubliee[]; onInstaller?: () => void; onFermer: () => void }) {
  const carte = useRef<HTMLDivElement>(null);
  const fond = useRef<HTMLDivElement>(null);
  const [fin, setFin] = useState(false);

  useLayoutEffect(() => {
    const c = carte.current;
    if (!c) return;
    c.focus();
    if (sansAnimation()) return;
    const r = c.getBoundingClientRect();
    const dx = origine.left + origine.width / 2 - (r.left + r.width / 2);
    const dy = origine.top + origine.height / 2 - (r.top + r.height / 2);
    c.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${origine.width / r.width}, ${origine.height / r.height})`, opacity: 0.85 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 460, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    fond.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
  }, [origine]);

  const fermer = useCallback(() => {
    if (fin) return;
    if (sansAnimation()) return onFermer();
    setFin(true);
    carte.current?.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(12px) scale(0.96)", opacity: 0 }], { duration: 200, easing: "ease-in", fill: "forwards" });
    fond.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
    window.setTimeout(onFermer, 190);
  }, [fin, onFermer]);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [fermer]);

  return (
    <div className="maj-nouveautes" role="presentation">
      <div ref={fond} className="maj-nouveautes__fond" onClick={fermer} />
      <div ref={carte} className="maj-nouveautes__carte" role="dialog" aria-modal="true" aria-labelledby="maj-nouveautes-titre" tabIndex={-1}>
        <header className="maj-nouveautes__tete">
          <span className="maj-nouveautes__icone fr-icon-sparkling-2-line" aria-hidden="true" />
          <div>
            <h2 id="maj-nouveautes-titre" className="maj-nouveautes__titre">Les nouveautés</h2>
            {titre && <p className="maj-nouveautes__sous-titre">Pilotage DPM pour Windows · {titre}</p>}
          </div>
          <button type="button" className="maj-toast__fermer fr-icon-close-line" title="Fermer" aria-label="Fermer" onClick={fermer} />
        </header>
        <div className="maj-nouveautes__contenu">
          {versions.map((v, i) => (
            <section key={v.numero} className="maj-nouveautes__version" style={{ "--rang": i } as CSSProperties}>
              <h3 className="maj-nouveautes__version-titre">{v.titre.charAt(0).toUpperCase() + v.titre.slice(1)}</h3>
              <p className="maj-nouveautes__version-meta">Version {v.numero}{v.date ? ` · ${v.date}` : ""}</p>
              <ul>
                {v.points.map((p, k) => (
                  <li key={k}><Ligne texte={p.split("\n")[0]} /></li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <footer className="maj-nouveautes__pied">
          {onInstaller ? (
            <>
              <button type="button" className="fr-btn fr-btn--secondary" onClick={fermer}>Plus tard</button>
              <button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" onClick={onInstaller}>Mettre à jour maintenant</button>
            </>
          ) : (
            <button type="button" className="fr-btn" onClick={fermer}>C'est noté</button>
          )}
        </footer>
      </div>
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
