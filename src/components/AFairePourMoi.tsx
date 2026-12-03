/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SITUATIONS-A-FAIRE — Le bloc « À faire pour moi » de l'accueil : les demandes de mes collègues, et celles que j'attends.
 *
 * Un bouton suffit pour répondre (« C'est signé », « Valider », « C'est fait ») ; la personne qui a
 * demandé en est aussitôt prévenue. Les demandes que j'ai faites, elles, s'affichent plus discrètement
 * (« Vous attendez 2 réponses »), pour mémoire et sans pression.
 */
import { useCallback, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { MessageErreur } from "./Erreur";
import { BoutonAide } from "./Aide";
import { useDifferes } from "../hooks/useDifferes";
import { nomAgent, normaliserEmail, trouverAgent } from "../lib/agents";
import { defSituation, demandesPour, depuis, estActive, objetDeLaSituation } from "../lib/situations";
import { CercleAnnulation } from "./SelecteurAvancement";

/**
 * Accueil : les demandes internes qui m'attendent (signature, validation, demande d'un collègue),
 * et, plus discrètement, celles que j'attends des autres.
 */
export function AFairePourMoi() {
  const m = useMagasin();
  const moi = m.moi!;
  const [erreur, setErreur] = useState<unknown>(null);
  const pourMoi = demandesPour(moi.id, m.situations);
  const moiEmail = normaliserEmail(m.session.email);
  const jAttends = m.situations.filter((s) => estActive(s) && defSituation(s.type).cible === "agent" && s.aupresAgent && normaliserEmail(s.creePar) === moiEmail && s.aupresAgent !== moi.id);

  const valider = useCallback(
    (cle: string, a: { depuis: number }) => {
      const s = m.situations.find((x) => x.id === Number(cle.split(":")[1]));
      if (s) void m.leverSituation(s, a.depuis).catch((e: unknown) => setErreur(e ?? "Erreur inconnue"));
    },
    [m],
  );
  const { attentes, demanderChangement, annuler } = useDifferes(valider);
  const titreDossier = (id: number) => m.dossiers.find((d) => d.id === id)?.titre ?? "";

  return (
    <section className="bloc" data-visite="a-faire">
      <h2 className="bloc__titre">
        <span className="fr-icon-todo-line" aria-hidden="true" /> À faire pour moi <BoutonAide cible="situations#demandes" />
        {pourMoi.length > 0 && <span className="compteur-titre">{pourMoi.length}</span>}
      </h2>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      {pourMoi.length === 0 ? (
        <p className="etat-vide">Rien ne vous attend. Les demandes de signature, de validation ou d'un collègue apparaîtront ici.</p>
      ) : (
        <ul className="demandes">
          {pourMoi.map((s) => {
            const def = defSituation(s.type);
            const cle = `fin:${s.id}`;
            const attente = attentes[cle];
            const demandeur = nomAgent(trouverAgent(m.agents, s.creePar)) || s.creePar;
            return (
              <li key={s.id} className={`demande situation--${def.famille} ${attente ? "demande--faite" : ""}`}>
                <span className={`demande__icone ${def.icone}`} aria-hidden="true" />
                <div className="demande__corps">
                  <a className="demande__titre" href={`#/dossiers/${s.dossier}`}>
                    {def.court} · « {objetDeLaSituation(s, m.dossiers, m.taches)} »
                  </a>
                  <span className="demande__infos">
                    {s.tache ? `${titreDossier(s.dossier)} · ` : ""}demandé par {demandeur}, {depuis(s.debut)}
                  </span>
                  {s.demande && <span className="demande__texte">« {s.demande} »</span>}
                </div>
                <span className="demande__action">
                  {attente ? (
                    <CercleAnnulation attente={attente} onAnnuler={() => annuler(cle)} libelle="Annuler : la demande reste à faire" />
                  ) : (
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-check-line" onClick={() => demanderChangement(cle, "active", "levee")}>
                      {def.action ?? "C'est fait"}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {jAttends.length > 0 && (
        <details className="j-attends">
          <summary>
            Vous attendez {jAttends.length} réponse{jAttends.length > 1 ? "s" : ""} de vos collègues
          </summary>
          <ul>
            {jAttends.map((s) => (
              <li key={s.id}>
                <a href={`#/dossiers/${s.dossier}`}>
                  {defSituation(s.type).court} · {nomAgent(m.agents.find((a) => a.id === s.aupresAgent))} · « {objetDeLaSituation(s, m.dossiers, m.taches)} »
                </a>{" "}
                <span className="texte-discret">{depuis(s.debut)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
