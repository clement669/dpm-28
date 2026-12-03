/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-ANNEE — La fenêtre « Toute une année d'un coup » : ouvrir les tableaux de congés d'une année scolaire.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { aujourdhui } from "../lib/dates";
import { CLE_ECARTEES, ecrireEcartees, enumeration, lireEcartees, seuilDe, Suggestion, texteDates } from "../lib/conges";
import { Fenetre } from "./Fenetre";

/** « Congés de la Toussaint 2027 » → « Toussaint 2027 », « Congés d'hiver 2028 » → « hiver 2028 ». */
export const nomCourt = (titre: string) => titre.replace(/^Congés\s+/, "").replace(/^(de la |de l'|de |d')/, "");

/**
 * Lot 13 : ouvre d'un coup les tableaux de congés d'une année scolaire, à partir du calendrier
 * officiel. L'administrateur décoche ce qu'il ne veut pas et ajuste les seuils s'il le faut.
 */
export function FenetreAnnee({ annee, suggestions, onFermer }: { annee: string; suggestions: Suggestion[]; onFermer: () => void }) {
  const m = useMagasin();
  const [lignes, setLignes] = useState(suggestions.map((s) => ({ s, coche: true, seuil: "" })));
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const seuilCommun = seuilDe(undefined, m.configuration);
  const choisies = lignes.filter((l) => l.coche);
  const changer = (i: number, x: Partial<(typeof lignes)[number]>) => setLignes(lignes.map((l, j) => (j === i ? { ...l, ...x } : l)));

  const ouvrir = async () => {
    if (!choisies.length) return;
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const actions = choisies.map((l) => {
        const n = Number(l.seuil);
        return ["AddRecord", "Periodes", null, { Titre: l.s.titre, Debut: l.s.debut, Fin: l.s.fin, Seuil: Number.isInteger(n) && n > 0 ? n : 0, Statut: "Ouverte", CreeLe: quand }];
      });
      await m.ecrireAvecSignal(actions as never);
      const decochees = lignes.filter((l) => !l.coche).map((l) => l.s.debut);
      if (decochees.length) await m.configurer(CLE_ECARTEES, ecrireEcartees(lireEcartees(m.configuration), decochees, aujourdhui()));
      await m.notifier([
        {
          destinataires: m.agents.filter((a) => a.actif).map((a) => a.id),
          type: "conges",
          titre: choisies.length > 1 ? "Tableaux de congés ouverts" : "Tableau de congés ouvert",
          texte: `${nomAgent(m.moi) || "Le chef de division"} a ouvert ${choisies.length > 1 ? "les tableaux" : "le tableau"} de congés de l'année ${annee} (${enumeration(choisies.map((l) => nomCourt(l.s.titre)))}) : vous pouvez y poser vos congés dès maintenant.`,
          dossier: 0,
          lien: "#/conges",
        },
      ]);
      onFermer();
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'enregistrement n'a pas abouti. Réessayez dans un instant.");
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre={`Congés de l'année ${annee}`} onFermer={onFermer} large>
      <p>
        D'après le calendrier scolaire officiel (zone B), voici les tableaux à ouvrir, du premier au dernier jour ouvré de chaque période de vacances. Décochez ceux dont vous n'avez pas besoin.
      </p>
      <ul className="liste-annee">
        {lignes.map((l, i) => (
          <li key={l.s.titre} className={l.coche ? "" : "liste-annee__ligne--decochee"}>
            <div className="fr-checkbox-group">
              <input type="checkbox" id={`annee-${i}`} checked={l.coche} onChange={(e) => changer(i, { coche: e.target.checked })} />
              <label className="fr-label" htmlFor={`annee-${i}`}>
                {l.s.titre}
                <span className="fr-hint-text">
                  {texteDates(l.s.debut, l.s.fin)}
                  {l.s.finAConfirmer && " · dernier jour estimé : la date de rentrée n'est pas encore publiée, vous pourrez le corriger"}
                </span>
              </label>
            </div>
            <div className="liste-annee__seuil">
              <label className="fr-label fr-text--xs" htmlFor={`annee-seuil-${i}`}>Présents min.</label>
              <input id={`annee-seuil-${i}`} className="fr-input champ-court" type="number" min={1} max={20} inputMode="numeric" placeholder={String(seuilCommun)} value={l.seuil} disabled={!l.coche} onChange={(e) => changer(i, { seuil: e.target.value })} />
            </div>
          </li>
        ))}
      </ul>
      <p className="fr-text--sm texte-discret">
        Laissé vide, le nombre minimum de présents est le réglage commun ({seuilCommun}). Toute l'équipe sera prévenue par une seule notification.
        {lignes.some((l) => !l.coche) && " Les tableaux décochés ne seront plus proposés ici ; « Nouveau tableau » permet toujours de les ouvrir."}
      </p>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
        <li>
          <button type="button" className="fr-btn" disabled={envoi || !choisies.length} onClick={() => void ouvrir()}>
            {choisies.length > 1 ? `Ouvrir les ${choisies.length} tableaux` : choisies.length ? "Ouvrir le tableau" : "Aucun tableau choisi"}
          </button>
        </li>
      </ul>
    </Fenetre>
  );
}
