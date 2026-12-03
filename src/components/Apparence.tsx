/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-APPARENCE — Applique le thème (clair ou sombre) et la couleur d'accent de la personne, sur ce poste.
 *
 * Le thème est aussi noté dans le stockage du navigateur, que le lanceur lit avant même de charger
 * l'outil : c'est ce qui évite l'éclair blanc à l'ouverture d'un thème sombre.
 */
import { useEffect } from "react";
import { useMagasin } from "../donnees/magasin";
import { themeEffectif, variablesAccent } from "../lib/personnalisation";

/** Clé locale lue par le lanceur, pour afficher le bon thème dès l'ouverture (sans éclair blanc). */
export const CLE_THEME = "dpm-theme";

/**
 * Applique le thème (clair, sombre ou celui du système) et la couleur d'accent de la personne
 * réellement connectée (même en mode « en tant que »).
 */
export function Apparence() {
  const m = useMagasin();
  const { theme, accent } = m.parametresReels;

  useEffect(() => {
    const requete = window.matchMedia?.("(prefers-color-scheme: dark)");
    const appliquer = () => {
      const t = themeEffectif(theme, Boolean(requete?.matches));
      document.documentElement.setAttribute("data-fr-theme", t);
      document.documentElement.style.colorScheme = t;
    };
    appliquer();
    try {
      localStorage.setItem(CLE_THEME, theme);
    } catch {
      // Stockage indisponible : le thème s'appliquera simplement un peu plus tard.
    }
    if (theme !== "systeme" || !requete) return;
    requete.addEventListener("change", appliquer);
    return () => requete.removeEventListener("change", appliquer);
  }, [theme]);

  useEffect(() => {
    for (const [cle, valeur] of Object.entries(variablesAccent(accent))) document.documentElement.style.setProperty(cle, valeur);
  }, [accent]);

  return null;
}
