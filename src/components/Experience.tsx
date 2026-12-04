/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXPERIENCE-ECRAN — Version 0.25.0 : ce que l'agent voit de son expérience.
 *  - SuiviExperience, posé une fois dans l'application : charge l'expérience des réglages, compte
 *    les clics et les pages, l'enregistre, et fête chaque niveau d'une gerbe de particules autour
 *    de l'avatar (§PARTICULES), avec une petite bulle « Niveau 5 ».
 *  - BlocNiveau, dans le panneau du profil (clic sur l'avatar) : le niveau et une barre sobre.
 *
 * La petite surprise : cinq clics rapides sur le pictogramme de l'outil, en haut à gauche, que
 * personne ne clique (il ramène à l'accueil, comme le nom à côté). Elle ne rapporte rien.
 */
import { useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { niveauDe } from "../lib/experience";
import { brancherExperience, chargerExperience, enregistrerExperience, gagnerXp, surMonteeDeNiveau, useExperience } from "../technique/experience";
import { lancerParticules } from "./Particules";

/** Les éléments dont le clic compte (un clic ailleurs, sur du texte, ne rapporte rien). */
const CLIQUABLES = "button, a[href], [role='button'], [role='tab'], [role='menuitem'], summary, select, input[type='checkbox'], input[type='radio'], label[for]";

export function SuiviExperience() {
  const m = useMagasin();
  const [annonce, setAnnonce] = useState<number | null>(null);
  const parametres = useRef(m.parametres);
  parametres.current = m.parametres;
  const peutGagner = Boolean(m.moi) && !m.enTantQue;

  useEffect(() => {
    if (peutGagner) chargerExperience(m.parametresReels.experience);
  }, [peutGagner, m.parametresReels.experience]);

  useEffect(() => {
    brancherExperience(peutGagner ? (e) => m.enregistrerParametres({ ...parametres.current, experience: e }) : null, peutGagner);
  }, [peutGagner, m.enregistrerParametres]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const pictos: number[] = [];
    const clic = (e: MouseEvent) => {
      const cible = e.target as Element | null;
      if (!cible?.closest) return;
      // §EXPERIENCE-SURPRISE
      const logo = cible.closest(".barre__logo");
      if (logo) {
        const t = Date.now();
        pictos.push(t);
        while (pictos.length && t - pictos[0] > 2500) pictos.shift();
        if (pictos.length >= 5) {
          pictos.length = 0;
          lancerParticules(logo, 0.7);
        }
      }
      if (cible.closest(CLIQUABLES)) gagnerXp("clic");
    };
    const page = () => gagnerXp("page");
    const cachee = () => document.visibilityState === "hidden" && enregistrerExperience();
    document.addEventListener("click", clic, true);
    window.addEventListener("hashchange", page);
    document.addEventListener("visibilitychange", cachee);
    window.addEventListener("pagehide", enregistrerExperience);
    const fin = surMonteeDeNiveau((n) => {
      lancerParticules(document.querySelector(".rond--avatar"));
      setAnnonce(n);
    });
    return () => {
      document.removeEventListener("click", clic, true);
      window.removeEventListener("hashchange", page);
      document.removeEventListener("visibilitychange", cachee);
      window.removeEventListener("pagehide", enregistrerExperience);
      fin();
    };
  }, []);

  useEffect(() => {
    if (annonce === null) return;
    const t = window.setTimeout(() => setAnnonce(null), 3200);
    return () => window.clearTimeout(t);
  }, [annonce]);

  return (
    <div className="annonce-niveau" role="status" aria-live="polite">
      {annonce !== null && (
        <span key={annonce} className="annonce-niveau__bulle">
          <span className="fr-icon-star-fill fr-icon--sm" aria-hidden="true" /> Niveau {annonce}
        </span>
      )}
    </div>
  );
}

/** §EXPERIENCE-PROFIL — Le niveau, dans le panneau du profil. */
export function BlocNiveau() {
  const e = useExperience();
  if (!e) return null;
  const n = niveauDe(e.xp);
  const reste = n.fin - n.points;
  return (
    <div className="bloc-niveau">
      <div className="bloc-niveau__tete">
        <span className="bloc-niveau__niveau">
          <span className="fr-icon-star-line fr-icon--sm" aria-hidden="true" /> Niveau {n.niveau}
        </span>
        <span className="bloc-niveau__points">{n.points.toLocaleString("fr-FR")} points</span>
      </div>
      <div className="bloc-niveau__barre" role="progressbar" aria-label={`Vers le niveau ${n.niveau + 1}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(n.part * 100)}>
        <span style={{ width: `${Math.max(2, n.part * 100)}%` }} />
      </div>
      <p className="bloc-niveau__aide">
        Encore {reste.toLocaleString("fr-FR")} point{reste > 1 ? "s" : ""} avant le niveau {n.niveau + 1}. Chaque geste dans l'outil en rapporte un peu. Visible de vous seul.
      </p>
    </div>
  );
}
