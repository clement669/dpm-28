/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-FENETRE — Le « plein écran fenêtré » du logiciel pour Windows : sans barre de titre, agrandie.
 *
 * Contrairement au vrai plein écran, la fenêtre reste une fenêtre ordinaire : la barre des tâches reste
 * visible, Alt+Tab et la souris se comportent comme d'habitude. Ses commandes (réduire, quitter ce mode,
 * fermer) passent dans l'en-tête de l'outil (§POSTE-COMMANDES-FENETRE), qui sert aussi à la déplacer.
 * Bascule : F11, ou les réglages du poste. Le choix est retenu sur le poste.
 */
import { estPrincipale } from "./fenetres";

const CLE = "dpm-poste-sans-cadre";

interface FenetreTauri {
  setDecorations(oui: boolean): Promise<void>;
  maximize(): Promise<void>;
  minimize(): Promise<void>;
  close(): Promise<void>;
}

const fenetre = (): FenetreTauri | undefined =>
  (window as unknown as { __TAURI__?: { window?: { getCurrentWindow(): FenetreTauri } } }).__TAURI__?.window?.getCurrentWindow();

const abonnes = new Set<(sansCadre: boolean) => void>();

export const estSansCadre = () => document.documentElement.classList.contains("sans-cadre");

async function appliquer(sansCadre: boolean) {
  document.documentElement.classList.toggle("sans-cadre", sansCadre);
  try {
    // Le choix retenu est celui de la fenêtre principale (§POSTE-FENETRES).
    if (estPrincipale()) localStorage.setItem(CLE, sansCadre ? "oui" : "non");
  } catch {
    /* rien à retenir */
  }
  for (const r of abonnes) r(sansCadre);
  const f = fenetre();
  if (!f) return;
  await f.setDecorations(!sansCadre);
  if (sansCadre) await f.maximize();
}

export const basculerSansCadre = () => appliquer(!estSansCadre());
export const reduireFenetre = () => fenetre()?.minimize();
export const fermerFenetre = () => fenetre()?.close();

/** Suivre le mode (pour les boutons et les réglages) ; rend de quoi se désabonner. */
export function surSansCadre(rappel: (sansCadre: boolean) => void): () => void {
  abonnes.add(rappel);
  return () => void abonnes.delete(rappel);
}

/** Au démarrage : le mode retenu, et la touche F11. */
export function installerFenetre() {
  let retenu = false;
  try {
    retenu = localStorage.getItem(CLE) === "oui";
  } catch {
    /* rien de retenu */
  }
  if (retenu && estPrincipale()) void appliquer(true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "F11") {
      e.preventDefault();
      void basculerSansCadre();
    }
  });
}
