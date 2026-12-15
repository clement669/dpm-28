/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §INSTALLER-PAGE — Installer l'application : le lien, le QR code et le pas-à-pas par appareil.
 */
import { BoutonOuvrirDansLogiciel } from "../components/OuvrirDansLogiciel";
import { FormEvent, useEffect, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { CodeQR } from "../components/CodeQR";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { texte } from "../lib/colonnes";
import { adresseApplication, detecterPlateforme, Plateforme } from "../lib/application";
import { estAdministrateur } from "../lib/agents";
import { appareilConcerne } from "../lib/logiciel";
import { AtoutsLogiciel, ouvrirProposition } from "../components/ProposerLogiciel";
import { nomOutil } from "../lib/marque";

const CLE_ADRESSE = "AdresseApplication";

interface Etape {
  titre: string;
  detail: string;
  /** Nom de la capture d'écran attendue dans le dossier public/aide/ (sans extension). */
  capture?: string;
}

const ETAPES: Record<Plateforme, { nom: string; intro: string; etapes: Etape[] }> = {
  windows: {
    nom: "Windows (Edge)",
    intro: "L'outil s'ouvrira dans sa propre fenêtre, sans onglets ni menus, avec son icône dans la barre des tâches.",
    etapes: [
      { titre: "Ouvrez l'adresse de l'application dans Edge", detail: "Utilisez le bouton « Ouvrir » ci-dessus, ou copiez l'adresse dans la barre d'adresse d'Edge.", capture: "windows-1" },
      { titre: "Ouvrez le menu « … »", detail: "Les trois points, tout en haut à droite de la fenêtre d'Edge.", capture: "windows-2" },
      { titre: "Applications → Installer ce site en tant qu'application", detail: "Le libellé peut varier légèrement selon la version d'Edge.", capture: "windows-3" },
      { titre: `Nommez-la « ${nomOutil()} » puis Installer`, detail: "Edge propose ensuite d'épingler l'application à la barre des tâches et au menu Démarrer : cochez ce qui vous arrange.", capture: "windows-4" },
    ],
  },
  ios: {
    nom: "iPhone et iPad (Safari)",
    intro: "Avec iOS 26 ou plus récent, l'outil s'ouvrira en plein écran, comme une application, avec sa propre vignette dans le sélecteur d'apps.",
    etapes: [
      { titre: "Ouvrez l'adresse de l'application dans Safari", detail: "Depuis un ordinateur, scannez le QR code ci-dessus avec l'appareil photo de l'iPhone.", capture: "ios-1" },
      { titre: "Touchez le bouton Partager", detail: "Le carré avec une flèche vers le haut (selon la présentation de Safari, il se trouve dans le menu « … »).", capture: "ios-2" },
      { titre: "Choisissez « Sur l'écran d'accueil »", detail: "Faites défiler la liste des actions si besoin.", capture: "ios-3" },
      { titre: "Laissez « Ouvrir en tant qu'app web » activé, puis Ajouter", detail: `Renommez au passage en « ${nomOutil()} ».`, capture: "ios-4" },
      { titre: "Au premier lancement, reconnectez-vous", detail: "L'application garde ses propres informations de connexion, séparées de Safari : une connexion ProConnect peut être demandée une fois.", capture: "ios-5" },
    ],
  },
  android: {
    nom: "Android (Chrome)",
    intro: "L'outil s'ouvrira comme une application, depuis son icône sur l'écran d'accueil.",
    etapes: [
      { titre: "Ouvrez l'adresse de l'application dans Chrome", detail: "Depuis un ordinateur, scannez le QR code ci-dessus.", capture: "android-1" },
      { titre: "Ouvrez le menu « ⋮ »", detail: "En haut à droite de Chrome.", capture: "android-2" },
      { titre: "Ajouter à l'écran d'accueil (ou Installer l'application)", detail: "Puis confirmez. Le libellé varie selon la version de Chrome.", capture: "android-3" },
    ],
  },
};

/**
 * Capture d'écran d'une étape : affichée si le fichier public/aide/<nom>.png a été ajouté au dépôt.
 * Sinon, un emplacement réservé est montré à l'administrateur seulement.
 */
function Capture({ nom, titre, administrateur }: { nom: string; titre: string; administrateur: boolean }) {
  const [absente, setAbsente] = useState(false);
  if (absente) {
    return administrateur ? (
      <div className="capture capture--vide">
        <span className="fr-icon-image-line" aria-hidden="true" /> Capture à venir : <code>public/aide/{nom}.png</code>
      </div>
    ) : null;
  }
  return <img className="capture" src={`./aide/${nom}.png`} alt={`Capture d'écran : ${titre}`} loading="lazy" onError={() => setAbsente(true)} />;
}

/** Pas-à-pas pour installer l'outil comme une application (menu Paramètres). */
export function Installer() {
  const m = useMagasin();
  const admin = estAdministrateur(m.moi);
  const [plateforme, setPlateforme] = useState<Plateforme>(() => detecterPlateforme(navigator.userAgent, navigator.maxTouchPoints));
  const [config, setConfig] = useState<{ id: number; valeur: string } | null | undefined>(undefined);
  const [saisie, setSaisie] = useState("");
  const [message, setMessage] = useState("");
  const [copie, setCopie] = useState(false);

  const lire = () =>
    transport
      .lireTable("Configuration")
      .then((lignes) => {
        const l = lignes.find((x) => texte(x.Cle) === CLE_ADRESSE);
        setConfig(l ? { id: l.id, valeur: texte(l.Valeur) } : null);
      })
      .catch(() => setConfig(null));
  useEffect(() => void lire(), [m.derniereLecture]); // eslint-disable-line react-hooks/exhaustive-deps

  const adresse = config?.valeur ? adresseApplication(config.valeur) : null;

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const a = adresseApplication(saisie);
    if (!a) return setMessage("Cette adresse n'est pas valide : copiez-la telle quelle depuis la barre d'adresse (elle commence par https://).");
    try {
      await m.ecrireAvecSignal([config ? ["UpdateRecord", "Configuration", config.id, { Valeur: a }] : ["AddRecord", "Configuration", null, { Cle: CLE_ADRESSE, Valeur: a }]]);
      setSaisie("");
      setMessage("");
      void lire();
    } catch (err) {
      setMessage(`L'enregistrement a échoué : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function copier() {
    if (!adresse) return;
    try {
      await navigator.clipboard.writeText(adresse);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      setMessage("La copie automatique n'est pas permise ici : sélectionnez l'adresse et copiez-la.");
    }
  }

  const guide = ETAPES[plateforme];

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Installer l'application <BoutonAide cible="installer" /></h1>
      <p className="texte-intro texte-discret">
        Ajoutez {nomOutil()} à votre ordinateur ou à votre téléphone : il s'ouvrira comme une application, sans les menus de Grist. Rien n'est
        installé sur le poste : c'est la page de l'outil, présentée autrement.
      </p>

      {/* Lot H (§LOGICIEL-PROPOSER) : sur un PC Windows, le logiciel est proposé en premier. */}
      {!__POSTE__ && appareilConcerne(navigator.userAgent, navigator.maxTouchPoints) && (
        <section className="bloc logiciel-installer">
          <h2 className="bloc__titre"><span className="fr-icon-computer-line" aria-hidden="true" /> Le logiciel pour Windows</h2>
          <AtoutsLogiciel />
          <div className="logiciel-proposition__boutons">
            <button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" onClick={ouvrirProposition}>Télécharger le logiciel</button>
            <a className="fr-btn fr-btn--secondary" href="#/aide/installer/logiciel">Le pas-à-pas</a>
            <BoutonOuvrirDansLogiciel classe="fr-btn fr-btn--tertiary" page="#/" />
          </div>
          <p className="fr-text--sm texte-discret fr-mt-2w fr-mb-0">Ou, sans rien installer, l'application web ci-dessous : l'outil dans sa propre fenêtre d'Edge.</p>
        </section>
      )}

      <section className="bloc">
        <h2 className="bloc__titre"><span className="fr-icon-link" aria-hidden="true" /> Adresse de l'application</h2>
        {config === undefined ? (
          <p className="texte-discret">Chargement…</p>
        ) : adresse ? (
          <div className="adresse-app">
            <div className="adresse-app__texte">
              <code className="adresse-app__url">{adresse}</code>
              <div className="adresse-app__boutons">
                <a className="fr-btn fr-btn--sm" href={adresse} target="_blank" rel="noopener noreferrer">Ouvrir</a>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-clipboard-line" onClick={() => void copier()}>{copie ? "Copiée !" : "Copier"}</button>
              </div>
              <p className="texte-discret fr-text--sm fr-mb-0">Sur un téléphone, scannez le QR code avec l'appareil photo.</p>
            </div>
            <CodeQR texte={adresse} />
          </div>
        ) : (
          <p>
            {admin
              ? "L'adresse n'est pas encore enregistrée. Ouvrez la page de l'outil dans Grist, copiez l'adresse de la barre d'adresse et collez-la ci-dessous : « style=singlePage » sera ajouté automatiquement."
              : "L'adresse n'est pas encore enregistrée. En attendant : ouvrez la page de l'outil dans Grist et ajoutez « ?style=singlePage » à la fin de l'adresse."}
          </p>
        )}
        {admin && (
          <form className="adresse-app__saisie" onSubmit={(e) => void enregistrer(e)}>
            <input className="fr-input" aria-label="Adresse de la page de l'outil dans Grist" placeholder={adresse ? "Modifier l'adresse…" : "https://grist.numerique.gouv.fr/o/…"} value={saisie} onChange={(e) => { setSaisie(e.target.value); setMessage(""); }} />
            <button className="fr-btn fr-btn--secondary" type="submit" disabled={!saisie.trim()}>Enregistrer</button>
          </form>
        )}
        {message && <p className="fr-error-text">{message}</p>}
      </section>

      <div className="filtres fr-mt-3w" role="tablist" aria-label="Appareil">
        {(Object.keys(ETAPES) as Plateforme[]).map((p) => (
          <button key={p} role="tab" aria-selected={plateforme === p} className="filtres__option" onClick={() => setPlateforme(p)}>
            {ETAPES[p].nom}
          </button>
        ))}
      </div>

      <section className="bloc fr-mt-0" key={plateforme}>
        <p className="fr-mb-3w">{guide.intro}</p>
        <ol className="etapes">
          {guide.etapes.map((e, i) => (
            <li key={e.titre} className="etape" style={{ ["--i" as string]: i }}>
              <span className="etape__numero" aria-hidden="true">{i + 1}</span>
              <div className="etape__corps">
                <p className="etape__titre">{e.titre}</p>
                <p className="etape__detail texte-discret">{e.detail}</p>
                {e.capture && <Capture nom={e.capture} titre={e.titre} administrateur={admin} />}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
