/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-REPRISE-FENETRE — La fenêtre de reprise des tableaux du fichier « Congés DPM » : lecture, aperçu, rapprochement.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { actionsConges, quantite, texteDates } from "../lib/conges";
import { lireClasseurConges, rapprocher, TableauExcel, valideurDe } from "../technique/importConges";
import { Fenetre } from "./Fenetre";

interface Choix {
  garder: boolean;
  /** Nom écrit dans Excel → agent (0 : ne pas reprendre). */
  agents: Record<string, number>;
}

/**
 * Reprise des tableaux du fichier Excel « Congés DPM » : lecture dans le navigateur, aperçu,
 * rapprochement des noms avec les fiches agents, puis enregistrement en une fois.
 */
export function RepriseExcel({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const [tableaux, setTableaux] = useState<TableauExcel[] | null>(null);
  const [choix, setChoix] = useState<Choix[]>([]);
  const [erreur, setErreur] = useState("");
  const [bilan, setBilan] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const actifs = m.agents.filter((a) => a.actif).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));

  const lire = async (f: File | undefined) => {
    if (!f) return;
    setErreur("");
    try {
      const t = lireClasseurConges(new Uint8Array(await f.arrayBuffer()));
      if (!t.length) return setErreur("Aucun tableau de congés trouvé dans ce fichier (il faut une ligne de jours « Lu », « Ma »… et une ligne par agent).");
      setTableaux(t);
      setChoix(t.map((x) => ({ garder: x.lignes.some((l) => l.poses.length), agents: Object.fromEntries(x.lignes.map((l) => [l.nom, rapprocher(l.nom, actifs)?.id ?? 0])) })));
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Vérifiez qu'il s'agit bien du classeur Excel des congés (.xlsm ou .xlsx).");
    }
  };

  const reprendre = async () => {
    if (!tableaux) return;
    setEnvoi(true);
    setErreur("");
    try {
      const quand = Math.floor(Date.now() / 1000);
      let nTableaux = 0;
      let nDemi = 0;
      for (const [i, t] of tableaux.entries()) {
        if (!choix[i].garder || !t.jours.length) continue;
        const debut = Math.min(...t.jours);
        const fin = Math.max(...t.jours);
        const existante = m.periodes.find((p) => p.debut === debut && p.fin === fin);
        if (!existante) {
          await m.ecrireAvecSignal([
            ["AddRecord", "Periodes", null, { Titre: t.titre, Debut: debut, Fin: fin, Seuil: 0, Statut: t.valide ? "Validée" : "Ouverte", ValideePar: t.valide ? valideurDe(t.texteValidation) || "repris du fichier Excel" : "", CreeLe: quand }],
          ]);
          nTableaux++;
        }
        const cibles = t.lignes.flatMap((l) => (choix[i].agents[l.nom] ? l.poses.map((p) => ({ agent: choix[i].agents[l.nom], jour: p.jour, moment: p.moment })) : []));
        const actions = actionsConges(cibles, true, m.conges, m.fermetures, m.indisponibilites, quand);
        if (actions.length) await m.ecrireAvecSignal(actions as never);
        nDemi += actions.length;
      }
      setBilan(`${nTableaux ? `${nTableaux} tableau${nTableaux > 1 ? "x" : ""} créé${nTableaux > 1 ? "s" : ""}, ` : ""}${quantite(nDemi)} de congés repris.`);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "La reprise n'a pas abouti. Rien n'a été perdu : vous pouvez réessayer.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre="Reprendre un tableau Excel" onFermer={onFermer} large>
      {bilan ? (
        <>
          <p className="texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {bilan}</p>
          <ul className="fr-btns-group fr-btns-group--right"><li><button type="button" className="fr-btn" onClick={onFermer}>Fermer</button></li></ul>
        </>
      ) : !tableaux ? (
        <>
          <p>Choisissez le classeur Excel des congés. Il est lu sur cet ordinateur : rien n'est enregistré tant que vous n'avez pas vérifié et confirmé.</p>
          <div className="fr-upload-group">
            <label className="fr-label" htmlFor="reprise-fichier">Fichier Excel<span className="fr-hint-text">Formats .xlsm ou .xlsx</span></label>
            <input id="reprise-fichier" className="fr-upload" type="file" accept=".xlsm,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12" onChange={(e) => void lire(e.target.files?.[0])} />
          </div>
          {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
        </>
      ) : (
        <>
          <p className="fr-text--sm">Cochez les tableaux à reprendre et vérifiez les noms. Les congés déjà présents ne sont pas dupliqués ; les jours fériés et les indisponibilités sont ignorés.</p>
          {tableaux.map((t, i) => {
            const debut = Math.min(...t.jours);
            const fin = Math.max(...t.jours);
            const existante = m.periodes.find((p) => p.debut === debut && p.fin === fin);
            return (
              <fieldset key={t.feuille} className="reprise-tableau">
                <legend className="fr-sr-only">{t.titre}</legend>
                <div className="fr-checkbox-group">
                  <input type="checkbox" id={`reprise-${i}`} checked={choix[i].garder} onChange={(e) => setChoix(choix.map((c, k) => (k === i ? { ...c, garder: e.target.checked } : c)))} />
                  <label className="fr-label" htmlFor={`reprise-${i}`}>
                    <strong>{t.titre}</strong>&nbsp;· {texteDates(debut, fin)}
                    <span className="fr-hint-text">
                      {t.valide ? `${t.texteValidation}. ` : ""}
                      {existante ? `Un tableau existe déjà pour ces dates (« ${existante.titre} ») : les congés y seront ajoutés.` : "Un nouveau tableau sera créé."}
                    </span>
                  </label>
                </div>
                {choix[i].garder && (
                  <table className="reprise-tableau__lignes">
                    <thead>
                      <tr><th scope="col">Dans le fichier</th><th scope="col">Fiche agent</th><th scope="col">Congés</th></tr>
                    </thead>
                    <tbody>
                      {t.lignes.map((l) => (
                        <tr key={l.nom}>
                          <td>{l.nom}</td>
                          <td>
                            <select
                              className={`fr-select fr-select--sm ${choix[i].agents[l.nom] ? "" : "reprise-tableau__non"}`}
                              aria-label={`Fiche agent pour ${l.nom}`}
                              value={choix[i].agents[l.nom]}
                              onChange={(e) => setChoix(choix.map((c, k) => (k === i ? { ...c, agents: { ...c.agents, [l.nom]: Number(e.target.value) } } : c)))}
                            >
                              <option value={0}>Ne pas reprendre</option>
                              {actifs.map((a) => <option key={a.id} value={a.id}>{nomAgent(a)}</option>)}
                            </select>
                          </td>
                          <td>{l.indisponible ? <span className="texte-discret">Indisponibilité longue (à saisir dans les réglages si besoin)</span> : l.poses.length ? quantite(l.poses.length) : <span className="texte-discret">Aucun</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </fieldset>
            );
          })}
          {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => setTableaux(null)}>Choisir un autre fichier</button></li>
            <li><button type="button" className="fr-btn" disabled={envoi || !choix.some((c) => c.garder)} onClick={() => void reprendre()}>Reprendre</button></li>
          </ul>
        </>
      )}
    </Fenetre>
  );
}
