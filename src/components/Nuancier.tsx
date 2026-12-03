/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-NUANCIER — Le choix d'une couleur illustrative du DSFR (pastilles rondes, utilisables au clavier).
 */
import { NOMS_TEINTES, Teinte, TEINTES } from "../lib/personnalisation";

/** Choix d'une couleur illustrative du DSFR (pastilles rondes, utilisables au clavier). */
export function Nuancier({ valeur, onChoisir, libelle }: { valeur: Teinte; onChoisir: (t: Teinte) => void; libelle: string }) {
  return (
    <div className="nuancier" role="radiogroup" aria-label={libelle}>
      {TEINTES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={valeur === t}
          className="nuancier__pastille"
          style={{ ["--fond" as string]: `var(--background-contrast-${t})`, ["--plein" as string]: `var(--border-plain-${t})` }}
          title={NOMS_TEINTES[t]}
          aria-label={NOMS_TEINTES[t]}
          onClick={() => onChoisir(t)}
        />
      ))}
    </div>
  );
}
