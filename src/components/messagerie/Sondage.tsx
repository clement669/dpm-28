/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-SONDAGE — Version 0.28.3 (lot 17c) : les sondages, et les événements planifiés.
 *
 * Un sondage pose une question à la conversation : une réponse ou plusieurs. Un sondage de dates
 * propose des jours et des créneaux, pour trouver quand se réunir ; une fois les votes rendus,
 * « Planifier » ouvre l'événement du calendrier sur le créneau en tête, avec les membres invités,
 * et l'annonce dans la conversation. Les votes sont chiffrés comme les messages ; chacun voit qui a
 * voté quoi, comme autour d'une table. L'auteur peut clore le sondage.
 */
import { FormEvent, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useMessagerie } from "../../hooks/useMessagerie";
import { nomAgent } from "../../lib/agents";
import { Contenu, Conversation, libelleOption, MessageTchat, OptionSondage, reponseEnTete, votesDe } from "../../lib/tchat";
import { Avatar } from "../Avatar";

type ContenuSondage = Extract<Contenu, { t: "sondage" }>;

/** Le formulaire d'un nouveau sondage. */
export function NouveauSondage({ dates: datesAuDepart = false, onEnvoyer }: { dates?: boolean; onEnvoyer: (c: ContenuSondage) => Promise<void> }) {
  const [dates, setDates] = useState(datesAuDepart);
  const [question, setQuestion] = useState(datesAuDepart ? "Quand nous réunir ?" : "");
  const [options, setOptions] = useState<OptionSondage[]>([{ libelle: "" }, { libelle: "" }]);
  const [multiple, setMultiple] = useState(datesAuDepart);
  const [envoi, setEnvoi] = useState(false);
  const valides = options.filter((o) => (dates ? o.jour : o.libelle.trim()));
  const changer = (i: number, o: Partial<OptionSondage>) => setOptions(options.map((x, j) => (j === i ? { ...x, ...o } : x)));
  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || valides.length < 2) return;
    setEnvoi(true);
    try {
      await onEnvoyer({
        t: "sondage",
        question: question.trim(),
        options: valides.map((o) => (dates ? { libelle: libelleOption(o), jour: o.jour, ...(o.debut ? { debut: o.debut } : {}), ...(o.fin ? { fin: o.fin } : {}) } : { libelle: o.libelle.trim() })),
        ...(multiple ? { multiple: true } : {}),
        ...(dates ? { dates: true } : {}),
      });
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <form className="nouveau-sondage" onSubmit={(e) => void envoyer(e)}>
      <fieldset className="fr-segmented fr-segmented--sm fr-mb-1w">
        <legend className="fr-segmented__legend fr-sr-only">Genre de sondage</legend>
        <div className="fr-segmented__elements">
          <div className="fr-segmented__element">
            <input type="radio" id="sondage-libre" name="sondage-genre" checked={!dates} onChange={() => setDates(false)} />
            <label className="fr-label" htmlFor="sondage-libre">Question</label>
          </div>
          <div className="fr-segmented__element">
            <input type="radio" id="sondage-dates" name="sondage-genre" checked={dates} onChange={() => { setDates(true); setMultiple(true); if (!question) setQuestion("Quand nous réunir ?"); }} />
            <label className="fr-label" htmlFor="sondage-dates">Dates</label>
          </div>
        </div>
      </fieldset>
      <div className="fr-input-group fr-mb-1w">
        <label className="fr-label fr-text--sm" htmlFor="sondage-question">Question</label>
        <input id="sondage-question" className="fr-input fr-input--sm" value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} placeholder="Qui vient à la commission de jeudi ?" />
      </div>
      <p className="fr-text--sm fr-mb-1v">{dates ? "Créneaux proposés" : "Réponses"}</p>
      <ol className="nouveau-sondage__options">
        {options.map((o, i) => (
          <li key={i}>
            {dates ? (
              <span className="nouveau-sondage__creneau">
                <input type="date" className="fr-input fr-input--sm" aria-label={`Jour ${i + 1}`} value={o.jour ?? ""} onChange={(e) => changer(i, { jour: e.target.value })} />
                <input type="time" className="fr-input fr-input--sm" aria-label={`Début ${i + 1}`} value={o.debut ?? ""} onChange={(e) => changer(i, { debut: e.target.value })} />
                <input type="time" className="fr-input fr-input--sm" aria-label={`Fin ${i + 1}`} value={o.fin ?? ""} onChange={(e) => changer(i, { fin: e.target.value })} />
              </span>
            ) : (
              <input className="fr-input fr-input--sm" aria-label={`Réponse ${i + 1}`} value={o.libelle} maxLength={120} onChange={(e) => changer(i, { libelle: e.target.value })} placeholder={`Réponse ${i + 1}`} />
            )}
            {options.length > 2 && <button type="button" className="fr-icon-close-line nouveau-sondage__retirer" aria-label={`Retirer la proposition ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))} />}
          </li>
        ))}
      </ol>
      {options.length < 10 && (
        <button type="button" className="fr-link fr-text--sm fr-icon-add-line fr-link--icon-left" onClick={() => setOptions([...options, dates ? { libelle: "", debut: options[options.length - 1]?.debut, fin: options[options.length - 1]?.fin } : { libelle: "" }])}>
          {dates ? "Un autre créneau" : "Une autre réponse"}
        </button>
      )}
      <div className="fr-checkbox-group fr-checkbox-group--sm fr-mt-1w">
        <input type="checkbox" id="sondage-multiple" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />
        <label className="fr-label" htmlFor="sondage-multiple">Plusieurs réponses possibles</label>
      </div>
      <button type="submit" className="fr-btn fr-btn--sm fr-icon-survey-line fr-btn--icon-left fr-mt-1w" disabled={!question.trim() || valides.length < 2 || envoi}>Envoyer le sondage</button>
    </form>
  );
}

/** Un sondage dans la conversation : voter, voir les résultats, clore, planifier. */
export function BulleSondage({ x, contenu, c, tous, onPlanifier }: { x: MessageTchat; contenu: ContenuSondage; c: Conversation; tous: MessageTchat[]; onPlanifier: (o: OptionSondage) => void }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const moi = m.moi!;
  const votes = votesDe(x.id, tous, t.contenus);
  const mesChoix = [...votes].filter(([, qui]) => qui.includes(moi.email.toLowerCase())).map(([i]) => i);
  const votants = new Set([...votes.values()].flat()).size;
  const mien = x.auteur.toLowerCase() === moi.email.toLowerCase();
  const tete = reponseEnTete(votes, contenu.options.length);
  const voter = (i: number) => {
    if (contenu.clos) return;
    const choix = contenu.multiple ? (mesChoix.includes(i) ? mesChoix.filter((y) => y !== i) : [...mesChoix, i]) : mesChoix.includes(i) ? [] : [i];
    void t.envoyer(c, { t: "vote", cible: x.id, choix });
  };
  const parEmail = (e: string) => m.agents.find((a) => a.email.toLowerCase() === e);
  return (
    <div className={`sondage${contenu.clos ? " sondage--clos" : ""}`}>
      <p className="sondage__nature">
        <span className={`${contenu.dates ? "fr-icon-calendar-event-line" : "fr-icon-survey-line"} fr-icon--xs`} aria-hidden="true" /> {contenu.dates ? "Sondage de dates" : "Sondage"}
        {contenu.multiple && " · plusieurs choix"}
        {contenu.clos && " · clos"}
      </p>
      <p className="sondage__question">{contenu.question}</p>
      <ul className="sondage__options">
        {contenu.options.map((o, i) => {
          const qui = votes.get(i) ?? [];
          const part = votants ? Math.round((qui.length / votants) * 100) : 0;
          const choisi = mesChoix.includes(i);
          return (
            <li key={i}>
              <button type="button" className={`sondage__option${choisi ? " est-choisi" : ""}${i === tete && contenu.clos ? " est-en-tete" : ""}`} aria-pressed={choisi} disabled={contenu.clos} onClick={() => voter(i)}>
                <span className="sondage__barre" style={{ width: `${part}%` }} aria-hidden="true" />
                <span className={`sondage__case ${contenu.multiple ? "sondage__case--carree" : ""}`} aria-hidden="true" />
                <span className="sondage__libelle">{o.jour ? libelleOption(o) : o.libelle}</span>
                <span className="sondage__votants">
                  {qui.slice(0, 4).map((e) => {
                    const a = parEmail(e);
                    return (
                      <span key={e} title={nomAgent(a) || e}>
                        <Avatar nom={nomAgent(a)} email={e} taille="sm" />
                      </span>
                    );
                  })}
                  {qui.length > 0 && <span className="sondage__nombre">{qui.length}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="sondage__pied">
        <span>{votants ? `${votants} votant${votants > 1 ? "s" : ""}` : "Pas encore de vote"}</span>
        {contenu.dates && tete >= 0 && (
          <button type="button" className="fr-link fr-text--sm fr-icon-calendar-event-line fr-link--icon-left" onClick={() => onPlanifier(contenu.options[tete])}>Planifier</button>
        )}
        {mien && !contenu.clos && (
          <button type="button" className="fr-link fr-text--sm" onClick={() => void t.reecrire(x, { ...contenu, clos: true })}>Clore</button>
        )}
      </p>
    </div>
  );
}
