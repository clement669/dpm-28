/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ETIQUETTES-PAGE — La gestion des étiquettes : officielles, d'équipe, et les miennes.
 */
import { FormEvent, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { ChampTexte } from "../components/ChampTexte";
import { ChoixCouleur, PuceEtiquette } from "../components/Etiquette";
import { useMagasin } from "../donnees/magasin";
import { Etiquette } from "../donnees/modele";
import { normaliser, versListeGrist } from "../donnees/valeurs";
import { nomAgent, trouverAgent } from "../lib/agents";
import { couleurParDefaut, doublon, estDe, peutFusionner, peutGererEtiquette, porteesOfficielles } from "../lib/etiquettes";

type Action = unknown[];

/** Gestion des étiquettes : officielles, d'équipe, et les miennes (personnelles). */
export function Etiquettes() {
  const m = useMagasin();
  const [erreur, setErreur] = useState("");
  const signaler = (e: unknown) => setErreur(`L'enregistrement a échoué : ${e instanceof Error ? e.message : String(e)}`);
  const ecrire = (actions: Action[]) => m.ecrireAvecSignal(actions).catch(signaler);
  const usage = (id: number) => m.dossiers.filter((d) => d.etiquettes.includes(id)).length;

  /** Remplace (ou retire) une étiquette dans tous les dossiers qui la portent. */
  const actionsRemplacement = (source: number, cible?: number): Action[] =>
    m.dossiers
      .filter((d) => d.etiquettes.includes(source))
      .map((d) => {
        const ids = d.etiquettes.map((x) => (x === source ? cible : x)).filter((x): x is number => Boolean(x));
        return ["UpdateRecord", "Dossiers", d.id, { Etiquettes: versListeGrist([...new Set(ids)]) }];
      });

  const officielles = m.etiquettes.filter((e) => e.type === "Officielle");
  const equipe = m.etiquettes.filter((e) => e.type === "Équipe");
  const miennes = m.etiquettes.filter((e) => e.type === "Personnelle" && estDe(e, m.moi));
  const fusionnables = [...officielles, ...equipe];

  const ligne = (e: Etiquette) => {
    const gerable = peutGererEtiquette(e, m.moi);
    return (
      <LigneEtiquette
        key={e.id}
        etiquette={e}
        auteur={nomAgent(trouverAgent(m.agents, e.auteur)) || e.auteur}
        usage={usage(e.id)}
        gerable={gerable}
        cibles={peutFusionner(m.moi) && e.type !== "Personnelle" ? fusionnables.filter((x) => x.id !== e.id) : []}
        onRenommer={(nom) => void ecrire([["UpdateRecord", "Etiquettes", e.id, { Nom: nom, NomNormalise: normaliser(nom) }]])}
        onCouleur={(c) => void ecrire([["UpdateRecord", "Etiquettes", e.id, { Couleur: c }]])}
        onSupprimer={() => void ecrire([...actionsRemplacement(e.id), ["RemoveRecord", "Etiquettes", e.id]])}
        onFusionner={(cible) => void ecrire([...actionsRemplacement(e.id, cible), ["RemoveRecord", "Etiquettes", e.id]])}
      />
    );
  };

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Étiquettes <BoutonAide cible="etiquettes" /></h1>
      <p className="texte-intro texte-discret">
        Trois types d'étiquettes : les <strong>officielles</strong> (couleur commune, visibles de tous), celles <strong>d'équipe</strong> (visibles
        de ceux qui voient le dossier) et les <strong>personnelles</strong> (visibles de vous seul). Les étiquettes d'équipe et personnelles se
        créent directement sur un dossier, en tapant leur nom.
      </p>
      {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w"><p>{erreur}</p></div>}

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-flag-fill" aria-hidden="true" /> Officielles</h2>
        {porteesOfficielles(m.moi).length > 0 && <NouvelleOfficielle onErreur={signaler} />}
        {officielles.length === 0 ? <p className="etat-vide">Aucune étiquette officielle pour l'instant.</p> : <ul className="liste-etiquettes">{officielles.map(ligne)}</ul>}
      </section>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-team-line" aria-hidden="true" /> D'équipe</h2>
        {equipe.length === 0 ? <p className="etat-vide">Aucune étiquette d'équipe pour l'instant.</p> : <ul className="liste-etiquettes">{equipe.map(ligne)}</ul>}
      </section>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-lock-line" aria-hidden="true" /> Mes étiquettes personnelles</h2>
        {miennes.length === 0 ? <p className="etat-vide">Aucune étiquette personnelle. Sur un dossier, tapez un nom et choisissez « Perso ».</p> : <ul className="liste-etiquettes">{miennes.map(ligne)}</ul>}
      </section>
    </>
  );
}

interface PropsLigne {
  etiquette: Etiquette;
  auteur: string;
  usage: number;
  gerable: boolean;
  cibles: Etiquette[];
  onRenommer: (nom: string) => void;
  onCouleur: (c: string) => void;
  onSupprimer: () => void;
  onFusionner: (cible: number) => void;
}

function LigneEtiquette({ etiquette: e, auteur, usage, gerable, cibles, onRenommer, onCouleur, onSupprimer, onFusionner }: PropsLigne) {
  const [confirmer, setConfirmer] = useState(false);
  return (
    <li className="ligne-etiquette">
      <PuceEtiquette etiquette={e} auteur={auteur} />
      <span className="ligne-etiquette__nom">
        {gerable ? <ChampTexte valeur={e.nom} libelle={`Nom de l'étiquette « ${e.nom} »`} obligatoire onEnregistrer={onRenommer} /> : e.nom}
      </span>
      <span className="texte-discret fr-text--sm">
        {e.type === "Officielle" && e.portee ? `${e.portee === "Division" ? "Division" : `Bureau ${e.portee}`} · ` : ""}
        {usage} dossier{usage > 1 ? "s" : ""} · {auteur}
      </span>
      <span className="ligne-etiquette__actions">
        {gerable && <ChoixCouleur valeur={e.couleur} onChoisir={onCouleur} libelle={`Couleur de « ${e.nom} »`} />}
        {cibles.length > 0 && (
          <select className="fr-select fr-select--sm" aria-label={`Fusionner « ${e.nom} » dans une autre étiquette`} value="" onChange={(ev) => ev.target.value && onFusionner(Number(ev.target.value))}>
            <option value="">Fusionner dans…</option>
            {cibles.map((c) => (
              <option key={c.id} value={c.id}>{c.nom}{c.type === "Officielle" ? " (officielle)" : ""}</option>
            ))}
          </select>
        )}
        {gerable &&
          (confirmer ? (
            <span className="confirmation">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setConfirmer(false)}>Garder</button>
              <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => { setConfirmer(false); onSupprimer(); }}>
                Supprimer{usage ? ` (retirée de ${usage} dossier${usage > 1 ? "s" : ""})` : ""}
              </button>
            </span>
          ) : (
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-bin-line" title="Supprimer" aria-label={`Supprimer l'étiquette « ${e.nom} »`} onClick={() => setConfirmer(true)} />
          ))}
      </span>
    </li>
  );
}

