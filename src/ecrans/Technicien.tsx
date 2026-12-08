/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-PAGE — L'espace technicien : retours, erreurs, usage, archives, export, sauvegarde et « en tant que ».
 *
 * Réservé à l'administrateur de l'outil. Les opérations lourdes (archivage, restauration) exigent
 * une sauvegarde et une confirmation explicite, et laissent une trace au journal : principe 13 de
 * la charte. Ne les rendez jamais plus faciles qu'elles ne le sont.
 */
import { DepuisIdee, FenetreEtape } from "../components/FenetreEtape";
import { CSSProperties, useCallback, useEffect, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { ouvrirConsole } from "../components/Console";
import { MessageErreur } from "../components/Erreur";
import { Markdown } from "../components/Markdown";
import { PanneauLateral } from "../components/PanneauLateral";
import { useMagasin } from "../donnees/magasin";
import { Dossier, Jalon, Message, Situation, Tache, versDossier, versEntreeHistorique, versJalon, versMessage, versSituation, versTache } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { useHistorique } from "../hooks/useHistorique";
import { estAdministrateur, libelleRole, nomAgent, trouverAgent } from "../lib/agents";
import { texte } from "../lib/colonnes";
import { aujourdhui, dateCourte, horodatage } from "../lib/dates";
import { datesDeCloture, libelleAnneeScolaire } from "../lib/indicateurs";
import { analyser } from "../lib/markdown";
import { jourIso } from "../lib/moments";
import { STATUTS_RETOUR } from "../lib/referentiels";
import { actionsArchivage, contenuArchive, ContenuArchive, dossiersArchivables, lireArchive, restaurer, Tables } from "../technique/archives";
import { anneesConnues, feuillesExport, nomFichierExport } from "../technique/export";
import { actionsRegroupement, carteDeChaleur, LigneUsage, lireHeures, totauxParOperation } from "../technique/usage";
import { classeur, telecharger } from "../technique/xlsx";
import { CLE_SAUVEGARDE, CLE_SAUVEGARDE_PAR } from "../lib/sauvegarde";
import { ZoneCorrigee } from "../components/Correcteur";

const ONGLETS = [
  { id: "apercu", titre: "Aperçu", icone: "fr-icon-pulse-line" },
  { id: "retours", titre: "Retours", icone: "fr-icon-feedback-line" },
  { id: "erreurs", titre: "Erreurs", icone: "fr-icon-bug-line" },
  { id: "usage", titre: "Usage", icone: "fr-icon-fire-line" },
  { id: "archives", titre: "Archives", icone: "fr-icon-archive-line" },
  { id: "export", titre: "Export", icone: "fr-icon-file-download-line" },
  { id: "en-tant-que", titre: "En tant que", icone: "fr-icon-eye-line" },
] as const;

/** Trace d'une opération d'administration dans le journal (table Historique). */
function trace(commande: string, detail: string): unknown[] {
  return ["AddRecord", "Historique", null, { TableCible: "Technicien", Ligne: 0, Champ: commande, Avant: "", Apres: detail, Quand: Math.floor(Date.now() / 1000) }];
}

/**
 * Espace technicien (administrateur de l'outil) : retours des agents, journal d'erreurs anonyme,
 * statistiques d'usage anonymes, archivage, export, « en tant que », console.
 */
export function Technicien({ onglet = "apercu" }: { onglet?: string }) {
  const m = useMagasin();
  if (!estAdministrateur(m.moiReel)) return <p className="etat-vide etat-vide--grand">Cette page est réservée à l'administrateur de l'outil.</p>;
  const actif = ONGLETS.find((o) => o.id === onglet) ?? ONGLETS[0];
  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page fr-mb-1w">Espace technicien <BoutonAide cible="technicien" /></h1>
          <p className="texte-intro texte-discret">Entretien de l'outil, retours de l'équipe et opérations exceptionnelles. Toutes les statistiques sont anonymes.</p>
        </div>
        <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-terminal-box-line" onClick={() => ouvrirConsole()}>
          Console <kbd className="touche fr-ml-1w">Ctrl K</kbd>
        </button>
      </div>
      <nav className="onglets-technicien" aria-label="Rubriques de l'espace technicien">
        {ONGLETS.map((o) => (
          <a key={o.id} href={`#/technicien/${o.id}`} aria-current={o.id === actif.id ? "page" : undefined}>
            <span className={`${o.icone} fr-icon--sm`} aria-hidden="true" /> {o.titre}
          </a>
        ))}
      </nav>
      {actif.id === "apercu" && <Apercu />}
      {actif.id === "retours" && <Retours />}
      {actif.id === "erreurs" && <Erreurs />}
      {actif.id === "usage" && <Usage />}
      {actif.id === "archives" && <Archives />}
      {actif.id === "export" && (
        <>
          <Sauvegarde />
          <Export />
        </>
      )}
      {actif.id === "en-tant-que" && <EnTantQue />}
    </>
  );
}

// ---------------------------------------------------------------------------

function useTable(id: string, version = 0) {
  const m = useMagasin();
  const [lignes, setLignes] = useState<Awaited<ReturnType<typeof transport.lireTable>> | null>(null);
  useEffect(() => {
    transport.lireTable(id).then(setLignes).catch(() => setLignes([]));
  }, [id, version, m.derniereLecture]);
  return lignes;
}

