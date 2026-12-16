/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §STATUT-CHOIX — Version 0.29.1 (lot 19) : choisir son statut, depuis son avatar.
 *
 * Dans le panneau « Mon profil » (clic sur son avatar, en haut à droite) : un statut parmi six, un
 * mot facultatif, et une fin. 0.88.0 : sans statut choisi, l'automatique s'affiche, marqué comme tel (§STATUT-AUTO).
 */
import { useStatuts } from "../hooks/useStatut";
import { useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { HORAIRES_PAR_DEFAUT, lireHeure } from "../lib/moments";
import { EtatStatut, finsProposees, STATUTS, statutEnCours, statutLisible } from "../lib/statut";

export function MonStatut() {
  const m = useMagasin();
  const moi = m.moi;
  const [, setInstant] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setInstant(Date.now()), 60000);
    return () => window.clearInterval(t);
  }, []);
  const actuel = statutEnCours(moi?.statut);
  // 0.88.0 (§STATUT-AUTO) : sans statut choisi, l'automatique, montré comme tel.
  const affiche = useStatuts()(moi ?? undefined);
  const automatique = !actuel && affiche?.auto ? affiche : null;
  const [ouvert, setOuvert] = useState(false);
  const [etat, setEtat] = useState<EtatStatut>(actuel?.etat ?? "reunion");
  const [mot, setMot] = useState(actuel?.mot ?? "");
  const sortie = lireHeure(m.configuration.HeureSortie, HORAIRES_PAR_DEFAUT.sortie);
  const fins = finsProposees(new Date(), sortie);
  const [fin, setFin] = useState(1);
  const [encours, setEncours] = useState(false);
  if (!moi) return null;
  const lecture = Boolean(m.enTantQue);

  const enregistrer = async (valeur: string) => {
    setEncours(true);
    try {
      await m.ecrireAvecSignal([["UpdateRecord", "Agents", moi.id, { Statut: valeur }]]);
      setOuvert(false);
    } finally {
      setEncours(false);
    }
  };

  if (!ouvert)
    return (
      <div className="mon-statut">
        {actuel ? (
          <>
            <span className={`pastille-statut pastille-statut--${actuel.def.couleur} mon-statut__pastille`} aria-hidden="true" />
            <span className="mon-statut__texte">{statutLisible(actuel)}</span>
            <span className="mon-statut__actions">
              <button type="button" className="fr-link fr-text--sm" disabled={lecture} onClick={() => { setEtat(actuel.etat); setMot(actuel.mot); setOuvert(true); }}>Changer</button>
              <button type="button" className="fr-link fr-text--sm" disabled={lecture || encours} onClick={() => void enregistrer("")}>Effacer</button>
            </span>
          </>
        ) : automatique ? (
          <>
            <span className={`pastille-statut pastille-statut--${automatique.def.couleur} mon-statut__pastille`} aria-hidden="true" />
            <span className="mon-statut__texte">
              {statutLisible(automatique)}
              <span className="mon-statut__auto"> · automatique (<a href="#/reglages">régler</a>)</span>
            </span>
            <span className="mon-statut__actions">
              <button type="button" className="fr-link fr-text--sm" disabled={lecture} onClick={() => setOuvert(true)}>Choisir</button>
            </span>
          </>
        ) : (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-user-line fr-btn--icon-left mon-statut__ajouter" disabled={lecture} onClick={() => setOuvert(true)}>
            Indiquer un statut
          </button>
        )}
      </div>
    );

  const def = STATUTS.find((x) => x.id === etat)!;
  return (
    <form
      className="mon-statut mon-statut--choix"
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer(JSON.stringify({ etat, mot: mot.trim(), jusqua: fins[fin]?.jusqua ?? 0 }));
      }}
    >
      <fieldset className="mon-statut__etats">
        <legend className="fr-text--sm fr-mb-1v">Mon statut</legend>
        {STATUTS.map((x) => (
          <label key={x.id} className={`mon-statut__etat${etat === x.id ? " est-choisi" : ""}`}>
            <input type="radio" name="statut" className="fr-sr-only" checked={etat === x.id} onChange={() => setEtat(x.id)} />
            <span className={`pastille-statut pastille-statut--${x.couleur}`} aria-hidden="true" />
            {x.libelle}
          </label>
        ))}
      </fieldset>
      <label className="fr-label fr-text--sm" htmlFor="statut-mot">Un mot (facultatif)</label>
      <input id="statut-mot" className="fr-input fr-input--sm fr-mb-1w" maxLength={80} value={mot} placeholder={def.exemple} onChange={(e) => setMot(e.target.value)} />
      <label className="fr-label fr-text--sm" htmlFor="statut-fin">Jusqu'à quand ?</label>
      <select id="statut-fin" className="fr-select fr-select--sm fr-mb-1w" value={fin} onChange={(e) => setFin(Number(e.target.value))}>
        {fins.map((f, i) => (
          <option key={f.libelle} value={i}>{f.libelle}</option>
        ))}
      </select>
      <div className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm">
        <button type="submit" className="fr-btn" disabled={encours}>Enregistrer</button>
        <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setOuvert(false)}>Annuler</button>
      </div>
      <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1w">Visible de l'équipe sur votre avatar ; il s'efface de lui-même à la fin choisie.</p>
    </form>
  );
}
