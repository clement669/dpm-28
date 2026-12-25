/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-PALETTE — Version 0.113.0 : le choix d'une couleur dans le tableur. En tête, celles qui se lisent bien
 * avec l'autre couleur de la case (le texte pâle assorti à un fond foncé, et l'inverse) ; puis les familles du
 * DSFR, du pâle au foncé ; puis celles qui servent déjà dans la feuille, et n'importe quelle autre.
 */
import { nomCouleur, BLANC, FAMILLES } from "../../lib/classeur/couleurs";

export function Palette({ choisie, aucune, proposees, dites, employees, onChoisir }: {
  choisie?: string;
  /** Le nom du choix « pas de couleur » ; sans lui, il n'est pas proposé. */
  aucune?: string;
  proposees: string[];
  /** Pourquoi ces couleurs-là : « Assorties au fond ». */
  dites: string;
  employees: string[];
  onChoisir: (c: string | null) => void;
}) {
  // Une couleur de l'État est déjà dans la grille : on ne la montre pas deux fois.
  const autres = employees.filter((c) => c !== BLANC && !FAMILLES.some((f) => f.tons.includes(c)));
  const pastille = (c: string) => (
    <button key={c} type="button" className={`palette-tableur__pastille${choisie === c ? " est-choisie" : ""}`} style={{ background: `#${c}` }} title={nomCouleur(c)} aria-label={nomCouleur(c)} aria-pressed={choisie === c} onClick={() => onChoisir(c)} />
  );
  return (
    <div className="palette-tableur">
      {aucune && <button type="button" className={`menu-texte__entree${choisie ? "" : " est-choisie"}`} onClick={() => onChoisir(null)}>{aucune}</button>}
      {proposees.length > 0 && <><p className="palette-tableur__titre">{dites}</p><div className="palette-tableur__pastilles palette-tableur__pastilles--grandes">{proposees.map(pastille)}</div></>}
      <p className="palette-tableur__titre">Couleurs de l'État</p>
      <div className="palette-tableur__pastilles">{[0, 1, 2, 3, 4].flatMap((i) => FAMILLES.map((f) => pastille(f.tons[i])))}</div>
      <p className="palette-tableur__titre">{autres.length ? "Déjà dans la feuille, et autres" : "Autres"}</p>
      <div className="palette-tableur__pastilles">
        {[BLANC, ...autres].map(pastille)}
        <label className="palette-tableur__pastille palette-tableur__autre" title="Une autre couleur">
          <span className="fr-sr-only">Une autre couleur</span>
          {/* « change », le vrai : la couleur est prise quand on referme le nuancier de Windows, pas à chaque nuance traversée. */}
          <input type="color" defaultValue={`#${choisie ?? "000091"}`} ref={(e) => { if (e) e.onchange = () => onChoisir(e.value.slice(1).toUpperCase()); }} />
        </label>
      </div>
    </div>
  );
}
