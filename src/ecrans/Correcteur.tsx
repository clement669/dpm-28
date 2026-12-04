/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR-PAGE — La page du correcteur : ses règles, le dictionnaire de la division, les contestations.
 *
 * Tout y est à découvert : chaque règle avec son texte de référence, chaque contestation avec
 * son passage et sa réponse. Le chef de division et l'administrateur tranchent ; leur décision
 * s'applique aussitôt à toute l'équipe, et la dernière décision sur une règle fait foi (on peut
 * toujours rétablir une règle écartée).
 */
import { FormEvent, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { useCorrecteur } from "../components/Correcteur";
import { useMagasin } from "../donnees/magasin";
import { Contestation } from "../donnees/modele";
import { nomAgent, trouverAgent } from "../lib/agents";
import { aspect, LIBELLES_FAMILLES } from "../lib/correcteur";
import { horodatage } from "../lib/dates";
import { Famille, REGLES } from "../lib/redaction";

const ORDRE: Famille[] = ["grammaire", "redaction", "typographie", "style"];

export function Correcteur() {
  const m = useMagasin();
  const c = useCorrecteur();
  const nom = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email || "quelqu'un";
  const ouvertes = m.contestations.filter((x) => !x.decision).sort((a, b) => b.le - a.le);
  const tranchees = m.contestations.filter((x) => x.decision && x.commentaire !== "Décision directe").sort((a, b) => b.decideLe - a.decideLe);

  const decider = (regle: string, titre: string, decision: "Règle écartée" | "Règle maintenue") =>
    void m.ecrireAvecSignal([
      ["AddRecord", "Contestations", null, { Regle: regle, Titre: titre, Motif: "Autre", Commentaire: "Décision directe", Le: Date.now() / 1000, Decision: decision, DecidePar: m.moiReel?.email ?? "", DecideLe: Date.now() / 1000 }],
    ]);
  const derniereDecision = (regle: string) =>
    m.contestations.filter((x) => x.regle === regle && x.decision).sort((a, b) => b.decideLe - a.decideLe)[0];
  const grammalecteEcartees = [...c.ecartees].filter((r) => !REGLES.some((x) => x.id === r));

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Le correcteur <BoutonAide cible="correcteur" /></h1>
      <p className="texte-intro texte-discret">
        Il relit ce que vous écrivez dans l'outil : la langue avec Grammalecte, correcteur libre, et la manière d'écrire de l'État avec les règles ci-dessous, chacune
        appuyée sur son texte. Tout se passe sur votre poste : aucun texte n'est envoyé ailleurs. Vos propres réglages sont dans <a href="#/reglages#correcteur">Mes réglages</a>.
      </p>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-questionnaire-line" aria-hidden="true" /> Contestations {ouvertes.length > 0 && <span className="badge-doux">{ouvertes.length} en attente</span>}</h2>
        {ouvertes.length === 0 ? (
          <p className="fr-text--sm texte-discret fr-mb-0">Aucune contestation en attente. Pour contester une remarque, cliquez sur le mot souligné, puis sur « Contester ».</p>
        ) : (
          ouvertes.map((x) => <LigneContestation key={x.id} x={x} nom={nom} decideur={c.decideur} />)
        )}
        {tranchees.length > 0 && (
          <details className="fr-mt-2w">
            <summary className="fr-text--sm">Contestations tranchées ({tranchees.length})</summary>
            {tranchees.map((x) => <LigneContestation key={x.id} x={x} nom={nom} decideur={false} />)}
          </details>
        )}
      </section>

      <Dictionnaire nom={nom} />

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-book-2-line" aria-hidden="true" /> Les règles de rédaction</h2>
        <p className="fr-text--sm texte-discret">
          Grammalecte s'occupe de l'orthographe, de la grammaire et de la typographie générale. Les règles suivantes y ajoutent la charte rédactionnelle de l'État et les
          mentions que le droit impose à certains courriers. Les règles de style ne s'appliquent qu'aux courriers et aux documents, jamais aux discussions.
        </p>
        {ORDRE.map((f) => {
          const regles = REGLES.filter((r) => r.famille === f);
          if (!regles.length) return null;
          return (
            <div key={f} className="fr-mt-3w">
              <h3 className="fr-h6 fr-mb-1w">
                <span className={`bulle-cor__pastille bulle-cor__pastille--${aspect(f)}`} aria-hidden="true" /> {LIBELLES_FAMILLES[f]}
              </h3>
              <ul className="regles-cor">
                {regles.map((r) => {
                  const ecartee = c.ecartees.has(r.id);
                  const d = derniereDecision(r.id);
                  return (
                    <li key={r.id} className={`regle-cor ${ecartee ? "regle-cor--ecartee" : ""}`}>
                      <p className="regle-cor__titre">{r.titre}</p>
                      <p className="regle-cor__texte">{r.explication}</p>
                      <p className="regle-cor__source fr-mb-0">
                        <a className="fr-link fr-link--sm" href={r.source.url} target="_blank" rel="noopener noreferrer" title={`${r.source.libelle} — nouvelle fenêtre`}>{r.source.libelle}</a>
                        {ecartee && d && <span className="texte-discret"> · écartée par {nom(d.decidePar)} le {horodatage(d.decideLe)}</span>}
                      </p>
                      <div className="regle-cor__etat">
                        {c.decideur ? (
                          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => decider(r.id, r.titre, ecartee ? "Règle maintenue" : "Règle écartée")}>
                            {ecartee ? "Rétablir" : "Écarter pour la division"}
                          </button>
                        ) : (
                          <span className={`fr-badge fr-badge--sm ${ecartee ? "" : "fr-badge--success"} fr-badge--no-icon`}>{ecartee ? "Écartée" : "Active"}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {grammalecteEcartees.length > 0 && (
          <div className="fr-mt-3w">
            <h3 className="fr-h6 fr-mb-1w">Règles de Grammalecte écartées par la division</h3>
            <ul className="regles-cor">
              {grammalecteEcartees.map((r) => {
                const d = derniereDecision(r);
                return (
                  <li key={r} className="regle-cor regle-cor--ecartee">
                    <p className="regle-cor__titre">{d?.titre || r}</p>
                    <p className="regle-cor__texte">Règle « {r} »{d ? `, écartée par ${nom(d.decidePar)} le ${horodatage(d.decideLe)}` : ""}.</p>
                    {c.decideur && (
                      <div className="regle-cor__etat">
                        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => decider(r, d?.titre ?? r, "Règle maintenue")}>Rétablir</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <p className="fr-text--xs texte-discret">
        Grammalecte, version 2.1.2, est l'œuvre d'Olivier R. et de ses contributeurs, sous licence GPL v3 : <a href="https://grammalecte.net" target="_blank" rel="noopener noreferrer">grammalecte.net</a>.
      </p>
    </>
  );
}

function LigneContestation({ x, nom, decideur }: { x: Contestation; nom: (e: string) => string; decideur: boolean }) {
  const m = useMagasin();
  const [reponse, setReponse] = useState("");
  const trancher = (decision: "Règle écartée" | "Règle maintenue") =>
    void m.ecrireAvecSignal([["UpdateRecord", "Contestations", x.id, { Decision: decision, Reponse: reponse.trim(), DecidePar: m.moiReel?.email ?? "", DecideLe: Date.now() / 1000 }]]);
  return (
    <article className="contestation-cor">
      <p className="fr-text--sm fr-mb-0">
        <strong>{x.titre || x.regle}</strong> · contestée par {nom(x.par)}, le {horodatage(x.le)} · <em>{x.motif}</em>
      </p>
      {x.passage && <p className="contestation-cor__passage">« {x.passage} »</p>}
      {x.commentaire && <p className="fr-text--sm fr-mb-1w">{x.commentaire}</p>}
      {x.decision ? (
        <p className="fr-text--sm fr-mb-0">
          <span className={`fr-badge fr-badge--sm fr-badge--no-icon ${x.decision === "Règle écartée" ? "fr-badge--info" : ""}`}>{x.decision}</span> par {nom(x.decidePar)}, le {horodatage(x.decideLe)}
          {x.reponse && <> : {x.reponse}</>}
        </p>
      ) : decideur ? (
        <div className="fr-mt-1w">
          <label className="fr-label fr-text--sm" htmlFor={`rep-${x.id}`}>Votre réponse <span className="fr-hint-text">Facultative, visible de l'équipe.</span></label>
          <input id={`rep-${x.id}`} className="fr-input" value={reponse} onChange={(e) => setReponse(e.target.value)} />
          <ul className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm fr-mt-1w">
            <li><button type="button" className="fr-btn fr-btn--sm" onClick={() => trancher("Règle écartée")}>Écarter la règle pour la division</button></li>
            <li><button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => trancher("Règle maintenue")}>Maintenir la règle</button></li>
          </ul>
        </div>
      ) : (
        <p className="fr-text--xs texte-discret fr-mb-0">En attente de la décision du chef de division ou de l'administrateur.</p>
      )}
    </article>
  );
}

function Dictionnaire({ nom }: { nom: (e: string) => string }) {
  const m = useMagasin();
  const [mot, setMot] = useState("");
  const mots = useMemo(() => [...m.dictionnaire].sort((a, b) => a.mot.localeCompare(b.mot, "fr")), [m.dictionnaire]);
  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    const propre = mot.trim();
    if (!propre || m.dictionnaire.some((d) => d.mot === propre)) return setMot("");
    void m.ecrireAvecSignal([["AddRecord", "Dictionnaire", null, { Mot: propre, AjouteLe: Date.now() / 1000 }]]);
    setMot("");
  };
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-draft-line" aria-hidden="true" /> Le dictionnaire de la division</h2>
      <p className="fr-text--sm texte-discret">
        Les mots que le correcteur ne connaissait pas et que l'équipe lui a appris : noms propres, termes du métier. Les noms des agents, des établissements, des communes
        et des maires de l'annuaire sont connus d'office.
      </p>
      <form className="fr-input-group fr-input-wrap--addon" onSubmit={ajouter} style={{ maxWidth: "28rem" }}>
        <label className="fr-label fr-sr-only" htmlFor="mot-dictionnaire">Ajouter un mot</label>
        <div className="fr-input-wrap fr-input-wrap--addon">
          <input id="mot-dictionnaire" className="fr-input" placeholder="Ajouter un mot" value={mot} onChange={(e) => setMot(e.target.value)} />
          <button type="submit" className="fr-btn">Ajouter</button>
        </div>
      </form>
      {mots.length === 0 ? (
        <p className="fr-text--sm texte-discret fr-mb-0">Le dictionnaire est vide pour l'instant.</p>
      ) : (
        <ul className="mots-cor">
          {mots.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className="fr-tag fr-tag--sm fr-tag--dismiss"
                aria-label={`Retirer « ${d.mot} » du dictionnaire`}
                title={`Ajouté par ${nom(d.ajoutePar)}${d.ajouteLe ? `, le ${horodatage(d.ajouteLe)}` : ""}. Cliquer pour le retirer.`}
                onClick={() => void m.ecrireAvecSignal([["RemoveRecord", "Dictionnaire", d.id]])}
              >
                {d.mot}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
