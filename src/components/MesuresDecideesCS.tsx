/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESURES-ONGLET — Version 0.89.0 (piste 3) : l'onglet « Mesures » de la carte scolaire.
 *
 * Les mesures décidées (§MESURES-DECIDEES) d'une rentrée, rangées comme dans l'arrêté (les 7 parties),
 * avec leur phase et, pour les conditionnelles, leur condition et leur sort. En tête, quand il y a lieu,
 * l'encart des conditionnelles qui attendent le constat de rentrée : l'outil propose la levée ou
 * l'annulation de chacune d'après le constat importé, l'agent valide (§CONDITIONNELLES-FENETRE).
 * On saisit une mesure à la main (postes et décharges) ou l'on reprend les mesures simulées.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import type { EcoleCS } from "../lib/carteScolaire";
import type { Constat } from "../lib/constat";
import { jourLocalIso } from "../lib/dates";
import {
  ChampsMesure, LigneSimulee, MesureDecidee, NATURES, NatureMesure, PARTIES_ARRETE, PHASES, PartieArrete, PhaseMesure, PropositionConstat, STATUTS, StatutMesure,
  champsMesure, conditionnellesATrancher, moyensConditionnels, dejaArreteeParDefaut, estPoste, etatConditionnelle, libelleArrete, mesureVide, mesuresDepuisSimulation, observationDe,
  observationProposee, partieArrete, versMesure,
} from "../lib/mesuresDecidees";
import type { Scenario } from "../lib/scenarios";
import { FenetreArrete } from "./ArreteCS";
import { Fenetre } from "./Fenetre";

