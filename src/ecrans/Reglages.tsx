import { useMagasin } from "../donnees/magasin";
import { DEFS_NOTIFICATIONS } from "../lib/notifications";
import { Affichage, Parametres } from "../lib/parametres";
import { TypeNotification } from "../lib/referentiels";

const AFFICHAGES: { valeur: Affichage; titre: string; texte: string; icone: string }[] = [
  { valeur: "liste", titre: "Liste", texte: "Les dossiers en cartes, triés par échéance.", icone: "fr-icon-list-unordered" },
  { valeur: "calendrier", titre: "Calendrier", texte: "Les échéances, tâches et jalons par mois ou par semaine.", icone: "fr-icon-calendar-2-line" },
  { valeur: "frise", titre: "Frise", texte: "Une ligne du temps centrée sur aujourd'hui.", icone: "fr-icon-time-line" },
];

/** Mes réglages : préférences personnelles, enregistrées avec ma fiche (visibles de moi seul). */
export function Reglages() {
  const m = useMagasin();
  const p = m.parametres;
  const changer = (affichage: Partial<Parametres["affichage"]>) => void m.enregistrerParametres({ ...p, affichage: { ...p.affichage, ...affichage } });
  const notifier = (type: TypeNotification, actif: boolean) => void m.enregistrerParametres({ ...p, notifications: { ...p.notifications, [type]: actif } });

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Mes réglages</h1>
      <p className="texte-intro texte-discret">Ces réglages ne concernent que vous. D'autres arriveront au fil des versions (thème, couleur, avatar…).</p>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-layout-grid-line" aria-hidden="true" /> Affichage des listes de dossiers</h2>
        <p className="fr-text--sm texte-discret">Affichage proposé à l'ouverture de « Mes dossiers » et des vues Bureau.</p>
        <div className="cartes-choix" role="radiogroup" aria-label="Affichage par défaut">
          {AFFICHAGES.map((a) => (
            <button key={a.valeur} type="button" role="radio" aria-checked={p.affichage.parDefaut === a.valeur} className="carte-choix" onClick={() => changer({ parDefaut: a.valeur })}>
              <span className={`${a.icone} carte-choix__icone`} aria-hidden="true" />
              <span className="carte-choix__titre">{a.titre}</span>
              <span className="carte-choix__texte">{a.texte}</span>
            </button>
          ))}
        </div>

        <fieldset className="fr-fieldset fr-mt-3w">
          <legend className="fr-fieldset__legend fr-text--regular">À l'ouverture d'une liste</legend>
          {[
            { valeur: false, libelle: "Toujours l'affichage par défaut ci-dessus" },
            { valeur: true, libelle: "Le dernier affichage que j'ai utilisé sur cette page" },
          ].map((o) => (
            <div className="fr-fieldset__element" key={String(o.valeur)}>
              <div className="fr-radio-group">
                <input type="radio" id={`memoriser-${o.valeur}`} name="memoriser" checked={p.affichage.memoriser === o.valeur} onChange={() => changer({ memoriser: o.valeur })} />
                <label className="fr-label" htmlFor={`memoriser-${o.valeur}`}>{o.libelle}</label>
              </div>
            </div>
          ))}
        </fieldset>
      </section>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-notification-3-line" aria-hidden="true" /> Notifications</h2>
        <p className="fr-text--sm texte-discret">Choisissez ce qui apparaît dans la cloche, en haut à droite. Les notifications restent dans l'outil : aucun e-mail n'est envoyé.</p>
        <ul className="reglages-notifications">
          {DEFS_NOTIFICATIONS.map((n) => (
            <li key={n.type} className="fr-toggle fr-toggle--label-left">
              <input type="checkbox" className="fr-toggle__input" id={`notif-${n.type}`} aria-describedby={`notif-${n.type}-aide`} checked={p.notifications[n.type]} onChange={(e) => notifier(n.type, e.target.checked)} />
              <label className="fr-toggle__label" htmlFor={`notif-${n.type}`} data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
                <span className={`${n.icone} fr-icon--sm reglages-notifications__icone`} aria-hidden="true" />
                {n.titre}
              </label>
              <p className="fr-hint-text" id={`notif-${n.type}-aide`}>{n.texte}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="fr-mt-3w">
        <a className="fr-link fr-icon-download-line fr-link--icon-left" href="#/installer">Installer l'outil comme une application (ordinateur, téléphone)</a>
      </p>
    </>
  );
}
