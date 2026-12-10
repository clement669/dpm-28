/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AGENDA-SELECTEUR — Le choix Liste, Calendrier ou Frise, avec sa pastille qui glisse en rebondissant.
 */
import { CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { Affichage } from "../lib/parametres";

const OPTIONS: { valeur: Affichage; libelle: string; icone: string }[] = [
  { valeur: "liste", libelle: "Liste", icone: "fr-icon-list-unordered" },
  { valeur: "calendrier", libelle: "Calendrier", icone: "fr-icon-calendar-2-line" },
  { valeur: "frise", libelle: "Frise", icone: "fr-icon-time-line" },
];

export interface OptionAffichage<T extends string> {
  valeur: T;
  libelle: string;
  icone: string;
}

/**
 * Choix de l'affichage : une pastille glisse sous l'option choisie avec un léger rebond.
 * Par défaut Liste, Calendrier, Frise ; d'autres options peuvent être données (annuaire du logiciel).
 */
export function SelecteurAffichage<T extends string = Affichage>({ valeur, onChanger, options = OPTIONS as unknown as OptionAffichage<T>[] }: { valeur: T; onChanger: (a: T) => void; options?: OptionAffichage<T>[] }) {
  const boutons = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pastille, setPastille] = useState<{ x: number; l: number } | null>(null);

  useLayoutEffect(() => {
    const b = boutons.current[valeur];
    if (b) setPastille({ x: b.offsetLeft, l: b.offsetWidth });
  }, [valeur]);

  return (
    <div className="selecteur-affichage" role="radiogroup" aria-label="Affichage" style={{ "--x": `${pastille?.x ?? 0}px`, "--l": `${pastille?.l ?? 0}px` } as CSSProperties}>
      {pastille && <span className="selecteur-affichage__pastille" aria-hidden="true" />}
      {options.map((o) => (
        <button
          key={o.valeur}
          ref={(el) => {
            boutons.current[o.valeur] = el;
          }}
          type="button"
          role="radio"
          aria-checked={valeur === o.valeur}
          className="selecteur-affichage__option"
          onClick={() => onChanger(o.valeur)}
          title={o.libelle}
        >
          <span className={`${o.icone} fr-icon--sm`} aria-hidden="true" />
          <span className="selecteur-affichage__libelle">{o.libelle}</span>
        </button>
      ))}
    </div>
  );
}
