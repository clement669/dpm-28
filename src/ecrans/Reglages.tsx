/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGLAGES-PAGE — Mes réglages : apparence, affichage, messages, notifications, appels téléphoniques.
 */
import { useMagasin } from "../donnees/magasin";
import { ARRIVEE_PAR_DEFAUT } from "../hooks/useStatut";
import { ecrireHeure, HORAIRES_PAR_DEFAUT, lireHeure } from "../lib/moments";
import { ReglageStatutAuto } from "../lib/statut";
import { INTERLIGNES_DOCUMENT, MaPolice, memePolice, POLICE_OUTIL, POLICES_DOCUMENT, TAILLES_DOCUMENT } from "../lib/maPolice";
import { choisirPrefixeSortie, usePrefixeSortie } from "../technique/telephone";
import { BoutonAide } from "../components/Aide";
import { genreDe, rendre } from "../lib/accueil";
import { DEFS_NOTIFICATIONS } from "../lib/notifications";
import { Affichage, Parametres } from "../lib/parametres";
import { TypeNotification } from "../lib/referentiels";
import { Nuancier } from "../components/Nuancier";
import { NOMS_TEINTES, Theme } from "../lib/personnalisation";
import { REGLES } from "../lib/redaction";
import { useEffect, useState } from "react";
import { demanderPermission, ecrireAlertes, EtatPermission, etatPermission, jouerCarillon, notifierSysteme, useAlertesTchat } from "../technique/alertesTchat";
import { nomOutil } from "../lib/marque";

const THEMES: { valeur: Theme; titre: string; texte: string; icone: string }[] = [
  { valeur: "clair", titre: "Clair", texte: "Fond blanc, l'affichage habituel.", icone: "fr-icon-sun-line" },
  { valeur: "sombre", titre: "Sombre", texte: "Fond sombre, plus doux le soir ou en faible lumière.", icone: "fr-icon-moon-line" },
  { valeur: "systeme", titre: "Comme mon appareil", texte: "Suit le réglage de l'ordinateur ou du téléphone.", icone: "fr-icon-computer-line" },
];

const AFFICHAGES: { valeur: Affichage; titre: string; texte: string; icone: string }[] = [
  { valeur: "liste", titre: "Liste", texte: "Les dossiers en cartes, triés par échéance.", icone: "fr-icon-list-unordered" },
  { valeur: "calendrier", titre: "Calendrier", texte: "Les échéances, tâches et jalons par mois ou par semaine.", icone: "fr-icon-calendar-2-line" },
  { valeur: "frise", titre: "Frise", texte: "Une ligne du temps centrée sur aujourd'hui.", icone: "fr-icon-time-line" },
];

const TONS = [
  { titre: "Désactivés", exemple: "" },
  { titre: "Sobres", exemple: "On ne le dit pas assez : [tu fais|vous faites] du bon travail." },
  { titre: "Chaleureux", exemple: "L'équipe a de la chance de [t'avoir|vous avoir]." },
  { titre: "Pétillants", exemple: "[Ta|Votre] bonne humeur est contagieuse : l'équipe en redemande." },
];

