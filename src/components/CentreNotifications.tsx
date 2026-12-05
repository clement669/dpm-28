/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NOTIFICATIONS-CENTRE — Le centre de notifications (la cloche) et la création des rappels d'échéance à l'ouverture.
 */
import { useMessagerie } from "../hooks/useMessagerie";
import { ouvrirMessagerie } from "./messagerie/Messagerie";
import { titreConversation } from "../lib/tchat";
import { useEffect, useMemo, useRef } from "react";
import { BoutonAide } from "./Aide";
import { useMagasin } from "../donnees/magasin";
import { aujourdhui } from "../lib/dates";
import { genreDe, rendre } from "../lib/accueil";
import { nomAgent, trouverAgent } from "../lib/agents";
import { lireParametres } from "../lib/parametres";
import { actionsRappels, elementsCentre, elementsMessages, ElementNotification, iconeNotification, ilYA, notificationsAPurger, peutRemercier, rappelsAttendus } from "../lib/notifications";

/** Éléments du centre de notifications et nombre de non-lus. */
export function useNotifications(): { elements: ElementNotification[]; nonLues: number } {
  const m = useMagasin();
  return useMemo(() => {
    // Mode « en tant que » : les notifications de la personne restent privées.
    if (m.enTantQue) return { elements: [], nonLues: 0 };
    const messages = elementsMessages(m.moi, m.dossiers, m.taches, m.jalons, m.agents, m.messages, m.lectures, m.procedures);
    const elements = elementsCentre(m.moi, m.notifications, messages);
    return { elements, nonLues: elements.filter((e) => !e.lue).length };
  }, [m.moi, m.enTantQue, m.dossiers, m.taches, m.jalons, m.agents, m.messages, m.lectures, m.notifications]);
}

/**
 * Rappels d'échéance : créés par le widget de la personne concernée, à l'ouverture et à chaque mise
 * à jour, une seule fois par échéance. Les notifications lues depuis plus de 30 jours sont effacées.
 */
