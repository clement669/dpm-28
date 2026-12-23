/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-BUREAU — Lot C du logiciel pour Windows : ce qui en fait un vrai logiciel de bureau.
 *
 *  - L'icône près de l'horloge : fermer la fenêtre la range là, l'outil reste ouvert et continue de
 *    recevoir les nouveautés (§POSTE-PILOTAGE-BUREAU, côté programme). Réglable dans les réglages du poste.
 *  - Les notifications de Windows : quand la fenêtre n'est pas sous les yeux, chaque nouvelle notification
 *    de la cloche (affectation, demande, échéance…) devient une notification de Windows. Les messages de
 *    la messagerie passent par leur propre réglage (§TCHAT-ALERTES), qui, dans le logiciel, parle aussi à
 *    Windows.
 *  - Les raccourcis clavier, et leur aide, par la touche « ? ».
 *
 * La fenêtre qui retient sa taille et sa place, et le lancement à l'ouverture de la session, sont
 * entièrement du côté du programme.
 */
import { useEffect, useRef, useState } from "react";
import { Fenetre } from "../components/Fenetre";
import { NouveauDossier } from "../components/NouveauDossier";
import { useNotifications } from "../components/CentreNotifications";
import { useMagasin } from "../donnees/magasin";
import { ouvrirConsole } from "../components/Console";
import { notifierWindows, reglerFond } from "./pont";
import { SynchroLiaisons } from "./liaisons";
import { VeilleMail } from "./mail/VeilleMail";
import { estPrincipale } from "./fenetres";
import { nomOutil } from "../lib/marque";

const CLE_FOND = "dpm-poste-fond";
const CLE_PREVENU = "dpm-poste-fond-prevenu";
const CLE_NOTIFS = "dpm-poste-notifications";
const EVENEMENT = "dpm:poste-bureau";

const lire = (cle: string, parDefaut: boolean) => {
  try {
    const v = localStorage.getItem(cle);
    return v === null ? parDefaut : v === "oui";
  } catch {
    return parDefaut;
  }
};
const ecrire = (cle: string, oui: boolean) => {
  try {
    localStorage.setItem(cle, oui ? "oui" : "non");
  } catch {
    /* rien à retenir : le réglage vaut pour cette fois */
  }
  window.dispatchEvent(new CustomEvent(EVENEMENT));
};

/** Fermer la fenêtre la range près de l'horloge (oui par défaut). */
export const fondActif = () => lire(CLE_FOND, true);
/** Les notifications de la cloche deviennent des notifications de Windows (oui par défaut). */
export const notificationsWindows = () => lire(CLE_NOTIFS, true);

export function changerFond(oui: boolean) {
  ecrire(CLE_FOND, oui);
  void reglerFond(oui, !lire(CLE_PREVENU, false)).catch(() => undefined);
}
export const changerNotificationsWindows = (oui: boolean) => ecrire(CLE_NOTIFS, oui);

/** Suivre un réglage du bureau (pour les interrupteurs). */
export function useReglageBureau(lecture: () => boolean): boolean {
  const [v, setV] = useState(lecture);
  useEffect(() => {
    const f = () => setV(lecture());
    window.addEventListener(EVENEMENT, f);
    return () => window.removeEventListener(EVENEMENT, f);
  }, [lecture]);
  return v;
}

interface EvenementsTauri {
  listen(nom: string, rappel: () => void): Promise<unknown>;
}

/** Au démarrage : dire au programme ce que fait la croix, et retenir qu'il a prévenu une fois. */
export function installerBureau() {
  void reglerFond(fondActif(), !lire(CLE_PREVENU, false)).catch(() => undefined);
  const evenements = (window as unknown as { __TAURI__?: { event?: EvenementsTauri } }).__TAURI__?.event;
  void evenements?.listen("fond-prevenu", () => ecrire(CLE_PREVENU, true)).catch(() => undefined);
}

/** La fenêtre est-elle sous les yeux ? Sinon (cachée, réduite, derrière une autre), on prévient Windows. */
const sousLesYeux = () => document.visibilityState === "visible" && document.hasFocus();

/** §POSTE-NOTIFICATIONS-WINDOWS — Les nouvelles notifications de la cloche, en notifications de Windows. */
function NotificationsWindows() {
  const { elements } = useNotifications();
  const moi = useMagasin().moi;
  const vues = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!moi) return; // le document n'est pas encore lu : rien à comparer
    const nonLues = elements.filter((e) => !e.lue && e.id && e.type !== "message");
    // Au premier passage, tout ce qui est là est déjà connu : on ne prévient que des nouvelles.
    if (!vues.current) {
      vues.current = new Set(nonLues.map((e) => e.cle));
      return;
    }
    const nouvelles = nonLues.filter((e) => !vues.current!.has(e.cle));
    for (const e of nouvelles) vues.current.add(e.cle);
    if (!nouvelles.length || sousLesYeux() || !notificationsWindows()) return;
    // Trois au plus d'un coup : au-delà, une seule qui les résume.
    const aDire = nouvelles.length > 3 ? [{ titre: nomOutil(), texte: `${nouvelles.length} nouvelles notifications vous attendent.` }] : nouvelles;
    for (const e of aDire) void notifierWindows(e.titre, e.texte).catch(() => undefined);
  }, [elements, moi]);
  return null;
}

