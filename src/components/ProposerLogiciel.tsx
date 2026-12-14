/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGICIEL-PROPOSER-BARRE — Lot H : dans le navigateur, le bouton « Logiciel pour Windows » de la
 * barre, la fenêtre de proposition au lancement et la demande d'appairage. Les règles sont dans
 * lib/logiciel.ts (§LOGICIEL-PROPOSER).
 */
import { BoutonOuvrirDansLogiciel } from "./OuvrirDansLogiciel";
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { aller } from "../navigation";
import { transport } from "../donnees/transport";
import { telecharger } from "../technique/xlsx";
import { CLE_COPIE_INSTALLEUR, lireCopieInstalleur, Appareil, appairageEnAttente, appareilConcerne, ecrireAppareil, etatLogiciel, fenetreAuLancement, LIEN_INSTALLEUR, lireAppareil, PLUS_TARD_MS } from "../lib/logiciel";
import { Fenetre } from "./Fenetre";

/** La fenêtre de proposition peut aussi s'ouvrir d'ailleurs (page Installer). */
const EVENEMENT = "dpm:proposer-logiciel";
export const ouvrirProposition = () => window.dispatchEvent(new Event(EVENEMENT));

/** Ce que le logiciel apporte, et ce qu'il ne fait pas : dit simplement, sans rien promettre de plus. */
export function AtoutsLogiciel() {
  return (
    <>
      <ul className="logiciel-atouts">
        <li><span className="fr-icon-window-line" aria-hidden="true" /> Plusieurs fenêtres côte à côte, chacune dans la barre des tâches.</li>
        <li><span className="fr-icon-wifi-line" aria-hidden="true" /> La consultation sans réseau, sur la copie du poste.</li>
        <li><span className="fr-icon-notification-3-line" aria-hidden="true" /> Les notifications de Windows, et l'icône près de l'horloge.</li>
        <li><span className="fr-icon-file-line" aria-hidden="true" /> Les fichiers ouverts dans Word ou Excel, renvoyés dans Grist à l'enregistrement.</li>
        <li><span className="fr-icon-sparkling-2-line" aria-hidden="true" /> Albert, l'IA de l'État, avec votre clé.</li>
      </ul>
      <p className="logiciel-confiance">
        <span className="fr-icon-shield-line fr-icon--sm" aria-hidden="true" /> Il ne collecte rien. Il ne parle qu'à Grist (le document de la division), à Albert si vous
        lui donnez une clé, et à GitHub pour ses mises à jour. Vos clés restent dans le coffre de Windows, les données sur votre poste et dans Grist.
      </p>
    </>
  );
}

