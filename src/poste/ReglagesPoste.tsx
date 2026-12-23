/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-ECRAN-REGLAGES — Les réglages du logiciel du poste : l'adresse du document, la clé Grist, la clé
 * Albert, puis la vérification de chacune.
 *
 * C'est le premier écran au premier lancement. Les clés tapées ici partent aussitôt dans le coffre de
 * Windows (§POSTE-PILOTAGE-COFFRE) : une fois enregistrées, l'écran ne peut plus les afficher, il dit
 * seulement qu'elles sont là, et propose de les remplacer ou de les effacer.
 */
import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { analyserAdresseDocument, Lecture, lireVerification, Verification } from "../lib/poste";
import { SectionBoiteMail } from "./BoiteMailEssai";
import { SectionMiseAJour } from "./MiseAJour";
import { SectionRelier } from "./SignalLogiciel";
import { basculerSansCadre, estSansCadre, surSansCadre } from "./fenetre";
import { defautEtat, defautParametres, EtatDefaut, demarrageAuto, enregistrerReglages, lireReglages, oublier, ouvrirLien, reglerDemarrageAuto, ReglagesPoste as Reglages, verifier } from "./pont";
import { EVENEMENT_DOCUMENT_PROPOSE, lireDocumentPropose } from "./lienProfond";
import { BienvenuePoste, EtapesPremierLancement, FinPremierLancement, premierLancementFait, retenirPremierLancement } from "./PremierLancement";
import { lireCleGrist } from "../lib/poste";
import { changerFond, changerNotificationsWindows, fondActif, notificationsWindows, useReglageBureau } from "./bureau";
import { changerVersionsGardees, versionsGardees } from "./liaisons";

const VERIFICATIONS: { quoi: Verification; titre: string }[] = [
  { quoi: "profil", titre: "Clé Grist" },
  { quoi: "document", titre: "Document Grist" },
  { quoi: "albert", titre: "Albert" },
];

type Etat = Lecture | "en-cours";

