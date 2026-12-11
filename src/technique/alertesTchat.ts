/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TCHAT-ALERTES — Version 0.28.4 : le son et les notifications du système, pour la messagerie.
 *
 * Deux réglages propres à chaque appareil (comme le 0 de sortie du téléphone), gardés dans le
 * stockage du navigateur : un ordinateur de bureau peut sonner, un portable en réunion non.
 *  - Le son : un petit carillon de deux notes, fabriqué par le navigateur (aucun fichier, rien de
 *    téléchargé). Désactivé par défaut.
 *  - Les notifications du système (Windows, macOS) : seulement quand l'outil n'est pas sous les yeux.
 *    Le navigateur refuse qu'un cadre (l'outil vit dans un cadre de Grist) demande cette permission :
 *    la demande se fait donc dans un nouvel onglet, sur la page de l'outil lui-même
 *    (autorisation-notifications.html). Chrome et Edge laissent ensuite le cadre s'en servir ;
 *    d'autres navigateurs, non : l'écran de réglage le dit honnêtement, et l'essai le montre.
 */
import { useEffect, useState } from "react";
import { notifierWindows } from "../poste/pont";

export interface AlertesTchat {
  son: boolean;
  systeme: boolean;
}

const CLE = "dpm-alertes-tchat";
const EVENEMENT = "dpm:alertes-tchat";

export function lireAlertes(): AlertesTchat {
  try {
    return { son: false, systeme: __POSTE__, ...JSON.parse(localStorage.getItem(CLE) ?? "{}") };
  } catch {
    return { son: false, systeme: __POSTE__ };
  }
}

export function ecrireAlertes(a: Partial<AlertesTchat>) {
  const n = { ...lireAlertes(), ...a };
  try {
    localStorage.setItem(CLE, JSON.stringify(n));
  } catch {
    /* stockage indisponible : le réglage vaut pour cette visite */
  }
  window.dispatchEvent(new CustomEvent(EVENEMENT));
}

export function useAlertesTchat(): AlertesTchat {
  const [a, setA] = useState(lireAlertes);
  useEffect(() => {
    const f = () => setA(lireAlertes());
    window.addEventListener(EVENEMENT, f);
    window.addEventListener("storage", f);
    return () => {
      window.removeEventListener(EVENEMENT, f);
      window.removeEventListener("storage", f);
    };
  }, []);
  return a;
}

/** Le carillon : deux notes douces (mi puis la), un quart de seconde chacune, volume modeste. */
let contexte: AudioContext | null = null;
export function jouerCarillon() {
  try {
    contexte ??= new AudioContext();
    const c = contexte;
    if (c.state === "suspended") void c.resume();
    const t0 = c.currentTime + 0.02;
    [659.25, 880].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = t0 + i * 0.16;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.5);
    });
  } catch {
    /* pas de son possible ici : tant pis, le reste prévient */
  }
}

export type EtatPermission = "indisponible" | "default" | "granted" | "denied";

/** Où en est la permission des notifications du système, vue depuis l'outil. */
export function etatPermission(): EtatPermission {
  // §TCHAT-ALERTES-POSTE — Dans le logiciel pour Windows, rien à autoriser : c'est Windows qui affiche
  // les notifications (§POSTE-BUREAU), activées par défaut.
  if (__POSTE__) return "granted";
  if (typeof Notification === "undefined") return "indisponible";
  return Notification.permission as EtatPermission;
}

/** L'outil est-il dans un cadre d'un autre site (Grist) ? La permission se demande alors à part. */
export const dansUnCadre = () => {
  try {
    return window.top !== window.self && window.top!.location.origin !== window.location.origin;
  } catch {
    return true;
  }
};

/** Demander la permission : directement si possible, sinon dans un nouvel onglet de l'outil. */
export async function demanderPermission(): Promise<EtatPermission | "onglet"> {
  if (typeof Notification === "undefined") return "indisponible";
  if (dansUnCadre()) {
    window.open(new URL("autorisation-notifications.html", document.baseURI).href, "_blank", "noopener");
    return "onglet";
  }
  return (await Notification.requestPermission()) as EtatPermission;
}

/** Une notification du système ; renvoie faux si le navigateur l'a refusée. */
export function notifierSysteme(titre: string, corps: string, onClic?: () => void, etiquette?: string): boolean {
  if (etatPermission() !== "granted") return false;
  if (__POSTE__) {
    // Windows ne sait pas rappeler l'outil au clic : la notification ouvre le logiciel, la messagerie
    // garde son encadré.
    void notifierWindows(titre, corps).catch(() => undefined);
    return true;
  }
  try {
    const n = new Notification(titre, { body: corps, tag: etiquette, icon: new URL("icone-messagerie.png", document.baseURI).href, silent: true });
    n.onclick = () => {
      window.focus();
      onClic?.();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
