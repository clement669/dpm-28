/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GRILLE-RABATS — Version 0.114.0 : la bande au-dessus des lettres. Un rabat ouvert souligne ses colonnes ; plié,
 * il ne reste que son bouton, « + » suivi de son nom s'il en a un (§CLASSEUR-RABATS). Les boutons de plusieurs
 * rabats pliés côte à côte se poussent, sans jamais se recouvrir.
 */
import { useState } from "react";
import { Echelle } from "../../lib/classeur/axes";
import { Rabat } from "../../lib/classeur/modele";
import { lettres } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { Entree, MenuTableur } from "./Menu";
import { mesurer } from "./mesure";

const POLICE = "500 12px Marianne, arial, sans-serif";

export function entreesRabat(s: Session, r: Rabat | undefined): Entree[] {
  if (s.lectureSeule) return [];
  const tous = s.f.rabats ?? [];
  const n = s.plage.c2 - s.plage.c1 + 1;
  if (!r) return [{ libelle: n > 1 ? `Ranger ces ${n} colonnes sous un rabat` : "Ranger cette colonne sous un rabat", icone: "fr-icon-folder-2-line", inactive: s.entier === "l" || s.entier === "tout", action: () => s.creerRabat() }];
  return [
    { libelle: s.estPlie(r) ? "Déplier le rabat" : "Replier le rabat", icone: s.estPlie(r) ? "fr-icon-add-line" : "fr-icon-subtract-line", action: () => s.plier([r], !s.estPlie(r)) },
    { libelle: r.nom ? "Renommer le rabat" : "Donner un nom au rabat", icone: "fr-icon-edit-line", action: () => { s.aNommer = r.id; s.changer(); } },
    { libelle: "Retirer le rabat (les colonnes restent)", icone: "fr-icon-close-line", action: () => s.retirerRabat(r.id) },
    ...(tous.length > 1 ? [null, { libelle: "Tout replier", action: () => s.plier(tous, true) } as Entree, { libelle: "Tout déplier", action: () => s.plier(tous, false) } as Entree] : []),
  ];
}

export function Rabats({ s, ec, gauche, largeur, figee, colonnesFigees, x, hauteur, rendre }: {
  s: Session;
  ec: Echelle;
  /** Où commence la bande, et ce qu'elle a de place. */
  gauche: number;
  largeur: number;
  /** La largeur et le nombre des colonnes figées, et le défilement des autres. */
  figee: number;
  colonnesFigees: number;
  x: number;
  hauteur: number;
  rendre: () => void;
}) {
  const [menu, setMenu] = useState<{ r: string; x: number; y: number } | null>(null);
  const rs = s.f.rabats ?? [];
  const bande = (liste: Rabat[], decal: number, w: number) => {
    let fin = -Infinity;
    return liste.map((r) => {
      const plie = s.estPlie(r);
      const nomme = s.aNommer === r.id;
      const a = ec.debut(r.c1) - decal;
      const b = ec.debut(r.c2 + 1) - decal;
      if (plie ? a < -2 : b <= 4) return null;
      const texte = r.nom ? mesurer(r.nom, POLICE) : 0;
      const seul = nomme ? 190 : Math.min(260, 26 + (texte ? texte + 8 : 0));
      const l = Math.max(plie ? a : Math.max(a, 0), fin + 4);
      if (l > w) return null;
      const large = plie || nomme ? Math.max(seul, plie ? 0 : b - l) : Math.max(24, b - l);
      fin = l + large;
      const colonnes = r.c1 === r.c2 ? `la colonne ${lettres(r.c1)}` : `les colonnes ${lettres(r.c1)} à ${lettres(r.c2)}`;
      return (
        <div key={r.id} className={`rabat${plie ? " est-plie" : ""}`} data-grille-bouton="" style={{ left: l, width: large }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setMenu({ r: r.id, x: e.clientX, y: e.clientY }); }}>
          {nomme ? (
            <input autoFocus aria-label="Nom du rabat" placeholder="Nom (facultatif), puis Entrée" defaultValue={r.nom} maxLength={60}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") e.currentTarget.value = r.nom; if (e.key !== "Enter" && e.key !== "Escape") return;
                // Sans quoi la touche finirait dans la case, à qui le clavier vient d'être rendu.
                e.preventDefault();
                e.currentTarget.blur(); }}
              onBlur={(e) => { s.aNommer = null; s.nommerRabat(r.id, e.target.value); s.changer(); rendre(); }} />
          ) : (
            <button type="button" tabIndex={-1} aria-expanded={!plie} title={`${plie ? "Montrer" : "Replier"} ${colonnes}${r.nom ? ` (${r.nom})` : ""}${s.lectureSeule ? "" : ". Double-clic : renommer"}`} aria-label={`${plie ? "Montrer" : "Replier"} ${r.nom || colonnes}`}
              onClick={(e) => { if (e.detail < 2) s.plier([r], !plie); rendre(); }}
              onDoubleClick={() => { if (s.lectureSeule) return; s.aNommer = r.id; s.plier([r], false); }}>
              <span className={`${plie ? "fr-icon-add-line" : "fr-icon-subtract-line"} fr-icon--sm`} aria-hidden="true" />
              {r.nom && <span className="rabat__nom">{r.nom}</span>}
            </button>
          )}
        </div>
      );
    });
  };
  const choisi = menu && rs.find((r) => r.id === menu.r);
  return (
    <div className="grille-rabats" style={{ left: gauche, height: hauteur, width: largeur }} role="group" aria-label="Rabats de colonnes">
      <div style={{ left: figee, width: largeur - figee }}>{bande(rs.filter((r) => r.c1 >= colonnesFigees), x + figee, largeur - figee)}</div>
      {figee > 0 && <div style={{ left: 0, width: figee }}>{bande(rs.filter((r) => r.c1 < colonnesFigees), 0, figee)}</div>}
      {menu && choisi && <MenuTableur point={menu} titre={choisi.nom || "Rabat"} entrees={entreesRabat(s, choisi)} largeur={20} onFermer={() => { setMenu(null); rendre(); }} />}
    </div>
  );
}