/** Un champ de clé, masqué, avec un bouton pour afficher ce que l'on a collé. */
export function ChampCle(props: { id: string; libelle: string; aide: ReactNode; valeur: string; onChange: (v: string) => void; autoFocus?: boolean; reconnaitre?: (v: string) => "ok" | "incomplete" | null; suite?: ReactNode; /** Un mot de passe se colle tel quel : un espace peut en faire partie. */ brut?: boolean }) {
  const [visible, setVisible] = useState(false);
  const lu = props.reconnaitre && props.valeur.trim() ? props.reconnaitre(props.valeur) : null;
  return (
    <div className="fr-input-group">
      <label className="fr-label" htmlFor={props.id}>
        {props.libelle}
        <span className="fr-hint-text">{props.aide}</span>
      </label>
      <div className="poste-cle">
        <input
          id={props.id}
          className="fr-input"
          type={visible ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          autoFocus={props.autoFocus}
          value={props.valeur}
          onChange={(e) => props.onChange(e.target.value)}
          // Une clé collée arrive souvent avec un espace ou un retour à la ligne : je les retire.
          onPaste={(e) => {
            const t = e.clipboardData.getData("text").trim();
            if (t && !props.brut) {
              e.preventDefault();
              props.onChange(t);
            }
          }}
        />
        <button
          type="button"
          className={`fr-btn fr-btn--tertiary fr-btn--icon-left ${visible ? "fr-icon-eye-off-line" : "fr-icon-eye-line"}`}
          aria-controls={props.id}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Masquer" : "Afficher"}
        </button>
      </div>
      {/* §POSTE-CLE-RECONNUE — Je dis tout de suite si la clé collée a la bonne forme, sans jamais l'afficher. */}
      {lu === "ok" && <p className="fr-valid-text">Clé reconnue : elle a la forme d'une clé Grist.</p>}
      {lu === "incomplete" && <p className="fr-info-text">Une clé Grist compte 40 caractères (chiffres et lettres de a à f) : vérifiez qu'elle a été copiée en entier.</p>}
      {props.suite}
    </div>
  );
}

/** Une clé déjà rangée dans le coffre : on le dit, et l'on propose de la remplacer ou de l'effacer. */
function CleEnregistree(props: { libelle: string; onRemplacer: () => void; onEffacer: () => void }) {
  return (
    <div className="poste-enregistre">
      <p className="fr-mb-0">
        <span className="fr-icon-lock-line fr-icon--sm" aria-hidden="true" /> <strong>{props.libelle}</strong> : enregistrée dans le coffre de Windows.
      </p>
      <div className="poste-enregistre__boutons">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={props.onRemplacer}>Remplacer</button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={props.onEffacer}>Effacer</button>
      </div>
    </div>
  );
}

export function LigneVerification({ titre, etat }: { titre: string; etat?: Etat }) {
  const icone = !etat ? "fr-icon-subtract-line" : etat === "en-cours" ? "fr-icon-refresh-line poste-verif__tourne" : etat.niveau === "ok" ? "fr-icon-success-fill" : etat.niveau === "ko" ? "fr-icon-error-fill" : "fr-icon-info-fill";
  const classe = !etat || etat === "en-cours" ? "" : `poste-verif--${etat.niveau}`;
  return (
    <li className={`poste-verif ${classe}`}>
      <span className={`poste-verif__icone ${icone}`} aria-hidden="true" />
      <div>
        <strong>{titre}</strong>
        <p className="fr-mb-0">{!etat ? "Pas encore vérifié." : etat === "en-cours" ? "Vérification en cours…" : etat.texte}</p>
        {etat && etat !== "en-cours" && etat.detail && (
          <details className="poste-verif__detail">
            <summary>Détail technique</summary>
            <code>{etat.detail}</code>
          </details>
        )}
      </div>
    </li>
  );
}

/**
 * onOuvrir : ouvrir l'outil (ou y revenir). « modifie » dit si le document ou la clé Grist ont changé
 * depuis l'ouverture de l'écran : l'outil doit alors être rechargé.
 */
/** Un interrupteur du DSFR, avec son aide. */
function Interrupteur(props: { id: string; libelle: string; aide: ReactNode; oui: boolean; onChange: (oui: boolean) => void; inactif?: boolean }) {
  return (
    <div className="fr-toggle">
      <input type="checkbox" className="fr-toggle__input" id={props.id} checked={props.oui} disabled={props.inactif} onChange={(e) => props.onChange(e.target.checked)} aria-describedby={`${props.id}-aide`} />
      <label className="fr-toggle__label" htmlFor={props.id}>{props.libelle}</label>
      <p className="fr-hint-text" id={`${props.id}-aide`}>{props.aide}</p>
    </div>
  );
}

/**
 * La section « Fenêtre » : le plein écran fenêtré (§POSTE-FENETRE), puis le lot C (§POSTE-BUREAU) :
 * l'icône près de l'horloge, les notifications de Windows et le lancement avec la session.
 */
function SectionFenetre() {
  const [sansCadre, setSansCadre] = useState(estSansCadre);
  useEffect(() => surSansCadre(setSansCadre), []);
  const fond = useReglageBureau(fondActif);
  const notifs = useReglageBureau(notificationsWindows);
  // Le lancement avec la session est retenu par Windows lui-même : on le lui demande.
  const [auDemarrage, setAuDemarrage] = useState<boolean | null>(null);
  useEffect(() => {
    demarrageAuto().then(setAuDemarrage, () => setAuDemarrage(null));
  }, []);
  const changerDemarrage = (oui: boolean) => {
    setAuDemarrage(oui);
    reglerDemarrageAuto(oui).then(setAuDemarrage, () => demarrageAuto().then(setAuDemarrage, () => setAuDemarrage(null)));
  };
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-window-line" aria-hidden="true" /> Fenêtre</h2>
      <div className="fr-toggle">
        <input type="checkbox" className="fr-toggle__input" id="poste-sans-cadre" checked={sansCadre} onChange={() => void basculerSansCadre()} aria-describedby="poste-sans-cadre-aide" />
        <label className="fr-toggle__label" htmlFor="poste-sans-cadre">Plein écran fenêtré</label>
        <p className="fr-hint-text" id="poste-sans-cadre-aide">
          Sans la barre de titre de Windows : l'outil occupe tout l'écran, la barre des tâches reste là. Touche F11 pour basculer à tout moment.
        </p>
      </div>
      <Interrupteur
        id="poste-fond"
        libelle="Garder Pilotage DPM près de l'horloge quand on ferme la fenêtre"
        aide={<>La croix range la fenêtre dans la zone de notification, en bas à droite (au besoin, sous la flèche ^). L'outil continue d'y recevoir les nouveautés et de vous prévenir. Un clic sur l'icône le rouvre ; pour le quitter vraiment : clic droit sur l'icône, « Quitter ».</>}
        oui={fond}
        onChange={changerFond}
      />
      <Interrupteur
        id="poste-notifications"
        libelle="Notifications de Windows"
        aide="Quand la fenêtre n'est pas sous vos yeux, chaque nouvelle notification de la cloche (dossier confié, demande, échéance…) s'affiche aussi en bas de l'écran. Les messages de la messagerie ont leur propre réglage, dans Paramètres."
        oui={notifs}
        onChange={changerNotificationsWindows}
      />
      <Interrupteur
        id="poste-demarrage"
        libelle="Lancer Pilotage DPM à l'ouverture de la session Windows"
        aide={auDemarrage === null ? "Réglage indisponible sur ce poste pour l'instant." : "Il démarre discrètement, rangé près de l'horloge, prêt à vous prévenir."}
        oui={Boolean(auDemarrage)}
        inactif={auDemarrage === null}
        onChange={changerDemarrage}
      />
      <p className="fr-text--sm texte-discret fr-mb-0 fr-mt-2w">
        La fenêtre retient d'elle-même sa taille et sa place d'une fois sur l'autre. Les raccourcis clavier : touche <kbd>?</kbd> dans l'outil.
      </p>
    </section>
  );
}

/** §POSTE-REGLAGE-VERSIONS — Lot E : combien de versions précédentes garder pour une pièce mise à jour. */
function SectionFichiers() {
  const [n, setN] = useState(versionsGardees);
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-folder-2-line" aria-hidden="true" /> Fichiers</h2>
      <div className="fr-select-group fr-mb-0">
        <label className="fr-label" htmlFor="poste-versions">
          Versions précédentes gardées
          <span className="fr-hint-text">
            Quand une pièce jointe est mise à jour depuis ce poste (fichier lié, ou modifié dans Word), ses versions précédentes restent
            consultables et rétablissables. Elles prennent de la place dans le document Grist.
          </span>
        </label>
        <select id="poste-versions" className="fr-select" value={n} onChange={(e) => { const v = Number(e.target.value); setN(v); changerVersionsGardees(v); }}>
          {[0, 1, 2, 3, 5, 10].map((v) => <option key={v} value={v}>{v === 0 ? "Aucune" : `${v}${v === 3 ? " (conseillé)" : ""}`}</option>)}
        </select>
      </div>
    </section>
  );
}

const LIBELLES_DEFAUT: Record<EtatDefaut["genre"], { titre: string; detail: string; icone: string }> = {
  pdf: { titre: "Les PDF", detail: "Lus dans la visionneuse d'Edge, avec « Joindre à un dossier » et la boîte à outils", icone: "fr-icon-file-pdf-line" },
  eml: { titre: "Les courriels enregistrés (.eml)", detail: "Lus, joints à un dossier ou repris dans la boîte mail", icone: "fr-icon-mail-line" },
  ics: { titre: "Les rendez-vous (.ics)", detail: "Inscrits au calendrier de la division en un clic", icone: "fr-icon-calendar-event-line" },
  mailto: { titre: "Les liens « écrire à… » (mailto:)", detail: "Un message déjà adressé, dans la boîte mail", icone: "fr-icon-send-plane-line" },
};

/**
 * §POSTE-PAR-DEFAUT-REGLAGES — Lot 10 (0.107.0) : ce que le logiciel sait ouvrir, et où l'agent le choisit.
 * Windows interdit à un logiciel de se mettre lui-même par défaut : le bouton mène à la bonne page des
 * Paramètres, et l'état se relit au retour dans la fenêtre.
 */
function SectionParDefaut() {
  const [etats, setEtats] = useState<EtatDefaut[] | null>(null);
  useEffect(() => {
    const relire = () => void defautEtat().then(setEtats, () => setEtats([]));
    relire();
    window.addEventListener("focus", relire);
    return () => window.removeEventListener("focus", relire);
  }, []);
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-checkbox-circle-line" aria-hidden="true" /> Logiciel par défaut</h2>
      <p className="fr-text--sm">
        Pilotage DPM peut ouvrir ces fichiers et ces liens quand vous double-cliquez dessus. Windows ne laisse aucun logiciel se choisir
        lui-même : c'est vous qui décidez, dans les Paramètres, genre par genre. Vous pouvez revenir à Edge, Acrobat ou Outlook au même endroit.
      </p>
      <ul className="par-defaut">
        {(etats ?? []).map((e) => {
          const l = LIBELLES_DEFAUT[e.genre];
          return (
            <li key={e.genre}>
              <span className={l.icone} aria-hidden="true" />
              <span className="par-defaut__quoi">
                {l.titre}
                <small>{l.detail}</small>
              </span>
              {e.choisi ? <p className="fr-badge fr-badge--sm fr-badge--success">Choisi</p> : e.inscrit ? <p className="fr-badge fr-badge--sm">Proposé</p> : <p className="fr-badge fr-badge--sm fr-badge--warning">Pas encore proposé</p>}
            </li>
          );
        })}
      </ul>
      <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-settings-5-line" onClick={() => void defautParametres().catch(() => undefined)}>
        Choisir dans les Paramètres de Windows
      </button>
      <p className="fr-hint-text fr-mt-1w">
        Dans la page qui s'ouvre, cliquez sur le genre (« .pdf », « MAILTO »…) puis choisissez Pilotage DPM. Sur un poste géré par l'académie,
        une règle peut imposer une autre application : si votre choix ne tient pas, voyez avec l'assistance informatique.
      </p>
    </section>
  );
}

