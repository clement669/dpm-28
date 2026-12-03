/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ETIQUETTES-PUCE — L'affichage d'une étiquette : aplat clair, ou aspect « solide » avec drapeau pour les officielles.
 */
import { CSSProperties, useEffect, useRef, useState } from "react";
import { Etiquette } from "../donnees/modele";
import { descriptionEtiquette } from "../lib/etiquettes";
import { COULEURS_ETIQUETTES } from "../lib/referentiels";

const ICONES: Record<string, string> = {
  Personnelle: "fr-icon-lock-line",
  Équipe: "fr-icon-team-line",
  Officielle: "fr-icon-flag-fill",
};

export function styleCouleur(couleur: string): CSSProperties {
  return {
    ["--etiquette-fond" as string]: `var(--background-contrast-${couleur})`,
    ["--etiquette-texte" as string]: `var(--text-label-${couleur})`,
    ["--etiquette-bord" as string]: `var(--border-plain-${couleur})`,
  };
}

/**
 * Une étiquette : aplat clair sans bordure (personnelle, d'équipe), ou aspect « solide » avec une
 * bordure plus foncée et un drapeau (officielle). L'infobulle indique le type et l'auteur.
 */
export function PuceEtiquette({ etiquette: e, auteur, onRetirer }: { etiquette: Etiquette; auteur?: string; onRetirer?: () => void }) {
  return (
    <span className={`etiquette etiquette--${e.type === "Officielle" ? "officielle" : e.type === "Personnelle" ? "perso" : "equipe"}`} style={styleCouleur(e.couleur)} title={descriptionEtiquette(e, auteur ?? "")}>
      <span className={`${ICONES[e.type] ?? ICONES.Équipe} fr-icon--xs`} aria-hidden="true" />
      {e.nom}
      {onRetirer && (
        <button type="button" className="etiquette__retirer" onClick={onRetirer} aria-label={`Retirer l'étiquette « ${e.nom} »`} title="Retirer">
          ×
        </button>
      )}
    </span>
  );
}

/** Choix d'une couleur dans la palette DSFR étendue : une rangée de pastilles. */
export function ChoixCouleur({ valeur, onChoisir, libelle = "Couleur" }: { valeur: string; onChoisir: (c: string) => void; libelle?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => zone.current && !zone.current.contains(e.target as Node) && setOuvert(false);
    document.addEventListener("mousedown", clic);
    return () => document.removeEventListener("mousedown", clic);
  }, [ouvert]);
  return (
    <span className="choix-couleur" ref={zone}>
      <button type="button" className="pastille-couleur pastille-couleur--choisie" style={styleCouleur(valeur)} aria-label={`${libelle} : changer`} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} />
      {ouvert && (
        <span className="choix-couleur__palette" role="listbox" aria-label={libelle}>
          {COULEURS_ETIQUETTES.map((c) => (
            <button
              key={c}
              type="button"
              role="option"
              aria-selected={c === valeur}
              className="pastille-couleur"
              style={styleCouleur(c)}
              title={c.replace(/-/g, " ")}
              aria-label={c.replace(/-/g, " ")}
              onClick={() => {
                onChoisir(c);
                setOuvert(false);
              }}
            />
          ))}
        </span>
      )}
    </span>
  );
}
