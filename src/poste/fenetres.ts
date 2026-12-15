/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-FENETRES — Lot F : une page de l'outil dans une autre fenêtre du logiciel.
 *
 * Trois façons d'ouvrir une fenêtre : le bouton de l'en-tête (la page affichée), Ctrl Maj N (de même),
 * et, comme dans un navigateur, Ctrl+clic ou clic du milieu sur un lien de l'outil (une carte de
 * dossier, un lien de l'accueil…). Le programme crée la fenêtre (§POSTE-PILOTAGE-FENETRES).
 *
 * La fenêtre principale garde ce qui ne doit se faire qu'une fois : mises à jour, notifications de
 * Windows, fichiers liés, rangement près de l'horloge, plein écran fenêtré retenu. Pour que les
 * fenêtres se suivent sans attendre la relecture de Signal (4 s), chacune prévient les autres après
 * une écriture (événement « poste-donnees », §POSTE-TRANSPORT).
 */
import { ouvrirFenetre } from "./pont";
import { nomOutil } from "../lib/marque";

interface FenetreCourante {
  label: string;
  setTitle(titre: string): Promise<void>;
}

const courante = (): FenetreCourante | undefined =>
  (window as unknown as { __TAURI__?: { window?: { getCurrentWindow(): FenetreCourante } } }).__TAURI__?.window?.getCurrentWindow();

/** La fenêtre principale (« main ») ; hors du logiciel, ou au banc, la page l'est toujours. */
export const estPrincipale = () => {
  const l = courante()?.label;
  return !l || l === "main";
};

/** Le titre de la page affichée (le grand titre), pour nommer la fenêtre. */
const titreDeLaPage = () => {
  const h1 = document.querySelector("main h1, h1");
  if (!h1) return "";
  // Le texte propre du titre, sans la bulle d'aide qui l'accompagne (« ? » et son explication).
  const propre = [...h1.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim();
  return (propre || h1.textContent || "").trim().slice(0, 80);
};

/** Ouvre une adresse de l'outil (« #/dossiers/12 ») dans une nouvelle fenêtre. */
export function ouvrirDansUneFenetre(adresse = location.hash || "#/accueil", titre = titreDeLaPage()) {
  return ouvrirFenetre(adresse, titre);
}

/** Un lien de l'outil, cliqué avec Ctrl (ou Maj), ou du bouton du milieu : nouvelle fenêtre. */
function lienInterne(e: MouseEvent): HTMLAnchorElement | null {
  const a = (e.target as HTMLElement | null)?.closest?.("a[href^='#/']") as HTMLAnchorElement | null;
  return a && !a.closest("[contenteditable='true']") ? a : null;
}

let installe = false;

export function installerFenetres() {
  if (installe) return;
  installe = true;
  const nouvelle = (e: MouseEvent) => {
    const a = lienInterne(e);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const titre = (a.querySelector("h2, h3, strong, .carte-dossier__titre")?.textContent ?? a.textContent ?? "").trim().split("\n")[0];
    void ouvrirDansUneFenetre(a.getAttribute("href")!, titre).catch(() => undefined);
  };
  document.addEventListener(
    "click",
    (e) => {
      if (e.button === 0 && (e.ctrlKey || e.shiftKey) && !e.altKey) nouvelle(e);
    },
    true,
  );
  document.addEventListener("auxclick", (e) => e.button === 1 && nouvelle(e), true);
  // Le clic du milieu ne doit pas lancer le défilement automatique sur un lien.
  document.addEventListener("mousedown", (e) => e.button === 1 && lienInterne(e) && e.preventDefault(), true);
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && !e.altKey && e.key.toLowerCase() === "n") {
      e.preventDefault();
      void ouvrirDansUneFenetre().catch(() => undefined);
    }
  });
  // Une fenêtre secondaire porte le titre de la page qu'elle montre (barre des tâches, Alt Tab).
  const f = courante();
  if (f && !estPrincipale()) {
    let minuteur = 0;
    const nommer = () => {
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(() => {
        const t = titreDeLaPage();
        void f.setTitle(t ? `${t} · ${nomOutil()}` : nomOutil()).catch(() => undefined);
      }, 700);
    };
    window.addEventListener("hashchange", nommer);
    nommer();
  }
}
