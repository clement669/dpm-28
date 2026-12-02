import { FormEvent, useCallback, useEffect, useState } from "react";
import { BadgeAvancement, BadgeBureau, BadgeEcheance, BarreProgression } from "../components/Badges";
import { ChampDate } from "../components/ChampDate";
import { ChampTexte } from "../components/ChampTexte";
import { SelecteurAvancement } from "../components/SelecteurAvancement";
import { useMagasin } from "../donnees/magasin";
import { Dossier, EntreeHistorique, Tache } from "../donnees/modele";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { useDifferes } from "../hooks/useDifferes";
import { nomAgent, trouverAgent } from "../lib/agents";
import { aujourdhui, dateCourte, horodatage } from "../lib/dates";
import { dossierClos, encadrement, progression, tachesDuDossier } from "../lib/dossiers";
import { bureauxPilotesPossibles, peutModifier, peutVoirDetail } from "../lib/droits";
import { estClos, TYPES_DOSSIER } from "../lib/referentiels";

const CHAMPS_LISIBLES: Record<string, string> = {
  Titre: "a renommé",
  Avancement: "a changé l'avancement",
  Echeance: "a changé l'échéance",
  Description: "a modifié la description",
  BureauPilote: "a changé le bureau pilote",
  Type: "a changé le type",
  Responsable: "a changé le responsable",
};

/** Valeurs Grist d'un dossier ou d'une tâche, pour comparer avant/après. */
function valeursDossier(d: Dossier): Record<string, unknown> {
  return { Titre: d.titre, Description: d.description, Type: d.type, BureauPilote: d.bureauPilote, Echeance: d.echeance, Avancement: d.avancement };
}
function valeursTache(t: Tache): Record<string, unknown> {
  return { Titre: t.titre, Echeance: t.echeance, Avancement: t.avancement };
}