export function ProposerLogiciel() {
  const m = useMagasin();
  const concerne = useMemo(() => !__POSTE__ && appareilConcerne(navigator.userAgent, navigator.maxTouchPoints), []);
  const [appareil, setAppareil] = useState<Appareil>(lireAppareil);
  const [ouverte, setOuverte] = useState(false);
  const [deja, setDeja] = useState(false);
  const [ecarte, setEcarte] = useState("");
  const [charge, setCharge] = useState(false);
  const copie = lireCopieInstalleur(m.configuration[CLE_COPIE_INSTALLEUR]);
  const liste = m.parametres.logiciels;
  const maintenant = Date.now();
  const etat = etatLogiciel(appareil, liste, maintenant);
  const attente = concerne ? appairageEnAttente(appareil, liste, maintenant) : undefined;

  const changer = (a: Appareil) => {
    ecrireAppareil(a);
    setAppareil(a);
  };

  // Au lancement, une fois : la fenêtre, si rien n'a encore été téléchargé sur cet appareil.
  useEffect(() => {
    if (concerne && m.moi && fenetreAuLancement(lireAppareil(), liste, Date.now())) {
      const t = window.setTimeout(() => setOuverte(true), 2500);
      return () => window.clearTimeout(t);
    }
  }, [concerne, Boolean(m.moi)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ouvrir = () => setOuverte(true);
    window.addEventListener(EVENEMENT, ouvrir);
    return () => window.removeEventListener(EVENEMENT, ouvrir);
  }, []);

  if (!concerne) return null;

  const relier = async (code: string) => {
    changer({ ...lireAppareil(), code });
    await m.enregistrerParametres({ ...m.parametres, logiciels: liste.map((x) => (x.code === code ? { ...x, appairage: 0 } : x)) }).catch(() => undefined);
  };

  return (
    <>
      {etat !== "present" && (
        <button
          type="button"
          className={`rond fr-icon-computer-line rond--logiciel${etat === "telecharge" ? " rond--logiciel-anime" : ""}`}
          title={etat === "telecharge" ? "Le logiciel pour Windows : il reste à l'installer" : "Le logiciel Pilotage DPM pour Windows"}
          aria-label="Le logiciel Pilotage DPM pour Windows"
          onClick={() => setOuverte(true)}
        />
      )}

      {ouverte && (
        <Fenetre titre="Pilotage DPM pour Windows" onFermer={() => setOuverte(false)}>
          <div className="logiciel-proposition">
            <p className="logiciel-proposition__intro">
              {etat === "telecharge"
                ? "Vous l'avez déjà téléchargé : il reste à lancer l'installeur (dans vos Téléchargements). Le pas-à-pas vous guide, antivirus compris."
                : "L'outil existe aussi en logiciel pour Windows : le même Pilotage DPM, avec ce qu'un navigateur ne sait pas faire."}
            </p>
            <AtoutsLogiciel />
            <div className="logiciel-proposition__boutons">
              <a
                className="fr-btn fr-icon-download-line fr-btn--icon-left"
                href={LIEN_INSTALLEUR}
                target="_blank"
                rel="noopener noreferrer"
                aria-busy={charge}
                onClick={(e) => {
                  changer({ ...lireAppareil(), telecharge: Date.now() });
                  // §LOGICIEL-TELECHARGER — La copie gardée dans Grist d'abord (téléchargement direct) ; GitHub sinon.
                  if (!copie) return;
                  e.preventDefault();
                  setCharge(true);
                  transport
                    .lireFichier(copie.fichier)
                    .then(async (b) => telecharger(new Uint8Array(await b.arrayBuffer()), `Pilotage-DPM_${copie.version}_setup.exe`, "application/vnd.microsoft.portable-executable"))
                    .catch(() => window.open(LIEN_INSTALLEUR, "_blank", "noopener"))
                    .finally(() => setCharge(false));
                }}
              >
                {charge ? "Téléchargement…" : copie ? `Télécharger (version ${copie.version})` : "Télécharger"}
              </a>
              <button type="button" className="fr-btn fr-btn--secondary" onClick={() => { setOuverte(false); aller({ page: "aide", article: "installer", ancre: "logiciel" }); }}>
                Le pas-à-pas
              </button>
              {etat === "jamais" && (
                <button type="button" className="fr-btn fr-btn--tertiary" onClick={() => { changer({ ...lireAppareil(), plusTard: Date.now() + PLUS_TARD_MS }); setOuverte(false); }}>
                  Plus tard
                </button>
              )}
            </div>
            <p className="logiciel-proposition__pied">
              {etat === "jamais" && !appareil.nePlus && (
                <button type="button" className="fr-link fr-link--sm" onClick={() => { changer({ ...lireAppareil(), nePlus: true }); setOuverte(false); }}>
                  Ne plus me demander sur cet appareil
                </button>
              )}
              <button type="button" className="fr-link fr-link--sm" onClick={() => setDeja((d) => !d)} aria-expanded={deja}>
                Je l'ai déjà sur ce poste
              </button>
            </p>
            {(deja || etat === "telecharge") && (
              <div className="logiciel-proposition__ouvrir">
                <BoutonOuvrirDansLogiciel classe="fr-btn fr-btn--sm fr-btn--secondary" page="#/">Une fois installé : l'ouvrir d'ici</BoutonOuvrirDansLogiciel>
                <p className="fr-text--xs texte-discret fr-mb-0">Au premier lancement, l'adresse de votre document s'y remplit d'elle-même : il ne reste que la clé Grist.</p>
              </div>
            )}
            {deja && (
              <p className="fr-text--sm texte-discret logiciel-proposition__deja">
                Ouvrez le logiciel, puis <strong>Paramètres</strong> → <strong>Poste</strong> → <strong>Relier à mon navigateur</strong>. Il rouvre cette page et vous propose de relier
                ce navigateur : l'outil ne vous proposera plus le logiciel ici.
              </p>
            )}
          </div>
        </Fenetre>
      )}

      {attente && ecarte !== attente.code && !ouverte && (
        <Fenetre titre="Relier ce navigateur au logiciel ?" onFermer={() => setEcarte(attente.code)}>
          <p>
            Le logiciel Pilotage DPM pour Windows (version {attente.version || "?"}) vient de demander à être relié à votre navigateur. Si c'est bien sur ce poste,
            reliez-les : ce navigateur saura que le logiciel est là, et ne vous le proposera plus.
          </p>
          <div className="logiciel-proposition__boutons">
            <button type="button" className="fr-btn fr-icon-link fr-btn--icon-left" onClick={() => void relier(attente.code)}>Relier ce navigateur</button>
            <button type="button" className="fr-btn fr-btn--tertiary" onClick={() => setEcarte(attente.code)}>Ce n'est pas ce poste</button>
          </div>
        </Fenetre>
      )}
    </>
  );
}