export function useRappels() {
  const m = useMagasin();
  const enCours = useRef(false);
  const purgee = useRef(false);
  useEffect(() => {
    if (enCours.current || !m.moi) return;
    const maintenant = Math.floor(Date.now() / 1000);
    const actions = actionsRappels(m.moi, rappelsAttendus(m.moi, m.dossiers, m.taches, m.agents, aujourdhui()), m.notifications, maintenant);
    if (!purgee.current) {
      purgee.current = true;
      for (const id of notificationsAPurger(m.moi, m.notifications, maintenant)) actions.push(["RemoveRecord", "Notifications", id]);
    }
    if (!actions.length) return;
    enCours.current = true;
    m.ecrire(actions)
      .catch((e: unknown) => console.warn("Rappels non enregistrés :", e))
      .finally(() => (enCours.current = false));
  }, [m.derniereLecture]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Contenu du panneau « Notifications » de la barre du haut. */
export function CentreNotifications({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const { elements, nonLues } = useNotifications();
  const aLire = elements.filter((e) => !e.lue && e.id).map((e) => e.id!);

  /** « Merci ! » : prévient la personne, avec ses propres réglages (tutoiement, genre). */
  const remercier = async (e: ElementNotification) => {
    const dest = trouverAgent(m.agents, e.auteur ?? "");
    if (!dest || !e.id) return;
    const d = m.dossiers.find((x) => x.id === e.dossier);
    const pd = lireParametres(dest.parametres ?? "");
    const quoi = e.type === "aide" ? `[ta|votre] proposition d'aide${d ? ` sur « ${d.titre} »` : ""}` : `[ton|votre] coup de main${d ? ` sur « ${d.titre} »` : ""}`;
    await m.notifier([{ destinataires: [dest.id], type: "merci", titre: "Merci !", texte: rendre(`${nomAgent(m.moi)} [te|vous] remercie pour ${quoi}.`, genreDe(dest), pd.tutoiement), dossier: e.dossier ?? 0 }]);
    await m.ecrire([["UpdateRecord", "Notifications", e.id, { Remercie: true, Lue: true }]]);
  };

  const ouvrir = (e: ElementNotification) => {
    if (e.id && !e.lue) void m.marquerLues([e.id]);
    onFermer();
    window.location.hash = e.lien.replace(/^#/, "");
  };

  // 0.28.4 : la messagerie, rappelée en tête de la cloche. Calculé sur le poste, rien n'est
  // enregistré dans Notifications (un aperçu y serait lisible) : la ligne disparaît quand on a lu.
  const tchat = useMessagerie();
  const convsNonLues = tchat ? tchat.mesConversations.filter((c) => tchat.nonLusDe(c) > 0) : [];
  const ligneTchat =
    tchat && tchat.nonLus > 0 ? (
      <li className="notifications__element">
        <button
          type="button"
          className="notification notification--nouvelle notification--messagerie"
          onClick={() => {
            onFermer();
            ouvrirMessagerie();
          }}
        >
          <span className="notification__icone fr-icon-question-answer-line" aria-hidden="true" />
          <span className="notification__corps">
            <span className="notification__titre">
              Messagerie : {tchat.nonLus} message{tchat.nonLus > 1 ? "s" : ""} non lu{tchat.nonLus > 1 ? "s" : ""}
            </span>
            <span className="notification__texte">
              {convsNonLues
                .slice(0, 3)
                .map((c) => titreConversation(c, m.agents, m.moi!.id, tchat.noms.get(c.id)))
                .join(", ")}
              {convsNonLues.length > 3 ? "…" : ""}
            </span>
          </span>
          <span className="notification__point" aria-hidden="true" />
        </button>
      </li>
    ) : null;

  return (
    <>
      <div className="panneau__entete">
        <p className="panneau__titre">Notifications <BoutonAide cible="notifications" /></p>
        {aLire.length > 0 && (
          <button type="button" className="fr-link fr-text--sm" onClick={() => void m.marquerLues(aLire)}>
            Tout marquer comme lu
          </button>
        )}
      </div>
      {elements.length === 0 && ligneTchat && <ul className="notifications">{ligneTchat}</ul>}
      {elements.length === 0 && ligneTchat ? null : elements.length === 0 ? (
        <p className="panneau__vide">
          <span className="fr-icon-notification-3-line" aria-hidden="true" /> Aucune notification. Vous serez prévenu ici des affectations, demandes, échéances et messages.
        </p>
      ) : (
        <ul className="notifications">
          {ligneTchat}
          {elements.slice(0, 40).map((e) => (
            <li key={e.cle} className="notifications__element">
              <button type="button" className={`notification ${e.lue ? "" : "notification--nouvelle"}`} onClick={() => ouvrir(e)}>
                <span className={`notification__icone ${iconeNotification(e.type)}`} aria-hidden="true" />
                <span className="notification__corps">
                  <span className="notification__titre">{e.titre}</span>
                  <span className="notification__texte">
                    {e.texte}
                    {e.nombre > 1 && ` (et ${e.nombre - 1} autre${e.nombre > 2 ? "s" : ""} modification${e.nombre > 2 ? "s" : ""})`}
                  </span>
                  <span className="notification__quand">{e.quand ? ilYA(e.quand) : ""}</span>
                </span>
                {!e.lue && <span className="notification__point" aria-label="Non lue" />}
              </button>
              {peutRemercier(e) &&
                (e.remercie ? (
                  <span className="notification__merci notification__merci--fait"><span className="fr-icon-heart-fill fr-icon--sm" aria-hidden="true" /> Merci envoyé</span>
                ) : (
                  <button type="button" className="notification__merci" onClick={() => void remercier(e)}>
                    <span className="fr-icon-heart-line fr-icon--sm" aria-hidden="true" /> Dire merci à {nomAgent(trouverAgent(m.agents, e.auteur ?? "")).split(" ")[0] || "la personne"}
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
      <p className="panneau__pied">
        {nonLues > 0 && elements.some((e) => e.type === "message" && !e.lue) && <span className="panneau__note">Les messages restent signalés jusqu'à leur lecture.</span>}
        <a className="fr-link fr-text--sm fr-icon-equalizer-line fr-link--icon-left" href="#/reglages" onClick={onFermer}>
          Choisir mes notifications
        </a>
      </p>
    </>
  );
}