const nf = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${nf(n)} ${n > 1 ? plusieurs : un}`;
const libelleRentree = (a: number) => `${a}-${a + 1}`;
/** Le jour de Paris, en secondes à minuit UTC (colonne Date de Grist). */
const aujourdhui = () => Date.parse(`${jourLocalIso()}T00:00:00Z`) / 1000;

/** §MESURES-HOOK — Les mesures décidées, lues à la demande (cette page seule s'en sert). */
export function useMesuresDecidees() {
  const [mesures, setMesures] = useState<MesureDecidee[]>([]);
  const [manquante, setManquante] = useState(false);
  const [charge, setCharge] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let actif = true;
    transport
      .lireTable("MesuresCarteScolaire")
      .then((l) => {
        if (!actif) return;
        setMesures(l.map((x) => versMesure(x as never)).filter((m) => m.rentree && m.uai));
        setManquante(false);
        setCharge(true);
      })
      // Le document n'a pas encore la table (« Mettre à jour le document »).
      .catch(() => actif && (setManquante(true), setCharge(true)));
    return () => {
      actif = false;
    };
  }, [version]);
  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  return { mesures, manquante, charge, recharger };
}

/** L'écriture commune des fenêtres : un message d'état, et la relecture une fois fait. */
function useEcriture(onFait: () => void) {
  const m = useMagasin();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const ecrire = async (actions: unknown[]) => {
    setEnvoi(true);
    setErreur("");
    try {
      await m.ecrireAvecSignal(actions as never);
      onFait();
      return true;
    } catch {
      setErreur("L'enregistrement a échoué. Réessayez.");
      return false;
    } finally {
      setEnvoi(false);
    }
  };
  return { ecrire, envoi, erreur, email: m.session.email };
}

type FiltrePhase = PhaseMesure | "toutes";

export function OngletMesures({ ecoles, constats, cible, simulees, scenarios, ligneDe }: {
  ecoles: EcoleCS[];
  constats: Constat[];
  /** La rentrée projetée (celle des mesures simulées). */
  cible: number;
  /** Vos mesures simulées (onglet Projections). */
  simulees: Record<string, number>;
  scenarios: Scenario[];
  /** La ligne projetée d'une école pour un jeu de mesures (classes avant et après). */
  ligneDe: (jeu: Record<string, number>) => (uai: string) => LigneSimulee | null;
}) {
  const { mesures, manquante, charge, recharger } = useMesuresDecidees();
  const rentreesConstat = useMemo(() => [...new Set(constats.map((c) => Number(c.rentree.slice(0, 4))).filter(Boolean))], [constats]);
  const rentrees = useMemo(() => [...new Set([...mesures.map((m) => m.rentree), ...(cible ? [cible] : []), ...rentreesConstat.filter((a) => mesures.some((m) => m.rentree === a))])].sort((a, b) => b - a), [mesures, cible, rentreesConstat]);
  // Par défaut : une rentrée dont des conditionnelles attendent un constat déjà importé, sinon la rentrée projetée.
  const parDefaut = useMemo(() => rentrees.find((a) => rentreesConstat.includes(a) && mesures.some((m) => m.rentree === a && etatConditionnelle(m).enAttente)) ?? (cible || rentrees[0] || 0), [rentrees, rentreesConstat, mesures, cible]);
  const [choisie, setChoisie] = useState<number | null>(null);
  const rentree = choisie !== null && rentrees.includes(choisie) ? choisie : parDefaut;
  // La rentrée par défaut est retenue dès la lecture : trancher les conditionnelles ne doit pas faire sauter la page à une autre rentrée.
  useEffect(() => {
    if (charge && choisie === null && parDefaut) setChoisie(parDefaut);
  }, [charge, choisie, parDefaut]);
  const [phase, setPhase] = useState<FiltrePhase>("toutes");
  const [edition, setEdition] = useState<{ id: number; champs: ChampsMesure } | null>(null);
  const [trancher, setTrancher] = useState(false);
  const [reprendre, setReprendre] = useState(false);
  // 0.92.0 (§ARRETE-FENETRE) : l'arrêté et les courriers aux maires.
  const [arrete, setArrete] = useState(false);

  const dela = useMemo(() => mesures.filter((m) => m.rentree === rentree), [mesures, rentree]);
  const visibles = useMemo(() => dela.filter((m) => phase === "toutes" || m.phase === phase), [dela, phase]);
  const parties = useMemo(() => {
    const r = new Map<PartieArrete, MesureDecidee[]>();
    for (const m of visibles) {
      const p = partieArrete(m);
      r.set(p, [...(r.get(p) ?? []), m]);
    }
    for (const l of r.values()) l.sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
    return [...r].sort((a, b) => a[0] - b[0]);
  }, [visibles]);

  const constatsDela = useMemo(() => new Map(constats.filter((c) => c.rentree === libelleRentree(rentree)).map((c) => [c.uai, c])), [constats, rentree]);
  const aConstat = constatsDela.size > 0;
  const propositions = useMemo(() => conditionnellesATrancher(mesures, rentree, (uai) => constatsDela.get(uai)?.effTotal ?? null), [mesures, rentree, constatsDela]);

  const ouverts = dela.filter((m) => estPoste(m.nature) && m.quantite > 0 && m.statut !== "annulee").reduce((s, m) => s + m.quantite, 0);
  const fermes = dela.filter((m) => estPoste(m.nature) && m.quantite < 0 && m.statut !== "annulee").reduce((s, m) => s - m.quantite, 0);
  const decharges = dela.filter((m) => !estPoste(m.nature)).length;
  const moyens = useMemo(() => moyensConditionnels(mesures, rentree), [mesures, rentree]);
  const fiche = (uai: string) => ecoles.find((e) => e.uai === uai);

  if (!charge) return <p className="etat-vide">Lecture des mesures…</p>;
  if (manquante) {
    return (
      <div className="fr-alert fr-alert--info fr-alert--sm">
        <p>Le document Grist n'a pas encore la table des mesures décidées : un administrateur la crée avec « Mettre à jour le document » (Paramètres).</p>
      </div>
    );
  }
  return (
    <section aria-label="Mesures décidées" className="md">
      <div className="pj-barre">
        {rentrees.length > 1 && (
          <div className="md-rentree">
            <label className="fr-label" htmlFor="md-rentree">Rentrée</label>
            <select id="md-rentree" className="fr-select" value={rentree} onChange={(e) => setChoisie(Number(e.target.value))}>
              {rentrees.map((a) => (
                <option key={a} value={a}>{libelleRentree(a)}</option>
              ))}
            </select>
          </div>
        )}
        <div className="segments" role="radiogroup" aria-label="Phase">
          {([{ id: "toutes", court: "Toutes les phases" }, ...PHASES] as { id: FiltrePhase; court: string }[]).map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={phase === p.id} className="segments__option" onClick={() => setPhase(p.id)}>
              {p.court}
            </button>
          ))}
        </div>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-add-line" onClick={() => setEdition({ id: 0, champs: mesureVide(rentree, phase === "toutes" ? "ph1" : phase) })}>
          Ajouter une mesure
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-download-line" title="Inscrire les ouvertures et fermetures simulées dans l'onglet Projections, ou celles d'un scénario" onClick={() => setReprendre(true)}>
          Reprendre des mesures simulées
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-file-text-line" title="L'arrêté Excel de la phase et les courriers aux maires" onClick={() => setArrete(true)}>
          Arrêté et courriers
        </button>
      </div>

      {propositions.length > 0 && (
        <div className={`md-attente${aConstat ? " md-attente--pret" : ""}`}>
          <span className={`${aConstat ? "fr-icon-scales-3-line" : "fr-icon-time-line"} md-attente__icone`} aria-hidden="true" />
          <div className="md-attente__texte">
            <p className="fr-mb-0">
              <strong>{pluriel(propositions.length, "mesure conditionnelle attend", "mesures conditionnelles attendent")} le constat de rentrée {libelleRentree(rentree)}.</strong>
            </p>
            <p className="fr-text--sm fr-mb-0">
              {aConstat
                ? `Le constat est importé : l'outil propose de lever ou d'annuler chacune, vous validez.`
                : "Dès que le constat de cette rentrée sera importé (onglet Écoles), l'outil proposera de lever ou d'annuler chacune."}
            </p>
          </div>
          <button type="button" className={`fr-btn fr-btn--sm${aConstat ? "" : " fr-btn--secondary"}`} onClick={() => setTrancher(true)}>
            {aConstat ? "Trancher les conditionnelles" : "Les voir"}
          </button>
        </div>
      )}

      {!dela.length ? (
        <div className="sr-vide">
          <span className="fr-icon-survey-line sr-vide__icone" aria-hidden="true" />
          <p className="fr-text--lg fr-mb-1w"><strong>Aucune mesure inscrite pour la rentrée {libelleRentree(rentree)}.</strong></p>
          <p className="fr-text--sm">
            Inscrivez ici les mesures présentées puis votées : ouvertures et fermetures de postes, décharges de direction. Une mesure peut être <strong>conditionnelle</strong> : l'outil la suivra jusqu'au constat de rentrée et proposera de la lever ou de l'annuler. Le plus simple : reprendre les mesures simulées dans l'onglet Projections.
          </p>
        </div>
      ) : (
        <>
          <div className="cs-chiffres pj-chiffres">
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Postes ajoutés</span>
              <span className="cs-chiffre__valeur">{nf(ouverts)}</span>
            </div>
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Postes retirés</span>
              <span className="cs-chiffre__valeur">{nf(fermes)}</span>
            </div>
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Décharges</span>
              <span className="cs-chiffre__valeur">{nf(decharges)}</span>
            </div>
            <div className="cs-chiffre" title="Une ouverture conditionnelle réserve un poste, que la DPE ne pourvoit pas encore">
              <span className="cs-chiffre__titre">Postes bloqués (conditionnelles)</span>
              <span className="cs-chiffre__valeur">{nf(moyens.bloques)}</span>
            </div>
            {moyens.liberes > 0 && (
              <div className="cs-chiffre" title="Les ouvertures conditionnelles annulées rendent leur poste, pour d'autres ajustements">
                <span className="cs-chiffre__titre">Postes libérés (annulations)</span>
                <span className="cs-chiffre__valeur">{nf(moyens.liberes)}</span>
              </div>
            )}
          </div>
          {!visibles.length ? (
            <p className="etat-vide">Aucune mesure pour cette phase.</p>
          ) : (
            <div className="fr-table fr-table--sm fr-table--no-caption md-table">
              <table>
                <caption>Mesures de la rentrée {libelleRentree(rentree)}</caption>
                <thead>
                  <tr>
                    <th scope="col">N° UAI</th>
                    <th scope="col">Commune - école</th>
                    <th scope="col" className="md-num">+</th>
                    <th scope="col" className="md-num">−</th>
                    <th scope="col">Observations</th>
                    <th scope="col">Phase</th>
                    <th scope="col">État</th>
                    <th scope="col"><span className="fr-sr-only">Actions</span></th>
                  </tr>
                </thead>
                {parties.map(([p, ls]) => (
                  <tbody key={p}>
                    <tr className="md-partie">
                      <th scope="rowgroup" colSpan={8}>{PARTIES_ARRETE[p]}</th>
                    </tr>
                    {ls.map((m) => (
                      <LigneMesure key={m.id} m={m} onModifier={() => setEdition({ id: m.id, champs: m })} />
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </>
      )}

      {edition && <FenetreMesure id={edition.id} initiale={edition.champs} ecoles={ecoles} mesures={mesures} onFait={recharger} onFermer={() => setEdition(null)} />}
      {trancher && <FenetreTrancher propositions={propositions} aConstat={aConstat} rentree={rentree} fiche={fiche} onFait={recharger} onFermer={() => setTrancher(false)} />}
      {arrete && <FenetreArrete rentree={rentree} phase={phase === "toutes" ? undefined : phase} onModifie={recharger} onFermer={() => setArrete(false)} />}
      {reprendre && <FenetreReprendre cible={cible} simulees={simulees} scenarios={scenarios} ligneDe={ligneDe} mesures={mesures} onFait={recharger} onFermer={() => setReprendre(false)} />}
    </section>
  );
}

/** L'état d'une mesure en une pastille : votée, levée, « conditionnelle · seuil 150 »… */
function EtatMesure({ m }: { m: MesureDecidee }) {
  const e = etatConditionnelle(m);
  const statut = STATUTS.find((s) => s.id === m.statut)!.nom;
  if (e.enAttente) {
    return (
      <span className="md-etat md-etat--attente" title={m.condition || undefined}>
        Conditionnelle{m.seuil ? ` · seuil ${nf(m.seuil)}` : ""}
        <span className="md-etat__sous">{statut.toLowerCase()}, en attente du constat</span>
      </span>
    );
  }
  const classe = m.statut === "levee" ? "md-etat--levee" : m.statut === "annulee" ? "md-etat--annulee" : m.statut === "votee" ? "md-etat--votee" : "";
  return (
    <span className={`md-etat ${classe}`}>
      {statut}
      {m.conditionnelle && <span className="md-etat__sous">conditionnelle</span>}
    </span>
  );
}

function LigneMesure({ m, onModifier }: { m: MesureDecidee; onModifier: () => void }) {
  const q = Math.abs(m.quantite);
  return (
    <tr className={m.statut === "annulee" ? "md-ligne--annulee" : undefined}>
      <td className="md-uai">{m.uai}</td>
      <td>{m.libelle || m.uai}</td>
      <td className="md-num">{m.quantite > 0 ? nf(q) : ""}</td>
      <td className="md-num">{m.quantite < 0 ? nf(q) : ""}</td>
      <td>{observationDe(m)}</td>
      <td>{PHASES.find((p) => p.id === m.phase)!.court}</td>
      <td><EtatMesure m={m} /></td>
      <td>
        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-edit-line" title={`Modifier la mesure de ${m.libelle || m.uai}`} aria-label={`Modifier la mesure de ${m.libelle || m.uai}`} onClick={onModifier} />
      </td>
    </tr>
  );
}

/**
 * §MESURES-FENETRE — Saisir ou modifier une mesure. L'école se choisit dans l'annuaire (le libellé de
 * l'arrêté s'en déduit) ; l'observation reste vide tant qu'on accepte celle que propose l'outil.
 */
function FenetreMesure({ id, initiale, ecoles, mesures, onFait, onFermer }: { id: number; initiale: ChampsMesure; ecoles: EcoleCS[]; mesures: MesureDecidee[]; onFait: () => void; onFermer: () => void }) {
  const { ecrire, envoi, erreur, email } = useEcriture(onFait);
  const [c, setC] = useState<ChampsMesure>(initiale);
  const [recherche, setRecherche] = useState(initiale.libelle ? `${initiale.libelle} (${initiale.uai})` : "");
  const [supprimer, setSupprimer] = useState(false);
  const maj = (p: Partial<ChampsMesure>) => setC((x) => ({ ...x, ...p }));
  const poste = estPoste(c.nature);
  const sens = c.quantite < 0 ? -1 : 1;
  const ouvertes = useMemo(() => ecoles.filter((e) => e.ouverte && e.statut !== "Privé").sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr")), [ecoles]);
  const options = useMemo(() => ouvertes.map((e) => ({ e, texte: `${libelleArrete(e.commune, e.nom)} (${e.uai})` })), [ouvertes]);

  const choisirEcole = (texte: string) => {
    setRecherche(texte);
    const uai = texte.match(/\((\d{7}[A-Z])\)\s*$/)?.[1] ?? (/^\d{7}[A-Z]$/.test(texte.trim().toUpperCase()) ? texte.trim().toUpperCase() : "");
    const e = uai ? ecoles.find((x) => x.uai === uai) : undefined;
    if (e) maj({ uai: e.uai, libelle: libelleArrete(e.commune, e.nom), ...(id ? {} : { nature: e.type === "maternelle" ? "poste-pre" : c.nature }) });
    else if (uai) maj({ uai, libelle: c.libelle });
  };
  const proposee = observationProposee(c);
  const liees = id ? mesures.filter((m) => m.mesureLiee === id) : [];
  const valide = /^\d{7}[A-Z]$/.test(c.uai) && c.quantite !== 0 && Number.isFinite(c.quantite);

  const enregistrer = async () => {
    const statutChange = id && initiale.statut !== c.statut;
    const champs = champsMesure({ ...c, statutLe: statutChange ? aujourdhui() : c.statutLe }, email, !id);
    if (await ecrire([id ? ["UpdateRecord", "MesuresCarteScolaire", id, champs] : ["AddRecord", "MesuresCarteScolaire", null, champs]])) onFermer();
  };

  return (
    <Fenetre titre={id ? "Modifier la mesure" : "Ajouter une mesure"} onFermer={onFermer} large>
      <div className="md-form">
        <div className="fr-input-group md-form__large">
          <label className="fr-label" htmlFor="md-ecole">École <span className="fr-hint-text">Tapez la commune ou le nom, ou l'UAI</span></label>
          <input id="md-ecole" className="fr-input" list="md-ecoles" value={recherche} onChange={(e) => choisirEcole(e.target.value)} autoComplete="off" />
          <datalist id="md-ecoles">
            {options.map((o) => (
              <option key={o.e.uai} value={o.texte} />
            ))}
          </datalist>
        </div>
        <div className="fr-input-group md-form__large">
          <label className="fr-label" htmlFor="md-libelle">Libellé dans l'arrêté</label>
          <input id="md-libelle" className="fr-input" value={c.libelle} onChange={(e) => maj({ libelle: e.target.value })} placeholder="COMMUNE - École …" />
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="md-nature">Nature</label>
          <select id="md-nature" className="fr-select" value={c.nature} onChange={(e) => {
            const n = e.target.value as NatureMesure;
            maj({ nature: n, quantite: estPoste(n) ? sens : poste ? sens * 0.25 : c.quantite });
          }}>
            {NATURES.map((n) => (
              <option key={n.id} value={n.id}>{n.nom}</option>
            ))}
          </select>
        </div>
        <fieldset className="md-form__sens">
          <legend className="fr-label">Sens</legend>
          <div className="segments" role="radiogroup" aria-label="Sens de la mesure">
            {[1, -1].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={sens === s} className="segments__option" onClick={() => maj({ quantite: s * Math.abs(c.quantite || 1) })}>
                {s > 0 ? (poste ? "Ajout (+)" : "Hausse (+)") : poste ? "Retrait (−)" : "Baisse (−)"}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="md-quantite">{poste ? "Nombre de postes" : "Quotité (telle qu'imprimée)"}</label>
          <input id="md-quantite" className="fr-input" type="number" min={poste ? 1 : 0.01} step={poste ? 1 : 0.01} value={Math.abs(c.quantite) || ""} onChange={(e) => maj({ quantite: sens * Math.abs(Number(e.target.value.replace(",", ".")) || 0) })} />
        </div>
        {poste ? (
          <>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="md-rang">Rang du poste <span className="fr-hint-text">« 6e poste »</span></label>
              <input id="md-rang" className="fr-input" type="number" min={0} value={c.rang || ""} onChange={(e) => maj({ rang: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="md-classes">Classes après la mesure</label>
              <input id="md-classes" className="fr-input" type="number" min={0} value={c.classesApres || ""} onChange={(e) => maj({ classesApres: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
            </div>
          </>
        ) : (
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="md-decharge">Décharge après la mesure</label>
            <select id="md-decharge" className="fr-select" value={String(c.dechargeApres)} onChange={(e) => maj({ dechargeApres: Number(e.target.value) })}>
              <option value="0">Non précisée</option>
              <option value="0.25">0,25</option>
              <option value={String(1 / 3)}>0,33</option>
              <option value="0.5">0,5</option>
              <option value="1">Décharge totale</option>
            </select>
          </div>
        )}

        <fieldset className="md-form__large md-form__phase">
          <legend className="fr-label">Phase</legend>
          <div className="segments" role="radiogroup" aria-label="Phase de la mesure">
            {PHASES.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={c.phase === p.id} className="segments__option" title={p.nom} onClick={() => maj({ phase: p.id, dejaArretee: dejaArreteeParDefaut(p.id) })}>
                {p.nom}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="md-statut">Où en est-elle ?</label>
          <select id="md-statut" className="fr-select" value={c.statut} onChange={(e) => maj({ statut: e.target.value as StatutMesure })}>
            {STATUTS.filter((s) => c.conditionnelle || s.id === "proposee" || s.id === "votee").map((s) => (
              <option key={s.id} value={s.id}>{s.nom}</option>
            ))}
          </select>
        </div>

        <div className="md-form__large md-cond">
          <div className="fr-toggle fr-toggle--label-left">
            <input type="checkbox" className="fr-toggle__input" id="md-conditionnelle" checked={c.conditionnelle} onChange={(e) => maj({ conditionnelle: e.target.checked, statut: !e.target.checked && (c.statut === "levee" || c.statut === "annulee") ? "votee" : c.statut })} />
            <label className="fr-toggle__label" htmlFor="md-conditionnelle">Mesure conditionnelle (levée ou annulée au constat de rentrée)</label>
          </div>
          {c.conditionnelle && (
            <div className="md-cond__champs">
              <div className="fr-input-group">
                <label className="fr-label" htmlFor="md-seuil">Seuil d'effectif <span className="fr-hint-text">Élèves de l'école au constat ; vide si la condition est autre</span></label>
                <input id="md-seuil" className="fr-input" type="number" min={0} value={c.seuil || ""} onChange={(e) => maj({ seuil: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
              </div>
              <div className="fr-input-group">
                <label className="fr-label" htmlFor="md-condition">Condition en mots <span className="fr-hint-text">Facultatif</span></label>
                <input id="md-condition" className="fr-input" value={c.condition} onChange={(e) => maj({ condition: e.target.value })} placeholder={c.seuil ? `Si ${c.seuil} élèves au constat` : "Si…"} />
              </div>
              <div className="fr-checkbox-group fr-checkbox-group--sm md-form__large">
                <input type="checkbox" id="md-arretee" checked={c.dejaArretee} onChange={(e) => maj({ dejaArretee: e.target.checked })} />
                <label className="fr-label" htmlFor="md-arretee">
                  Déjà inscrite à un arrêté
                  <span className="fr-hint-text">Annulée, elle fera alors un retrait dans l'arrêté de rentrée ; sinon, c'est sa levée qui l'y fera entrer.</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="fr-input-group md-form__large">
          <label className="fr-label" htmlFor="md-observation">Observation dans l'arrêté <span className="fr-hint-text">Laissez vide pour garder celle que propose l'outil</span></label>
          <input id="md-observation" className="fr-input" value={c.observation} onChange={(e) => maj({ observation: e.target.value })} placeholder={proposee} />
          {!c.observation && proposee && <p className="fr-text--xs fr-mb-0 md-propose">Proposée : « {proposee} »</p>}
        </div>
        <div className="fr-input-group md-form__large">
          <label className="fr-label" htmlFor="md-commentaire">Note pour l'équipe <span className="fr-hint-text">N'apparaît pas dans l'arrêté</span></label>
          <input id="md-commentaire" className="fr-input" value={c.commentaire} onChange={(e) => maj({ commentaire: e.target.value })} />
        </div>
      </div>
      {erreur && <p className="fr-error-text">{erreur}</p>}
      <div className="fenetre__actions md-actions">
        {id > 0 && (supprimer ? (
          <span className="md-actions__confirmer" role="group" aria-label="Confirmer la suppression">
            <span className="fr-text--sm">{liees.length ? `Supprimer cette mesure (et laisser ${pluriel(liees.length, "mesure liée")}) ?` : "Supprimer cette mesure ?"}</span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setSupprimer(false)}>Garder</button>
            <button type="button" className="fr-btn fr-btn--sm" disabled={envoi} onClick={() => void ecrire([["RemoveRecord", "MesuresCarteScolaire", id]]).then((ok) => ok && onFermer())}>Supprimer</button>
          </span>
        ) : (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-delete-line" onClick={() => setSupprimer(true)}>Supprimer</button>
        ))}
        <span className="md-actions__espace" />
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
        <button type="button" className="fr-btn" disabled={envoi || !valide} title={valide ? undefined : "Choisissez une école et une quantité"} onClick={() => void enregistrer()}>
          {id ? "Enregistrer" : "Ajouter la mesure"}
        </button>
      </div>
    </Fenetre>
  );
}

type Choix = "levee" | "annulee" | "plus-tard";

/**
 * §CONDITIONNELLES-FENETRE — Trancher les conditionnelles au constat. Chaque mesure arrive avec la
 * décision que propose le constat (cochée d'avance) et sa raison ; l'agent change ce qu'il veut et
 * enregistre tout d'un geste. Sans seuil ou sans constat, rien n'est coché : « Plus tard ».
 */
function FenetreTrancher({ propositions, aConstat, rentree, fiche, onFait, onFermer }: {
  propositions: PropositionConstat[];
  aConstat: boolean;
  rentree: number;
  fiche: (uai: string) => EcoleCS | undefined;
  onFait: () => void;
  onFermer: () => void;
}) {
  const { ecrire, envoi, erreur, email } = useEcriture(onFait);
  const [choix, setChoix] = useState<Record<number, Choix>>(() => Object.fromEntries(propositions.map((p) => [p.mesure.id, p.decision ?? "plus-tard"])));
  const decidees = propositions.filter((p) => choix[p.mesure.id] !== "plus-tard");
  // Les postes que rendraient les ouvertures annulées, pour d'autres ajustements.
  const rendus = propositions.filter((p) => choix[p.mesure.id] === "annulee" && estPoste(p.mesure.nature) && p.mesure.quantite > 0).reduce((s, p) => s + p.mesure.quantite, 0);
  const enregistrer = async () => {
    const jour = aujourdhui();
    const actions = decidees.map((p) => ["UpdateRecord", "MesuresCarteScolaire", p.mesure.id, champsMesure({ ...p.mesure, statut: choix[p.mesure.id] as StatutMesure, statutLe: jour }, email, false)]);
    if (await ecrire(actions)) onFermer();
  };
  return (
    <Fenetre titre={`Trancher les conditionnelles · rentrée ${libelleRentree(rentree)}`} onFermer={onFermer} large>
      <p className="fr-text--sm">
        {aConstat
          ? "Pour chaque mesure, l'outil a comparé l'effectif de l'école au constat de rentrée et le seuil de la condition. Sa proposition est cochée : changez ce que vous voulez, puis enregistrez."
          : "Le constat de cette rentrée n'est pas encore importé : vous pouvez déjà trancher une mesure dont vous connaissez le sort."}
      </p>
      <ul className="md-trancher">
        {propositions.map((p) => {
          const m = p.mesure;
          const e = fiche(m.uai);
          const nom = m.libelle || (e ? libelleArrete(e.commune, e.nom) : m.uai);
          const sens = m.quantite < 0 ? "Fermeture" : "Ouverture";
          return (
            <li key={m.id} className="md-trancher__ligne">
              <div className="md-trancher__quoi">
                <p className="fr-mb-0"><strong>{nom}</strong></p>
                <p className="fr-text--sm fr-mb-0">
                  {sens} conditionnelle {PHASES.find((x) => x.id === m.phase)!.court}{m.condition ? ` · ${m.condition}` : ""}
                </p>
                <p className={`fr-text--sm fr-mb-0 md-trancher__raison${p.decision ? ` md-trancher__raison--${p.decision}` : ""}`}>{p.raison}</p>
              </div>
              <div className="segments" role="radiogroup" aria-label={`Décision pour ${nom}`}>
                {(["levee", "annulee", "plus-tard"] as Choix[]).map((x) => (
                  <button key={x} type="button" role="radio" aria-checked={choix[m.id] === x} className="segments__option" onClick={() => setChoix((c) => ({ ...c, [m.id]: x }))}>
                    {x === "levee" ? "Lever" : x === "annulee" ? "Annuler" : "Plus tard"}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {rendus > 0 && (
        <p className="fr-text--sm md-rendus">
          <span className="fr-icon-arrow-go-back-line fr-icon--sm" aria-hidden="true" />
          <span>
            {propositions.filter((p) => choix[p.mesure.id] === "annulee").length > 1 ? "Ces annulations rendent" : "Cette annulation rend"} <strong>{pluriel(rendus, "poste")}</strong>, disponible{rendus > 1 ? "s" : ""} pour d'autres ajustements.
          </span>
        </p>
      )}
      <p className="fr-text--xs texte-discret">
        Lever une mesure la rend ferme ; l'annuler l'abandonne. L'arrêté de rentrée en tient compte : une mesure levée qui n'était pas encore arrêtée y entre, une mesure annulée déjà arrêtée y fait un retrait.
      </p>
      {erreur && <p className="fr-error-text">{erreur}</p>}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Fermer</button>
        <button type="button" className="fr-btn" disabled={envoi || !decidees.length} onClick={() => void enregistrer()}>
          {decidees.length ? `Enregistrer ${pluriel(decidees.length, "décision")}` : "Aucune décision à enregistrer"}
        </button>
      </div>
    </Fenetre>
  );
}

/** §MESURES-REPRENDRE — Inscrire d'un geste les mesures simulées (les vôtres ou celles d'un scénario). */
function FenetreReprendre({ cible, simulees, scenarios, ligneDe, mesures, onFait, onFermer }: {
  cible: number;
  simulees: Record<string, number>;
  scenarios: Scenario[];
  ligneDe: (jeu: Record<string, number>) => (uai: string) => LigneSimulee | null;
  mesures: MesureDecidee[];
  onFait: () => void;
  onFermer: () => void;
}) {
  const { ecrire, envoi, erreur, email } = useEcriture(onFait);
  const duMoment = scenarios.filter((s) => s.rentree === cible);
  const [source, setSource] = useState<string>(Object.keys(simulees).length || !duMoment.length ? "moi" : String(duMoment[0].id));
  const [phase, setPhase] = useState<PhaseMesure>("ph1");
  const [statut, setStatut] = useState<StatutMesure>("proposee");
  const jeu = source === "moi" ? simulees : (duMoment.find((s) => String(s.id) === source)?.mesures ?? {});
  const { nouvelles, deja } = useMemo(() => mesuresDepuisSimulation(jeu, ligneDe(jeu), mesures, cible, phase, statut), [jeu, ligneDe, mesures, cible, phase, statut]);
  const inscrire = async () => {
    if (await ecrire(nouvelles.map((n) => ["AddRecord", "MesuresCarteScolaire", null, champsMesure(n, email, true)]))) onFermer();
  };
  return (
    <Fenetre titre={`Reprendre des mesures simulées · rentrée ${libelleRentree(cible)}`} onFermer={onFermer} large>
      <p className="fr-text--sm">
        Les ouvertures et fermetures simulées deviennent des mesures, une par école, avec le rang du poste et les classes après la mesure. Vous les rendrez ensuite conditionnelles, une à une, si besoin.
      </p>
      <div className="md-form">
        <div className="fr-select-group md-form__large">
          <label className="fr-label" htmlFor="md-source">Mesures à reprendre</label>
          <select id="md-source" className="fr-select" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="moi">Vos mesures simulées ({pluriel(Object.values(simulees).filter(Boolean).length, "école")})</option>
            {duMoment.map((s) => (
              <option key={s.id} value={String(s.id)}>Scénario « {s.nom} » ({pluriel(Object.values(s.mesures).filter(Boolean).length, "école")})</option>
            ))}
          </select>
        </div>
        <fieldset className="md-form__large md-form__phase">
          <legend className="fr-label">Phase</legend>
          <div className="segments" role="radiogroup" aria-label="Phase des mesures">
            {PHASES.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={phase === p.id} className="segments__option" onClick={() => setPhase(p.id)}>
                {p.nom}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="md-statut-r">Où en sont-elles ?</label>
          <select id="md-statut-r" className="fr-select" value={statut} onChange={(e) => setStatut(e.target.value as StatutMesure)}>
            <option value="proposee">Proposées</option>
            <option value="votee">Votées</option>
          </select>
        </div>
      </div>
      {nouvelles.length > 0 ? (
        <ul className="md-apercu">
          {nouvelles.map((n) => (
            <li key={n.uai}>
              <span className={`md-apercu__q md-apercu__q--${n.quantite > 0 ? "plus" : "moins"}`}>{n.quantite > 0 ? `+${n.quantite}` : `−${-n.quantite}`}</span>
              <span>{n.libelle}</span>
              <span className="texte-discret fr-text--sm">{observationProposee(n)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="etat-vide">{Object.keys(jeu).length ? "Toutes ces mesures sont déjà inscrites pour cette phase." : "Aucune mesure simulée : simulez d'abord des ouvertures et fermetures dans l'onglet Projections."}</p>
      )}
      {deja.length > 0 && <p className="fr-text--xs texte-discret">Déjà inscrites pour cette phase, laissées telles quelles : {deja.join(", ")}.</p>}
      {erreur && <p className="fr-error-text">{erreur}</p>}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
        <button type="button" className="fr-btn" disabled={envoi || !nouvelles.length} onClick={() => void inscrire()}>
          {nouvelles.length ? `Inscrire ${pluriel(nouvelles.length, "mesure")}` : "Rien à inscrire"}
        </button>
      </div>
    </Fenetre>
  );
}
