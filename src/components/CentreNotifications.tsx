import { useEffect, useMemo, useRef } from "react";
import { useMagasin } from "../donnees/magasin";
import { aujourdhui } from "../lib/dates";
import { actionsRappels, elementsCentre, elementsMessages, ElementNotification, iconeNotification, ilYA, notificationsAPurger, rappelsAttendus } from "../lib/notifications";

/** Éléments du centre de notifications et nombre de non-lus. */
export function useNotifications(): { elements: ElementNotification[]; nonLues: number } {
  const m = useMagasin();
  return useMemo(() => {
    const messages = elementsMessages(m.moi, m.dossiers, m.taches, m.jalons, m.agents, m.messages, m.lectures);
    const elements = elementsCentre(m.moi, m.notifications, messages);
    return { elements, nonLues: elements.filter((e) => !e.lue).length };
  }, [m.moi, m.dossiers, m.taches, m.jalons, m.agents, m.messages, m.lectures, m.notifications]);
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

  const ouvrir = (e: ElementNotification) => {
    if (e.id && !e.lue) void m.marquerLues([e.id]);
    onFermer();
    window.location.hash = e.lien.replace(/^#/, "");
  };

  return (
    <>
      <div className="panneau__entete">
        <p className="panneau__titre">Notifications</p>
        {aLire.length > 0 && (
          <button type="button" className="fr-link fr-text--sm" onClick={() => void m.marquerLues(aLire)}>
            Tout marquer comme lu
          </button>
        )}
      </div>
      {elements.length === 0 ? (
        <p className="panneau__vide">
          <span className="fr-icon-notification-3-line" aria-hidden="true" /> Aucune notification. Vous serez prévenu ici des affectations, demandes, échéances et messages.
        </p>
      ) : (
        <ul className="notifications">
          {elements.slice(0, 40).map((e) => (
            <li key={e.cle}>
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
