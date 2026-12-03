/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACCUEIL-CELEBRATION — Les confettis de la clôture d'un dossier (sauf si le poste demande de réduire les animations).
 */
import { CSSProperties, useEffect, useState } from "react";

const COULEURS = ["#000091", "#6a6af4", "#009081", "#c3992a", "#a558a0", "#e1000f", "#ff9940", "#3a9e5f"];
const EVENEMENT = "dpm:celebrer";

/** Déclenche la célébration (clôture d'un dossier). */
export function celebrer(texte: string) {
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: texte }));
}

/**
 * Célébration discrète : une pluie de confettis aux couleurs du DSFR (rien si le poste demande de
 * réduire les animations) et un petit message qui s'efface tout seul.
 */
export function Celebration() {
  const [texte, setTexte] = useState("");
  const [cle, setCle] = useState(0);
  useEffect(() => {
    const ecouter = (e: Event) => {
      setTexte(String((e as CustomEvent).detail ?? ""));
      setCle((c) => c + 1);
    };
    window.addEventListener(EVENEMENT, ecouter);
    return () => window.removeEventListener(EVENEMENT, ecouter);
  }, []);
  useEffect(() => {
    if (!texte) return;
    const t = window.setTimeout(() => setTexte(""), 4500);
    return () => window.clearTimeout(t);
  }, [texte, cle]);
  if (!texte) return null;
  const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="celebration" key={cle} aria-live="polite">
      {!reduit &&
        Array.from({ length: 48 }, (_, i) => (
          <span
            key={i}
            className="confetti"
            style={{
              left: `${(i * 37) % 100}%`,
              background: COULEURS[i % COULEURS.length],
              animationDelay: `${(i % 12) * 60}ms`,
              ["--derive" as string]: `${((i * 53) % 120) - 60}px`,
              ["--rotation" as string]: `${(i * 97) % 720}deg`,
            } as CSSProperties}
          />
        ))}
      <p className="celebration__texte"><span aria-hidden="true">🎉</span> {texte}</p>
    </div>
  );
}
