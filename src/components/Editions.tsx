/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MODELES-ASSISTANT — L'assistant « Préparer l'édition suivante » et la fenêtre des modèles.
 */
import { FormEvent, useMemo, useState } from "react";
import { PastilleRepere } from "./Reperes";
import { useReperes } from "../hooks/useReperes";
import { actionsContexteModele, actionsReprendreContexte, LigneRepere, Placement, placementsDe, texteDisparu } from "../lib/reperes";
import { useMagasin } from "../donnees/magasin";
import { Dossier, Modele } from "../donnees/modele";
import { actionHistorique } from "../donnees/actions";
import { dateSaisieVersGrist, versListeGrist } from "../donnees/valeurs";
import { estEncadrant, nomAgent } from "../lib/agents";
import { versIso } from "../lib/conges";
import { aujourdhui, dateCourte } from "../lib/dates";
import { agentsAffectables } from "../lib/droits";
import {
  decalageAnnees, derniereEdition, editionSuivante, peutCreerDepuis, peutGererModele, Structure, structureDepuisDossier, structureDepuisModele, titreModele,
} from "../lib/modeles";
import { aller } from "../navigation";
import { Fenetre } from "./Fenetre";
import { ErreurSaisie, MessageErreur } from "./Erreur";

export type Source = { type: "dossier"; dossier: Dossier } | { type: "modele"; modele: Modele };

interface Ligne {
  garder: boolean;
  titre: string;
  /** Date saisie (« 2027-01-15 ») ou vide. */
  date: string;
  /** Date de l'édition précédente, pour mémoire. */
  avant: number | null;
  note?: string;
}

/** Structure de départ d'une source (dossier précédent, ou modèle et sa dernière édition). */
export function useStructureSource(source: Source): { structure: Structure; precedent?: Dossier; modele?: Modele } {
  const m = useMagasin();
  return useMemo(() => {
    if (source.type === "dossier") {
      const d = source.dossier;
      return { structure: structureDepuisDossier(d, m.taches, m.jalons, m.etiquettes), precedent: d, modele: m.modeles.find((x) => x.id === d.modele) };
    }
    const mod = source.modele;
    const der = derniereEdition(mod, m.dossiers);
    const s = der ? structureDepuisDossier(der, m.taches, m.jalons, m.etiquettes) : undefined;
    return { structure: structureDepuisModele(mod, m.modelesTaches, m.modelesJalons, s), precedent: der, modele: mod };
  }, [source, m.taches, m.jalons, m.etiquettes, m.modeles, m.modelesTaches, m.modelesJalons, m.dossiers]);
}

/**
 * Assistant « Préparer l'édition suivante » : le dossier de l'an prochain, prérempli avec les
 * tâches et les jalons de l'édition précédente, dates décalées d'un an et modifiables.
 */