const TABLES_SUIVIES = ["Dossiers", "Taches", "Jalons", "Situations", "Messages", "Lectures", "Historique", "Notifications", "Usage", "Erreurs", "Retours", "Archives"];

function Apercu() {
  const m = useMagasin();
  const retours = useTable("Retours");
  const erreurs = useTable("Erreurs");
  const archives = useTable("Archives");
  const [tailles, setTailles] = useState<{ table: string; n: number }[] | null>(null);
  useEffect(() => {
    Promise.all(TABLES_SUIVIES.map((t) => transport.lireTable(t).then((l) => ({ table: t, n: l.length })).catch(() => ({ table: t, n: 0 })))).then(setTailles);
  }, [m.derniereLecture]);
  const semaine = Date.now() / 1000 - 7 * 86400;
  const total = (tailles ?? []).reduce((t, x) => t + x.n, 0);
  const max = Math.max(1, ...(tailles ?? []).map((x) => x.n));
  return (
    <>
      <div className="tuiles-chiffres">
        <a className="chiffre chiffre--lien" href="#/technicien/retours">
          <span className="chiffre__valeur">{retours ? retours.filter((r) => (texte(r.Statut) || "Nouveau") === "Nouveau").length : "…"}</span>
          <span className="chiffre__libelle">Retours à lire</span>
        </a>
        <a className="chiffre chiffre--lien" href="#/technicien/erreurs">
          <span className="chiffre__valeur">{erreurs ? erreurs.filter((e) => Number(e.Derniere) >= semaine).reduce((t, e) => t + (Number(e.Nombre) || 1), 0) : "…"}</span>
          <span className="chiffre__libelle">Erreurs ces 7 jours</span>
        </a>
        <a className="chiffre chiffre--lien" href="#/technicien/archives">
          <span className="chiffre__valeur">{archives ? archives.length : "…"}</span>
          <span className="chiffre__libelle">Dossiers archivés</span>
        </a>
        <div className="chiffre">
          <span className="chiffre__valeur">{tailles ? total.toLocaleString("fr-FR") : "…"}</span>
          <span className="chiffre__libelle">Lignes dans le document</span>
        </div>
      </div>
      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-archive-line" aria-hidden="true" /> Poids du document, table par table</h2>
        <p className="fr-text--sm texte-discret">Si le document devient lourd, archivez les dossiers des années passées (rubrique « Archives ») et regroupez les statistiques (« Usage »).</p>
        <ul className="barres">
          {(tailles ?? []).sort((a, b) => b.n - a.n).map((t) => (
            <li key={t.table} className="barres__ligne" title={`${t.table} : ${t.n} lignes`}>
              <span className="barres__libelle">{t.table}</span>
              <span className="barres__piste"><span className="barres__barre" style={{ width: `${Math.max(1, (100 * t.n) / max)}%`, background: "#465f9d" }} /></span>
              <span className="barres__valeur">{t.n.toLocaleString("fr-FR")}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------

function Retours() {
  const m = useMagasin();
  const [version, setVersion] = useState(0);
  const lignes = useTable("Retours", version);
  const [filtre, setFiltre] = useState("à traiter");
  const [reponses, setReponses] = useState<Record<number, string>>({});
  const [erreur, setErreur] = useState<unknown>(null);
  // 0.31.0 : une idée qui devient une étape de la feuille de route (§FEUILLE-DE-ROUTE-FENETRE).
  const [versRoute, setVersRoute] = useState<DepuisIdee | null>(null);
  if (!lignes) return <p className="texte-discret">Chargement…</p>;
  const liste = lignes
    .map((l) => ({ id: l.id, type: texte(l.Type), texte: texte(l.Texte), page: texte(l.Page), contexte: texte(l.Contexte), auteur: texte(l.Auteur), quand: Number(l.CreeLe) || 0, statut: texte(l.Statut) || "Nouveau", reponse: texte(l.Reponse), pageConcernee: texte(l.PageConcernee), theme: texte(l.Theme), etape: Number(l.Etape) || 0 }))
    .filter((r) => filtre === "tous" || (filtre === "à traiter" ? r.statut !== "Traité" : r.statut === "Traité"))
    .sort((a, b) => b.quand - a.quand);

  const enregistrer = async (id: number, auteur: string, statut: string, reponse: string, precedente: string) => {
    try {
      const dest = trouverAgent(m.agents, auteur);
      await m.ecrire([["UpdateRecord", "Retours", id, { Statut: statut, Reponse: reponse }]]);
      if (dest && reponse.trim() && reponse !== precedente) {
        await m.notifier([{ destinataires: [dest.id], type: "retour", titre: "Réponse à votre retour", texte: `${nomAgent(m.moiReel)} : « ${reponse.trim().slice(0, 200)} »`, dossier: 0, lien: "#/" }]);
      }
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(e);
    }
  };

  return (
    <section className="bloc">
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <div className="bloc__entete">
        <h2 className="bloc__titre"><span className="fr-icon-feedback-line" aria-hidden="true" /> Retours de l'équipe</h2>
        <select className="fr-select fr-select--sm filtre-court" aria-label="Filtrer les retours" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
          <option value="à traiter">À traiter</option>
          <option value="traités">Traités</option>
          <option value="tous">Tous</option>
        </select>
      </div>
      {versRoute && (
        <FenetreEtape
          idee={versRoute}
          onFermer={() => setVersRoute(null)}
          onEnregistree={() => {
            setVersRoute(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
      {liste.length === 0 && <p className="etat-vide">Aucun retour ici. Les agents en envoient depuis Paramètres → « Un avis, un souci ? ».</p>}
      <ul className="retours">
        {liste.map((r) => {
          const a = trouverAgent(m.agents, r.auteur);
          const brouillon = reponses[r.id] ?? r.reponse;
          return (
            <li key={r.id} className={`retour retour--${r.type === "Souci" ? "souci" : "autre"}`}>
              <div className="retour__tete">
                <Avatar nom={nomAgent(a) || r.auteur} email={r.auteur} taille="sm" />
                <strong>{nomAgent(a) || r.auteur}</strong>
                <span className="badge">{r.type}</span>
                <span className="texte-discret fr-text--xs">{r.quand ? horodatage(r.quand) : ""} · {r.page}</span>
              </div>
              {(r.pageConcernee || r.theme) && (
                <p className="retour__cadre fr-text--sm">
                  {r.pageConcernee && <span><span className="fr-icon-file-line fr-icon--sm" aria-hidden="true" /> {r.pageConcernee}</span>}
                  {r.theme && <span><span className="fr-icon-bookmark-line fr-icon--sm" aria-hidden="true" /> {r.theme}</span>}
                </p>
              )}
              <p className="retour__texte">{r.texte}</p>
              {r.type === "Idée" && (
                <p className="fr-mb-1w">
                  {r.etape ? (
                    <a className="fr-link fr-link--sm fr-icon-calendar-event-line fr-link--icon-left" href="#/feuille-de-route">Dans la feuille de route</a>
                  ) : (
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-calendar-event-line" onClick={() => setVersRoute({ retour: r.id, auteur: r.auteur, texte: r.texte, theme: r.theme })}>
                      Ajouter à la feuille de route
                    </button>
                  )}
                </p>
              )}
              {r.contexte && (
                <details className="infos-techniques">
                  <summary>Contexte technique</summary>
                  <pre>{r.contexte}</pre>
                </details>
              )}
              <div className="retour__reponse">
                <ZoneCorrigee profil="message" rows={2} className="fr-input" aria-label={`Réponse à ${nomAgent(a) || r.auteur}`} placeholder="Répondre (la personne sera notifiée)…" valeur={brouillon} onValeur={(v) => setReponses({ ...reponses, [r.id]: v })} />
                <div className="retour__actions">
                  <select className="fr-select fr-select--sm" aria-label="Statut" defaultValue={r.statut} id={`statut-${r.id}`}>
                    {STATUTS_RETOUR.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button
                    type="button"
                    className="fr-btn fr-btn--sm"
                    onClick={() => void enregistrer(r.id, r.auteur, (document.getElementById(`statut-${r.id}`) as HTMLSelectElement).value, brouillon, r.reponse)}
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Erreurs() {
  const m = useMagasin();
  const [version, setVersion] = useState(0);
  const lignes = useTable("Erreurs", version);
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const maintenant = Date.now() / 1000;

  // Ménage : les erreurs sans nouvelle occurrence depuis 60 jours sont effacées.
  useEffect(() => {
    if (!lignes) return;
    const vieilles = lignes.filter((l) => maintenant - (Number(l.Derniere) || 0) > 60 * 86400).map((l) => l.id);
    if (vieilles.length) void m.ecrire([["BulkRemoveRecord", "Erreurs", vieilles]]).then(() => setVersion((v) => v + 1)).catch(() => undefined);
  }, [lignes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lignes) return <p className="texte-discret">Chargement…</p>;
  const liste = [...lignes].sort((a, b) => (Number(b.Derniere) || 0) - (Number(a.Derniere) || 0));
  const effacer = async (ids: number[], quoi: string) => {
    try {
      await m.ecrire([["BulkRemoveRecord", "Erreurs", ids], trace("erreurs effacées", quoi)]);
      setConfirmer(false);
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(e);
    }
  };
  return (
    <section className="bloc">
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <div className="bloc__entete">
        <h2 className="bloc__titre"><span className="fr-icon-bug-line" aria-hidden="true" /> Journal des erreurs</h2>
        {liste.length > 0 &&
          (confirmer ? (
            <span className="confirmation">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setConfirmer(false)}>Garder</button>
              <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => void effacer(liste.map((l) => l.id), `${liste.length} lignes`)}>Tout effacer</button>
            </span>
          ) : (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setConfirmer(true)}>Tout effacer</button>
          ))}
      </div>
      <p className="fr-text--sm texte-discret">Anonyme : aucune personne n'y figure. Une même erreur sur la même page et la même version est regroupée ; une erreur sans nouvelle occurrence depuis 60 jours disparaît d'elle-même.</p>
      {liste.length === 0 && <p className="etat-vide">Aucune erreur enregistrée. 🎉</p>}
      <ul className="erreurs">
        {liste.map((l) => (
          <li key={l.id}>
            <div className="erreurs__tete">
              <span className="erreurs__nombre" title="Occurrences">{Number(l.Nombre) || 1}×</span>
              <strong className="erreurs__message">{texte(l.Message)}</strong>
              <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-bin-line" title="Effacer" aria-label="Effacer cette erreur" onClick={() => void effacer([l.id], texte(l.Message).slice(0, 80))} />
            </div>
            <p className="texte-discret fr-text--xs fr-mb-0">
              {texte(l.Page)} · version {texte(l.Version)} · première {horodatage(Number(l.Premiere) || 0)} · dernière {horodatage(Number(l.Derniere) || 0)}
            </p>
            {(texte(l.Pile) || texte(l.Navigateur)) && (
              <details className="infos-techniques">
                <summary>Détails</summary>
                <pre>{[texte(l.Navigateur), texte(l.Pile)].filter(Boolean).join("\n\n")}</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

const JOURS_SEMAINE = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function Usage() {
  const m = useMagasin();
  const [version, setVersion] = useState(0);
  const brutes = useTable("Usage", version);
  const [periode, setPeriode] = useState(30);
  const [regroupe, setRegroupe] = useState(false);
  const lignes: LigneUsage[] = useMemo(
    () => (brutes ?? []).map((l) => ({ id: l.id, jour: texte(l.Jour), session: texte(l.Session), operation: texte(l.Operation), nombre: Number(l.Nombre) || 0, dureeTotale: Number(l.DureeTotale) || 0, dureeMax: Number(l.DureeMax) || 0, heures: lireHeures(l.Heures) })),
    [brutes],
  );

  // Regroupement automatique des jours passés (l'identifiant de session disparaît).
  useEffect(() => {
    if (!brutes || regroupe) return;
    setRegroupe(true);
    const actions = actionsRegroupement(lignes, jourIso(new Date()), jourIso(new Date(Date.now() - 400 * 86400000)));
    if (actions.length) void m.ecrire(actions).then(() => setVersion((v) => v + 1)).catch(() => undefined);
  }, [brutes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!brutes) return <p className="texte-discret">Chargement…</p>;
  const depuis = jourIso(new Date(Date.now() - periode * 86400000));
  const grille = carteDeChaleur(lignes, depuis);
  const max = Math.max(1, ...grille.flat());
  const totaux = totauxParOperation(lignes, depuis);
  const pages = totaux.filter((t) => t.operation.startsWith("Page "));
  const temps = totaux.filter((t) => t.operation.startsWith("Temps "));
  const ecritures = totaux.filter((t) => !t.operation.startsWith("Page ") && !t.operation.startsWith("Temps "));
  const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s` : `${Math.round(ms)} ms`);
  const duree = (ms: number) => (ms >= 60000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 1000)} s`);

  return (
    <>
      <div className="filtres-indicateurs">
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="u-periode">Période</label>
          <select id="u-periode" className="fr-select" value={periode} onChange={(e) => setPeriode(Number(e.target.value))}>
            <option value={7}>7 derniers jours</option>
            <option value={30}>30 derniers jours</option>
            <option value={90}>90 derniers jours</option>
            <option value={365}>12 derniers mois</option>
          </select>
        </div>
      </div>
      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-fire-line" aria-hidden="true" /> Quand l'outil est utilisé</h2>
        <p className="fr-text--sm texte-discret">Opérations par jour de la semaine et par heure, toute l'équipe confondue. Anonyme : aucune personne, aucune session n'est identifiable.</p>
        <div className="chaleur" role="img" aria-label="Carte de chaleur des opérations par jour et par heure">
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="chaleur__heure">{h % 3 === 0 ? `${h} h` : ""}</span>)}
          {grille.map((ligne, j) => [
            <span key={`j${j}`} className="chaleur__jour">{JOURS_SEMAINE[j]}</span>,
            ...ligne.map((n, h) => (
              <span key={`${j}-${h}`} className="chaleur__case" title={`${JOURS_SEMAINE[j]} ${h} h : ${n} opération${n > 1 ? "s" : ""}`} style={{ "--intensite": n ? 0.12 + (0.88 * n) / max : 0 } as CSSProperties} />
            )),
          ])}
        </div>
        <p className="chaleur__legende texte-discret fr-text--xs">Plus la case est foncée, plus il y a d'opérations (maximum : {max}).</p>
      </section>
      <div className="deux-colonnes">
        <section className="bloc">
          <h2 className="bloc__titre"><span className="fr-icon-time-line" aria-hidden="true" /> Écritures et temps de réponse</h2>
          <p className="fr-text--sm texte-discret">Une opération au-delà de 2 secondes en moyenne mérite un œil.</p>
          <table className="tableau-simple">
            <thead><tr><th scope="col">Opération</th><th scope="col">Nombre</th><th scope="col">Moyenne</th><th scope="col">Max</th></tr></thead>
            <tbody>
              {ecritures.slice(0, 15).map((t) => (
                <tr key={t.operation}>
                  <td>{t.operation}</td>
                  <td>{t.nombre}</td>
                  <td className={t.moyenne > 2000 ? "texte-alerte" : ""}>{fmt(t.moyenne)}</td>
                  <td>{fmt(t.max)}</td>
                </tr>
              ))}
              {ecritures.length === 0 && <tr><td colSpan={4} className="texte-discret">Aucune donnée sur la période.</td></tr>}
            </tbody>
          </table>
        </section>
        <section className="bloc">
          <h2 className="bloc__titre"><span className="fr-icon-eye-line" aria-hidden="true" /> Pages consultées</h2>
          <table className="tableau-simple">
            <thead><tr><th scope="col">Page</th><th scope="col">Visites</th><th scope="col">Temps moyen</th></tr></thead>
            <tbody>
              {pages.slice(0, 15).map((p) => {
                const t = temps.find((x) => x.operation === p.operation.replace("Page ", "Temps "));
                return (
                  <tr key={p.operation}>
                    <td>{p.operation.replace("Page ", "")}</td>
                    <td>{p.nombre}</td>
                    <td>{t ? duree(t.moyenne) : "—"}</td>
                  </tr>
                );
              })}
              {pages.length === 0 && <tr><td colSpan={3} className="texte-discret">Aucune donnée sur la période.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

async function lireTables(): Promise<Tables> {
  const [Dossiers, Taches, Jalons, Situations, Messages, Lectures, Historique, Liens, PiecesJointes] = await Promise.all(
    ["Dossiers", "Taches", "Jalons", "Situations", "Messages", "Lectures", "Historique", "Liens", "PiecesJointes"].map((t) => transport.lireTable(t)),
  );
  return { Dossiers, Taches, Jalons, Situations, Messages, Lectures, Historique, Liens, PiecesJointes };
}

function Archives() {
  const m = useMagasin();
  const historique = useHistorique();
  const [version, setVersion] = useState(0);
  const archives = useTable("Archives", version);
  const jour = aujourdhui();
  const anneeEnCours = libelleAnneeScolaire(jour);
  const closLe = useMemo(() => datesDeCloture(historique ?? []), [historique]);
  const annees = anneesConnues(m.dossiers, jour).filter((a) => a < anneeEnCours);
  const [annee, setAnnee] = useState(annees[0] ?? "");
  const [sauvegarde, setSauvegarde] = useState(false);
  const [mot, setMot] = useState("");
  const [progression, setProgression] = useState<string>("");
  const [erreur, setErreur] = useState<unknown>(null);
  const [recherche, setRecherche] = useState("");
  const [vue, setVue] = useState<{ titre: string; contenu: ContenuArchive } | null>(null);
  const [aRestaurer, setARestaurer] = useState<number | null>(null);
  const candidats = annee ? dossiersArchivables(m.dossiers, closLe, annee, anneeEnCours) : [];

  const exporterAnnee = () => {
    telecharger(classeur(feuillesExport({ ...m, historique: historique ?? [] }, annee)), nomFichierExport(annee));
    setSauvegarde(true);
  };

  async function archiver() {
    setErreur(null);
    try {
      const tables = await lireTables();
      let n = 0;
      for (const d of candidats) {
        const c = contenuArchive(d.id, tables);
        if (!c) continue;
        setProgression(`Archivage de « ${d.titre} » (${++n} sur ${candidats.length})…`);
        await m.ecrire([...actionsArchivage(c, nomAgent(m.agents.find((a) => a.id === d.responsable)), Math.floor(Date.now() / 1000), annee), trace("archivage", `« ${d.titre} » (${annee})`)]);
      }
      setProgression(`${n} dossier${n > 1 ? "s archivés" : " archivé"}. Ils restent consultables ci-dessous.`);
      setMot("");
      setSauvegarde(false);
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(e);
      setProgression("");
    }
  }

  async function lancerRestauration(id: number) {
    const l = archives?.find((x) => x.id === id);
    const c = l ? lireArchive(texte(l.Donnees)) : null;
    if (!c) return;
    try {
      setProgression(`Restauration de « ${texte(l!.Titre)} »…`);
      // Par le magasin : la garde du mode « en tant que » s'applique aussi ici.
      const nouveau = await restaurer(c, id, async (actions) => ({ retValues: await m.ecrire(actions) }));
      await m.ecrire([trace("restauration", `« ${texte(l!.Titre)} » → dossier n° ${nouveau}`)]);
      setProgression(`« ${texte(l!.Titre)} » est de retour parmi les dossiers.`);
      setARestaurer(null);
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(e);
      setProgression("");
    }
  }

  const listeArchives = (archives ?? [])
    .filter((a) => !recherche || `${texte(a.Titre)} ${texte(a.Responsable)} ${texte(a.AnneeScolaire)}`.toLowerCase().includes(recherche.toLowerCase()))
    .sort((a, b) => texte(b.AnneeScolaire).localeCompare(texte(a.AnneeScolaire)) || texte(a.Titre).localeCompare(texte(b.Titre), "fr"));

  return (
    <>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} action="L'opération n'a pas abouti." />}
      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-inbox-archive-line" aria-hidden="true" /> Archiver une année scolaire</h2>
        <p className="fr-text--sm">
          Les dossiers <strong>clos</strong> (terminés ou abandonnés) d'une année passée sont compressés : leurs tâches, jalons, situations, discussions et leur journal
          sont rangés dans la table Archives, puis retirés des tables de travail. Ils restent consultables ici et peuvent être restaurés. Grist garde aussi
          l'historique complet du document.
        </p>
        {annees.length === 0 ? (
          <p className="etat-vide">Aucune année passée pour l'instant : l'archivage concerne les années scolaires terminées.</p>
        ) : (
          <>
            <div className="fr-select-group archives__annee">
              <label className="fr-label" htmlFor="a-annee">Année scolaire</label>
              <select id="a-annee" className="fr-select" value={annee} onChange={(e) => { setAnnee(e.target.value); setSauvegarde(false); setMot(""); }}>
                {annees.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            {historique === null ? (
              <p className="texte-discret">Calcul…</p>
            ) : candidats.length === 0 ? (
              <p className="etat-vide">Aucun dossier clos à archiver pour {annee}.</p>
            ) : (
              <>
                <p><strong>{candidats.length} dossier{candidats.length > 1 ? "s" : ""}</strong> à archiver :</p>
                <ul className="archives__candidats">
                  {candidats.map((d: Dossier) => <li key={d.id}>{d.titre} <span className="texte-discret">· {d.avancement} · {nomAgent(m.agents.find((a) => a.id === d.responsable))}</span></li>)}
                </ul>
                <ol className="archives__etapes">
                  <li>
                    <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-file-download-line" onClick={exporterAnnee}>Télécharger la sauvegarde Excel de {annee}</button>
                    {sauvegarde && <span className="texte-succes fr-text--sm fr-ml-1w">✓ Sauvegarde proposée au téléchargement</span>}
                  </li>
                  <li>
                    <label className="fr-label" htmlFor="a-mot">Pour confirmer, tapez <strong>ARCHIVER</strong></label>
                    <input id="a-mot" className="fr-input archives__mot" value={mot} onChange={(e) => setMot(e.target.value)} autoComplete="off" />
                  </li>
                  <li>
                    <button type="button" className="fr-btn fr-btn--icon-left fr-icon-inbox-archive-line" disabled={!sauvegarde || mot.trim().toUpperCase() !== "ARCHIVER" || !!progression.endsWith("…")} onClick={() => void archiver()}>
                      Archiver {candidats.length} dossier{candidats.length > 1 ? "s" : ""}
                    </button>
                  </li>
                </ol>
              </>
            )}
          </>
        )}
        {progression && <p className="fr-text--sm" role="status">{progression}</p>}
      </section>

      <section className="bloc">
        <div className="bloc__entete">
          <h2 className="bloc__titre"><span className="fr-icon-archive-line" aria-hidden="true" /> Dossiers archivés</h2>
          <input className="fr-input filtre-court" type="search" aria-label="Rechercher dans les archives" placeholder="Rechercher…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </div>
        {archives === null && <p className="texte-discret">Chargement…</p>}
        {archives && listeArchives.length === 0 && <p className="etat-vide">Aucun dossier archivé.</p>}
        <ul className="archives__liste">
          {listeArchives.map((a) => (
            <li key={a.id}>
              <div>
                <strong>{texte(a.Titre)}</strong>
                <span className="texte-discret fr-text--sm"> · {texte(a.AnneeScolaire)} · {texte(a.BureauPilote)} · {texte(a.Responsable) || "sans responsable"} · {texte(a.Avancement)}</span>
              </div>
              <span className="confirmation">
                <button
                  type="button"
                  className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-eye-line"
                  onClick={() => {
                    const c = lireArchive(texte(a.Donnees));
                    if (c) setVue({ titre: texte(a.Titre), contenu: c });
                  }}
                >
                  Consulter
                </button>
                {aRestaurer === a.id ? (
                  <>
                    <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setARestaurer(null)}>Annuler</button>
                    <button type="button" className="fr-btn fr-btn--sm" onClick={() => void lancerRestauration(a.id)}>Confirmer la restauration</button>
                  </>
                ) : (
                  <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-inbox-unarchive-line" onClick={() => setARestaurer(a.id)}>Restaurer</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {vue && <VueArchive titre={vue.titre} contenu={vue.contenu} onFermer={() => setVue(null)} />}
    </>
  );
}

/** Consultation d'un dossier archivé, en lecture seule. */
function VueArchive({ titre, contenu: c, onFermer }: { titre: string; contenu: ContenuArchive; onFermer: () => void }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const d = versDossier(c.dossier);
  const taches: Tache[] = c.taches.map(versTache);
  const jalons: Jalon[] = c.jalons.map(versJalon);
  const situations: Situation[] = c.situations.map(versSituation);
  const messages: Message[] = c.messages.map(versMessage).sort((a, b) => a.quand - b.quand);
  const journal = c.historique.map(versEntreeHistorique).sort((a, b) => (a.quand ?? 0) - (b.quand ?? 0));
  const nom = (id: number) => nomAgent(m.agents.find((a) => a.id === id)) || "—";
  const parEmail = (e: string) => nomAgent(trouverAgent(m.agents, e)) || e;
  return (
    <PanneauLateral titre={titre} sousTitre="Dossier archivé · lecture seule" onFermer={onFermer}>
      <div className="aide-panneau vue-archive">
        <p>
          <strong>{d.bureauPilote}</strong> · {d.type} · {d.avancement} · responsable : {nom(d.responsable)}
          {d.echeance !== null && <> · échéance {dateCourte(d.echeance, jour)}</>}
        </p>
        {d.description && <Markdown blocs={analyser(d.description)} />}
        <h3 className="fr-h6">Tâches ({taches.length})</h3>
        <ul>{taches.map((t) => <li key={t.id}>{t.titre} <span className="texte-discret">· {t.avancement} · {nom(t.responsable)}{t.echeance !== null ? ` · ${dateCourte(t.echeance, jour)}` : ""}</span></li>)}</ul>
        {jalons.length > 0 && (
          <>
            <h3 className="fr-h6">Jalons</h3>
            <ul>{jalons.map((j) => <li key={j.id}>{j.titre}{j.date !== null ? ` · ${dateCourte(j.date, jour)}` : ""}</li>)}</ul>
          </>
        )}
        {situations.length > 0 && (
          <>
            <h3 className="fr-h6">Situations</h3>
            <ul>{situations.map((s) => <li key={s.id}>{s.type}{s.aupresExterne ? ` · ${s.aupresExterne}` : ""} <span className="texte-discret">· {horodatage(s.debut)}{s.fin ? ` → ${horodatage(s.fin)}` : ""}</span></li>)}</ul>
          </>
        )}
        {messages.length > 0 && (
          <>
            <h3 className="fr-h6">Discussions ({messages.length})</h3>
            <ul>{messages.map((x) => <li key={x.id}><strong>{parEmail(x.auteur)}</strong> <span className="texte-discret fr-text--xs">{horodatage(x.quand)}</span><br />{x.texte}</li>)}</ul>
          </>
        )}
        <h3 className="fr-h6">Journal ({journal.length})</h3>
        <ul className="fr-text--sm">{journal.map((h) => <li key={h.id}>{h.quand ? horodatage(h.quand) : ""} · {parEmail(h.par)} · {h.champ} {h.avant && `« ${h.avant} »`} {h.apres && `→ « ${h.apres} »`}</li>)}</ul>
      </div>
    </PanneauLateral>
  );
}

// ---------------------------------------------------------------------------

/**
 * Lot 13 : copie du document complet (et copie Excel) sur le poste de l'administrateur.
 * Le téléchargement passe par un lien ouvert dans un nouvel onglet, avec la session Grist de
 * l'agent (le jeton du widget est refusé par grist.numerique.gouv.fr pour /download).
 */
function Sauvegarde() {
  const m = useMagasin();
  const [adresse, setAdresse] = useState<string | null | undefined>(undefined);
  const [lance, setLance] = useState<"grist" | "xlsx" | null>(null);
  const derniere = Number(m.configuration[CLE_SAUVEGARDE]) || 0;
  const par = m.configuration[CLE_SAUVEGARDE_PAR];

  useEffect(() => {
    transport.adresseDocument().then(setAdresse).catch(() => setAdresse(null));
  }, []);

  const noter = (format: "grist" | "xlsx") => {
    setLance(format);
    if (format === "grist") {
      const quand = String(Math.floor(Date.now() / 1000));
      void m.configurer(CLE_SAUVEGARDE, quand).then(() => m.configurer(CLE_SAUVEGARDE_PAR, nomAgent(m.moiReel))).catch(() => undefined);
    }
    void m.ecrire([trace("sauvegarde", format === "grist" ? "document complet" : "copie Excel")]).catch(() => undefined);
  };

  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-save-line" aria-hidden="true" /> Sauvegarde sur ce poste <BoutonAide cible="technicien#sauvegarde" /></h2>
      <p className="fr-text--sm">
        Grist garde déjà l'historique du document : on peut revenir à une version antérieure (menu « Historique du document », onglet « Instantanés »).
        Cette sauvegarde en est une copie de plus, rangée chez nous.
      </p>
      <ul className="fr-text--sm">
        <li><strong>Document complet (.grist)</strong> : toutes les tables et tous les réglages ; il se réimporte tel quel dans Grist.</li>
        <li><strong>Copie Excel</strong> : toutes les tables, lisibles sans Grist (une feuille par table).</li>
      </ul>
      {adresse === null ? (
        <p className="fr-text--sm fr-error-text">
          L'adresse du document n'a pas pu être lue. Sauvegardez depuis Grist : menu du document (en haut à gauche), « Télécharger ».
        </p>
      ) : (
        <div className="boutons-recharge">
          <a
            className={`fr-btn fr-btn--icon-left fr-icon-save-line ${adresse ? "" : "lien-inactif"}`}
            href={adresse ? `${adresse}/download` : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!adresse}
            onClick={() => adresse && noter("grist")}
          >
            Télécharger le document complet
          </a>
          <a
            className={`fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-file-download-line ${adresse ? "" : "lien-inactif"}`}
            href={adresse ? `${adresse}/download/xlsx` : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!adresse}
            onClick={() => adresse && noter("xlsx")}
          >
            Copie Excel de toutes les tables
          </a>
        </div>
      )}
      <p className="fr-text--sm texte-discret fr-mt-2w fr-mb-0">
        {derniere
          ? `Dernière sauvegarde complète lancée : ${horodatage(derniere)}${par ? `, par ${par}` : ""}.`
          : "Aucune sauvegarde complète n'a encore été lancée depuis l'outil."}{" "}
        Une fois par semaine suffit.
      </p>
      {lance && (
        <p className="fr-text--sm texte-succes fr-mt-1w fr-mb-0" role="status">
          Le téléchargement s'ouvre dans un nouvel onglet, avec votre session Grist ; le fichier porte le nom du document. Rangez-le de préférence dans le dossier de la division sur le partage réseau.
          Si un message « No view access » s'affiche, reconnectez-vous à Grist dans ce navigateur, ou passez par le menu du document, « Télécharger ».
        </p>
      )}
    </section>
  );
}

function Export() {
  const m = useMagasin();
  const historique = useHistorique();
  const annees = anneesConnues(m.dossiers, aujourdhui());
  const [annee, setAnnee] = useState("");
  const [fait, setFait] = useState("");
  const exporter = useCallback(() => {
    telecharger(classeur(feuillesExport({ ...m, historique: historique ?? [] }, annee || undefined)), nomFichierExport(annee || undefined));
    setFait("Le fichier est proposé au téléchargement. S'il n'apparaît pas, autorisez les téléchargements pour Grist dans votre navigateur.");
    void m.ecrire([trace("export", annee || "toutes les données")]).catch(() => undefined);
  }, [m, historique, annee]);
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-file-download-line" aria-hidden="true" /> Exporter les données</h2>
      <p className="fr-text--sm">
        Un classeur Excel (lisible aussi dans LibreOffice) : un onglet par sujet (dossiers, tâches, jalons, situations, discussions, journal, étiquettes, équipe),
        avec les noms en clair et les dates au format français. Les étiquettes personnelles et les réglages ne sont jamais exportés.
      </p>
      <div className="filtres-indicateurs">
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="e-annee">Données</label>
          <select id="e-annee" className="fr-select" value={annee} onChange={(e) => setAnnee(e.target.value)}>
            <option value="">Toutes les données</option>
            {annees.map((a) => <option key={a} value={a}>Année scolaire {a}</option>)}
          </select>
        </div>
      </div>
      <div className="boutons-recharge">
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-file-download-line" disabled={historique === null} onClick={exporter}>Télécharger le classeur Excel</button>
        <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-printer-line" onClick={() => (window.location.hash = `#/technicien/impression${annee ? `/${annee}` : ""}`)}>
          Synthèse imprimable (PDF)
        </button>
      </div>
      {fait && <p className="fr-text--sm texte-succes fr-mt-2w" role="status">{fait}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------

function EnTantQue() {
  const m = useMagasin();
  const autres = m.agents.filter((a) => a.actif && a.id !== m.moiReel?.id).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-eye-line" aria-hidden="true" /> Voir l'outil en tant que…</h2>
      <p className="fr-text--sm">
        Pour vérifier ce que voit chaque rôle : l'outil s'affiche avec les droits de la personne choisie. Il est alors <strong>en lecture seule</strong> (rien ne peut être
        modifié en son nom), et ses <strong>données personnelles restent masquées</strong> : notifications, lectures des discussions, étiquettes personnelles, réglages.
        Le bandeau en haut de l'écran permet de revenir à votre compte à tout moment.
      </p>
      <ul className="cartes-personnes">
        {autres.map((a) => (
          <li key={a.id}>
            <button type="button" className="carte-personne carte-personne--bouton" onClick={() => m.voirEnTantQue(a.id)}>
              <div className="carte-personne__tete">
                <Avatar nom={nomAgent(a)} email={a.email} />
                <div>
                  <span className="carte-personne__nom">{nomAgent(a)}</span>
                  <span className="texte-discret fr-text--sm">{libelleRole(a)} · {a.bureaux.join(", ")}</span>
                </div>
              </div>
              <span className="fr-text--sm carte-personne__action"><span className="fr-icon-eye-line fr-icon--sm" aria-hidden="true" /> Voir en tant que</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Synthèse imprimable des dossiers (pour un PDF : « Imprimer » puis « Enregistrer au format PDF »). */
export function Impression({ annee }: { annee?: string }) {
  const m = useMagasin();
  const jour = aujourdhui();
  if (!estAdministrateur(m.moiReel)) return null;
  const dossiers = (annee ? m.dossiers.filter((d) => [d.creeLe, d.echeance].some((t) => t && libelleAnneeScolaire(t) === annee)) : m.dossiers).sort((a, b) => a.bureauPilote.localeCompare(b.bureauPilote) || a.titre.localeCompare(b.titre, "fr"));
  const nom = (id: number) => nomAgent(m.agents.find((a) => a.id === id)) || "—";
  return (
    <div className="impression">
      <div className="impression__barre">
        <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left" href="#/technicien/export">Retour</a>
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-printer-line" onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
      </div>
      <h1 className="fr-h3">Synthèse des dossiers{annee ? ` · année ${annee}` : ""}</h1>
      <p className="texte-discret">Division de la prospective et des moyens · DSDEN d'Eure-et-Loir · {new Date().toLocaleDateString("fr-FR")} · {dossiers.length} dossiers</p>
      {dossiers.map((d) => {
        const taches = m.taches.filter((t) => t.dossier === d.id);
        const jalons = m.jalons.filter((j) => j.dossier === d.id);
        return (
          <article key={d.id} className="impression__dossier">
            <h2 className="fr-h5">{d.titre}</h2>
            <p className="fr-text--sm">
              {d.bureauPilote} · {d.type} · <strong>{d.avancement}</strong> · responsable : {nom(d.responsable)}
              {d.contributeurs.length > 0 && <> · en appui : {d.contributeurs.map(nom).join(", ")}</>}
              {d.echeance !== null && <> · échéance : {dateCourte(d.echeance, jour)}</>}
            </p>
            {d.description && <p className="fr-text--sm">{d.description}</p>}
            {taches.length > 0 && <ul className="fr-text--sm">{taches.map((t) => <li key={t.id}>{t.titre} — {t.avancement} ({nom(t.responsable)}{t.echeance !== null ? `, ${dateCourte(t.echeance, jour)}` : ""})</li>)}</ul>}
            {jalons.length > 0 && <p className="fr-text--sm">Jalons : {jalons.map((j) => `${j.titre}${j.date !== null ? ` (${dateCourte(j.date, jour)})` : ""}`).join(" · ")}</p>}
          </article>
        );
      })}
    </div>
  );
}
