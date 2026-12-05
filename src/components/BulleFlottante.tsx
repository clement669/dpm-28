/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BULLE-FLOTTANTE — Version 0.21.0 : une petite fenêtre accrochée à un élément (le calendrier de la
 * date, la liste des agents, les réglages d'une image).
 *
 * Elle est rendue hors du texte (portail sur le corps de la page), en position fixe : l'éditeur ne
 * capte donc ni ses clics ni ses frappes, et elle n'est jamais rognée par la feuille. Elle suit
 * l'élément quand la page défile, se replace si elle déborde de l'écran, se ferme par Échap ou par
 * un clic ailleurs, et rend le focus à l'élément d'origine.
 */
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function BulleFlottante({ ancre, titre, onFermer, children, largeur = 22, alignement = "gauche" }: {
  ancre: HTMLElement | null;
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  /** En rem. */
  largeur?: number;
  alignement?: "gauche" | "droite";
}) {
  const boite = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ gauche: number; haut: number } | null>(null);

  useLayoutEffect(() => {
    if (!ancre) return;
    const placer = () => {
      const r = ancre.getBoundingClientRect();
      const b = boite.current?.getBoundingClientRect();
      const l = b?.width ?? largeur * 16;
      const h = b?.height ?? 200;
      let gauche = alignement === "droite" ? r.right - l : r.left;
      gauche = Math.max(8, Math.min(gauche, window.innerWidth - l - 8));
      let haut = r.bottom + 6;
      if (haut + h > window.innerHeight - 8 && r.top - h - 6 > 8) haut = r.top - h - 6;
      setPos({ gauche, haut });
    };
    placer();
    const t = requestAnimationFrame(placer);
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      cancelAnimationFrame(t);
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  }, [ancre, largeur, alignement]);

  // La fonction de fermeture change à chaque rendu de l'appelant : on la lit dans une référence, pour
  // que la bulle ne se réinstalle pas (et ne reprenne pas le focus) à chaque rendu (0.28.2).
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const dehors = (e: MouseEvent) => {
      const c = e.target as Node;
      if (boite.current?.contains(c) || ancre?.contains(c)) return;
      fermer.current();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // preventDefault : les autres écouteurs d'Échap (la messagerie) savent que c'est déjà traité.
        e.preventDefault();
        e.stopPropagation();
        fermer.current();
        ancre?.focus?.();
      }
    };
    document.addEventListener("mousedown", dehors, true);
    document.addEventListener("keydown", touche, true);
    // Le premier champ de la bulle reçoit le focus.
    const premier = boite.current?.querySelector<HTMLElement>("[data-focus-initial], input, button, select, textarea");
    premier?.focus();
    return () => {
      document.removeEventListener("mousedown", dehors, true);
      document.removeEventListener("keydown", touche, true);
    };
  }, [ancre]);

  return createPortal(
    <div
      ref={boite}
      className="bulle-flottante"
      role="dialog"
      aria-label={titre}
      style={{ width: `${largeur}rem`, left: pos?.gauche ?? -9999, top: pos?.haut ?? -9999 }}
    >
      {children}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------------------------------------
 * §MINI-CALENDRIER — Un mois, du lundi au dimanche ; flèches du clavier, Entrée pour choisir.
 * --------------------------------------------------------------------------------------------- */

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const depuisIso = (s: string) => {
  const [a, m, j] = s.split("-").map(Number);
  return a && m && j ? new Date(a, m - 1, j) : new Date();
};

export function MiniCalendrier({ valeur, onChoisir }: { valeur: string; onChoisir: (iso: string) => void }) {
  const choisie = depuisIso(valeur);
  const [mois, setMois] = useState(new Date(choisie.getFullYear(), choisie.getMonth(), 1));
  const [active, setActive] = useState(iso(choisie));
  const grille = useRef<HTMLDivElement>(null);
  const aujourdhui = iso(new Date());
  const debut = new Date(mois);
  debut.setDate(1 - ((mois.getDay() + 6) % 7));
  const jours = Array.from({ length: 42 }, (_, i) => new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i));
  const semaines = jours.slice(35).some((d) => d.getMonth() === mois.getMonth()) ? 6 : 5;

  useEffect(() => {
    grille.current?.querySelector<HTMLButtonElement>(`[data-jour="${active}"]`)?.focus();
  }, [active, mois]);

  const deplacer = (jours: number) => {
    const d = depuisIso(active);
    d.setDate(d.getDate() + jours);
    setActive(iso(d));
    if (d.getMonth() !== mois.getMonth() || d.getFullYear() !== mois.getFullYear()) setMois(new Date(d.getFullYear(), d.getMonth(), 1));
  };
  const changerMois = (n: number) => {
    const m = new Date(mois.getFullYear(), mois.getMonth() + n, 1);
    setMois(m);
    setActive(iso(m));
  };

  return (
    <div className="mini-calendrier">
      <div className="mini-calendrier__tete">
        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-s-line" title="Mois précédent" onClick={() => changerMois(-1)}>Mois précédent</button>
        <strong aria-live="polite">{mois.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</strong>
        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-right-s-line" title="Mois suivant" onClick={() => changerMois(1)}>Mois suivant</button>
      </div>
      <div
        className="mini-calendrier__grille"
        role="grid"
        ref={grille}
        onKeyDown={(e) => {
          const pas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (pas[e.key]) {
            e.preventDefault();
            deplacer(pas[e.key]);
          }
        }}
      >
        {["lu", "ma", "me", "je", "ve", "sa", "di"].map((j) => <span key={j} className="mini-calendrier__jour-semaine" aria-hidden="true">{j}</span>)}
        {jours.slice(0, semaines * 7).map((d) => {
          const v = iso(d);
          return (
            <button
              key={v}
              type="button"
              data-jour={v}
              tabIndex={v === active ? 0 : -1}
              className={`mini-calendrier__jour${d.getMonth() !== mois.getMonth() ? " est-hors-mois" : ""}${v === valeur ? " est-choisi" : ""}${v === aujourdhui ? " est-aujourdhui" : ""}${d.getDay() % 6 === 0 ? " est-week-end" : ""}`}
              aria-pressed={v === valeur}
              aria-label={d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              onClick={() => onChoisir(v)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