/** Mes réglages : préférences personnelles, enregistrées avec ma fiche (visibles de moi seul). */
export function Reglages() {
  const m = useMagasin();
  const p = m.parametres;
  const changer = (affichage: Partial<Parametres["affichage"]>) => void m.enregistrerParametres({ ...p, affichage: { ...p.affichage, ...affichage } });
  const notifier = (type: TypeNotification, actif: boolean) => void m.enregistrerParametres({ ...p, notifications: { ...p.notifications, [type]: actif } });

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Mes réglages <BoutonAide cible="reglages" /></h1>
      <p className="texte-intro texte-discret">
        Ces réglages ne concernent que vous. Votre avatar se choisit dans <a href="#/profil">Mon profil</a>, et l'accueil se range avec « Personnaliser l'accueil ».
      </p>

      <section className="bloc" data-visite="apparence">
        <h2 className="bloc__titre"><span className="fr-icon-palette-line" aria-hidden="true" /> Apparence <BoutonAide cible="reglages#apparence" /></h2>
        <p className="fr-text--sm texte-discret">Thème</p>
        <div className="cartes-choix" role="radiogroup" aria-label="Thème">
          {THEMES.map((t) => (
            <button key={t.valeur} type="button" role="radio" aria-checked={p.theme === t.valeur} className="carte-choix" onClick={() => void m.enregistrerParametres({ ...p, theme: t.valeur })}>
              <span className={`${t.icone} carte-choix__icone`} aria-hidden="true" />
              <span className="carte-choix__titre">{t.titre}</span>
              <span className="carte-choix__texte">{t.texte}</span>
            </button>
          ))}
        </div>
        <p className="fr-text--sm texte-discret fr-mt-3w fr-mb-1w">
          Couleur d'accent : <strong>{NOMS_TEINTES[p.accent]}</strong>
        </p>
        <Nuancier libelle="Couleur d'accent" valeur={p.accent} onChoisir={(accent) => void m.enregistrerParametres({ ...p, accent })} />
        <p className="fr-hint-text fr-mt-1w fr-mb-0">
          Elle colore le bandeau d'accueil et les icônes des titres. Les boutons et les liens restent en bleu, pour qu'on les reconnaisse toujours.
        </p>
      </section>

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
        <h2 className="bloc__titre"><span className="fr-icon-chat-quote-line" aria-hidden="true" /> Messages personnels <BoutonAide cible="reglages#messages" /></h2>
        <p className="fr-text--sm texte-discret">Le petit mot de l'accueil, les félicitations et les encouragements. Rien de tout cela n'est visible des autres.</p>
        <fieldset className="fr-fieldset">
          <legend className="fr-fieldset__legend fr-text--regular">L'outil s'adresse à vous en…</legend>
          {[
            { valeur: true, libelle: "Tutoyant (« Tu as bien avancé »)" },
            { valeur: false, libelle: "Vouvoyant (« Vous avez bien avancé »)" },
          ].map((o) => (
            <div className="fr-fieldset__element fr-fieldset__element--inline" key={String(o.valeur)}>
              <div className="fr-radio-group">
                <input type="radio" id={`tu-${o.valeur}`} name="tutoiement" checked={p.tutoiement === o.valeur} onChange={() => void m.enregistrerParametres({ ...p, tutoiement: o.valeur })} />
                <label className="fr-label" htmlFor={`tu-${o.valeur}`}>{o.libelle}</label>
              </div>
            </div>
          ))}
        </fieldset>
        <div className="curseur-ton">
          <label className="fr-label" htmlFor="ton">Ton des messages : <strong>{TONS[p.ton].titre}</strong></label>
          <input id="ton" type="range" min={0} max={3} step={1} value={p.ton} aria-valuetext={TONS[p.ton].titre} onChange={(e) => void m.enregistrerParametres({ ...p, ton: Number(e.target.value) })} style={{ ["--part" as string]: `${(p.ton / 3) * 100}%` }} />
          <div className="curseur-ton__reperes" aria-hidden="true">
            {TONS.map((t) => <span key={t.titre}>{t.titre}</span>)}
          </div>
          <p className="curseur-ton__apercu">{p.ton === 0 ? "Seulement « Bonjour » et les informations utiles." : `Par exemple : « ${rendre(TONS[p.ton].exemple, genreDe(m.moi), p.tutoiement)} »`}</p>
        </div>
      </section>

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-notification-3-line" aria-hidden="true" /> Notifications <BoutonAide cible="notifications" /></h2>
        <p className="fr-text--sm texte-discret">Choisissez ce qui apparaît dans la cloche, en haut à droite. Les notifications restent dans l'outil : aucun e-mail n'est envoyé.</p>
        <ul className="reglages-notifications">
          {DEFS_NOTIFICATIONS.map((n) => (
            <li key={n.type} className="fr-toggle fr-toggle--label-left">
              <input type="checkbox" className="fr-toggle__input" id={`notif-${n.type}`} aria-describedby={`notif-${n.type}-aide`} checked={p.notifications[n.type]} onChange={(e) => notifier(n.type, e.target.checked)} />
              <label className="fr-toggle__label" htmlFor={`notif-${n.type}`} data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
                {/* 0.31.2 : l'icône et le titre dans un seul bloc, à gauche (sinon le titre se centrait). */}
                <span className="reglages-notifications__libelle">
                  <span className={`${n.icone} fr-icon--sm reglages-notifications__icone`} aria-hidden="true" />
                  {n.titre}
                </span>
              </label>
              <p className="fr-hint-text" id={`notif-${n.type}-aide`}>{n.texte}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* §REGLAGES-SUGGESTIONS — Lot L : un seul interrupteur coupe toutes les suggestions. */}
      <section className="bloc" id="suggestions">
        <h2 className="bloc__titre"><span className="fr-icon-sparkling-2-line" aria-hidden="true" /> Suggestions <BoutonAide cible="reglages#suggestions" /></h2>
        <ul className="reglages-notifications">
          <li className="fr-toggle fr-toggle--label-left">
            <input type="checkbox" className="fr-toggle__input" id="reglage-suggestions" aria-describedby="reglage-suggestions-aide" checked={p.suggestions} onChange={(e) => void m.enregistrerParametres({ ...p, suggestions: e.target.checked })} />
            <label className="fr-toggle__label" htmlFor="reglage-suggestions" data-fr-checked-label="Activées" data-fr-unchecked-label="Désactivées">
              <span className="reglages-notifications__libelle">
                <span className="fr-icon-sparkling-2-line fr-icon--sm reglages-notifications__icone" aria-hidden="true" />
                Proposer des suggestions
              </span>
            </label>
            <p className="fr-hint-text" id="reglage-suggestions-aide">
              La carte « À ne pas laisser filer » de l'accueil, les « Suggérés » et le classement selon votre activité dans Rechercher partout, les dossiers voisins dans un dossier. Chacune dit d'où elle vient ; rien ne quitte votre poste.
            </p>
          </li>
        </ul>
      </section>

      <SectionStatutAuto />

      <SectionMaPolice />

      <SectionMessagerie />

      <SectionCorrecteur />

      <Telephone />

      <p className="fr-mt-3w">
        <a className="fr-link fr-icon-download-line fr-link--icon-left" href="#/installer">Installer l'outil comme une application (ordinateur, téléphone)</a>
      </p>
    </>
  );
}

/** §REGLAGES-CORRECTEUR — Lot 18 : le correcteur, pour soi (activé, niveau, ce qu'on a écarté). */
function SectionCorrecteur() {
  const m = useMagasin();
  const p = m.parametres;
  const c = p.correcteur;
  const changer = (x: Partial<typeof c>) => void m.enregistrerParametres({ ...p, correcteur: { ...c, ...x } });
  const titre = (id: string) => REGLES.find((r) => r.id === id)?.titre ?? m.contestations.find((x) => x.regle === id)?.titre ?? id;
  return (
    <section className="bloc" id="correcteur">
      <h2 className="bloc__titre"><span className="fr-icon-quill-pen-line" aria-hidden="true" /> Correcteur <BoutonAide cible="correcteur" /></h2>
      <div className="fr-toggle fr-toggle--label-left">
        <input type="checkbox" className="fr-toggle__input" id="correcteur-actif" aria-describedby="correcteur-actif-aide" checked={c.actif} onChange={(e) => changer({ actif: e.target.checked })} />
        <label className="fr-toggle__label" htmlFor="correcteur-actif" data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
          Souligner les fautes et les remarques de rédaction
        </label>
        <p className="fr-hint-text" id="correcteur-actif-aide">
          Dans les courriers, les descriptions, les discussions… Grammalecte et les règles de la charte travaillent sur votre poste : aucun texte n'est envoyé ailleurs
          {__POSTE__ && c.albert ? ", sauf à Albert si sa relecture est activée ci-dessous" : ""}.
        </p>
      </div>
      {/* §ALBERT-RELECTURE : dans le logiciel pour Windows seulement (l'API d'Albert refuse les pages web). */}
      {__POSTE__ && c.actif && (
        <div className="fr-toggle fr-toggle--label-left fr-mt-2w">
          <input type="checkbox" className="fr-toggle__input" id="correcteur-albert" aria-describedby="correcteur-albert-aide" checked={c.albert} onChange={(e) => changer({ albert: e.target.checked })} />
          <label className="fr-toggle__label" htmlFor="correcteur-albert" data-fr-checked-label="Activée" data-fr-unchecked-label="Désactivée">
            Relecture discrète par Albert
          </label>
          <p className="fr-hint-text" id="correcteur-albert-aide">
            Albert, l'IA de l'État, relit les paragraphes achevés : tournures, vocabulaire, répétitions, accords, majuscules de l'usage administratif. Ses
            remarques sont soulignées comme les autres, marquées « Albert (IA) ». Chaque paragraphe part chez Albert, hébergé en France, avec votre clé.
          </p>
        </div>
      )}
      {__POSTE__ && (
        <div className="fr-toggle fr-toggle--label-left fr-mt-2w">
          <input type="checkbox" className="fr-toggle__input" id="correcteur-completion" aria-describedby="correcteur-completion-aide" checked={c.completion} onChange={(e) => changer({ completion: e.target.checked })} />
          <label className="fr-toggle__label" htmlFor="correcteur-completion" data-fr-checked-label="Activée" data-fr-unchecked-label="Désactivée">
            Suite proposée par Albert au fil de la saisie
          </label>
          <p className="fr-hint-text" id="correcteur-completion-aide">
            Après une courte pause au milieu d'une phrase, Albert propose la fin, en gris : <kbd>Tab</kbd> la prend, <kbd>Ctrl</kbd> + <kbd>→</kbd> un mot,
            toute autre frappe la laisse. Le texte qui précède le curseur part chez Albert.
          </p>
        </div>
      )}
      {c.actif && (
        <div className="cartes-choix fr-mt-2w" role="radiogroup" aria-label="Ce que le correcteur signale">
          {[
            { valeur: "langue" as const, titre: "La langue", texte: "Orthographe et grammaire seulement.", icone: "fr-icon-font-size" },
            { valeur: "complet" as const, titre: "La langue et la rédaction", texte: "Aussi la typographie et la charte rédactionnelle de l'État.", icone: "fr-icon-quill-pen-line" },
          ].map((n) => (
            <button key={n.valeur} type="button" role="radio" aria-checked={c.niveau === n.valeur} className="carte-choix" onClick={() => changer({ niveau: n.valeur })}>
              <span className={`${n.icone} carte-choix__icone`} aria-hidden="true" />
              <span className="carte-choix__titre">{n.titre}</span>
              <span className="carte-choix__texte">{n.texte}</span>
            </button>
          ))}
        </div>
      )}
      {(c.regles.length > 0 || c.ignores.length > 0) && (
        <div className="fr-mt-2w">
          {c.regles.length > 0 && (
            <>
              <p className="fr-text--sm fr-mb-1w">Règles que vous avez écartées pour vous :</p>
              <ul className="mots-cor fr-mb-2w">
                {c.regles.map((r) => (
                  <li key={r}>
                    <button type="button" className="fr-tag fr-tag--sm fr-tag--dismiss" aria-label={`Rétablir la règle « ${titre(r)} »`} onClick={() => changer({ regles: c.regles.filter((x) => x !== r) })}>{titre(r)}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {c.ignores.length > 0 && (
            <p className="fr-text--sm fr-mb-0">
              {c.ignores.length} remarque{c.ignores.length > 1 ? "s" : ""} ignorée{c.ignores.length > 1 ? "s" : ""}.{" "}
              <button type="button" className="fr-link fr-link--sm" onClick={() => changer({ ignores: [] })}>Les signaler de nouveau</button>
            </p>
          )}
        </div>
      )}
      <p className="fr-mt-2w fr-mb-0">
        <a className="fr-link fr-icon-arrow-right-line fr-link--icon-right" href="#/correcteur">Les règles, le dictionnaire de la division et les contestations</a>
      </p>
    </section>
  );
}

/** Lot 15 : préfixe de sortie pour les appels depuis l'annuaire (réglage de cet appareil). */
function Telephone() {
  const prefixe = usePrefixeSortie();
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-phone-line" aria-hidden="true" /> Appels téléphoniques <BoutonAide cible="reglages#telephone" /></h2>
      <div className="fr-toggle fr-toggle--label-left">
        <input type="checkbox" className="fr-toggle__input" id="prefixe-sortie" aria-describedby="prefixe-sortie-aide" checked={prefixe === "0"} onChange={(e) => choisirPrefixeSortie(e.target.checked ? "0" : "")} />
        <label className="fr-toggle__label" htmlFor="prefixe-sortie" data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
          Composer le 0 de sortie avant les numéros extérieurs
        </label>
        <p className="fr-hint-text" id="prefixe-sortie-aide">
          Pour la téléphonie du bureau (MiCollab) : un clic sur 02 37 45 17 08 compose 0 02 37 45 17 08. Réglage propre à cet appareil :
          laissez-le désactivé sur un téléphone mobile, où ce 0 en trop ferait un appel vers l'étranger.
        </p>
      </div>
    </section>
  );
}

/**
 * §REGLAGES-MESSAGERIE — 0.28.4 : comment la messagerie vous prévient (§TCHAT-ALERTES). Réglages
 * propres à cet appareil : un poste de bureau peut sonner, un portable en réunion non.
 */
function SectionMessagerie() {
  const a = useAlertesTchat();
  const [permission, setPermission] = useState<EtatPermission>(etatPermission);
  const [note, setNote] = useState("");
  // De retour de l'onglet d'autorisation : la permission a peut-être changé.
  useEffect(() => {
    const f = () => setPermission(etatPermission());
    window.addEventListener("focus", f);
    document.addEventListener("visibilitychange", f);
    return () => {
      window.removeEventListener("focus", f);
      document.removeEventListener("visibilitychange", f);
    };
  }, []);
  const activerSysteme = async (oui: boolean) => {
    ecrireAlertes({ systeme: oui });
    setNote("");
    if (!oui || permission === "granted") return;
    const r = await demanderPermission();
    if (r === "onglet") setNote("Un onglet s'est ouvert : autorisez-y les notifications, puis revenez ici et cliquez sur « Essayer ».");
    else setPermission(r);
  };
  const essayer = () => {
    const ok = notifierSysteme(nomOutil(), "Les notifications de la messagerie fonctionnent sur cet appareil.");
    setNote(
      ok
        ? "Une notification vient de partir. Si elle ne s'est pas affichée, vérifiez le mode « Ne pas déranger » ou « Concentration » de l'ordinateur."
        : "Le navigateur refuse les notifications à l'outil ici (dans le cadre de Grist, certains navigateurs les interdisent). Les encadrés et le compteur de la messagerie, eux, fonctionnent toujours.",
    );
  };
  const etats: Record<EtatPermission, string> = {
    granted: __POSTE__ ? "Par les notifications de Windows." : "Autorisées par le navigateur.",
    default: "Pas encore autorisées par le navigateur.",
    denied: "Refusées par le navigateur (pour changer d'avis : le cadenas à gauche de l'adresse, puis Notifications).",
    indisponible: "Ce navigateur ne propose pas de notifications.",
  };
  return (
    <section className="bloc" id="messagerie">
      <h2 className="bloc__titre"><span className="fr-icon-question-answer-line" aria-hidden="true" /> Messagerie <BoutonAide cible="messagerie#prevenu" /></h2>
      <p className="fr-text--sm texte-discret">
        À l'arrivée d'un message, un encadré apparaît toujours près du bouton de la messagerie, et le compteur s'allume. En plus, sur cet appareil :
      </p>
      <div className="fr-toggle fr-toggle--label-left fr-mb-2w">
        <input type="checkbox" className="fr-toggle__input" id="tchat-son" aria-describedby="tchat-son-aide" checked={a.son} onChange={(e) => { ecrireAlertes({ son: e.target.checked }); if (e.target.checked) jouerCarillon(); }} />
        <label className="fr-toggle__label" htmlFor="tchat-son" data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
          Un son à l'arrivée d'un message
        </label>
        <p className="fr-hint-text" id="tchat-son-aide">
          Deux notes discrètes.{" "}
          <button type="button" className="fr-link fr-text--xs" onClick={jouerCarillon}>Écouter</button>
        </p>
      </div>
      <div className="fr-toggle fr-toggle--label-left">
        <input type="checkbox" className="fr-toggle__input" id="tchat-systeme" aria-describedby="tchat-systeme-aide" checked={a.systeme} disabled={permission === "indisponible"} onChange={(e) => void activerSysteme(e.target.checked)} />
        <label className="fr-toggle__label" htmlFor="tchat-systeme" data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
          Une notification de l'ordinateur quand l'outil est en arrière-plan
        </label>
        <p className="fr-hint-text" id="tchat-systeme-aide">
          {etats[permission]}{" "}
          {a.systeme && permission !== "indisponible" && (
            <button type="button" className="fr-link fr-text--xs" onClick={essayer}>Essayer</button>
          )}
          {a.systeme && permission === "default" && (
            <>
              {" · "}
              <button type="button" className="fr-link fr-text--xs" onClick={() => void activerSysteme(true)}>Autoriser</button>
            </>
          )}
        </p>
      </div>
      {note && (
        <p className="fr-text--sm fr-mt-1w" role="status">
          {note}
        </p>
      )}
    </section>
  );
}

/**
 * §REGLAGES-STATUT-AUTO — 0.88.0 : le statut automatique (§STATUT-AUTO). Tout est activé par défaut ; un
 * statut choisi depuis son avatar l'emporte toujours. Les horaires personnels remplacent ceux de la division.
 */
/** §REGLAGES-MA-POLICE — 0.93.0 : ma police pour les nouveaux documents de Rédiger (§ECRITS-MA-POLICE). */
function SectionMaPolice() {
  const m = useMagasin();
  const p = m.parametres;
  const ma = p.maPolice ?? POLICE_OUTIL;
  const changer = (x: Partial<MaPolice>) => {
    const n = { ...ma, ...x };
    void m.enregistrerParametres({ ...p, maPolice: memePolice(n, POLICE_OUTIL) ? null : n });
  };
  const virgule = (n: number) => String(n).replace(".", ",");
  return (
    <section className="bloc" id="documents">
      <h2 className="bloc__titre"><span className="fr-icon-font-size" aria-hidden="true" /> Mes documents <BoutonAide cible="reglages#documents" /></h2>
      <p className="fr-text--sm texte-discret">
        La police de vos nouveaux documents, dans Rédiger. Un modèle de l'équipe qui a la sienne la garde. Dans un document, « Mise en page » la change pour tout le document.
      </p>
      <div className="ma-police-reglage">
        <div className="ma-police-reglage__groupe">
          <span className="fr-label fr-text--sm" id="ma-police">Police</span>
          <div className="mise-en-page__choix ma-police-reglage__polices" role="radiogroup" aria-labelledby="ma-police">
            {POLICES_DOCUMENT.map((x) => (
              <button key={x} type="button" role="radio" aria-checked={ma.police === x} className={`fr-tag fr-tag--sm mise-en-page__police mise-en-page__police--${x.toLowerCase()}`} onClick={() => changer({ police: x })}>{x}</button>
            ))}
          </div>
        </div>
        <div className="ma-police-reglage__groupe">
          <label className="fr-label fr-text--sm" htmlFor="ma-taille">Taille</label>
          <select id="ma-taille" className="fr-select fr-select--sm" value={ma.taille} onChange={(e) => changer({ taille: Number(e.target.value) })}>
            {TAILLES_DOCUMENT.map((t) => <option key={t} value={t}>{virgule(t)} pt</option>)}
          </select>
        </div>
        <div className="ma-police-reglage__groupe">
          <label className="fr-label fr-text--sm" htmlFor="ma-interligne">Interligne</label>
          <select id="ma-interligne" className="fr-select fr-select--sm" value={ma.interligne} onChange={(e) => changer({ interligne: Number(e.target.value) })}>
            {INTERLIGNES_DOCUMENT.map((i) => <option key={i} value={i}>{virgule(i)}</option>)}
          </select>
        </div>
      </div>
      <p className="ma-police-reglage__apercu" style={{ fontFamily: ma.police === "Marianne" ? "Marianne, Arial, sans-serif" : "Arial, sans-serif", fontSize: `${ma.taille}pt`, lineHeight: ma.interligne }}>
        Madame la Maire, j'ai l'honneur de vous faire connaître les mesures de carte scolaire arrêtées pour la rentrée prochaine.
      </p>
      {p.maPolice && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => void m.enregistrerParametres({ ...p, maPolice: null })}>Reprendre celle de l'outil (Arial 11 pt)</button>
      )}
    </section>
  );
}

function SectionStatutAuto() {
  const m = useMagasin();
  const p = m.parametres;
  const r = p.statutAuto;
  const changer = (x: Partial<ReglageStatutAuto>) => void m.enregistrerParametres({ ...p, statutAuto: { ...r, ...x } });
  const arriveeDivision = lireHeure(m.configuration.HeureArrivee, ARRIVEE_PAR_DEFAUT);
  const sortieDivision = lireHeure(m.configuration.HeureSortie, HORAIRES_PAR_DEFAUT.sortie);
  const lignes: { cle: "joursNonOuvres" | "horsHoraires" | "absences" | "enLigne"; libelle: string; aide: string; icone: string }[] = [
    { cle: "joursNonOuvres", libelle: "Pas joignable le week-end et les jours fériés", aide: "Aussi les jours de fermeture du service.", icone: "fr-icon-moon-line" },
    { cle: "horsHoraires", libelle: "Pas joignable en dehors de mes horaires", aide: "Avant l'heure d'arrivée et après l'heure de sortie.", icone: "fr-icon-time-line" },
    { cle: "absences", libelle: "« Absence » les jours de congé", aide: "D'après les tableaux de congés et les indisponibilités ; le motif ne s'affiche jamais.", icone: "fr-icon-calendar-line" },
    { cle: "enLigne", libelle: "« En ligne » quand l'outil est ouvert", aide: "Pendant vos horaires seulement. L'outil n'affiche jamais l'heure de votre dernier passage.", icone: "fr-icon-checkbox-circle-line" },
  ];
  const heure = (v: number | null, defaut: number) => ecrireHeure(v ?? defaut);
  // « 8 h », « 17 h 30 » : l'heure à la française.
  const heureLisible = (v: number) => `${Math.floor(v / 60)} h${v % 60 ? ` ${String(v % 60).padStart(2, "0")}` : ""}`;
  const lire = (texte: string, defaut: number) => {
    const v = lireHeure(texte, -1);
    return v < 0 || v === defaut ? null : v;
  };
  return (
    <section className="bloc" id="statut">
      <h2 className="bloc__titre"><span className="fr-icon-user-line" aria-hidden="true" /> Mon statut automatique <BoutonAide cible="reglages#statut" /></h2>
      <p className="fr-text--sm texte-discret">
        Quand vous n'avez pas choisi de statut (depuis votre avatar, en haut à droite), l'outil en affiche un pour vous. Un statut que vous choisissez l'emporte toujours.
      </p>
      <ul className="reglages-notifications">
        <li className="fr-toggle fr-toggle--label-left">
          <input type="checkbox" className="fr-toggle__input" id="reglage-statut-auto" checked={r.actif} onChange={(e) => changer({ actif: e.target.checked })} />
          <label className="fr-toggle__label" htmlFor="reglage-statut-auto" data-fr-checked-label="Activé" data-fr-unchecked-label="Désactivé">
            <span className="reglages-notifications__libelle">
              <span className="fr-icon-magic-line fr-icon--sm reglages-notifications__icone" aria-hidden="true" />
              Afficher un statut automatique
            </span>
          </label>
        </li>
        {r.actif &&
          lignes.map((l) => (
            <li key={l.cle} className="fr-toggle fr-toggle--label-left">
              <input type="checkbox" className="fr-toggle__input" id={`reglage-statut-${l.cle}`} aria-describedby={`reglage-statut-${l.cle}-aide`} checked={r[l.cle]} onChange={(e) => changer({ [l.cle]: e.target.checked })} />
              <label className="fr-toggle__label" htmlFor={`reglage-statut-${l.cle}`} data-fr-checked-label="Oui" data-fr-unchecked-label="Non">
                <span className="reglages-notifications__libelle">
                  <span className={`${l.icone} fr-icon--sm reglages-notifications__icone`} aria-hidden="true" />
                  {l.libelle}
                </span>
              </label>
              <p className="fr-hint-text" id={`reglage-statut-${l.cle}-aide`}>{l.aide}</p>
            </li>
          ))}
      </ul>
      {r.actif && r.horsHoraires && (
        <div className="reglages-horaires">
          <p className="fr-text--sm fr-mb-1w">Mes horaires (ceux de la division par défaut : de {heureLisible(arriveeDivision)} à {heureLisible(sortieDivision)})</p>
          <div className="reglages-horaires__champs">
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="reglage-arrivee">Arrivée</label>
              <input key={`a-${r.arrivee}`} className="fr-input" type="time" id="reglage-arrivee" defaultValue={heure(r.arrivee, arriveeDivision)} onBlur={(e) => changer({ arrivee: lire(e.target.value, arriveeDivision) })} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="reglage-sortie">Sortie</label>
              <input key={`s-${r.sortie}`} className="fr-input" type="time" id="reglage-sortie" defaultValue={heure(r.sortie, sortieDivision)} onBlur={(e) => changer({ sortie: lire(e.target.value, sortieDivision) })} />
            </div>
            {(r.arrivee !== null || r.sortie !== null) && (
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => changer({ arrivee: null, sortie: null })}>Reprendre ceux de la division</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