export function ReglagesPoste({ onOuvrir, dansLOutil = false }: { onOuvrir: (modifie: boolean) => void; dansLOutil?: boolean }) {
  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [adresse, setAdresse] = useState("");
  const [cleGrist, setCleGrist] = useState("");
  const [cleAlbert, setCleAlbert] = useState("");
  const [changerAdresse, setChangerAdresse] = useState(false);
  const [remplacer, setRemplacer] = useState<{ grist?: boolean; albert?: boolean }>({});
  const [etats, setEtats] = useState<Partial<Record<Verification, Etat>>>({});
  const [chemin, setChemin] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [effacerTout, setEffacerTout] = useState(false);
  const [modifie, setModifie] = useState(false);
  // Lot H (§POSTE-PREMIER-LANCEMENT) : au tout premier lancement, un accueil, puis les réglages, puis « c'est prêt ».
  const [premier, setPremier] = useState(() => !dansLOutil && !premierLancementFait());
  const [bienvenue, setBienvenue] = useState(premier);
  const [documentRecu, setDocumentRecu] = useState(false);

  const toutVerifier = useCallback(async () => {
    setEtats({ profil: "en-cours", document: "en-cours", albert: "en-cours" });
    // Les trois en même temps : la découverte du proxy, retenue par serveur, ne se fait qu'une fois.
    await Promise.all(
      VERIFICATIONS.map(async ({ quoi }) => {
        try {
          const r = await verifier(quoi);
          if (r.chemin) setChemin(r.chemin);
          setEtats((e) => ({ ...e, [quoi]: lireVerification(quoi, r) }));
        } catch (x) {
          setEtats((e) => ({ ...e, [quoi]: { niveau: "ko", texte: (x as Error).message } }));
        }
      }),
    );
  }, []);

  useEffect(() => {
    lireReglages()
      .then((r) => {
        setReglages(r);
        if (r.serveur && r.document && r.cle_grist) void toutVerifier();
        // Un poste déjà réglé (une clé à remplacer, par exemple) n'a pas besoin de l'accueil.
        if (r.document || r.cle_grist) {
          setPremier(false);
          setBienvenue(false);
        }
        // §POSTE-LIEN-RECU : l'adresse venue du navigateur est proposée, jamais enregistrée d'office.
        const proposer = () => {
          const d = lireDocumentPropose();
          if (d && !r.document) {
            setAdresse(d);
            setDocumentRecu(true);
          }
        };
        proposer();
        window.addEventListener(EVENEMENT_DOCUMENT_PROPOSE, proposer);
      })
      .catch((x) => setErreur((x as Error).message));
  }, [toutVerifier]);

  const saisieAdresse = !reglages?.document || changerAdresse;
  const saisieGrist = !reglages?.cle_grist || remplacer.grist;
  const saisieAlbert = !reglages?.cle_albert || remplacer.albert;
  const adresseLue = adresse.trim() ? analyserAdresseDocument(adresse) : null;
  const adresseFausse = Boolean(adresse.trim()) && !adresseLue;
  const rienATaper = !adresse.trim() && !cleGrist.trim() && !cleAlbert.trim();

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (adresseFausse) return;
    setOccupe(true);
    setErreur("");
    try {
      const r = await enregistrerReglages({ ...(adresseLue ?? {}), cle_grist: cleGrist, cle_albert: cleAlbert });
      if (adresseLue || cleGrist.trim()) setModifie(true);
      setReglages(r);
      setAdresse("");
      setCleGrist("");
      setCleAlbert("");
      setChangerAdresse(false);
      setRemplacer({});
      await toutVerifier();
    } catch (x) {
      setErreur((x as Error).message);
    } finally {
      setOccupe(false);
    }
  }

  async function effacer(quoi: "grist" | "albert" | "tout") {
    setErreur("");
    try {
      setReglages(await oublier(quoi));
      if (quoi !== "albert") setModifie(true);
      setEtats({});
      setChemin("");
      setEffacerTout(false);
    } catch (x) {
      setErreur((x as Error).message);
    }
  }

  if (!reglages) {
    return (
      <main className="poste-page fr-container">
        {erreur ? <div className="fr-alert fr-alert--error"><p>{erreur}</p></div> : <p className="texte-discret">Lecture des réglages du poste…</p>}
      </main>
    );
  }

  if (bienvenue) return <BienvenuePoste onCommencer={() => setBienvenue(false)} />;
  const serveurGrist = adresseLue?.serveur || reglages.serveur || "https://grist.numerique.gouv.fr";

  const toutVert = VERIFICATIONS.slice(0, 2).every(({ quoi }) => {
    const e = etats[quoi];
    return e && e !== "en-cours" && e.niveau === "ok";
  });

  return (
    <main className="poste-page fr-container">
      <p className="poste-page__marque">
        <span className="fr-icon-computer-line" aria-hidden="true" /> Pilotage DPM pour Windows
      </p>
      {premier && <EtapesPremierLancement etape={toutVert ? 3 : 2} />}
      <h1 className="titre-page fr-mb-1w">{premier ? "Votre document et votre clé" : "Réglages de ce poste"}</h1>
      <p className="texte-intro texte-discret">
        Ce logiciel ouvre Pilotage DPM hors du navigateur. Il parle lui-même à Grist, avec votre clé API, et à Albert, l'IA de l'État. Vos clés
        sont rangées dans le coffre de Windows, protégé par votre session : elles ne sont écrites dans aucun fichier.
      </p>

      <form className="bloc" onSubmit={(e) => void enregistrer(e)}>
        <h2 className="bloc__titre"><span className="fr-icon-table-line" aria-hidden="true" /> Le document Grist</h2>
        {saisieAdresse ? (
          <div className={`fr-input-group ${adresseFausse ? "fr-input-group--error" : ""}`}>
            <label className="fr-label" htmlFor="poste-adresse">
              Adresse du document
              <span className="fr-hint-text">Ouvrez le document dans votre navigateur, puis copiez l'adresse de la barre d'adresse et collez-la ici.</span>
            </label>
            <input
              id="poste-adresse"
              className={`fr-input ${adresseFausse ? "fr-input--error" : ""}`}
              placeholder="https://grist.numerique.gouv.fr/o/…"
              spellCheck={false}
              autoFocus
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
            />
            {adresseFausse && <p className="fr-error-text">Ce n'est pas une adresse de document Grist : elle doit ressembler à https://grist.numerique.gouv.fr/o/équipe/identifiant/Nom.</p>}
            {adresseLue && <p className="fr-valid-text">Document {adresseLue.document}, sur {new URL(adresseLue.serveur).host}.</p>}
            {documentRecu && adresseLue && <p className="fr-info-text">Adresse reçue de votre navigateur : vérifiez-la, puis enregistrez.</p>}
          </div>
        ) : (
          <div className="poste-enregistre">
            <p className="fr-mb-0">
              Document <strong>{reglages.document}</strong>, sur {reglages.serveur.replace(/^https:\/\//, "")}.
            </p>
            <div className="poste-enregistre__boutons">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setChangerAdresse(true)}>Changer de document</button>
            </div>
          </div>
        )}

        <h2 className="bloc__titre fr-mt-3w"><span className="fr-icon-lock-line" aria-hidden="true" /> Les clés</h2>
        {saisieGrist ? (
          <ChampCle
            id="poste-cle-grist"
            libelle="Clé API Grist"
            aide={<>Dans Grist : cliquez sur votre nom en haut à droite, puis « Paramètres du profil », rubrique « Clé API ». Créez-la si besoin, puis copiez-la.</>}
            valeur={cleGrist}
            onChange={setCleGrist}
            autoFocus={!saisieAdresse}
            reconnaitre={lireCleGrist}
            suite={
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-external-link-line fr-mt-1w" onClick={() => void ouvrirLien(`${serveurGrist}/account`).catch(() => undefined)}>
                Ouvrir mon profil Grist (rubrique Clé API)
              </button>
            }
          />
        ) : (
          <CleEnregistree libelle="Clé Grist" onRemplacer={() => setRemplacer({ ...remplacer, grist: true })} onEffacer={() => void effacer("grist")} />
        )}
        {saisieAlbert ? (
          <ChampCle
            id="poste-cle-albert"
            libelle="Clé API Albert (facultative)"
            aide="Celle que vous avez créée sur le site d'Albert, avec ProConnect. Sans elle, l'outil fonctionne, sans l'aide d'Albert."
            valeur={cleAlbert}
            onChange={setCleAlbert}
          />
        ) : (
          <CleEnregistree libelle="Clé Albert" onRemplacer={() => setRemplacer({ ...remplacer, albert: true })} onEffacer={() => void effacer("albert")} />
        )}

        {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mt-2w"><p>{erreur}</p></div>}
        {(saisieAdresse || saisieGrist || saisieAlbert) && <div className="poste-actions fr-mt-2w">
          <button className="fr-btn fr-btn--icon-left fr-icon-save-line" type="submit" disabled={occupe || rienATaper || adresseFausse}>
            {occupe ? "Enregistrement…" : "Enregistrer et vérifier"}
          </button>
          {(changerAdresse || remplacer.grist || remplacer.albert) && (
            <button type="button" className="fr-btn fr-btn--tertiary" onClick={() => { setChangerAdresse(false); setRemplacer({}); setAdresse(""); setCleGrist(""); setCleAlbert(""); }}>
              Annuler
            </button>
          )}
        </div>}
      </form>

      <section className="bloc" aria-live="polite">
        <h2 className="bloc__titre"><span className="fr-icon-check-line" aria-hidden="true" /> Vérifications</h2>
        <ul className="poste-verifs">
          {VERIFICATIONS.map(({ quoi, titre }) => <LigneVerification key={quoi} titre={titre} etat={etats[quoi]} />)}
        </ul>
        {chemin && <p className="texte-discret fr-text--sm fr-mb-1w">Réseau : {chemin}.</p>}
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line" disabled={!reglages.cle_grist && !reglages.cle_albert} onClick={() => void toutVerifier()}>
          Vérifier à nouveau
        </button>
      </section>

      {/* Au premier lancement, je garde l'essentiel : le reste attend dans les réglages, une fois l'outil ouvert. */}
      {!premier && (
        <>
          <SectionFenetre />
          <SectionFichiers />
          <SectionParDefaut />
          <SectionBoiteMail />
          <SectionMiseAJour />
        </>
      )}
      {dansLOutil && <SectionRelier />}

      {premier && toutVert ? (
        <FinPremierLancement onOuvrir={() => { retenirPremierLancement(); onOuvrir(modifie); }} />
      ) : <div className={`fr-callout fr-mt-3w ${toutVert ? "fr-callout--green-emeraude" : ""}`}>
        <p className="fr-callout__text">
          {toutVert
            ? dansLOutil && !modifie ? "Tout est en ordre." : "Tout est prêt : la clé Grist et le document sont vérifiés."
            : "L'outil s'ouvre une fois la clé Grist et le document vérifiés."}
        </p>
        <div className="poste-actions fr-mt-2w">
          <button type="button" className="fr-btn fr-btn--icon-right fr-icon-arrow-right-line" disabled={!toutVert && !(dansLOutil && !modifie)} onClick={() => onOuvrir(modifie)}>
            {dansLOutil ? (modifie ? "Relancer l'outil avec ces réglages" : "Revenir à l'outil") : "Ouvrir Pilotage DPM"}
          </button>
        </div>
      </div>}

      <div className="poste-oubli">
        {effacerTout ? (
          <p className="fr-mb-0">
            Effacer de ce poste l'adresse, les deux clés et le compte de courriel ?{" "}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void effacer("tout")}>Oui, tout effacer</button>{" "}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEffacerTout(false)}>Non</button>
          </p>
        ) : (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-delete-line" onClick={() => setEffacerTout(true)}>
            Effacer tous les réglages de ce poste
          </button>
        )}
      </div>
      <p className="texte-discret fr-text--xs">Interface {__VERSION__} ({__COMMIT__})</p>
    </main>
  );
}