/** §POSTE-RACCOURCIS — Les raccourcis clavier du logiciel. */
const PAGES: { touche: string; adresse: string; titre: string }[] = [
  { touche: "1", adresse: "#/accueil", titre: "Accueil" },
  { touche: "2", adresse: "#/mes-dossiers", titre: "Mes dossiers" },
  { touche: "3", adresse: "#/calendrier", titre: "Calendrier" },
  { touche: "4", adresse: "#/annuaire", titre: "Annuaire" },
  { touche: "5", adresse: "#/carte", titre: "Carte" },
  { touche: "6", adresse: "#/boite-mail", titre: "Boîte mail" },
];

export const RACCOURCIS: { touches: string; quoi: string }[] = [
  { touches: "Ctrl K", quoi: "Rechercher partout" },
  { touches: "Ctrl N", quoi: "Nouveau dossier" },
  ...PAGES.map((p) => ({ touches: `Ctrl ${p.touche}`, quoi: p.titre })),
  { touches: "Ctrl ,", quoi: "Paramètres" },
  { touches: "F1", quoi: "Aide" },
  { touches: "F11", quoi: "Plein écran fenêtré" },
  { touches: "Ctrl Maj N", quoi: "Cette page dans une nouvelle fenêtre" },
  { touches: "Ctrl clic", quoi: "Un lien (un dossier…) dans une nouvelle fenêtre ; ou clic de la molette" },
  { touches: "Alt ←  /  Alt →", quoi: "Page précédente / suivante" },
  { touches: "↑  /  ↓", quoi: "Boîte mail : message précédent / suivant (Entrée : dans un onglet)" },
  { touches: "Suppr  /  A  /  V", quoi: "Boîte mail : corbeille / archiver / ranger dans un dossier" },
  { touches: "S  /  U  /  C", quoi: "Boîte mail : suivre / non lu / volet « Contexte »" },
  { touches: "Échap", quoi: "Fermer une fenêtre comme celle-ci" },
  { touches: "?", quoi: "Cette liste" },
];

/** Une touche tapée dans un champ de saisie ne doit pas déclencher « ? ». */
const dansUnChamp = (cible: EventTarget | null) => {
  const el = cible as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
};

/** Une fenêtre de dialogue est-elle déjà ouverte ? Les raccourcis se taisent alors (sauf Échap, qui la ferme). */
const dialogueOuvert = () => Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));

function Raccourcis() {
  const [aide, setAide] = useState(false);
  const [creation, setCreation] = useState(false);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
      if (e.key === "F1") {
        e.preventDefault();
        location.hash = "#/aide";
        return;
      }
      if (ctrl && !e.shiftKey && e.key === ",") {
        e.preventDefault();
        location.hash = "#/reglages";
        return;
      }
      if (ctrl && !e.shiftKey && e.key.toLowerCase() === "n") {
        // Toujours empêcher Ctrl N d'ouvrir une fenêtre vide du moteur de la page.
        e.preventDefault();
        if (!dialogueOuvert()) setCreation(true);
        return;
      }
      // Par la place de la touche (e.code) : sur un clavier français, Ctrl 1 donne « & » dans e.key.
      const page = ctrl && !e.shiftKey ? PAGES.find((p) => e.code === `Digit${p.touche}` || e.code === `Numpad${p.touche}`) : undefined;
      if (page) {
        e.preventDefault();
        location.hash = page.adresse;
        return;
      }
      if (e.key === "?" && !e.ctrlKey && !e.altKey && !e.metaKey && !dansUnChamp(e.target) && !dialogueOuvert()) {
        e.preventDefault();
        setAide(true);
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, []);
  return (
    <>
      {creation && <NouveauDossier onFermer={() => setCreation(false)} />}
      {aide && (
        <Fenetre titre="Raccourcis clavier" onFermer={() => setAide(false)}>
          <table className="raccourcis">
            <tbody>
              {RACCOURCIS.map((r) => (
                <tr key={r.touches}>
                  <td>{r.touches.split("  /  ").map((t, i) => <span key={t}>{i > 0 && " / "}{t.split(" ").map((k) => <kbd key={k}>{k}</kbd>)}</span>)}</td>
                  <td>{r.quoi}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fr-text--sm texte-discret fr-mb-0">
            Pour chercher un dossier, une personne, une commune ou une page : <button type="button" className="fr-link fr-text--sm" onClick={() => { setAide(false); ouvrirConsole(); }}>Rechercher partout</button>.
          </p>
        </Fenetre>
      )}
    </>
  );
}

/** Ce que le logiciel ajoute à l'outil ouvert (placé dans la coquille, où l'on connaît la personne). */
export function BureauPoste() {
  return (
    <>
      {/* Lot F (§POSTE-FENETRES) : une seule fenêtre prévient Windows et surveille les fichiers liés. */}
      {estPrincipale() && <NotificationsWindows />}
      <Raccourcis />
      {estPrincipale() && <SynchroLiaisons />}
      {/* 0.103.0 (§MAIL-VEILLE) : une seule fenêtre relève le courrier. */}
      {estPrincipale() && <VeilleMail />}
    </>
  );
}
