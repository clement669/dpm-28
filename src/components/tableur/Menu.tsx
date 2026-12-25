/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-MENU — Version 0.111.0 : les menus du tableur (ruban, clic droit, onglets), sur la bulle commune
 * (§BULLE-FLOTTANTE). Une entrée porte une icône, un libellé, et son raccourci s'il y en a un ; les flèches
 * passent de l'une à l'autre.
 */
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { BulleFlottante } from "../BulleFlottante";

export type Entree =
  | { libelle: string; icone?: string; visuel?: ReactNode; touche?: string; action: () => void; inactive?: boolean; danger?: boolean; coche?: boolean }
  | { titre: string }
  | null;

export function ListeMenu({ entrees, onFermer }: { entrees: Entree[]; onFermer: () => void }) {
  const liste = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={liste}
      className="menu-texte"
      role="menu"
      onKeyDown={(e) => {
        const b = [...(liste.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
        const i = b.indexOf(document.activeElement as HTMLButtonElement);
        const n = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? b.length - 1 : null;
        if (n === null) return;
        e.preventDefault();
        b[(n + b.length) % b.length]?.focus();
      }}
    >
      {entrees.map((x, i) =>
        x === null ? <hr key={i} className="menu-texte__separation" />
        : "titre" in x ? <p key={i} className="menu-texte__titre menu-texte__titre--outil">{x.titre}</p>
        : (
          <button key={i} type="button" role={x.coche === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={x.coche} disabled={x.inactive} className={`menu-texte__entree${x.danger ? " menu-tableur__danger" : ""}`} onClick={() => { onFermer(); x.action(); }}>
            <span className={`menu-tableur__icone${x.icone || x.coche ? ` ${x.coche ? "fr-icon-check-line" : x.icone} fr-icon--sm` : ""}`} aria-hidden="true">{!x.coche && x.visuel}</span>
            {x.libelle}
            {x.touche && <kbd>{x.touche}</kbd>}
          </button>
        ),
      )}
    </div>
  );
}

/** Un menu ouvert à un point de l'écran (clic droit), ou accroché à un bouton. */
export function MenuTableur({ ancre, point, titre, entrees, onFermer, largeur = 18 }: { ancre?: HTMLElement | null; point?: { x: number; y: number }; titre: string; entrees: Entree[]; onFermer: () => void; largeur?: number }) {
  // Un point n'est pas un élément : on pose un repère invisible à cet endroit, et la bulle s'y accroche.
  const repere = useMemo(() => {
    if (!point) return null;
    const e = document.createElement("span");
    Object.assign(e.style, { position: "fixed", left: `${point.x}px`, top: `${point.y - 6}px`, width: "0", height: "0" });
    document.body.appendChild(e);
    return e;
  }, [point]);
  useLayoutEffect(() => () => repere?.remove(), [repere]);
  // 0.112.1 : un clic hors de l'outil (dans Grist, ou une autre fenêtre) ferme aussi le menu.
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const partir = () => fermer.current();
    window.addEventListener("blur", partir);
    return () => window.removeEventListener("blur", partir);
  }, []);
  return (
    <BulleFlottante ancre={ancre ?? repere} titre={titre} largeur={largeur} onFermer={onFermer}>
      <ListeMenu entrees={entrees} onFermer={onFermer} />
    </BulleFlottante>
  );
}
