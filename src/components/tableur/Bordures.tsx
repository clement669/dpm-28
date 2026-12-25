/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-BORDURES — Version 0.113.0 : les bordures. On règle le trait (genre, couleur), puis on montre où le
 * tracer ; la fenêtre reste ouverte, pour encadrer en épais et quadriller en fin sans tout rouvrir. Le dernier
 * trait choisi est retenu d'une fois sur l'autre.
 */
import { useState } from "react";
import { BulleFlottante } from "../BulleFlottante";
import { employees, nomCouleur } from "../../lib/classeur/couleurs";
import type { Trait } from "../../lib/classeur/modele";
import type { Bords } from "../../lib/classeur/operations";
import type { Session } from "../../lib/classeur/session";
import { Palette } from "./Palette";

const GENRES: [string, string, string, number][] = [["thin", "Fin", "", 1], ["medium", "Moyen", "", 2], ["thick", "Épais", "", 3.4], ["dashed", "Tirets", "5 3", 1.2], ["dotted", "Pointillés", "1.5 2.5", 1.4], ["double", "Double", "", 1]];
const OU: { nom: string; d: string; b: (t: Trait) => Bords }[] = [
  { nom: "Toutes les bordures", d: "M2 2h14v14H2zM9 2v14M2 9h14", b: (t) => ({ h: t, b: t, g: t, d: t, ih: t, iv: t }) },
  { nom: "Contour", d: "M2 2h14v14H2z", b: (t) => ({ h: t, b: t, g: t, d: t }) },
  { nom: "Intérieur", d: "M9 2v14M2 9h14", b: (t) => ({ ih: t, iv: t }) },
  { nom: "Lignes intérieures", d: "M2 9h14", b: (t) => ({ ih: t }) },
  { nom: "Colonnes intérieures", d: "M9 2v14", b: (t) => ({ iv: t }) },
  { nom: "Aucune bordure", d: "", b: () => ({ h: null, b: null, g: null, d: null, ih: null, iv: null, dm: null, dd: null }) },
  { nom: "En haut", d: "M2 2h14", b: (t) => ({ h: t }) },
  { nom: "En bas", d: "M2 16h14", b: (t) => ({ b: t }) },
  { nom: "À gauche", d: "M2 2v14", b: (t) => ({ g: t }) },
  { nom: "À droite", d: "M16 2v14", b: (t) => ({ d: t }) },
  { nom: "Diagonale descendante", d: "M2 2l14 14", b: (t) => ({ dd: t }) },
  { nom: "Diagonale montante", d: "M2 16L16 2", b: (t) => ({ dm: t }) },
];
export const Trace = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 2h14v14H2zM9 2v14M2 9h14" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1 2" opacity="0.45" /><path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
);
let dernier: { g: string; c?: string } = { g: "thin" };

export function BulleBordures({ s, ancre, onFermer }: { s: Session; ancre: HTMLElement; onFermer: () => void }) {
  const [t, setT] = useState(dernier);
  const [couleurs, setCouleurs] = useState(false);
  const regler = (x: typeof dernier) => {
    dernier = x;
    setT(x);
  };
  const trait: Trait = { g: t.g, ...(t.c ? { c: t.c } : {}) };
  return (
    <BulleFlottante ancre={ancre} titre="Bordures" largeur={17} onFermer={onFermer}>
      <div className="bordures-tableur">
        <div className="bordures-tableur__traits" role="radiogroup" aria-label="Genre de trait">
          {GENRES.map(([g, nom, tirets, e]) => (
            <button key={g} type="button" role="radio" aria-checked={t.g === g} aria-label={nom} title={nom} className={t.g === g ? "est-choisi" : ""} onClick={() => regler({ ...t, g })}>
              <svg width="34" height="10" viewBox="0 0 34 10" aria-hidden="true" stroke={t.c ? `#${t.c}` : "currentColor"} strokeWidth={e} strokeDasharray={tirets || undefined}>{g === "double" ? <path d="M1 3.500h32M1 6.500h32" /> : <path d="M1 5h32" />}</svg>
            </button>
          ))}
        </div>
        <button type="button" className="menu-texte__entree" aria-expanded={couleurs} onClick={() => setCouleurs(!couleurs)}>
          <i className="onglet-feuille__teinte" style={{ background: `#${t.c ?? "000000"}` }} /> Couleur : {t.c ? nomCouleur(t.c) : "noir"}
          <span className={`${couleurs ? "fr-icon-arrow-up-s-line" : "fr-icon-arrow-down-s-line"} fr-icon--sm bordures-tableur__fleche`} aria-hidden="true" />
        </button>
        {couleurs && <Palette choisie={t.c} aucune="Noir" proposees={[]} dites="" employees={employees(s.f, "fond")} onChoisir={(c) => { regler({ g: t.g, ...(c ? { c } : {}) }); setCouleurs(false); }} />}
        {!couleurs && <>
          <p className="palette-tableur__titre">Où tracer, dans {s.ou}</p>
          <div className="bordures-tableur__ou">{OU.map((o) => <button key={o.nom} type="button" title={o.nom} aria-label={o.nom} onClick={() => s.bordures(o.b(trait), o.nom)}><Trace d={o.d} /></button>)}</div>
          <button type="button" className="menu-texte__entree" onClick={() => { s.bordures({ b: { g: "double", ...(t.c ? { c: t.c } : {}) }, h: { g: "thin", ...(t.c ? { c: t.c } : {}) } }, "Ligne de total"); }}>Ligne de total (double en bas)</button>
          <button type="button" className="menu-texte__entree" onClick={() => s.recolorerBordures(t.c ?? "000000")}>Recolorer les bordures déjà là</button>
        </>}
      </div>
    </BulleFlottante>
  );
}