export function FicheDossier({ id }: { id: number }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const d = m.dossiers.find((x) => x.id === id);
  const [erreur, setErreur] = useState("");

  const signaler = (e: unknown) => setErreur(`L'enregistrement a échoué : ${e instanceof Error ? e.message : String(e)}`);

  // Règle des 3 secondes pour les changements d'avancement (dossier et tâches).
  const valider = useCallback(
    (cle: string, a: { initiale: string; cible: string; depuis: number }) => {
      const [table, ligne] = cle.split(":");
      m.modifier(table, Number(ligne), { Avancement: a.initiale }, { Avancement: a.cible }, a.depuis).catch(signaler);
    },
    [m],
  );
  const { attentes, demanderChangement, annuler } = useDifferes(valider);

  if (!d) {
    return (
      <div className="etat-vide etat-vide--grand">
        <span className="fr-icon-folder-2-line" aria-hidden="true" />
        <p>Ce dossier n'existe pas ou n'existe plus.</p>
        <a className="fr-link" href="#/mes-dossiers">Retour à mes dossiers</a>
      </div>
    );
  }

  const taches = tachesDuDossier(d.id, m.taches);
  const voit = peutVoirDetail(m.moi, d, m.taches);
  const modifiable = peutModifier(m.moi, d, m.taches);
  const responsable = m.agents.find((a) => a.id === d.responsable);
  const encadrants = encadrement(d, m.agents).filter((a) => a.id !== d.responsable);
  const clos = dossierClos(d);
  const cleDossier = `Dossiers:${d.id}:Avancement`;

  const modifierDossier = (apres: Record<string, unknown>) => m.modifier("Dossiers", d.id, valeursDossier(d), apres).catch(signaler);
  const modifierTache = (t: Tache, apres: Record<string, unknown>) => m.modifier("Taches", t.id, valeursTache(t), apres).catch(signaler);

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" href="#/mes-dossiers">Mes dossiers</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">{d.titre}</a></li>
        </ol>
      </nav>

      {erreur && (
        <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w">
          <p>{erreur}</p>
          <button className="fr-link--close fr-link" onClick={() => setErreur("")}>Masquer</button>
        </div>
      )}

      <section className={`fiche fiche--${d.bureauPilote === "1D" ? "1d" : d.bureauPilote === "2D" ? "2d" : "division"}`}>
        <div className="fiche__tete">
          <h1 className="fiche__titre">
            <ChampTexte valeur={d.titre} libelle="Titre du dossier" obligatoire desactive={!modifiable} onEnregistrer={(v) => modifierDossier({ Titre: v })} />
          </h1>
          <div className="carte-dossier__badges">
            <BadgeBureau bureau={d.bureauPilote} />
            {d.type !== "Ponctuel" && <span className="badge badge--neutre">{d.type}</span>}
            <BadgeEcheance echeance={d.echeance} clos={clos} jour={jour} />
          </div>
        </div>

        {!voit ? (
          <p className="fr-mt-2w">
            Vous voyez ce dossier en résumé : <BadgeAvancement avancement={d.avancement} />. Son responsable est {nomAgent(responsable) || "non renseigné"}.
          </p>
        ) : (
          <>
            <SelecteurAvancement
              libelle="Avancement du dossier"
              valeur={d.avancement}
              attente={attentes[cleDossier]}
              desactive={!modifiable}
              onChoisir={(v) => demanderChangement(cleDossier, d.avancement, v)}
              onAnnuler={() => annuler(cleDossier)}
            />

            <dl className="fiche__infos">
              <div>
                <dt>Responsable</dt>
                <dd>{nomAgent(responsable) || "—"}</dd>
              </div>
              <div>
                <dt>Encadrement</dt>
                <dd>{encadrants.map(nomAgent).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt><label htmlFor="d-bureau">Bureau pilote</label></dt>
                <dd>
                  <select id="d-bureau" className="fr-select fr-select--sm" value={d.bureauPilote} disabled={!modifiable} onChange={(e) => void modifierDossier({ BureauPilote: e.target.value })}>
                    {Array.from(new Set([d.bureauPilote, ...bureauxPilotesPossibles(m.moi)])).filter(Boolean).map((b) => (
                      <option key={b} value={b}>{b === "Division" ? "Division" : `Bureau ${b}`}</option>
                    ))}
                  </select>
                </dd>
              </div>
              <div>
                <dt><label htmlFor="d-type">Type</label></dt>
                <dd>
                  <select id="d-type" className="fr-select fr-select--sm" value={d.type} disabled={!modifiable} onChange={(e) => void modifierDossier({ Type: e.target.value })}>
                    {TYPES_DOSSIER.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </dd>
              </div>
              <div>
                <dt><label htmlFor="d-echeance">Échéance</label></dt>
                <dd>
                  <ChampDate id="d-echeance" libelle="Échéance du dossier" valeur={d.echeance} desactive={!modifiable} onEnregistrer={(v) => void modifierDossier({ Echeance: v })} />
                </dd>
              </div>
              <div>
                <dt>Créé</dt>
                <dd>
                  {d.creeLe ? horodatage(d.creeLe) : "—"}
                  {d.creePar && <span className="texte-discret"> par {nomAgent(trouverAgent(m.agents, d.creePar)) || d.creePar}</span>}
                </dd>
              </div>
            </dl>

            <div className="fiche__description">
              <h2 className="fiche__sous-titre">Description</h2>
              <ChampTexte valeur={d.description} libelle="Description du dossier" multiligne placeholder="Ajouter une description (contexte, commanditaire, liens utiles…)" desactive={!modifiable} onEnregistrer={(v) => modifierDossier({ Description: v })} />
            </div>
          </>
        )}
      </section>

      {voit && (
        <section className="bloc">
          <div className="bloc__entete">
            <h2 className="bloc__titre">
              <span className="fr-icon-list-ordered" aria-hidden="true" /> Tâches
            </h2>
            <BarreProgression {...progression(d.id, m.taches)} />
          </div>
          {taches.length === 0 && <p className="etat-vide">Aucune tâche pour l'instant. Découpez le dossier en étapes concrètes ci-dessous.</p>}
          <ul className="taches">
            {taches.map((t) => {
              const cle = `Taches:${t.id}:Avancement`;
              const affichee = attentes[cle]?.cible ?? t.avancement;
              return (
                <li key={t.id} className={`tache ${estClos(affichee) ? "tache--close" : ""}`}>
                  <SelecteurAvancement
                    compact
                    libelle={`Avancement de « ${t.titre} »`}
                    valeur={t.avancement}
                    attente={attentes[cle]}
                    desactive={!modifiable}
                    onChoisir={(v) => demanderChangement(cle, t.avancement, v)}
                    onAnnuler={() => annuler(cle)}
                  />
                  <div className="tache__corps">
                    <ChampTexte className="tache__titre" valeur={t.titre} libelle="Titre de la tâche" obligatoire desactive={!modifiable} onEnregistrer={(v) => modifierTache(t, { Titre: v })} />
                    <span className="tache__infos">
                      {affichee} · {nomAgent(m.agents.find((a) => a.id === t.responsable)) || "sans responsable"}
                    </span>
                  </div>
                  <div className="tache__echeance">
                    <BadgeEcheance echeance={t.echeance} clos={estClos(affichee)} jour={jour} court />
                    <ChampDate libelle={`Échéance de « ${t.titre} »`} valeur={t.echeance} desactive={!modifiable} onEnregistrer={(v) => void modifierTache(t, { Echeance: v })} />
                  </div>
                </li>
              );
            })}
          </ul>
          {modifiable && <NouvelleTache dossier={d} ordre={Math.max(0, ...taches.map((t) => t.ordre)) + 1} onErreur={signaler} />}
        </section>
      )}

      {voit && <Journal dossier={d} taches={taches} />}
    </>
  );
}

function NouvelleTache({ dossier, ordre, onErreur }: { dossier: Dossier; ordre: number; onErreur: (e: unknown) => void }) {
  const m = useMagasin();
  const [titre, setTitre] = useState("");
  const [echeance, setEcheance] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    const propre = titre.trim();
    if (!propre) return;
    setOccupe(true);
    try {
      await m.creer("Taches", { Dossier: dossier.id, Titre: propre, Responsable: m.moi!.id, Echeance: dateSaisieVersGrist(echeance), Avancement: "À faire", Ordre: ordre }, propre);
      setTitre("");
      setEcheance("");
    } catch (err) {
      onErreur(err);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="nouvelle-tache" onSubmit={(e) => void ajouter(e)}>
      <span className="fr-icon-add-line" aria-hidden="true" />
      <input className="fr-input" aria-label="Nouvelle tâche" placeholder="Nouvelle tâche… (Entrée pour ajouter)" value={titre} onChange={(e) => setTitre(e.target.value)} disabled={occupe} />
      <input className="fr-input" type="date" aria-label="Échéance de la nouvelle tâche" value={echeance} onChange={(e) => setEcheance(e.target.value)} disabled={occupe} />
      <button className="fr-btn fr-btn--secondary" type="submit" disabled={occupe || !titre.trim()}>Ajouter</button>
    </form>
  );
}

function Journal({ dossier, taches }: { dossier: Dossier; taches: Tache[] }) {
  const m = useMagasin();
  const [ouvert, setOuvert] = useState(false);
  const [entrees, setEntrees] = useState<EntreeHistorique[] | null>(null);
  const jour = aujourdhui();

  useEffect(() => {
    if (!ouvert) return;
    const ids = new Set(taches.map((t) => t.id));
    m.lireHistorique()
      .then((h) =>
        setEntrees(
          h
            .filter((e) => (e.table === "Dossiers" && e.ligne === dossier.id) || (e.table === "Taches" && ids.has(e.ligne)))
            .sort((a, b) => (b.quand ?? 0) - (a.quand ?? 0) || b.id - a.id),
        ),
      )
      .catch(() => setEntrees([]));
    // Relu à chaque mise à jour des données (m.derniereLecture).
  }, [ouvert, m.derniereLecture, dossier.id, taches.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const titreTache = (ligne: number) => taches.find((t) => t.id === ligne)?.titre ?? "tâche supprimée";
  const valeur = (champ: string, v: string) => (champ === "Echeance" && v ? dateCourte(dateSaisieVersGrist(v)!, jour) : v || "—");

  return (
    <section className="bloc">
      <button type="button" className="journal__bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
        <span className="fr-icon-chat-history-line" aria-hidden="true" /> Journal des modifications
        <span className={`fr-icon-arrow-${ouvert ? "up" : "down"}-s-line`} aria-hidden="true" />
      </button>
      {ouvert && (
        <ol className="journal">
          {entrees === null && <li className="texte-discret">Chargement…</li>}
          {entrees?.length === 0 && <li className="texte-discret">Aucune modification enregistrée.</li>}
          {entrees?.map((e) => (
            <li key={e.id}>
              <span className="journal__quand">{e.quand ? horodatage(e.quand) : ""}</span>
              <span>
                <strong>{nomAgent(trouverAgent(m.agents, e.par)) || e.par || "?"}</strong>{" "}
                {e.champ === "création" ? (
                  e.table === "Taches" ? <>a ajouté la tâche « {e.apres} »</> : <>a créé le dossier</>
                ) : (
                  <>
                    {CHAMPS_LISIBLES[e.champ] ?? `a modifié « ${e.champ} »`}
                    {e.table === "Taches" && <> de la tâche « {titreTache(e.ligne)} »</>}
                    {e.champ !== "Description" && <> : {valeur(e.champ, e.avant)} → {valeur(e.champ, e.apres)}</>}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
