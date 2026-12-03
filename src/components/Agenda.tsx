/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AGENDA-VUES — Les vues Calendrier et Frise de « Mes dossiers » et des vues Bureau.
 *
 * Le calendrier montre un mois ou une semaine ; la frise, une ligne du temps centrée sur aujourd'hui
 * qu'on fait glisser à la souris ou du doigt. Les éléments viennent de lib/agenda.ts (§AGENDA-ELEMENTS).
 */
import { CSSProperties, PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { debutSemaine, ElementAgenda, grilleMois, parJour, placerSurPistes } from "../lib/agenda";
import { dateCourte, joursEntre } from "../lib/dates";
import { classeBureau } from "./CarteDossier";

const JOUR = 86400;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS_COURTS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const ICONES: Record<string, string> = { dossier: "fr-icon-folder-2-line", tache: "fr-icon-checkbox-circle-line", jalon: "fr-icon-flag-fill" };
const TYPES: Record<string, string> = { dossier: "Échéance du dossier", tache: "Tâche", jalon: "Jalon" };

const utc = (s: number) => new Date(s * 1000);

function infobulle(e: ElementAgenda, jour: number): string {
  return `${TYPES[e.type]} · ${e.titre}${e.contexte ? ` · ${e.contexte}` : ""} · ${dateCourte(e.date, jour)}`;
}

/** Un élément daté : cliquable, il ouvre la fiche du dossier. */
export function PuceAgenda({ e, jour, style }: { e: ElementAgenda; jour: number; style?: CSSProperties }) {
  const retard = !e.fait && e.type !== "jalon" && joursEntre(jour, e.date) < 0;
  return (
    <a
      href={`#/dossiers/${e.dossier}`}
      className={`puce-agenda puce-agenda--${e.type} puce-agenda--${classeBureau(e.bureau)} ${e.fait ? "puce-agenda--fait" : ""} ${retard ? "puce-agenda--retard" : ""}`}
      title={infobulle(e, jour)}
      style={style}
      draggable={false}
    >
      <span className={`${ICONES[e.type]} fr-icon--xs`} aria-hidden="true" />
      <span className="puce-agenda__texte">{e.titre}</span>
    </a>
  );
}

// ======================================================================
// Calendrier
// ======================================================================

export function VueCalendrier({ elements, jour }: { elements: ElementAgenda[]; jour: number }) {
  const [mode, setMode] = useState<"mois" | "semaine">(() => (window.innerWidth < 640 ? "semaine" : "mois"));
  const [reference, setReference] = useState(jour);
  const [sens, setSens] = useState(0);
  const groupes = useMemo(() => parJour(elements), [elements]);
  const d = utc(reference);

  const deplacer = (n: number) => {
    setSens(n);
    if (mode === "semaine") setReference(reference + n * 7 * JOUR);
    else setReference(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000);
  };

  const semaines = mode === "mois" ? grilleMois(d.getUTCFullYear(), d.getUTCMonth()) : [Array.from({ length: 7 }, (_, i) => debutSemaine(reference) + i * JOUR)];
  const titre =
    mode === "mois"
      ? `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
      : `Semaine du ${utc(semaines[0][0]).getUTCDate()} ${MOIS_COURTS[utc(semaines[0][0]).getUTCMonth()]} au ${utc(semaines[0][6]).getUTCDate()} ${MOIS_COURTS[utc(semaines[0][6]).getUTCMonth()]}`;

  return (
    <div className="calendrier">
      <div className="calendrier__barre">
        <div className="calendrier__navigation">
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-s-line" aria-label="Période précédente" title="Période précédente" onClick={() => deplacer(-1)} />
          <h2 className="calendrier__titre" aria-live="polite">{titre}</h2>
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-right-s-line" aria-label="Période suivante" title="Période suivante" onClick={() => deplacer(1)} />
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => { setSens(0); setReference(jour); }}>Aujourd'hui</button>
        </div>
        <div className="filtres filtres--petits" role="tablist" aria-label="Période">
          <button role="tab" aria-selected={mode === "mois"} className="filtres__option" onClick={() => setMode("mois")}>Mois</button>
          <button role="tab" aria-selected={mode === "semaine"} className="filtres__option" onClick={() => setMode("semaine")}>Semaine</button>
        </div>
      </div>

      <table className={`calendrier__grille calendrier__grille--${mode}`} key={`${mode}-${semaines[0][0]}`} style={{ "--sens": sens } as CSSProperties}>
        <thead>
          <tr>
            {JOURS_COURTS.map((j, i) => (
              <th key={j} scope="col">
                {j}
                {mode === "semaine" && <span className="calendrier__date-entete"> {utc(semaines[0][i]).getUTCDate()}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semaines.map((semaine) => (
            <tr key={semaine[0]}>
              {semaine.map((j, iJour) => {
                const items = groupes.get(j) ?? [];
                const horsMois = mode === "mois" && utc(j).getUTCMonth() !== d.getUTCMonth();
                const limite = mode === "mois" ? 3 : items.length;
                return (
                  <td key={j} className={`calendrier__jour ${j === jour ? "calendrier__jour--aujourdhui" : ""} ${horsMois ? "calendrier__jour--hors" : ""} ${j < jour ? "calendrier__jour--passe" : ""}`}>
                    {mode === "mois" && <span className="calendrier__numero">{utc(j).getUTCDate()}</span>}
                    {mode === "semaine" && (
                      <span className="calendrier__jour-mobile">
                        {JOURS_COURTS[iJour]} {utc(j).getUTCDate()} {MOIS_COURTS[utc(j).getUTCMonth()]}
                      </span>
                    )}
                    <span className="calendrier__puces">
                      {items.slice(0, limite).map((e, i) => (
                        <PuceAgenda key={e.cle} e={e} jour={jour} style={{ "--i": i } as CSSProperties} />
                      ))}
                      {items.length > limite && (
                        <button type="button" className="calendrier__plus" onClick={() => { setMode("semaine"); setReference(j); }}>
                          + {items.length - limite} autre{items.length - limite > 1 ? "s" : ""}
                        </button>
                      )}
                      {mode === "semaine" && items.length === 0 && <span className="calendrier__vide">—</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Legende />
    </div>
  );
}

function Legende() {
  return (
    <p className="legende-agenda texte-discret fr-text--xs">
      <span><span className={`${ICONES.dossier} fr-icon--xs`} aria-hidden="true" /> Échéance de dossier</span>
      <span><span className={`${ICONES.tache} fr-icon--xs`} aria-hidden="true" /> Tâche</span>
      <span><span className={`${ICONES.jalon} fr-icon--xs`} aria-hidden="true" /> Jalon</span>
      <span>La couleur indique le bureau pilote.</span>
    </p>
  );
}

// ======================================================================
// Frise temporelle
// ======================================================================

const ZOOMS = [
  { nom: "Semaines", px: 44 },
  { nom: "Mois", px: 16 },
  { nom: "Trimestres", px: 6 },
] as const;

const HAUTEUR_PISTE = 38;

/**
 * Frise horizontale centrée sur aujourd'hui : le passé (fait) à gauche, l'à venir à droite.
 * On la fait défiler en glissant (souris ou doigt) ; « Aujourd'hui » la recentre en douceur.
 */
export function VueFrise({ elements, jour }: { elements: ElementAgenda[]; jour: number }) {
  const [zoom, setZoom] = useState(1);
  const px = ZOOMS[zoom].px;
  const conteneur = useRef<HTMLDivElement>(null);
  const glisse = useRef<{ x: number; gauche: number; deplace: boolean } | null>(null);

  // Étendue : au moins un mois avant et deux mois après aujourd'hui, et tous les éléments.
  const dates = elements.map((e) => e.date);
  const debut = Math.min(jour - 35 * JOUR, ...dates) - 10 * JOUR;
  const fin = Math.max(jour + 70 * JOUR, ...dates) + 20 * JOUR;
  const x = (date: number) => ((date - debut) / JOUR) * px;
  const largeur = x(fin);

  const places = useMemo(() => {
    const boites = elements.map((e) => ({ debut: x(e.date) - 8, fin: x(e.date) + 30 + Math.min(e.titre.length, 34) * 7.2 }));
    const pistes = placerSurPistes(boites);
    return elements.map((e, i) => ({ e, piste: pistes[i] }));
  }, [elements, px]); // eslint-disable-line react-hooks/exhaustive-deps
  const nbPistes = Math.max(3, ...places.map((p) => p.piste + 1));

  const centrer = (doux: boolean) => {
    const c = conteneur.current;
    if (c) c.scrollTo({ left: x(jour) - c.clientWidth / 2, behavior: doux ? "smooth" : "auto" });
  };
  useLayoutEffect(() => centrer(false), [px]); // eslint-disable-line react-hooks/exhaustive-deps

  // Graduations : chaque jour (zoom fin), chaque lundi, ou chaque début de mois.
  const graduations = useMemo(() => {
    const g: { date: number; libelle: string; mois: boolean }[] = [];
    for (let j = debut; j <= fin; j += JOUR) {
      const d = utc(j);
      const premier = d.getUTCDate() === 1;
      // Échelle « Mois » : pas de lundi trop près d'un début de mois (les libellés se chevaucheraient).
      const presDuMois = d.getUTCDate() <= 5 || d.getUTCDate() >= new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate() - 2;
      if (zoom === 0 || (zoom === 1 && d.getUTCDay() === 1 && !presDuMois) || premier) {
        g.push({ date: j, libelle: premier ? `${MOIS_COURTS[d.getUTCMonth()]}${d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : ""}` : String(d.getUTCDate()), mois: premier });
      }
    }
    return g;
  }, [debut, fin, zoom]);

  // Glisser pour faire défiler (souris) ; le doigt utilise le défilement natif.
  const appui = (ev: PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType !== "mouse" || !conteneur.current) return;
    glisse.current = { x: ev.clientX, gauche: conteneur.current.scrollLeft, deplace: false };
  };
  const mouvement = (ev: PointerEvent<HTMLDivElement>) => {
    const g = glisse.current;
    if (!g || !conteneur.current) return;
    const dx = ev.clientX - g.x;
    if (Math.abs(dx) > 4) g.deplace = true;
    conteneur.current.scrollLeft = g.gauche - dx;
  };
  const relache = () => {
    const g = glisse.current;
    glisse.current = null;
    // Après un glissement, le clic qui suit ne doit pas ouvrir de dossier.
    if (g?.deplace) {
      const bloquer = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener("click", bloquer, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", bloquer, { capture: true }), 50);
    }
  };
  useEffect(() => () => { glisse.current = null; }, []);

  return (
    <div className="frise">
      <div className="calendrier__barre">
        <div className="calendrier__navigation">
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-focus-3-line" onClick={() => centrer(true)}>Aujourd'hui</button>
          <span className="texte-discret fr-text--sm frise__sens">← Fait · À venir →</span>
        </div>
        <div className="filtres filtres--petits" role="tablist" aria-label="Échelle">
          {ZOOMS.map((z, i) => (
            <button key={z.nom} role="tab" aria-selected={zoom === i} className="filtres__option" onClick={() => setZoom(i)}>{z.nom}</button>
          ))}
        </div>
      </div>
      <div
        className="frise__defilement"
        ref={conteneur}
        onPointerDown={appui}
        onPointerMove={mouvement}
        onPointerUp={relache}
        onPointerLeave={relache}
        tabIndex={0}
        aria-label="Frise temporelle : faites défiler horizontalement"
      >
        <div className="frise__piste" style={{ width: largeur, height: 56 + nbPistes * HAUTEUR_PISTE }}>
          <div className="frise__passe" style={{ width: x(jour) }} aria-hidden="true" />
          {graduations.map((g) => (
            <span key={g.date} className={`frise__graduation ${g.mois ? "frise__graduation--mois" : ""}`} style={{ left: x(g.date) }}>
              {g.libelle}
            </span>
          ))}
          <div className="frise__aujourdhui" style={{ left: x(jour) }}>
            <span>Aujourd'hui</span>
          </div>
          {places.map(({ e, piste }, i) => (
            <div key={e.cle} className="frise__element" style={{ left: x(e.date), top: 48 + piste * HAUTEUR_PISTE, "--i": Math.min(i, 30) } as CSSProperties}>
              <span className={`frise__point frise__point--${classeBureau(e.bureau)}`} aria-hidden="true" />
              <PuceAgenda e={e} jour={jour} />
            </div>
          ))}
        </div>
      </div>
      {elements.length === 0 && <p className="etat-vide fr-mt-2w">Aucune date à afficher : ajoutez des échéances, des tâches datées ou des jalons.</p>}
      <Legende />
    </div>
  );
}
