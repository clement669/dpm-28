/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-NOUVEAU-TABLEAU — Nouveau tableau de congés (ou modification) : intitulé, dates, nombre minimum de présents.
 */
import { FormEvent, useState } from "react";
import { Periode } from "../donnees/modele";
import { useMagasin } from "../donnees/magasin";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { aujourdhui } from "../lib/dates";
import { nomAgent } from "../lib/agents";
import { periodesSuggerees, seuilDe, texteDates, versIso } from "../lib/conges";
import { aller } from "../navigation";
import { useVacances } from "../technique/calendrierScolaire";
import { Fenetre } from "./Fenetre";

/**
 * Nouveau tableau de congés (ou modification) : intitulé, dates, nombre minimum de présents.
 * Les vacances scolaires à venir sont proposées en un clic.
 */
export function FenetrePeriode({ periode, onFermer }: { periode?: Periode; onFermer: () => void }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const vacances = useVacances();
  const suggestions = periode ? [] : periodesSuggerees(jour, m.periodes, vacances);
  const [titre, setTitre] = useState(periode?.titre ?? "");
  const [debut, setDebut] = useState(periode ? versIso(periode.debut) : "");
  const [fin, setFin] = useState(periode ? versIso(periode.fin) : "");
  const [seuil, setSeuil] = useState(periode?.seuil ? String(periode.seuil) : "");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [suppression, setSuppression] = useState(false);
  const supprimer = async () => {
    if (!periode) return;
    setEnvoi(true);
    try {
      await m.ecrireAvecSignal([["RemoveRecord", "Periodes", periode.id]]);
      onFermer();
      aller({ page: "conges" });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "La suppression n'a pas abouti.");
      setEnvoi(false);
    }
  };
  const seuilCommun = seuilDe(undefined, m.configuration);

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    const d1 = dateSaisieVersGrist(debut);
    const d2 = dateSaisieVersGrist(fin);
    if (!titre.trim()) return setErreur("Donnez un intitulé au tableau, par exemple « Congés de Noël 2026 ».");
    if (d1 === null || d2 === null) return setErreur("Indiquez le premier et le dernier jour.");
    if (d2 < d1) return setErreur("Le dernier jour est avant le premier.");
    if ((d2 - d1) / 86400 > 120) return setErreur("Un tableau couvre au plus quatre mois : pour l'été, un tableau suffit.");
    const n = Number(seuil);
    const valeurs = { Titre: titre.trim(), Debut: d1, Fin: d2, Seuil: Number.isInteger(n) && n > 0 ? n : 0 };
    setEnvoi(true);
    try {
      if (periode) {
        await m.ecrireAvecSignal([["UpdateRecord", "Periodes", periode.id, valeurs]]);
        onFermer();
        return;
      }
      const quand = Math.floor(Date.now() / 1000);
      const r = await m.ecrireAvecSignal([["AddRecord", "Periodes", null, { ...valeurs, Statut: "Ouverte", CreeLe: quand }]]);
      const id = Number(r[0]);
      await m.notifier([
        {
          destinataires: m.agents.filter((a) => a.actif).map((a) => a.id),
          type: "conges",
          titre: "Tableau de congés ouvert",
          texte: `${nomAgent(m.moi) || "Le chef de division"} a ouvert le tableau « ${valeurs.Titre} » (${texteDates(d1, d2)}) : vous pouvez y poser vos congés.`,
          dossier: 0,
          lien: `#/conges/${id}`,
        },
      ]);
      onFermer();
      aller({ page: "conges", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'enregistrement n'a pas abouti. Réessayez dans un instant.");
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre={periode ? "Modifier le tableau" : "Nouveau tableau de congés"} onFermer={onFermer}>
      <form onSubmit={(e) => void valider(e)} noValidate>
        {suggestions.length > 0 && (
          <div className="fr-mb-3w">
            <p className="fr-text--sm fr-mb-1w">Vacances scolaires à venir :</p>
            <ul className="fr-tags-group">
              {suggestions.map((s) => (
                <li key={s.titre}>
                  <button
                    type="button"
                    className="fr-tag"
                    aria-pressed={titre === s.titre}
                    title={s.finAConfirmer ? "Seul le début de ces vacances est publié : vérifiez le dernier jour." : undefined}
                    onClick={() => {
                      setTitre(s.titre);
                      setDebut(versIso(s.debut));
                      setFin(versIso(s.fin));
                      setErreur("");
                    }}
                  >
                    {s.titre}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="periode-titre">Intitulé</label>
          <input id="periode-titre" className="fr-input" value={titre} maxLength={80} onChange={(e) => setTitre(e.target.value)} />
        </div>
        <div className="champs-ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="periode-debut">Premier jour</label>
            <input id="periode-debut" className="fr-input" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="periode-fin">Dernier jour</label>
            <input id="periode-fin" className="fr-input" type="date" value={fin} min={debut || undefined} onChange={(e) => setFin(e.target.value)} />
          </div>
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="periode-seuil">
            Nombre minimum de présents
            <span className="fr-hint-text">Facultatif. Laissé vide : {seuilCommun}, le réglage commun.</span>
          </label>
          <input id="periode-seuil" className="fr-input champ-court" type="number" min={1} max={20} inputMode="numeric" value={seuil} placeholder={String(seuilCommun)} onChange={(e) => setSeuil(e.target.value)} />
        </div>
        {!periode && <p className="fr-text--sm texte-discret">Toute l'équipe sera prévenue que le tableau est ouvert.</p>}
        {erreur && <p className="fr-error-text fr-mt-0" role="alert">{erreur}</p>}
        {periode && (
          <div className="fr-mt-2w">
            {suppression ? (
              <div className="confirmation-suppression">
                <p className="fr-mb-1w">Supprimer le tableau « {periode.titre} » ? Les congés déjà posés restent enregistrés et visibles dans le calendrier.</p>
                <ul className="fr-btns-group fr-btns-group--inline-sm">
                  <li><button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setSuppression(false)}>Garder</button></li>
                  <li><button type="button" className="fr-btn fr-btn--sm bouton-danger" disabled={envoi} onClick={() => void supprimer()}>Supprimer le tableau</button></li>
                </ul>
              </div>
            ) : (
              <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-bin-line fr-btn--icon-left" onClick={() => setSuppression(true)}>Supprimer ce tableau</button>
            )}
          </div>
        )}
        <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn" disabled={envoi}>{periode ? "Enregistrer" : "Ouvrir le tableau"}</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}