export function AssistantEdition({ source, onFermer }: { source: Source; onFermer: () => void }) {
  const m = useMagasin();
  const moi = m.moi!;
  const jour = aujourdhui();
  const { structure, precedent, modele } = useStructureSource(source);
  const annees = decalageAnnees(structure, jour);
  const suivante = useMemo(() => editionSuivante(structure, annees, m.fermetures), [structure, annees, m.fermetures]);
  const lignes = (liste: Structure["taches"], avant: Structure["taches"]): Ligne[] =>
    liste.map((x, i) => ({ garder: true, titre: x.titre, date: x.date ? versIso(x.date) : "", avant: avant[i]?.date ?? null, note: x.note }));
  const [titre, setTitre] = useState(suivante.titre);
  const [echeance, setEcheance] = useState(suivante.echeance ? versIso(suivante.echeance) : "");
  const [taches, setTaches] = useState<Ligne[]>(() => lignes(suivante.taches, structure.taches));
  const [jalons, setJalons] = useState<Ligne[]>(() => lignes(suivante.jalons, structure.jalons));
  const affectables = agentsAffectables(moi, structure.bureauPilote, m.agents);
  const responsableInitial = precedent && affectables.some((a) => a.id === precedent.responsable) ? precedent.responsable : moi.id;
  const [responsable, setResponsable] = useState(responsableInitial);
  const [erreur, setErreur] = useState<unknown>(null);
  const [envoi, setEnvoi] = useState(false);
  const autorise = peutCreerDepuis(moi, structure.bureauPilote);
  // 0.26.1 : le contexte à reprendre (§CONTEXTE-REPRISE) : celui de l'édition précédente, ou du modèle.
  const reprise = useContexteARepredre(precedent, modele);
  const [contexteGarde, setContexteGarde] = useState<Set<number> | null>(null);
  const gardes = contexteGarde ?? new Set(reprise.globaux.filter((x) => !x.aff.disparu).map((x) => x.p.id));
  const nouvelleAnnee = titre.match(/20\d\d(\s*[-–]\s*20\d\d)?/)?.[0];

  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!titre.trim()) return setErreur(new ErreurSaisie("Donnez un titre au dossier."));
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const id = await m.creer(
        "Dossiers",
        {
          Titre: titre.trim(),
          Description: structure.description,
          Type: structure.type || "Annuel",
          BureauPilote: structure.bureauPilote,
          Responsable: responsable,
          Echeance: dateSaisieVersGrist(echeance),
          Avancement: "À faire",
          Archive: false,
          Etiquettes: versListeGrist(structure.etiquettes),
          Modele: modele?.id || null,
          Precedent: precedent?.id || null,
        },
        titre.trim(),
      );
      const gardees = taches.filter((t) => t.garder && t.titre.trim());
      const jalonsGardes = jalons.filter((j) => j.garder && j.titre.trim());
      const origine = precedent ? `l'édition précédente « ${precedent.titre} »` : `le modèle « ${modele?.titre ?? ""} »`;
      const ids = await m.ecrireAvecSignal([
        ...gardees.map((t, i) => ["AddRecord", "Taches", null, { Dossier: id, Titre: t.titre.trim(), Responsable: responsable, Echeance: dateSaisieVersGrist(t.date), Avancement: "À faire", Ordre: i + 1, CreeLe: quand }]),
        ...jalonsGardes.map((j) => ["AddRecord", "Jalons", null, { Dossier: id, Titre: j.titre.trim(), Date: dateSaisieVersGrist(j.date), Note: j.note ?? "", CreeLe: quand }]),
        actionHistorique("Dossiers", id, "origine", "", origine, quand, id),
      ]);
      // Le contexte suit : éléments globaux cochés, et contexte local des tâches et jalons repris.
      const nouvellesTaches = new Map(gardees.map((t, i) => [t.titre.trim().toLowerCase(), Number(ids[i])]));
      const nouveauxJalons = new Map(jalonsGardes.map((j, i) => [j.titre.trim().toLowerCase(), Number(ids[gardees.length + i])]));
      const actionsContexte = actionsReprendreContexte(
        reprise.globaux.filter((x) => gardes.has(x.p.id)).map((x) => x.p),
        reprise.locaux,
        id,
        { taches: new Map(m.taches.map((t) => [t.id, t.titre])), jalons: new Map(m.jalons.map((j) => [j.id, j.titre])) },
        { taches: nouvellesTaches, jalons: nouveauxJalons },
        quand,
      );
      if (actionsContexte.length) await m.ecrireAvecSignal(actionsContexte);
      onFermer();
      aller({ page: "dossier", id });
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  };

  const tableau = (libelle: string, liste: Ligne[], changer: (l: Ligne[]) => void, idBase: string) =>
    liste.length > 0 && (
      <fieldset className="assistant__groupe">
        <legend className="fr-text--md fr-text--bold fr-mb-1w">{libelle}</legend>
        <table className="assistant__table">
          <thead>
            <tr>
              <th scope="col"><span className="fr-sr-only">Reprendre</span></th>
              <th scope="col">Intitulé</th>
              <th scope="col">Date</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((l, i) => {
              const maj = (p: Partial<Ligne>) => changer(liste.map((x, k) => (k === i ? { ...x, ...p } : x)));
              return (
                <tr key={i} className={l.garder ? "" : "assistant__ligne--ecartee"}>
                  <td>
                    <div className="fr-checkbox-group fr-checkbox-group--sm">
                      <input type="checkbox" id={`${idBase}-${i}`} checked={l.garder} onChange={(e) => maj({ garder: e.target.checked })} />
                      <label className="fr-label" htmlFor={`${idBase}-${i}`}><span className="fr-sr-only">Reprendre « {l.titre} »</span></label>
                    </div>
                  </td>
                  <td>
                    <input className="fr-input fr-input--sm" aria-label={`Intitulé (${libelle.toLowerCase()} ${i + 1})`} value={l.titre} disabled={!l.garder} onChange={(e) => maj({ titre: e.target.value })} />
                  </td>
                  <td>
                    <input className="fr-input" type="date" aria-label={`Date de « ${l.titre} »`} value={l.date} disabled={!l.garder} onChange={(e) => maj({ date: e.target.value })} />
                    {l.avant !== null && <span className="assistant__avant">l'an passé : {dateCourte(l.avant, jour)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </fieldset>
    );

  return (
    <Fenetre titre={nouvelleAnnee ? `Préparer « ${titre} »` : "Préparer l'édition suivante"} onFermer={onFermer} large>
      {!autorise ? (
        <p>Ce dossier est piloté par {structure.bureauPilote === "Division" ? "la division" : `le bureau ${structure.bureauPilote}`} : seul son encadrement peut en créer la nouvelle édition.</p>
      ) : (
        <form onSubmit={(e) => void creer(e)} noValidate>
          <p className="fr-text--sm texte-discret">
            Repris de {precedent ? <>« {precedent.titre} »</> : <>du modèle « {modele?.titre} »</>} : les dates sont celles de l'année précédente, décalées {annees > 1 ? `de ${annees} ans` : "d'un an"} (un jour non travaillé est avancé au jour ouvré précédent). Tout reste modifiable, ici puis dans le dossier.
          </p>
          <div className="champs-ligne">
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="ed-titre">Titre</label>
              <input id="ed-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="ed-echeance">Échéance du dossier</label>
              <input id="ed-echeance" className="fr-input" type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
            </div>
            {estEncadrant(moi) && affectables.length > 1 && (
              <div className="fr-select-group">
                <label className="fr-label" htmlFor="ed-responsable">Responsable</label>
                <select id="ed-responsable" className="fr-select" value={responsable} onChange={(e) => setResponsable(Number(e.target.value))}>
                  {affectables.map((a) => <option key={a.id} value={a.id}>{a.id === moi.id ? `${nomAgent(a)} (moi)` : nomAgent(a)}</option>)}
                </select>
              </div>
            )}
          </div>
          {tableau("Tâches", taches, setTaches, "ed-t")}
          {tableau("Jalons", jalons, setJalons, "ed-j")}
          {!taches.length && !jalons.length && <p className="texte-discret">Pas de tâche ni de jalon à reprendre : le dossier sera créé vide.</p>}
          {(reprise.globaux.length > 0 || reprise.locaux.length > 0) && (
            <fieldset className="assistant__groupe">
              <legend className="fr-text--md fr-text--bold fr-mb-1w">Contexte</legend>
              <ul className="assistant__contexte">
                {reprise.globaux.map(({ p, rep, aff }) => (
                  <li key={p.id}>
                    <div className="fr-checkbox-group fr-checkbox-group--sm">
                      <input
                        type="checkbox"
                        id={`ed-c-${p.id}`}
                        checked={gardes.has(p.id)}
                        onChange={(e) => {
                          const n = new Set(gardes);
                          if (e.target.checked) n.add(p.id);
                          else n.delete(p.id);
                          setContexteGarde(n);
                        }}
                      />
                      <label className="fr-label" htmlFor={`ed-c-${p.id}`}><span className="fr-sr-only">Reprendre « {aff.titre} »</span></label>
                    </div>
                    <PastilleRepere repere={rep} affiche={aff} compacte />
                    {aff.disparu && <span className="fr-hint-text">{texteDisparu(rep.type)}</span>}
                  </li>
                ))}
              </ul>
              {reprise.locaux.length > 0 && (
                <p className="fr-text--xs texte-discret fr-mb-0">
                  Et {reprise.locaux.length} élément{reprise.locaux.length > 1 ? "s" : ""} de contexte des tâches et des jalons : ils suivent leur tâche ou leur jalon s'ils sont repris.
                </p>
              )}
            </fieldset>
          )}
          {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
            <li><button type="submit" className="fr-btn" disabled={envoi}>Créer le dossier</button></li>
          </ul>
        </form>
      )}
    </Fenetre>
  );
}

/** Enregistrer un dossier comme modèle (ou mettre à jour son modèle). */
export function FenetreModele({ dossier: d, onFermer }: { dossier: Dossier; onFermer: () => void }) {
  const m = useMagasin();
  const existant = m.modeles.find((x) => x.id === d.modele);
  const structure = structureDepuisDossier(d, m.taches, m.jalons, m.etiquettes);
  const [titre, setTitre] = useState(existant?.titre ?? titreModele(d.titre));
  const [erreur, setErreur] = useState<unknown>(null);
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState(false);

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const valeurs = { Titre: titre.trim() || titreModele(d.titre), Description: d.description, Type: d.type, BureauPilote: d.bureauPilote, Etiquettes: versListeGrist(structure.etiquettes), Echeance: d.echeance, DossierSource: d.id };
      let id = existant?.id ?? 0;
      if (existant) {
        const anciens = [...m.modelesTaches.filter((t) => t.modele === id).map((t) => t.id)];
        const anciensJ = [...m.modelesJalons.filter((j) => j.modele === id).map((j) => j.id)];
        await m.ecrireAvecSignal([
          ["UpdateRecord", "Modeles", id, valeurs],
          ...(anciens.length ? [["BulkRemoveRecord", "ModelesTaches", anciens]] : []),
          ...(anciensJ.length ? [["BulkRemoveRecord", "ModelesJalons", anciensJ]] : []),
        ]);
      } else {
        id = Number((await m.ecrireAvecSignal([["AddRecord", "Modeles", null, { ...valeurs, CreeLe: quand }]]))[0]);
      }
      await m.ecrireAvecSignal([
        ...structure.taches.map((t, i) => ["AddRecord", "ModelesTaches", null, { Modele: id, Titre: t.titre, Ordre: i + 1, Echeance: t.date }]),
        ...structure.jalons.map((j) => ["AddRecord", "ModelesJalons", null, { Modele: id, Titre: j.titre, Date: j.date, Note: j.note ?? "" }]),
        ["UpdateRecord", "Dossiers", d.id, { Modele: id }],
        actionHistorique("Dossiers", d.id, "modèle", "", valeurs.Titre, quand, d.id),
        // 0.26.1 : le modèle garde le contexte global du dossier (§CONTEXTE-REPRISE).
        ...actionsContexteModele(id, placementsDe(m.placements, { modele: id }), placementsDe(m.placements, { dossier: d.id }), quand),
      ]);
      setFait(true);
    } catch (x) {
      setErreur(x);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre={existant ? "Mettre à jour le modèle" : "Enregistrer comme modèle"} onFermer={onFermer}>
      {fait ? (
        <>
          <p className="texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Modèle « {titre} » enregistré : {structure.taches.length} tâche{structure.taches.length > 1 ? "s" : ""} et {structure.jalons.length} jalon{structure.jalons.length > 1 ? "s" : ""}. L'an prochain, « Préparer l'édition suivante » créera le dossier en un clic.</p>
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
            <li><a className="fr-btn fr-btn--secondary" href="#/modeles" onClick={onFermer}>Voir les modèles</a></li>
            <li><button type="button" className="fr-btn" onClick={onFermer}>Fermer</button></li>
          </ul>
        </>
      ) : (
        <form onSubmit={(e) => void enregistrer(e)}>
          <p className="fr-text--sm">
            Le modèle garde la structure du dossier, sans les personnes ni l'avancement : {structure.taches.length} tâche{structure.taches.length > 1 ? "s" : ""}, {structure.jalons.length} jalon{structure.jalons.length > 1 ? "s" : ""}, les étiquettes d'équipe et officielles, et les dates comme repère pour l'an prochain.
            {existant && " Le modèle actuel sera remplacé par la structure de ce dossier."}
          </p>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="modele-titre">Nom du modèle<span className="fr-hint-text">Sans l'année : elle est ajoutée à chaque édition.</span></label>
            <input id="modele-titre" className="fr-input" value={titre} maxLength={80} onChange={(e) => setTitre(e.target.value)} />
          </div>
          {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
            <li><button type="submit" className="fr-btn" disabled={envoi}>{existant ? "Mettre à jour" : "Enregistrer le modèle"}</button></li>
          </ul>
        </form>
      )}
    </Fenetre>
  );
}

/** Dans la fiche : éditions précédente et suivante, modèle, et les deux actions. */
export function BlocEditions({ dossier: d, modifiable }: { dossier: Dossier; modifiable: boolean }) {
  const m = useMagasin();
  const [assistant, setAssistant] = useState(false);
  const [modele, setModele] = useState(false);
  const precedent = m.dossiers.find((x) => x.id === d.precedent);
  const suivante = m.dossiers.find((x) => x.precedent === d.id);
  const mod = m.modeles.find((x) => x.id === d.modele);
  const proposer = (d.type === "Annuel" || Boolean(mod)) && !suivante && peutCreerDepuis(m.moi, d.bureauPilote) && !m.enTantQue;
  const enregistrer = modifiable && !m.enTantQue && (!mod || peutGererModele(m.moi, mod));
  if (!precedent && !suivante && !mod && !proposer && !(enregistrer && d.type === "Annuel")) return null;
  return (
    <div className="editions">
      <span className="editions__liens">
        {precedent && <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-text--sm" href={`#/dossiers/${precedent.id}`}>Édition précédente : {precedent.titre}</a>}
        {suivante && <a className="fr-link fr-icon-arrow-right-line fr-link--icon-right fr-text--sm" href={`#/dossiers/${suivante.id}`}>Édition suivante : {suivante.titre}</a>}
        {mod && <a className="fr-link fr-text--sm" href="#/modeles">Modèle : {mod.titre}</a>}
      </span>
      <span className="editions__boutons">
        {enregistrer && (
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-save-line fr-btn--icon-left" onClick={() => setModele(true)}>
            {mod ? "Mettre à jour le modèle" : "Enregistrer comme modèle"}
          </button>
        )}
        {proposer && (
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-calendar-event-line fr-btn--icon-left" onClick={() => setAssistant(true)}>
            Préparer l'édition suivante
          </button>
        )}
      </span>
      {assistant && <AssistantEdition source={{ type: "dossier", dossier: d }} onFermer={() => setAssistant(false)} />}
      {modele && <FenetreModele dossier={d} onFermer={() => setModele(false)} />}
    </div>
  );
}

/**
 * Le contexte qu'un nouveau dossier peut reprendre : le contexte global de l'édition précédente,
 * complété par celui du modèle ; le contexte local des tâches et jalons de l'édition précédente.
 */
function useContexteARepredre(precedent?: Dossier, modele?: Modele) {
  const m = useMagasin();
  const r = useReperes();
  return useMemo(() => {
    const parId = new Map(m.reperes.map((x) => [x.id, x]));
    const vus = new Set<number>();
    const globaux = [...(precedent ? placementsDe(m.placements, { dossier: precedent.id }) : []), ...(modele ? placementsDe(m.placements, { modele: modele.id }) : [])]
      .filter((p) => !vus.has(p.repere) && vus.add(p.repere))
      .map((p) => ({ p, rep: parId.get(p.repere) }))
      .filter((x): x is { p: Placement; rep: LigneRepere } => Boolean(x.rep))
      .map((x) => ({ ...x, aff: r.afficher(x.rep) }));
    const locaux = precedent ? m.placements.filter((p) => p.dossier === precedent.id && (p.tache || p.jalon) && !p.liste && !p.modele) : [];
    return { globaux, locaux };
  }, [precedent, modele, m.placements, m.reperes]); // eslint-disable-line react-hooks/exhaustive-deps
}