function NouvelleOfficielle({ onErreur }: { onErreur: (e: unknown) => void }) {
  const m = useMagasin();
  const portees = porteesOfficielles(m.moi);
  const [nom, setNom] = useState("");
  const [portee, setPortee] = useState(portees[0]);
  const [couleur, setCouleur] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function creer(e: FormEvent) {
    e.preventDefault();
    const propre = nom.trim();
    if (!propre) return;
    if (doublon(propre, "Officielle", m.etiquettes, m.moi)) return setMessage("Une étiquette officielle porte déjà ce nom.");
    try {
      await m.ecrireAvecSignal([["AddRecord", "Etiquettes", null, {
        Nom: propre, NomNormalise: normaliser(propre), Type: "Officielle", Portee: portee,
        Couleur: couleur ?? couleurParDefaut(propre), CreeLe: Math.floor(Date.now() / 1000),
      }]]);
      setNom("");
      setCouleur(null);
      setMessage("");
    } catch (err) {
      onErreur(err);
    }
  }

  return (
    <form className="nouvelle-officielle" onSubmit={(e) => void creer(e)}>
      <input className="fr-input" aria-label="Nom de la nouvelle étiquette officielle" placeholder="Nouvelle étiquette officielle…" value={nom} onChange={(e) => { setNom(e.target.value); setMessage(""); }} />
      <select className="fr-select" aria-label="Bureau de l'étiquette" value={portee} onChange={(e) => setPortee(e.target.value)}>
        {portees.map((p) => (
          <option key={p} value={p}>{p === "Division" ? "Division" : `Bureau ${p}`}</option>
        ))}
      </select>
      <ChoixCouleur valeur={couleur ?? couleurParDefaut(nom || "?")} onChoisir={setCouleur} libelle="Couleur de la nouvelle étiquette" />
      <button className="fr-btn fr-btn--secondary" type="submit" disabled={!nom.trim()}>Créer</button>
      {message && <span className="fr-error-text fr-mt-0">{message}</span>}
    </form>
  );
}
